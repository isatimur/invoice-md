// Full-page screenshots of the website at desktop and phone sizes.
// Run: node scripts/site-shots.mjs [outDir]   (default /tmp/invoice-md-polish)
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { loadPlaywright } from './load-playwright.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || '/tmp/invoice-md-polish';
mkdirSync(out, { recursive: true });
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
for (const [name, width, height] of [['site-1440', 1440, 900], ['site-768', 768, 1024], ['site-390', 390, 844]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(root, 'site', 'index.html')).href, { waitUntil: 'load' });
  // Load lazy images before the full-page capture.
  await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
  await page.screenshot({ path: join(out, `${name}-fold.png`) });
  console.log(`${name}.png  horizontal overflow: ${overflow}px`);
  await page.close();
}
await browser.close();
