# invoice-md

[![CI](https://github.com/isatimur/invoice-md/actions/workflows/ci.yml/badge.svg)](https://github.com/isatimur/invoice-md/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2c44c4.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/isatimur/invoice-md?color=2c44c4)](https://github.com/isatimur/invoice-md/releases)
[![Site](https://img.shields.io/badge/site-isatimur.github.io%2Finvoice--md-16181d.svg)](https://isatimur.github.io/invoice-md/)

<p align="center">
  <img src="site/shots/studio-invoice-eur.png" width="560" alt="An invoice from a design studio made with invoice-md in the Studio theme: three line items, 23% VAT and a total of 1,710.32 euros">
</p>

An agent skill that turns your rough notes into a clean invoice, quote or credit note you print to PDF.

## What it does

- Reads notes like *"invoice Harbour & Finch for 12h design at 80/h, plus 300 for the licence, 23% VAT"* and writes a typed JSON file.
- Does all money maths in whole cents. No floating point. Rounding is half-up, per line, and [written down](references/schema.md#rounding).
- Makes invoices, quotes and credit notes, with several tax rates, discounts, paid and overdue stamps, and any currency and locale.
- Prints on A4 or US Letter. Long item lists break across pages and repeat the table header.
- Exports line items to CSV and works out the next number: `INV-2026-0042` → `INV-2026-0043`.

## Install

**Claude Code**

```
/plugin marketplace add isatimur/invoice-md
/plugin install invoice-md@invoice-md
```

**Cursor, Codex or any agent that reads skills**

```bash
npx skills add isatimur/invoice-md
```

**Just the CLI.** Needs Node 20 or newer. No other dependencies.

```bash
git clone https://github.com/isatimur/invoice-md
node invoice-md/scripts/invoice-md.mjs --help
```

The CLI lives in `scripts/`, not `bin/`. claude.ai and Cowork refuse a plugin with a top-level `bin/` folder.

## Ask your agent

> Invoice Harbour & Finch for last week: 12 hours of design at 80 an hour, plus 300 for the font licence. 23% VAT, net 30.

The skill will:

1. Read your notes and reuse your details from your last invoice, if there is one.
2. Ask only for what is missing: seller, client, items or currency. It never makes up a tax ID, bank details or a tax rate.
3. Show the invoice in three themes and let you pick one.
4. Write the JSON and check it. `validate` proves the lines add up to the total.
5. Render the HTML and open it. Press Print, then **Save as PDF**.

## CLI

```bash
invoice-md validate    invoice.json        # structure, dates, totals
invoice-md totals      invoice.json        # computed totals as JSON
invoice-md render      invoice.json --theme swiss --paper a4 --out invoice.html --open
invoice-md preview     invoice.json --themes swiss,ledger,studio --open
invoice-md pdf         invoice.json        # only if Playwright is installed
invoice-md csv         invoice.json --out items.csv
invoice-md next-number INV-2026-0042
```

The schema is in [schema/invoice.schema.json](schema/invoice.schema.json). The plain-English version is in [references/schema.md](references/schema.md).

## Themes

| swiss | ledger | studio | terminal | soft |
|---|---|---|---|---|
| ![Swiss](site/shots/theme-swiss.png) | ![Ledger](site/shots/theme-ledger.png) | ![Studio](site/shots/theme-studio.png) | ![Terminal](site/shots/theme-terminal.png) | ![Soft](site/shots/theme-soft.png) |
| Grotesk on a strict grid | Serif, ruled lines | Heavy type, one loud colour | Monospace, ISO codes | Quiet, rounded totals |

Five worked examples, with invented people and placeholder bank details, are in [examples/](examples/).

## Not tax or legal advice

invoice-md formats documents. It does not give tax or legal advice.
You are responsible for what your invoice must contain where you work: tax rates, reverse-charge wording, tax IDs and numbering rules.
Check them with your accountant or tax office.

## Develop

```bash
npm test             # node --test, no install needed
npm run check        # plugin manifests, SKILL.md, site links
npm run site         # render site/examples
npm run shots        # screenshots, needs Playwright
npm run print-check  # every example fits on one page
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.
Report security problems privately, as [SECURITY.md](SECURITY.md) explains.
Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## More agent skills

[presentation-md](https://github.com/isatimur/presentation-md) for slide decks, [menu-md](https://github.com/isatimur/menu-md) for restaurant menus, [certificate-md](https://github.com/isatimur/certificate-md) for certificates.

## License

[MIT](LICENSE)
