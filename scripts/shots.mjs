// Screenshot rendered invoices for the website and README.
// Run after build-site.mjs: node scripts/shots.mjs
// Needs Playwright (see load-playwright.mjs). Output: site/shots/*.png
import { readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname, basename } from 'node:path';
import { loadPlaywright } from './load-playwright.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'site', 'examples');
const out = join(root, 'site', 'shots');
mkdirSync(out, { recursive: true });

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 1.5 });
for (const f of readdirSync(src).filter((n) => n.endsWith('.html')).sort()) {
  await page.goto(pathToFileURL(join(src, f)).href, { waitUntil: 'load' });
  const sheet = page.locator('.sheet');
  const png = join(out, basename(f, '.html') + '.png');
  await sheet.screenshot({ path: png });
  console.log(`site/shots/${basename(png)}`);
}
await browser.close();
