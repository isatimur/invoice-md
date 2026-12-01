# invoice-md

An agent skill that turns your rough notes into a clean invoice, quote or credit note you print to PDF.

![A designer's invoice made with invoice-md, in the Studio theme](site/shots/studio-invoice-eur.png)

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
node invoice-md/bin/invoice-md.mjs --help
```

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
npm test                     # node --test, no install needed
node scripts/build-site.mjs  # render site/examples
node scripts/shots.mjs       # screenshots, needs Playwright
node scripts/print-check.mjs # every example fits on one page
```

Sister project: [presentation-md](https://github.com/isatimur/presentation-md) turns notes into slide decks.

## License

[MIT](LICENSE)
