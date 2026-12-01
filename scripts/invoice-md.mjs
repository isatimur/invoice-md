#!/usr/bin/env node
// invoice-md CLI. Zero runtime dependencies. Node 20 or newer.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, basename, join } from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { validate } from '../lib/validate.mjs';
import { totalsToJSON } from '../lib/totals.mjs';
import { renderHTML, esc } from '../lib/render.mjs';
import { nextNumber } from '../lib/next-number.mjs';
import { toCSV } from '../lib/csv.mjs';
import { THEMES, THEME_NAMES } from '../lib/themes.mjs';

const HELP = `invoice-md: turn invoice JSON into a print-ready HTML invoice, quote or credit note.

Usage:
  invoice-md validate <file.json>                 Check structure, dates and totals
  invoice-md totals <file.json>                   Print computed totals as JSON
  invoice-md render <file.json> [options]         Write print-ready HTML
      --theme <name>     ${THEME_NAMES.join(' | ')}  (default swiss)
      --paper <size>     a4 | letter  (default a4)
      --out <file.html>  Output path (default: next to the JSON)
      --open             Open the result in the default browser
  invoice-md preview <file.json> [--themes a,b,c] [--out-dir dir] [--open]
                                                  Render up to 3 themes side by side
  invoice-md pdf <file.json> [--theme t] [--paper p] [--out file.pdf]
                                                  PDF via Playwright, if installed
  invoice-md csv <file.json> [--out file.csv]     Line items as CSV
  invoice-md next-number <id>                     INV-2026-0042 -> INV-2026-0043
  invoice-md themes                               List themes

invoice-md formats documents. It does not give tax or legal advice.`;

function parseArgs(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) opts[key] = true;
      else {
        opts[key] = next;
        i++;
      }
    } else pos.push(a);
  }
  return { pos, opts };
}

function fail(msg, code = 1) {
  process.stderr.write(`invoice-md: ${msg}\n`);
  process.exit(code);
}

function load(file) {
  if (!file) fail('missing <file.json>. Run invoice-md --help');
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    fail(`cannot read ${file}`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    fail(`${file} is not valid JSON: ${e.message}`);
  }
}

function loadValid(file) {
  const doc = load(file);
  const r = validate(doc);
  for (const w of r.warnings) process.stderr.write(`warning ${w}\n`);
  if (!r.ok) {
    for (const e of r.errors) process.stderr.write(`error   ${e}\n`);
    fail(`${file} is not valid (${r.errors.length} error${r.errors.length === 1 ? '' : 's'})`);
  }
  return { doc, result: r };
}

function pickTheme(opts) {
  const theme = opts.theme === undefined ? 'swiss' : opts.theme;
  if (!THEMES[theme]) fail(`unknown theme "${theme}". Themes: ${THEME_NAMES.join(', ')}`);
  const paper = opts.paper === undefined ? 'a4' : String(opts.paper).toLowerCase();
  if (!['a4', 'letter'].includes(paper)) fail(`unknown paper "${opts.paper}". Use a4 or letter`);
  return { theme, paper };
}

function openFile(path) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', path] : [path];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
}

function write(path, content) {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, content);
}

/** Find Playwright without requiring it: PLAYWRIGHT_PATH, local, then global installs. */
function findPlaywright() {
  const require = createRequire(import.meta.url);
  const globalModules = join(dirname(dirname(process.execPath)), 'lib', 'node_modules');
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    'playwright',
    join(process.cwd(), 'node_modules', 'playwright'),
    join(globalModules, 'playwright'),
    join(globalModules, '@playwright/cli/node_modules/playwright'),
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      /* try next */
    }
  }
  return null;
}

const [cmd, ...rest] = process.argv.slice(2);
const { pos, opts } = parseArgs(rest);

