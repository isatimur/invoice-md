// CSV export of line items (RFC 4180). Numbers are plain decimals, not locale text,
// so spreadsheets and accounting tools read them as numbers.

import { computeTotals } from './totals.mjs';
import { minorToString } from './money.mjs';

const HEADER = ['description', 'detail', 'quantity', 'unit', 'unit_price', 'discount', 'net', 'tax_rate', 'tax', 'gross', 'currency'];

/** Quote a text cell. Cells that start with = + - @ get a leading ' so spreadsheets never run them as formulas. */
export function csvText(value) {
  let s = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(doc) {
  const t = computeTotals(doc);
  const m = (v) => minorToString(v, t.digits);
  const rows = [HEADER.join(',')];
  for (const l of t.lines) {
    rows.push(
      [
        csvText(l.item.description),
        csvText(l.item.detail),
        l.quantity,
        csvText(l.item.unit),
        l.unitPrice,
        m(l.discount),
        m(l.net),
        l.rate,
        m(l.tax),
        m(l.gross),
        t.currency,
      ].join(','),
    );
  }
  return rows.join('\r\n') + '\r\n';
}
