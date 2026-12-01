// Find a Playwright install for the screenshot scripts.
// Order: PLAYWRIGHT_PATH, a normal `playwright` resolve, then global installs
// next to the Node running this script. Playwright is never a dependency.
import { createRequire } from 'node:module';
import path from 'node:path';

export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const globalModules = path.join(path.dirname(path.dirname(process.execPath)), 'lib', 'node_modules');
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    'playwright',
    path.join(globalModules, 'playwright'),
    path.join(globalModules, '@playwright/cli/node_modules/playwright'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      /* try next */
    }
  }
  throw new Error(`playwright not found (tried: ${candidates.join(', ')}). Install it or set PLAYWRIGHT_PATH.`);
}
