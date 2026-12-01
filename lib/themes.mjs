import { readFileSync } from 'node:fs';

export const THEMES = {
  swiss: {
    label: 'Swiss',
    blurb: 'Grotesk type on a strict grid. One red rule. The amount due set large.',
    currencyDisplay: 'symbol',
  },
  ledger: {
    label: 'Ledger',
    blurb: 'Classic serif, small caps and ruled lines. Totals double-underlined like a bookkeeper would.',
    currencyDisplay: 'symbol',
  },
  studio: {
    label: 'Studio',
    blurb: 'Heavy display type and one loud colour. For designers, studios and creatives.',
    currencyDisplay: 'symbol',
  },
  terminal: {
    label: 'Terminal',
    blurb: 'Monospace, key-value blocks and ISO currency codes. For developers.',
    currencyDisplay: 'code',
  },
  soft: {
    label: 'Soft',
    blurb: 'Quiet and airy. Light weights, a warm tint and a rounded totals panel.',
    currencyDisplay: 'symbol',
  },
};

export const THEME_NAMES = Object.keys(THEMES);

export function themeCSS(name) {
  if (!THEMES[name]) throw new Error(`unknown theme "${name}". Themes: ${THEME_NAMES.join(', ')}`);
  return readFileSync(new URL(`../themes/${name}.css`, import.meta.url), 'utf8');
}

export function baseCSS() {
  return readFileSync(new URL('../themes/base.css', import.meta.url), 'utf8');
}
