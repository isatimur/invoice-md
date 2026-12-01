# Contributing to invoice-md

Thanks for helping. Bug reports, fixes, new themes and clearer docs are all welcome.

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md).
For a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.

## Set up

You need Node 20 or newer. There is nothing to install.

```bash
git clone https://github.com/isatimur/invoice-md
cd invoice-md
npm test          # unit, CLI and property tests
npm run check     # plugin manifests, SKILL.md and site links
```

The screenshot and print scripts need [Playwright](https://playwright.dev).
It is never a dependency. Install it globally, or point `PLAYWRIGHT_PATH` at an install.

```bash
npm run print-check   # every example fits on one page, A4 and Letter
npm run site          # render site/examples from examples/*.json
npm run shots         # screenshots in site/shots
npm run og            # site/og.png and the PNG icons, from scripts/og/
```

## Layout

| Path | What it holds |
|---|---|
| `SKILL.md` | The instructions the agent reads |
| `scripts/invoice-md.mjs` | The CLI |
| `lib/` | Money maths, validation, rendering, CSV |
| `schema/`, `references/` | The JSON Schema and its plain-English guide |
| `themes/` | One CSS file per theme, plus `base.css` |
| `examples/` | Worked examples with invented people |
| `site/` | The GitHub Pages site |
| `test/` | `node --test` suites |

The CLI lives in `scripts/`, not `bin/`. claude.ai and Cowork refuse a plugin with a top-level `bin/` folder, and `npm run check` fails if one appears.

## Rules for changes

- **Money stays exact.** All maths runs on BigInt minor units. No `Number` arithmetic on amounts, no `toFixed`, no floats.
- **Change a rounding rule only with a test** that shows the old and the new result, and update `references/schema.md`.
- **No runtime dependencies.** The skill must run from a fresh copy with plain `node`.
- **Never invent payment or tax data** in examples. Use clearly fake names and placeholder bank details.
- **A new theme** needs a CSS file in `themes/`, an entry in `lib/themes.mjs`, a line in `references/themes.md`, and a passing `npm run print-check`.
- Keep prose short and plain. Use the active voice.

## Pull requests

1. Fork the repo and make a branch.
2. Make one focused change. Add or update tests.
3. Run `npm test` and `npm run check`.
4. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
5. Open the pull request and fill in the template.

CI runs the tests on Node 20, 22 and 24.
