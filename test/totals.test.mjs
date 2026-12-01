import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTotals, totalsToJSON } from '../lib/totals.mjs';
import { parseDecimal, roundDiv, minorToString, currencyDigits } from '../lib/money.mjs';

const doc = (items, extra = {}) => ({
  type: 'invoice',
  number: 'T-1',
  issueDate: '2026-01-01',
  currency: 'EUR',
  seller: { name: 'S' },
  buyer: { name: 'B' },
  items,
  ...extra,
});
const totals = (items, extra) => totalsToJSON(computeTotals(doc(items, extra)));

test('parseDecimal is exact for strings and numbers', () => {
  assert.deepEqual(parseDecimal('33.33'), { n: 3333n, s: 2 });
  assert.deepEqual(parseDecimal(33.33), { n: 3333n, s: 2 });
  assert.deepEqual(parseDecimal('-0.005'), { n: -5n, s: 3 });
  assert.deepEqual(parseDecimal(0.1), { n: 1n, s: 1 });
  assert.throws(() => parseDecimal('1e3'));
  assert.throws(() => parseDecimal('12,50'));
  assert.throws(() => parseDecimal(1e21));
  assert.throws(() => parseDecimal(NaN));
});

test('roundDiv rounds half-up, away from zero', () => {
  assert.equal(roundDiv(5n, 10n), 1n); // 0.5 -> 1
  assert.equal(roundDiv(15n, 10n), 2n); // 1.5 -> 2
  assert.equal(roundDiv(25n, 10n), 3n); // 2.5 -> 3, not banker's 2
  assert.equal(roundDiv(14n, 10n), 1n);
  assert.equal(roundDiv(-5n, 10n), -1n);
  assert.equal(roundDiv(-14n, 10n), -1n);
  assert.equal(roundDiv(0n, 10n), 0n);
});

test('minorToString pads and signs', () => {
  assert.equal(minorToString(5n, 2), '0.05');
  assert.equal(minorToString(-5n, 2), '-0.05');
  assert.equal(minorToString(123456n, 2), '1234.56');
  assert.equal(minorToString(1500n, 0), '1500');
  assert.equal(minorToString(1n, 3), '0.001');
});

test('currency digits come from ISO 4217', () => {
  assert.equal(currencyDigits('EUR'), 2);
  assert.equal(currencyDigits('JPY'), 0);
  assert.equal(currencyDigits('BHD'), 3);
  assert.throws(() => currencyDigits('eur'));
});

test('0.005 rounds up to 0.01', () => {
  const t = totals([{ description: 'x', quantity: '1', unitPrice: '0.005' }]);
  assert.equal(t.net, '0.01');
  assert.equal(t.total, '0.01');
});

test('0.004 rounds down to 0.00', () => {
  assert.equal(totals([{ description: 'x', quantity: '1', unitPrice: '0.004' }]).total, '0.00');
});

test('3 x 33.33 is exactly 99.99, not 99.99000000000001', () => {
  const t = totals([{ description: 'x', quantity: 3, unitPrice: 33.33 }]);
  assert.equal(t.net, '99.99');
  assert.equal(t.total, '99.99');
});

test('0.1 + 0.2 style sums stay exact', () => {
  const t = totals([
    { description: 'a', quantity: '1', unitPrice: '0.10' },
    { description: 'b', quantity: '1', unitPrice: '0.20' },
  ]);
  assert.equal(t.total, '0.30');
});

test('tax is rounded per line, half-up', () => {
  // 99.99 x 23% = 22.9977 -> 23.00
  const t = totals([{ description: 'x', quantity: '3', unitPrice: '33.33', taxRate: '23' }]);
  assert.equal(t.tax, '23.00');
  assert.equal(t.total, '122.99');
  // 0.50 x 1% = 0.005 -> 0.01
  assert.equal(totals([{ description: 'x', quantity: '1', unitPrice: '0.50', taxRate: '1' }]).tax, '0.01');
});

test('per-line rounding can differ from rounding the group, and that is documented', () => {
  // Three lines of 0.05 at 10%: each tax 0.005 -> 0.01, so 0.03 in total
  // (rounding the group 0.15 x 10% would give 0.02).
  const line = { description: 'x', quantity: '1', unitPrice: '0.05', taxRate: '10' };
  const t = totals([line, line, line]);
  assert.equal(t.tax, '0.03');
  assert.deepEqual(t.taxSummary, [{ rate: '10', net: '0.15', tax: '0.03' }]);
});