switch (cmd) {
  case 'validate': {
    const doc = load(pos[0]);
    const r = validate(doc);
    for (const w of r.warnings) process.stderr.write(`warning ${w}\n`);
    if (!r.ok) {
      for (const e of r.errors) process.stderr.write(`error   ${e}\n`);
      fail(`${pos[0]} is not valid (${r.errors.length} error${r.errors.length === 1 ? '' : 's'})`);
    }
    const t = totalsToJSON(r.totals);
    process.stdout.write(`ok ${pos[0]}: ${doc.type} ${doc.number}, ${t.lines.length} line${t.lines.length === 1 ? '' : 's'}, total ${t.total} ${t.currency}\n`);
    break;
  }
  case 'totals': {
    const { result } = loadValid(pos[0]);
    process.stdout.write(JSON.stringify(totalsToJSON(result.totals), null, 2) + '\n');
    break;
  }
  case 'render': {
    const { doc } = loadValid(pos[0]);
    const { theme, paper } = pickTheme(opts);
    const out = typeof opts.out === 'string' ? opts.out : pos[0].replace(/\.json$/i, '') + '.html';
    write(out, renderHTML(doc, { theme, paper, baseDir: dirname(resolve(pos[0])) }));
    process.stdout.write(`wrote ${out} (${theme}, ${paper})\n`);
    if (opts.open) openFile(resolve(out));
    break;
  }
  case 'preview': {
    const { doc } = loadValid(pos[0]);
    const themes = (typeof opts.themes === 'string' ? opts.themes.split(',') : ['swiss', 'ledger', 'studio']).map((s) => s.trim()).filter(Boolean).slice(0, 3);
    for (const t of themes) if (!THEMES[t]) fail(`unknown theme "${t}". Themes: ${THEME_NAMES.join(', ')}`);
    const paper = pickTheme(opts).paper;
    const outDir = typeof opts['out-dir'] === 'string' ? opts['out-dir'] : join(dirname(pos[0]), basename(pos[0], '.json') + '-preview');
    const cards = themes.map((t) => {
      const file = `${t}.html`;
      write(join(outDir, file), renderHTML(doc, { theme: t, paper, baseDir: dirname(resolve(pos[0])) }));
      return `<figure><iframe src="${esc(file)}" title="${esc(THEMES[t].label)}" loading="lazy"></iframe><figcaption><b>${esc(THEMES[t].label)}</b> <code>--theme ${esc(t)}</code><br>${esc(THEMES[t].blurb)}</figcaption></figure>`;
    });
    const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Pick a theme · ${esc(doc.number)}</title><style>
body{margin:0;padding:28px;background:#ecebe7;font:14px/1.45 -apple-system,"Helvetica Neue",Arial,sans-serif;color:#111}
h1{font-size:18px;margin:0 0 18px}.grid{display:grid;grid-template-columns:repeat(${themes.length},1fr);gap:22px}
figure{margin:0}iframe{width:100%;aspect-ratio:210/297;border:1px solid #d2d0ca;background:#fff;border-radius:2px}
figcaption{margin-top:8px;color:#444}code{background:#fff;padding:1px 5px;border-radius:3px}
@media (max-width:900px){.grid{grid-template-columns:1fr}}</style></head><body>
<h1>${esc(doc.number)}: pick a theme</h1><div class="grid">${cards.join('')}</div></body></html>`;
    const index = join(outDir, 'index.html');
    write(index, page);
    process.stdout.write(`wrote ${index} (${themes.join(', ')})\n`);
    if (opts.open) openFile(resolve(index));
    break;
  }
  case 'pdf': {
    const { doc } = loadValid(pos[0]);
    const { theme, paper } = pickTheme(opts);
    const pw = findPlaywright();
    if (!pw) fail('the pdf command needs Playwright. Install it (npm i -D playwright && npx playwright install chromium) or set PLAYWRIGHT_PATH. You can also render HTML and use Print > Save as PDF.', 2);
    const out = typeof opts.out === 'string' ? opts.out : pos[0].replace(/\.json$/i, '') + '.pdf';
    const htmlPath = out.replace(/\.pdf$/i, '') + '.html';
    write(htmlPath, renderHTML(doc, { theme, paper, baseDir: dirname(resolve(pos[0])) }));
    const browser = await pw.chromium.launch();
    try {
      const page = await browser.newPage();
      await page.goto(pathToFileURL(resolve(htmlPath)).href, { waitUntil: 'load' });
      await page.pdf({ path: out, preferCSSPageSize: true, printBackground: true });
    } finally {
      await browser.close();
    }
    process.stdout.write(`wrote ${out} (${theme}, ${paper})\n`);
    break;
  }
  case 'csv': {
    const { doc } = loadValid(pos[0]);
    const csv = toCSV(doc);
    if (typeof opts.out === 'string') {
      write(opts.out, csv);
      process.stdout.write(`wrote ${opts.out}\n`);
    } else process.stdout.write(csv);
    break;
  }
  case 'next-number': {
    try {
      process.stdout.write(nextNumber(pos[0]) + '\n');
    } catch (e) {
      fail(e.message);
    }
    break;
  }
  case 'themes': {
    for (const [name, t] of Object.entries(THEMES)) process.stdout.write(`${name.padEnd(9)} ${t.blurb}\n`);
    break;
  }
  case undefined:
  case '-h':
  case '--help':
  case 'help':
    process.stdout.write(HELP + '\n');
    break;
  default:
    fail(`unknown command "${cmd}". Run invoice-md --help`);
}
