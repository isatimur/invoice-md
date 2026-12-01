// Property tests: many random invoices from a fixed seed, no dependencies.
// Each property must hold for every generated document. A failure prints the
// seed and the case index so you can replay it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTotals, totalsToJSON } from '../lib/totals.mjs';
import { validate } from '../lib/validate.mjs';
import { parseDecimal, pow10, MoneyError } from '../lib/money.mjs';

const SEED = 20261201;
const CASES = 400;

// mulberry32: small, fast, deterministic.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CURRENCIES = [
  ['EUR', 2],
  ['USD', 2],
  ['GBP', 2],
  ['JPY', 0],
  ['KRW', 0],
  ['BHD', 3],
  ['KWD', 3],
];
const RATES = ['0', '5', '5.5', '7', '8.875', '10', '19', '20', '21', '23', '25'];

/** A random decimal string with up to `maxInt` integer digits and `scale` decimals. */
function decimal(r, maxInt, scale) {
  const int = Math.floor(r() * 10 ** maxInt);
  if (!scale) return String(int);
  const frac = String(Math.floor(r() * 10 ** scale)).padStart(scale, '0');
  return `${int}.${frac}`;
}

function randomDoc(r, [currency, digits], type = 'invoice') {
  const lines = 1 + Math.floor(r() * 12);
  const items = [];
  for (let i = 0; i < lines; i++) {
    const quantity = r() < 0.6 ? String(1 + Math.floor(r() * 40)) : decimal(r, 2, 1 + Math.floor(r() * 3));
    // Unit prices may carry more decimals than the currency: "0.085" per word.
    const unitPrice = decimal(r, 1 + Math.floor(r() * 5), Math.floor(r() * (digits + 3)));
    const item = { description: `line ${i}`, quantity, unitPrice, taxRate: RATES[Math.floor(r() * RATES.length)] };
    const d = r();
    if (d < 0.2) item.discount = `${Math.floor(r() * 101)}%`;
    else if (d < 0.3) item.discount = decimal(r, 0, digits); // at most 0.99, 0.999 or 0
    items.push(item);
  }
  return { type, number: 'P-1', issueDate: '2026-12-01', currency, seller: { name: 'S' }, buyer: { name: 'B' }, items };
}

/** Run `check` on CASES random documents in every currency. */
function forAll(check) {
  const r = rng(SEED);
  let ran = 0;
  for (let i = 0; i < CASES; i++) {
    const cur = CURRENCIES[i % CURRENCIES.length];
    const doc = randomDoc(r, cur);
    let t;
    try {
      t = computeTotals(doc);
    } catch (e) {
      // A fixed discount can exceed a tiny line. That rejection is tested elsewhere.
      if (e instanceof MoneyError && /larger than/.test(e.message)) continue;
      throw e;
    }
    try {
      check(doc, t, cur);
    } catch (e) {
      e.message = `seed ${SEED}, case ${i} (${cur[0]}): ${e.message}\n${JSON.stringify(doc)}`;
      throw e;
    }
    ran++;
  }
  // Guard against a generator that skips most cases and proves nothing.
  assert.ok(ran >= CASES * 0.9, `only ${ran} of ${CASES} cases ran`);
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0n);

test('property: line subtotals - discounts + taxes == grand total, in minor units', () => {
  forAll((doc, t) => {
    assert.equal(sum(t.lines.map((l) => l.subtotal)) - sum(t.lines.map((l) => l.discount)) + sum(t.lines.map((l) => l.tax)), t.total);
    assert.equal(sum(t.lines.map((l) => l.net)) + sum(t.lines.map((l) => l.tax)), t.total);
    assert.equal(t.net + t.tax, t.total);
    assert.equal(t.subtotal - t.discount, t.net);
    for (const l of t.lines) {
      assert.equal(l.subtotal - l.discount, l.net);
      assert.equal(l.net + l.tax, l.gross);
    }
  });
});

test('property: the tax summary adds up to the document net and tax', () => {
  forAll((doc, t) => {
    assert.equal(sum(t.taxSummary.map((g) => g.net)), t.net);
    assert.equal(sum(t.taxSummary.map((g) => g.tax)), t.tax);
    assert.equal(new Set(t.taxSummary.map((g) => g.rate)).size, t.taxSummary.length);
  });
});

test('property: each line subtotal is within half a minor unit of the exact product', () => {
  forAll((doc, t) => {
    for (const l of t.lines) {
      const q = parseDecimal(l.item.quantity);
      const p = parseDecimal(l.item.unitPrice);
      const scale = pow10(q.s + p.s);
      // exact = q*p*10^digits / scale; |subtotal*scale - exact*scale| <= scale/2
      const err = l.subtotal * scale - q.n * p.n * pow10(t.digits);
      const abs = err < 0n ? -err : err;
      assert.ok(abs * 2n <= scale, `line ${l.index} rounding error too large`);
    }
  });
});

