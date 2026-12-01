// Render the social preview and the PNG icons from the HTML sources in this folder.
// Run: node scripts/og/render.mjs   (needs Playwright, see scripts/load-playwright.mjs)
// Writes site/og.png (1280x640), site/favicon-32.png, site/apple-touch-icon.png (180x180)
// and .claude-plugin/icon.png (512x512).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { loadPlaywright } from '../load-playwright.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const { chromium } = loadPlaywright();
const browser = await chromium.launch();

async function shot(file, hash, width, height, out, transparent = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(here, file)).href + hash, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(root, out), omitBackground: transparent });
  await page.close();
  console.log(`${out} ${width}x${height}`);
}

await shot('og.html', '', 1280, 640, 'site/og.png');
await shot('icon.html', '#bare', 32, 32, 'site/favicon-32.png', true);
await shot('icon.html', '', 180, 180, 'site/apple-touch-icon.png');
await shot('icon.html', '', 512, 512, '.claude-plugin/icon.png');
await browser.close();
