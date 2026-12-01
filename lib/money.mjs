// Exact decimal and money helpers. All maths runs on BigInt.
// A decimal is { n: BigInt, s: number } and means n / 10^s.
// Money is a BigInt count of minor units (cents for EUR, USD, GBP).

const DECIMAL_RE = /^-?\d+(\.\d+)?$/;

export class MoneyError extends Error {}

/** Parse a decimal string ("33.33") or a plain JSON number (33.33) exactly. */
export function parseDecimal(value, what = 'value') {
  let text;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new MoneyError(`${what} must be a finite number`);
    // String(33.33) is "33.33": the shortest text that round-trips. No float maths happens.
    text = String(value);
    if (/e/i.test(text)) throw new MoneyError(`${what} is too large or too small; write it as a string`);
  } else if (typeof value === 'string') {
    text = value.trim();
  } else {
    throw new MoneyError(`${what} must be a number or a decimal string`);
  }
  if (!DECIMAL_RE.test(text)) throw new MoneyError(`${what} "${text}" is not a plain decimal like 12 or 12.50`);
  const neg = text.startsWith('-');
  const body = neg ? text.slice(1) : text;
  const [int, frac = ''] = body.split('.');
  const n = BigInt(int + frac) * (neg ? -1n : 1n);
  return { n, s: frac.length };
}

export const pow10 = (k) => 10n ** BigInt(k);

/**
 * Integer division that rounds half-up (half away from zero).
 * 0.5 -> 1, 1.5 -> 2, -0.5 -> -1. den must be positive.
 */
export function roundDiv(num, den) {
  if (den <= 0n) throw new MoneyError('roundDiv needs a positive divisor');
  const neg = num < 0n;
  const a = neg ? -num : num;
  let q = a / den;
  if ((a % den) * 2n >= den) q += 1n;
  return neg ? -q : q;
}

/** Round a decimal to minor units of a currency with `digits` fraction digits. */
export function decimalToMinor(dec, digits) {
  return roundDiv(dec.n * pow10(digits), pow10(dec.s));
}

/** Minor units -> plain decimal string, e.g. 12345n, 2 -> "123.45". */
export function minorToString(minor, digits) {
  const neg = minor < 0n;
  const a = (neg ? -minor : minor).toString().padStart(digits + 1, '0');
  const int = digits ? a.slice(0, -digits) : a;
  const frac = digits ? '.' + a.slice(-digits) : '';
  return (neg ? '-' : '') + int + frac;
}

/** Decimal -> canonical string without trailing zeros: {n:1250n,s:3} -> "1.25". */
export function decimalToString(dec) {
  let { n, s } = dec;
  while (s > 0 && n % 10n === 0n) {
    n /= 10n;
    s -= 1;
  }
  return minorToString(n, s);
}

const digitCache = new Map();

/** Fraction digits for an ISO 4217 code: EUR 2, JPY 0, BHD 3. Throws on unknown codes. */
export function currencyDigits(currency) {
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
    throw new MoneyError(`currency "${currency}" must be a three-letter ISO 4217 code like EUR`);
  }
  if (!digitCache.has(currency)) {
    const opts = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions();
    digitCache.set(currency, opts.maximumFractionDigits);
  }
  return digitCache.get(currency);
}