test('property: printed totals carry exactly the currency decimals', () => {
  forAll((doc, t, [, digits]) => {
    const j = totalsToJSON(t);
    assert.equal(j.minorUnitDigits, digits);
    for (const v of [j.subtotal, j.discount, j.net, j.tax, j.total]) {
      const frac = v.includes('.') ? v.split('.')[1].length : 0;
      assert.equal(frac, digits, `${v} should have ${digits} decimals`);
    }
  });
});

test('property: validate accepts a document whose stated total matches', () => {
  forAll((doc, t) => {
    const j = totalsToJSON(t);
    const r = validate({ ...doc, totals: { subtotal: j.subtotal, net: j.net, tax: j.tax, total: j.total } });
    assert.deepEqual(r.errors, []);
  });
});

test('property: a credit note with the same items has the same totals as the invoice', () => {
  forAll((doc, t) => {
    const credit = computeTotals({ ...doc, type: 'credit-note', creditFor: 'P-0' });
    assert.equal(credit.total, t.total);
    assert.equal(credit.tax, t.tax);
  });
});

test('property: negating every unit price negates every amount exactly', () => {
  forAll((doc, t) => {
    const neg = (s) => (s.startsWith('-') ? s.slice(1) : '-' + s);
    const flipped = computeTotals({ ...doc, items: doc.items.map((it) => ({ ...it, unitPrice: neg(it.unitPrice) })) });
    for (const key of ['subtotal', 'discount', 'net', 'tax', 'total']) {
      // -0n === 0n, so zero amounts compare equal too.
      assert.equal(flipped[key], -t[key], key);
    }
    flipped.lines.forEach((l, i) => assert.equal(l.gross, -t.lines[i].gross));
  });
});

test('JPY rounds to whole yen; BHD and KWD round to three decimals', () => {
  const one = (currency, unitPrice, taxRate = '0') =>
    totalsToJSON(computeTotals({ type: 'invoice', number: 'X', issueDate: '2026-12-01', currency, seller: { name: 'S' }, buyer: { name: 'B' }, items: [{ description: 'x', quantity: '1', unitPrice, taxRate }] }));
  assert.equal(one('JPY', '1000.5').total, '1001');
  assert.equal(one('JPY', '1000', '8').total, '1080');
  assert.equal(one('BHD', '1.2345').total, '1.235'); // half-up at the third decimal
  assert.equal(one('KWD', '10.000', '5').tax, '0.500');
  assert.equal(one('KWD', '0.0005').total, '0.001');
});

const base = (patch) => ({
  type: 'invoice',
  number: 'X-1',
  issueDate: '2026-12-01',
  currency: 'EUR',
  seller: { name: 'S' },
  buyer: { name: 'B' },
  items: [{ description: 'x', quantity: '1', unitPrice: '10.00' }],
  ...patch,
});
const item = (patch) => base({ items: [{ description: 'x', quantity: '1', unitPrice: '10.00', ...patch }] });

test('NaN, Infinity and exponent strings are rejected with a clear error', () => {
  const bad = [NaN, Infinity, -Infinity, 'NaN', 'Infinity', '-Infinity', '1e3', '1E3', '2.5e-2', '0x10', '1,000', '', ' ', '+5', '.5', '5.', '1_000'];
  for (const field of ['quantity', 'unitPrice', 'taxRate']) {
    for (const v of bad) {
      const r = validate(item({ [field]: v }));
      assert.equal(r.ok, false, `${field}=${String(v)} should fail`);
      const msg = r.errors.join('\n');
      assert.match(msg, new RegExp(`items\\[0\\]\\.${field}`), `${field}=${String(v)}: error names the field`);
      assert.match(msg, /plain decimal|finite number|wrong format|expected|must not be empty/, `${field}=${String(v)}: error says why`);
    }
  }
});

test('money amounts with more decimals than the currency allows are rejected', () => {
  const cases = [
    [base({ currency: 'EUR', totals: { total: '10.001' } }), /totals\.total: has more decimals than EUR allows \(2\)/],
    [base({ currency: 'JPY', items: [{ description: 'x', quantity: '1', unitPrice: '1000' }], totals: { total: '1000.5' } }), /JPY allows \(0\)/],
    [base({ currency: 'BHD', totals: { total: '10.0001' } }), /BHD allows \(3\)/],
    [base({ currency: 'EUR', amountPaid: '1.005' }), /amountPaid has more decimals than EUR allows \(2\)/],
    [base({ currency: 'JPY', amountPaid: '1.5', items: [{ description: 'x', quantity: '1', unitPrice: '1000' }] }), /JPY allows \(0\)/],
    [item({ discount: '0.001' }), /discount has more decimals than the currency allows \(2\)/],
  ];
  for (const [doc, re] of cases) {
    const r = validate(doc);
    assert.equal(r.ok, false);
    assert.match(r.errors.join('\n'), re);
  }
  // Three decimals are fine in a three-decimal currency.
  assert.equal(validate(base({ currency: 'KWD', totals: { total: '10.000' } })).ok, true);
});
