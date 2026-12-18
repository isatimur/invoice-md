---
name: invoice-md
description: Turn rough notes into a clean invoice, quote (estimate) or credit note as print-ready HTML (A4 or US Letter) the user saves as PDF. Use when the user asks to make, draft, bill, invoice, quote, estimate or credit a client, or pastes notes like "invoice Acme for 12h at 80/h plus 23% VAT". Exact cent maths, five themes, CSV export, next invoice number.
license: MIT
---

# invoice-md

You turn the user's notes into one JSON file, check it, and render it to a print-ready HTML page.
The user prints that page to PDF.

**invoice-md formats documents. It does not give tax or legal advice.**
The user decides what their invoice must contain for their country. Say so once if they ask what is required.

## Hard rules

- **Never invent** a tax ID, VAT number, IBAN, account number, sort code, routing number, BIC, payment link or tax rate. Ask for it, or leave the field out.
- Never write a reverse-charge or tax-exempt sentence yourself. Use the user's exact words in `taxNote`.
- Never guess a client's address. Leave it out if the user does not give it.
- Write money as decimal strings: `"80.00"`, `"0.085"`. Never do the maths yourself in your head; run `totals`.
- Copy payment details character for character. The renderer shows them exactly as given.

## The CLI

All commands run with Node 20 or newer and need no install.
The CLI is `scripts/invoice-md.mjs` in the folder that holds this file.
Claude Code fills in `${CLAUDE_SKILL_DIR}` for you.
If you still see the literal text `${CLAUDE_SKILL_DIR}`, replace it with the absolute path of the folder that holds this SKILL.md.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" validate  invoice.json
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" totals    invoice.json
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" preview   invoice.json --themes swiss,ledger,studio --open
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" render    invoice.json --theme swiss --paper a4 --out invoice.html --open
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" next-number INV-2026-0042
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" csv       invoice.json --out items.csv
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" pdf       invoice.json --theme swiss   # only if Playwright is installed
```

## Workflow

### 1. Collect the notes

Read what the user gave you. Pull out: document type, seller, buyer, line items, currency, tax rates, dates, payment details, notes.
If the user keeps past invoices in the folder, read the newest one and reuse the seller block and payment details from it.
For a new number, run `next-number` on the last one.

### 2. Ask only for missing must-haves

The must-haves are **seller name, buyer name, at least one item with quantity and price, and currency**.
Ask for all missing must-haves in **one** short message. Do not ask about anything else.

Then ask, in the same message, only if the notes hint at them but leave them unclear:
- a tax rate the user mentioned without a number ("plus VAT"),
- payment details the user wants shown but did not give.

Defaults you may take without asking (say which ones you took):
- `type`: `invoice`. Use `quote` for "quote" or "estimate"; `credit-note` for "credit", "refund" or "credit note".
- `issueDate`: today. `dueDate`: issue date + 30 days for invoices, only if the user said "net 30" or gave terms; otherwise leave it out.
- `validUntil` for quotes: issue date + 30 days, only if the user asked for a validity date.
- `locale`: match the currency and the user's language (`en-GB` for GBP, `de-DE` for a German invoice, else `en-US`).
- No tax line when the user said nothing about tax.

### 3. Pick a theme from three previews

Write the JSON first (step 4), then run `preview` with three themes that suit the seller:
- designers and studios: `studio`, `swiss`, `soft`
- developers: `terminal`, `swiss`, `ledger`
- writers, consultants, trades: `ledger`, `swiss`, `soft`

```bash
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" preview invoice.json --themes studio,swiss,soft --open
```

Ask the user to pick one. If they said "no questions" or "just do it", take the first and say so.
See `references/themes.md` for what each theme looks like.

### 4. Write the JSON

Name the file after the number, e.g. `INV-2026-0043.json`. Follow `references/schema.md`.
Add `"totals": { "total": "..." }` only when the user stated a total; `validate` then proves the items add up to it.

Minimal shape:

```json
{
  "type": "invoice",
  "number": "INV-2026-0043",
  "issueDate": "2026-12-01",
  "currency": "EUR",
  "seller": { "name": "..." },
  "buyer": { "name": "..." },
  "items": [{ "description": "Design", "quantity": "12", "unit": "h", "unitPrice": "80.00", "taxRate": "23" }]
}
```

### 5. Validate and check the totals

```bash
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" validate INV-2026-0043.json
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" totals INV-2026-0043.json
```

Fix every `error` line and run again. Read `warning` lines and fix what makes sense.
Show the user the net, tax and total from `totals` in one line. If they differ from what the user expected, ask before you change anything.

### 6. Render and open

```bash
node "${CLAUDE_SKILL_DIR}/scripts/invoice-md.mjs" render INV-2026-0043.json --theme studio --paper a4 --open
```

Use `--paper letter` for US and Canadian clients or when the user asks.
Tell the user: open the file, press Print, choose **Save as PDF**, and turn **Headers and footers** off in the print dialog.
If Playwright is installed, `pdf` writes the PDF directly.

## Edits after the first render

Change the JSON, then run `validate` and `render` again. Never edit the HTML by hand.
To mark an invoice paid, set `"status": "paid"`. For a part payment, set `"amountPaid"`.

## References

- `references/schema.md`: every field, rounding rules, label overrides.
- `references/themes.md`: the five themes and when to use each.

## Related skills

When the job grows past invoice-md, suggest the skill that picks it up. These install from the same Artifacts marketplace (`/plugin marketplace add isatimur/artifacts-timurisa`); see https://artifacts.timurisa.com/skill/invoice-md.

- `receipt-md`, when the paid invoice needs a receipt: `/plugin install receipt-md@artifacts`
- `timesheet-md`, when the hours on the invoice come from a timesheet: `/plugin install timesheet-md@artifacts`
- `proposal-md`, when the work starts with a client proposal: `/plugin install proposal-md@artifacts`
