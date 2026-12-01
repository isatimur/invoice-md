// Print every example in every theme and paper to PDF and report the page count.
// A normal invoice must fit on one page. Run: node scripts/print-check.mjs [outDir]
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { loadPlaywright } from './load-playwright.mjs';
import { renderHTML } from '../lib/render.mjs';
import { THEME_NAMES } from '../lib/themes.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] || join(tmpdir(), 'invoice-md-print-check');
mkdirSync(outDir, { recursive: true });
const examples = readdirSync(join(root, 'examples')).filter((f) => f.endsWith('.json'));

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage();
let failures = 0;
for (const f of examples) {
  const doc = JSON.parse(readFileSync(join(root, 'examples', f), 'utf8'));
  for (const theme of THEME_NAMES) {
    for (const paper of ['a4', 'letter']) {
      const name = `${basename(f, '.json')}-${theme}-${paper}`;
      const html = join(outDir, name + '.html');
      writeFileSync(html, renderHTML(doc, { theme, paper, baseDir: join(root, 'examples') }));
      await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
      const pdf = await page.pdf({ path: join(outDir, name + '.pdf'), preferCSSPageSize: true, printBackground: true });
      const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
      if (pages !== 1) failures++;
      console.log(`${pages === 1 ? 'ok  ' : 'FAIL'} ${name}: ${pages} page${pages === 1 ? '' : 's'}`);
    }
  }
}
await browser.close();
console.log(failures ? `${failures} document(s) spill over one page` : 'every example fits on one page');
process.exit(failures ? 1 : 0);
