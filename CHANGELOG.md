# Changelog

All notable changes to this project are written down here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-01

The first release.

### Added

- An agent skill (`SKILL.md`) that turns rough notes into an invoice, quote or credit note. It asks only for missing must-haves and never invents tax IDs, bank details or tax rates.
- A zero-dependency CLI for Node 20 or newer, `scripts/invoice-md.mjs`, with `validate`, `totals`, `render`, `preview`, `pdf`, `csv`, `next-number` and `themes`.
- Exact money maths on BigInt minor units. Rounding is half-up, per line, and written down in `references/schema.md`.
- Currency digits from ISO 4217: 2 for EUR and USD, 0 for JPY, 3 for BHD and KWD.
- Several tax rates per document, with a tax summary by rate.
- Percent and fixed discounts per line.
- `amountPaid` with a balance due, and `paid`, `overdue` and `draft` stamps.
- Five print themes: swiss, ledger, studio, terminal and soft. An optional accent colour.
- A4 and US Letter paper. Long item lists break across pages and repeat the table header.
- Locale-aware number and date formats, and label overrides for any language.
- A JSON Schema (`schema/invoice.schema.json`) and a plain-English guide to it.
- `validate` proves that the line items add up to a stated total.
- Seeded property tests over hundreds of random invoices in seven currencies.
- A Claude Code plugin and marketplace manifest, and install through `npx skills add`.
- Five worked examples with invented people and placeholder bank details.
- A project site at <https://isatimur.github.io/invoice-md/>.

[Unreleased]: https://github.com/isatimur/invoice-md/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/isatimur/invoice-md/releases/tag/v0.1.0
