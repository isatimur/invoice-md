// Repo checks that `npm test` does not cover. CI runs this on every push.
//   1. .claude-plugin/*.json parse, carry the fields Claude Code needs,
//      and agree with package.json.
//   2. No top-level bin/ folder: claude.ai and Cowork refuse such a plugin.
//   3. Every local link and asset in site/*.html exists in site/, and every
//      #anchor points at an id on the page.
// Run: node scripts/check-repo.mjs
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, normalize, relative } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = 'https://isatimur.github.io/invoice-md/';
const BASE_PATH = '/invoice-md/'; // 404.html uses root-relative links
const problems = [];
const fail = (msg) => problems.push(msg);
const readJSON = (rel) => {
  try {
    return JSON.parse(readFileSync(join(root, rel), 'utf8'));
  } catch (e) {
    fail(`${rel}: ${e.message}`);
    return null;
  }
};

// 1. Plugin manifests.
const pkg = readJSON('package.json');
const plugin = readJSON('.claude-plugin/plugin.json');
const market = readJSON('.claude-plugin/marketplace.json');
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;
if (plugin) {
  for (const key of ['name', 'version', 'description', 'author', 'license']) if (!plugin[key]) fail(`plugin.json: missing "${key}"`);
  if (!kebab.test(plugin.name || '')) fail(`plugin.json: name "${plugin.name}" is not kebab-case`);
  if (pkg && plugin.version !== pkg.version) fail(`plugin.json version ${plugin.version} differs from package.json ${pkg.version}`);
  for (const p of [].concat(plugin.skills || [])) {
    if (p !== '.' && !p.startsWith('./')) fail(`plugin.json: skills path "${p}" must start with ./`);
    if (!existsSync(join(root, p, 'SKILL.md'))) fail(`plugin.json: no SKILL.md in skills path "${p}"`);
  }
  if (plugin.icon && !existsSync(join(root, plugin.icon))) fail(`plugin.json: icon ${plugin.icon} not found`);
}
if (market) {
  if (!market.name || !market.owner?.name) fail('marketplace.json: needs "name" and "owner.name"');
  if (!Array.isArray(market.plugins) || !market.plugins.length) fail('marketplace.json: "plugins" must list at least one plugin');
  for (const entry of market.plugins || []) {
    if (!kebab.test(entry.name || '')) fail(`marketplace.json: plugin name "${entry.name}" is not kebab-case`);
    if (typeof entry.source === 'string' && !existsSync(join(root, entry.source))) fail(`marketplace.json: source ${entry.source} not found`);
    if (plugin && entry.name !== plugin.name) fail(`marketplace.json: entry "${entry.name}" does not match plugin.json "${plugin.name}"`);
  }
}
const skill = readFileSync(join(root, 'SKILL.md'), 'utf8');
const front = skill.match(/^---\n([\s\S]*?)\n---/);
if (!front) fail('SKILL.md: missing YAML front matter');
else {
  const name = front[1].match(/^name:\s*(.+)$/m)?.[1].trim();
  const description = front[1].match(/^description:\s*(.+)$/m)?.[1].trim();
  if (name !== pkg?.name) fail(`SKILL.md: name "${name}" differs from package.json "${pkg?.name}"`);
  if (!description || description.length > 1024) fail('SKILL.md: description is missing or longer than 1024 characters');
}
for (const m of skill.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([\w./-]+)/g)) {
  if (!existsSync(join(root, m[1]))) fail(`SKILL.md: ${m[1]} not found`);
}

// 2. No top-level bin/.
if (existsSync(join(root, 'bin'))) fail('bin/: claude.ai and Cowork do not install a plugin with a top-level bin/ folder');

// 3. Site links and assets.
const site = join(root, 'site');
const pages = readdirSync(site).filter((f) => f.endsWith('.html'));
let checked = 0;
for (const page of pages) {
  const html = readFileSync(join(site, page), 'utf8');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const refs = [];
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) refs.push(m[1]);
  // Meta tags: only absolute URLs on this site, such as og:image.
  for (const m of html.matchAll(/\scontent="([^"]+)"/g)) if (m[1].startsWith(SITE_URL)) refs.push(m[1]);
  for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) for (const part of m[1].split(',')) refs.push(part.trim().split(/\s+/)[0]);
  for (let ref of refs) {
    if (ref.startsWith(SITE_URL)) ref = ref.slice(SITE_URL.length) || 'index.html';
    else if (ref.startsWith(BASE_PATH)) ref = ref.slice(BASE_PATH.length) || 'index.html';
    else if (/^(https?:|mailto:|data:|\/\/)/.test(ref)) continue;
    // Skip meta content that is plain text, not a path.
    if (!/^[#\w./-]+$/.test(ref) || (!ref.includes('.') && !ref.startsWith('#') && !ref.endsWith('/'))) continue;
    const [path, hash] = ref.split('#');
    if (!path) {
      if (hash && !ids.has(hash)) fail(`site/${page}: #${hash} has no matching id`);
      checked++;
      continue;
    }
    const target = normalize(join(site, path.endsWith('/') ? path + 'index.html' : path));
    if (relative(site, target).startsWith('..')) fail(`site/${page}: ${ref} points outside site/`);
    else if (!existsSync(target) || !statSync(target).isFile()) fail(`site/${page}: ${ref} does not exist`);
    checked++;
  }
}

// Every sitemap URL maps to a file in site/.
const sitemap = join(site, 'sitemap.xml');
if (existsSync(sitemap)) {
  for (const m of readFileSync(sitemap, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) {
    if (!m[1].startsWith(SITE_URL)) fail(`site/sitemap.xml: ${m[1]} is not under ${SITE_URL}`);
    else if (!existsSync(join(site, m[1].slice(SITE_URL.length) || 'index.html'))) fail(`site/sitemap.xml: ${m[1]} has no file`);
    checked++;
  }
}

if (problems.length) {
  for (const p of problems) console.error(`FAIL ${p}`);
  console.error(`${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`ok: plugin manifests, SKILL.md, no bin/, ${checked} site links in ${pages.length} page(s)`);
