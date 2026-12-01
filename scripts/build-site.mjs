// Render the examples that the website links to into site/examples/.
// Run: node scripts/build-site.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { renderHTML } from '../lib/render.mjs';
import { validate } from '../lib/validate.mjs';
import { THEME_NAMES } from '../lib/themes.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const examplesDir = join(root, 'examples');
const out = join(root, 'site', 'examples');
mkdirSync(out, { recursive: true });

// Each example in the theme that suits its seller best.
export const SITE_EXAMPLES = [
  { file: 'studio-invoice-eur', theme: 'studio' },
  { file: 'developer-invoice-usd', theme: 'terminal', paper: 'letter' },
  { file: 'copywriter-quote-gbp', theme: 'ledger' },
  { file: 'photographer-two-rates-eur', theme: 'swiss' },
  { file: 'translator-credit-note-eur', theme: 'soft' },
];
// The theme gallery shows one document in every theme.
export const GALLERY_SOURCE = 'studio-invoice-eur';

function render(file, theme, paper = 'a4') {
  const doc = JSON.parse(readFileSync(join(examplesDir, file + '.json'), 'utf8'));
  const r = validate(doc);
  if (!r.ok) throw new Error(`${file}: ${r.errors.join('; ')}`);
  return renderHTML(doc, { theme, paper, baseDir: examplesDir });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const ex of SITE_EXAMPLES) {
    writeFileSync(join(out, `${ex.file}.html`), render(ex.file, ex.theme, ex.paper));
    console.log(`site/examples/${ex.file}.html (${ex.theme})`);
  }
  for (const theme of THEME_NAMES) {
    writeFileSync(join(out, `theme-${theme}.html`), render(GALLERY_SOURCE, theme));
    console.log(`site/examples/theme-${theme}.html`);
  }
}
