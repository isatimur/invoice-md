# Themes

Five themes. Each prints on A4 or US Letter, repeats the table header on every page and never splits a line item across pages.
Screenshots live in `site/shots/theme-<name>.png`.

| Theme | Looks like | Good for |
|---|---|---|
| `swiss` | Helvetica-style grotesk on a 12-column grid. A thin red rule on top. The amount due is set large at top right. | Anyone. The safe default. |
| `ledger` | A bookkeeper's page. Old-style serif, small caps, ruled lines, a red rule before the money column, a double-underlined total. | Writers, consultants, trades, law and finance clients. |
| `studio` | Heavy geometric display type, numbered rows, the amount due in a block of one loud colour, a black total bar. | Designers, studios, photographers, creatives. |
| `terminal` | Monospace, `key: value` blocks, dashed rules, ISO currency codes (`EUR 1,710.32`). | Developers and technical contractors. |
| `soft` | Quiet and airy. A light serif title, warm tint, rounded totals panel. | Coaches, therapists, wellness, small shops. |

## Pick three for the preview

- Designer or studio: `studio,swiss,soft`
- Developer: `terminal,swiss,ledger`
- Writer, consultant or trade: `ledger,swiss,soft`
- Not sure: `swiss,ledger,studio`

## Accent colour

Every theme reads one accent colour. Set it with `"style": { "accent": "#0057b8" }`.
Use the user's brand colour only if they give it. Keep it dark enough to read on white.