test('mixed tax rates produce a sorted tax summary', () => {
  const t = totals([
    { description: 'shoot', quantity: '2', unitPrice: '950.00', taxRate: '19' },
    { description: 'edit', quantity: '36', unitPrice: '12.50', taxRate: '19' },
    { description: 'rights', quantity: '1', unitPrice: '600.00', taxRate: '7' },
    { description: 'prints', quantity: '3', unitPrice: '33.33', taxRate: '7' },
    { description: 'travel', quantity: '1', unitPrice: '40.00' },
  ]);
  assert.deepEqual(t.taxSummary, [
    { rate: '19', net: '2350.00', tax: '446.50' },
    { rate: '7', net: '699.99', tax: '49.00' },
    { rate: '0', net: '40.00', tax: '0.00' },
  ]);
  assert.equal(t.net, '3089.99');
  assert.equal(t.tax, '495.50');
  assert.equal(t.total, '3585.49');
});

test('decimal tax rates like 5.5% work', () => {
  // 19.99 x 5.5% = 1.09945 -> 1.10
  assert.equal(totals([{ description: 'x', quantity: '1', unitPrice: '19.99', taxRate: '5.5' }]).tax, '1.10');
});

test('percent discounts round half-up before tax', () => {
  // 145.00 - 10% = 130.50; tax 23% = 30.015 -> 30.02
  const t = totals([{ description: 'x', quantity: '1', unitPrice: '145.00', taxRate: '23', discount: '10%' }]);
  assert.equal(t.subtotal, '145.00');
  assert.equal(t.discount, '14.50');
  assert.equal(t.net, '130.50');
  assert.equal(t.tax, '30.02');
  assert.equal(t.total, '160.52');
  // 33.33 x 15% = 4.9995 -> 5.00
  assert.equal(totals([{ description: 'x', quantity: '1', unitPrice: '33.33', discount: '15%' }]).discount, '5.00');
});

test('fixed discounts subtract exact amounts', () => {
  const t = totals([{ description: 'x', quantity: '1', unitPrice: '650.00', taxRate: '20', discount: '100.00' }]);
  assert.equal(t.net, '550.00');
  assert.equal(t.tax, '110.00');
});

test('bad discounts are rejected', () => {
  assert.throws(() => totals([{ description: 'x', quantity: '1', unitPrice: '10', discount: '11.00' }]), /larger than/);
  assert.throws(() => totals([{ description: 'x', quantity: '1', unitPrice: '10', discount: '101%' }]), /between/);
  assert.throws(() => totals([{ description: 'x', quantity: '1', unitPrice: '10', discount: '0.001' }]), /decimals/);
});

test('fractional quantities and sub-cent prices', () => {
  // 26.5 h x 140 = 3710.00; 2400 words x 0.085 = 204.00; 7 x 0.333 = 2.331 -> 2.33
  assert.equal(totals([{ description: 'x', quantity: '26.5', unitPrice: '140' }]).total, '3710.00');
  assert.equal(totals([{ description: 'x', quantity: '2400', unitPrice: '0.085' }]).total, '204.00');
  assert.equal(totals([{ description: 'x', quantity: '7', unitPrice: '0.333' }]).total, '2.33');
});

test('negative lines round away from zero', () => {
  const t = totals([
    { description: 'work', quantity: '1', unitPrice: '100.00' },
    { description: 'credit', quantity: '1', unitPrice: '-0.005' },
  ]);
  assert.equal(t.lines[1].net, '-0.01');
  assert.equal(t.total, '99.99');
});

test('zero-decimal currencies round to whole units', () => {
  const t = totalsToJSON(computeTotals({ ...doc([{ description: 'x', quantity: '3', unitPrice: '333.5', taxRate: '10' }]), currency: 'JPY' }));
  assert.equal(t.net, '1001'); // 1000.5 -> 1001
  assert.equal(t.tax, '100'); // 100.1 -> 100
  assert.equal(t.total, '1101');
});

test('amountPaid gives a balance due', () => {
  const t = totals([{ description: 'x', quantity: '1', unitPrice: '4318.99' }], { amountPaid: '1500.00' });
  assert.equal(t.amountPaid, '1500.00');
  assert.equal(t.balanceDue, '2818.99');
});

test('large amounts stay exact past 2^53 cents', () => {
  const t = totals([{ description: 'x', quantity: '3', unitPrice: '33333333333333.33' }]);
  assert.equal(t.total, '99999999999999.99');
});
