// Totals for an invoice, quote or credit note.
//
// Rounding rules (also in references/schema.md):
// 1. Line subtotal = quantity x unit price, rounded to minor units (cents).
// 2. Line discount: "10%" = subtotal x 10 / 100, rounded; "25.00" = a fixed amount.
// 3. Line net = subtotal - discount.
// 4. Line tax = net x rate / 100, rounded. Tax is rounded per line, not per rate group.
// 5. Every rounding step is half-up (half away from zero): 0.005 -> 0.01, -0.005 -> -0.01.
// 6. Document total = sum of line nets + sum of line taxes. Sums are exact.
// All values are BigInt minor units. No floating point anywhere.

import {
  parseDecimal,
  roundDiv,
  pow10,
  decimalToMinor,
  minorToString,
  decimalToString,
  currencyDigits,
  MoneyError,
} from './money.mjs';

function parseDiscount(raw, subtotal, digits, where) {
  if (raw === undefined || raw === null || raw === '' || raw === 0) return { amount: 0n, label: null };
  if (typeof raw === 'string' && raw.trim().endsWith('%')) {
    const pct = parseDecimal(raw.trim().slice(0, -1), `${where}.discount`);
    if (pct.n < 0n || pct.n > 100n * pow10(pct.s)) throw new MoneyError(`${where}.discount must be between 0% and 100%`);
    const amount = roundDiv(subtotal * pct.n, 100n * pow10(pct.s));
    return { amount, label: decimalToString(pct) + '%' };
  }
  const fixed = parseDecimal(raw, `${where}.discount`);
  if (fixed.s > digits) throw new MoneyError(`${where}.discount has more decimals than the currency allows (${digits})`);
  if (fixed.n < 0n) throw new MoneyError(`${where}.discount must not be negative`);
  const amount = decimalToMinor(fixed, digits);
  const abs = subtotal < 0n ? -subtotal : subtotal;
  if (amount > abs) throw new MoneyError(`${where}.discount is larger than the line subtotal`);
  // A fixed discount reduces the size of the line, also for negative lines.
  return { amount: subtotal < 0n ? -amount : amount, label: minorToString(amount, digits) };
}

/** Compute every number on the document. Returns BigInt minor units plus helpers. */
export function computeTotals(doc) {
  const currency = doc.currency;
  const digits = currencyDigits(currency);
  const lines = (doc.items || []).map((item, i) => {
    const where = `items[${i}]`;
    const qty = parseDecimal(item.quantity, `${where}.quantity`);
    const price = parseDecimal(item.unitPrice, `${where}.unitPrice`);
    const rate = parseDecimal(item.taxRate ?? '0', `${where}.taxRate`);
    if (rate.n < 0n) throw new MoneyError(`${where}.taxRate must not be negative`);
    const subtotal = roundDiv(qty.n * price.n * pow10(digits), pow10(qty.s + price.s));
    const discount = parseDiscount(item.discount, subtotal, digits, where);
    const net = subtotal - discount.amount;
    const tax = roundDiv(net * rate.n, 100n * pow10(rate.s));
    return {
      index: i,
      item,
      quantity: decimalToString(qty),
      // At least the currency's decimals: "80" -> "80.00", "0.085" stays.
      unitPrice: price.s >= digits ? minorToString(price.n, price.s) : minorToString(price.n * pow10(digits - price.s), digits),
      rate: decimalToString(rate),
      subtotal,
      discount: discount.amount,
      discountLabel: discount.label,
      net,
      tax,
      gross: net + tax,
    };
  });

  const byRate = new Map();
  for (const l of lines) {
    const g = byRate.get(l.rate) || { rate: l.rate, net: 0n, tax: 0n };
    g.net += l.net;
    g.tax += l.tax;
    byRate.set(l.rate, g);
  }
  const taxSummary = [...byRate.values()].sort((a, b) => {
    const da = parseDecimal(a.rate), db = parseDecimal(b.rate);
    const s = Math.max(da.s, db.s);
    const x = da.n * pow10(s - da.s), y = db.n * pow10(s - db.s);
    return x < y ? 1 : x > y ? -1 : 0; // highest rate first
  });

  const sum = (key) => lines.reduce((acc, l) => acc + l[key], 0n);
  const subtotal = sum('subtotal');
  const discount = sum('discount');
  const net = sum('net');
  const tax = sum('tax');
  const total = net + tax;
  let amountPaid = null;
  if (doc.amountPaid !== undefined) {
    const paid = parseDecimal(doc.amountPaid, 'amountPaid');
    if (paid.s > digits) throw new MoneyError(`amountPaid has more decimals than ${currency} allows (${digits})`);
    amountPaid = decimalToMinor(paid, digits);
  }
  return {
    currency,
    digits,
    lines,
    taxSummary,
    subtotal,
    discount,
    net,
    tax,
    total,
    amountPaid,
    balanceDue: amountPaid === null ? null : total - amountPaid,
  };
}

/** Plain JSON view of computeTotals: decimal strings, safe to print. */
export function totalsToJSON(t) {
  const m = (v) => (v === null ? null : minorToString(v, t.digits));
  return {
    currency: t.currency,
    minorUnitDigits: t.digits,
    rounding: 'per line, half-up (away from zero), in minor units',
    lines: t.lines.map((l) => ({
      description: l.item.description,
      quantity: l.quantity,
      unit: l.item.unit ?? null,
      unitPrice: l.unitPrice,
      subtotal: m(l.subtotal),
      discount: m(l.discount),
      net: m(l.net),
      taxRate: l.rate,
      tax: m(l.tax),
      gross: m(l.gross),
    })),
    taxSummary: t.taxSummary.map((g) => ({ rate: g.rate, net: m(g.net), tax: m(g.tax) })),
    subtotal: m(t.subtotal),
    discount: m(t.discount),
    net: m(t.net),
    tax: m(t.tax),
    total: m(t.total),
    amountPaid: m(t.amountPaid),
    balanceDue: m(t.balanceDue),
  };
}
