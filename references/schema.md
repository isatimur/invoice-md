# invoice-md schema

The full JSON Schema is `schema/invoice.schema.json`. This page explains it in plain words.

## Money and numbers

Write every amount, quantity and rate as a **decimal string**: `"80.00"`, `"26.5"`, `"0.085"`, `"23"`.
Plain JSON numbers also work (`80`, `33.33`), but strings are safest.
Never use commas, currency signs or exponents: `"1,200"`, `"€80"` and `"1e3"` are errors.
Amounts of money (`amountPaid`, a fixed `discount`, every `totals` value) may not have more decimals than the currency: 2 for EUR, 0 for JPY, 3 for BHD and KWD.
Only `unitPrice`, `quantity` and `taxRate` may have more.

### Rounding

invoice-md does all maths in whole minor units (cents for EUR, USD, GBP; yen for JPY) with integer arithmetic. It never uses floating point.

1. **Line subtotal** = quantity × unit price, rounded to the minor unit.
2. **Discount**: `"10%"` = subtotal × 10 / 100, rounded. `"25.00"` = a fixed amount.
3. **Line net** = subtotal − discount.
4. **Line tax** = net × rate / 100, rounded. Tax is rounded **per line**, not per rate group.
5. Every rounding step is **half-up** (half away from zero): 0.005 → 0.01, −0.005 → −0.01.
6. **Total** = sum of line nets + sum of line taxes. Sums are exact.

Per-line rounding can differ by a cent from rounding each rate group once.
If your jurisdiction or accountant needs group rounding, check the result with them.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `type` | yes | `invoice`, `quote` or `credit-note` |
| `number` | yes | Document number, e.g. `INV-2026-0042` |
| `issueDate` | yes | `YYYY-MM-DD` |
| `currency` | yes | ISO 4217 code: `EUR`, `USD`, `GBP`, `JPY` … |
| `seller`, `buyer` | yes | Party blocks, see below |
| `items` | yes | 1 to 500 line items |
| `dueDate` | no | Invoices. Must not be before `issueDate` |
| `validUntil` | no | Quotes |
| `paymentTerms` | no | Free text shown as given, e.g. `Net 30` |
| `reference` | no | PO number or project name |
| `creditFor` | no | Credit notes: the invoice number being credited |
| `locale` | no | BCP 47 tag for number and date format. Default `en-US` |
| `status` | no | `draft`, `paid` or `overdue`. Prints a stamp |
| `taxNote` | no | Reverse-charge or exemption text, **in the user's own words** |
| `payment` | no | Payment block, see below |
| `notes` | no | Free text. Line breaks are kept |
| `amountPaid` | no | Prints "Paid" and "Balance due" |
| `totals` | no | Expected `subtotal`, `net`, `tax`, `total`. `validate` fails on a mismatch |
| `labels` | no | Override printed words, see below |
| `style.accent` | no | Accent colour as `#rrggbb` |

## Party (`seller`, `buyer`)

| Field | Meaning |
|---|---|
| `name` | Required |
| `contact` | Person, e.g. `Attn: Jo Park` |
| `address` | Array of lines, or one string with `\n` |
| `taxId` | Shown exactly as given. **Never invent one** |
| `taxIdLabel` | `VAT`, `EIN`, `ABN`, `GST`, `USt-IdNr.` … Default `Tax ID` |
| `email`, `phone`, `website` | Shown on one line |
| `logo` | Seller only. `https://` URL, `data:image/...;base64,` URI, or a relative image path. Relative files are embedded into the HTML |

## Item

| Field | Meaning |
|---|---|
| `description` | Required |
| `detail` | Smaller second line |
| `quantity` | Required. May be fractional (`"26.5"`) or negative |
| `unit` | `h`, `day`, `pc`, `words` … |
| `unitPrice` | Required. May have more decimals than the currency (`"0.085"`) |
| `taxRate` | Percent, e.g. `"23"` or `"5.5"`. Leave out for no tax. Set `"0"` to print 0% (reverse charge, exempt) |
| `discount` | `"10%"` or a fixed amount `"25.00"` |

## Payment

Every value prints exactly as given. invoice-md never checks or reformats bank details.

`bankName`, `accountName`, `iban`, `bic`, `accountNumber`, `sortCode`, `routingNumber`, `reference`, `link` (must start with `https://`), `instructions` (free text), and `other`: a list of `{ "label": "...", "value": "..." }` for anything else.

## Labels

Every printed word has a key. Override any of them with `labels`, for example a German invoice:

```json
"labels": { "invoice": "Rechnung", "billTo": "An", "totalDue": "Gesamtbetrag", "page": "Seite", "of": "von" }
```

Keys: `invoice`, `quote`, `credit-note`, `title` (overrides all three), `number`, `issueDate`, `dueDate`, `validUntil`, `paymentTerms`, `reference`, `creditFor`, `from`, `billTo`, `quoteFor`, `creditTo`, `description`, `quantity`, `unitPrice`, `discount`, `taxRate`, `amount`, `subtotal`, `discounts`, `net`, `tax`, `totalDue`, `quoteTotal`, `creditTotal`, `amountPaid`, `balanceDue`, `amountDue`, `taxSummary`, `rate`, `taxable`, `payment`, `bankName`, `accountName`, `iban`, `bic`, `accountNumber`, `sortCode`, `routingNumber`, `paymentReference`, `payOnline`, `notes`, `page`, `of`, `paid`, `overdue`, `draft`, `taxId`.

## What prints when

- A **Discount** column appears only when a line has a discount.
- A **Tax** column appears when any line sets `taxRate`.
- A **tax summary table** appears when there are two or more tax rates.
- Credit notes print amounts as positive numbers under the heading "Total credit".
