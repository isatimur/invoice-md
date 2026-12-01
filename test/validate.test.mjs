import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, isRealDate } from '../lib/validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const examples = readdirSync(join(root, 'examples')).filter((f) => f.endsWith('.json'));

test('there are five examples', () => {
  assert.equal(examples.length, 5);
});

for (const f of examples) {
  test(`example ${f} validates with no warnings`, () => {
    const r = validate(load(`examples/${f}`));
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.warnings, []);
    assert.ok(r.ok);
  });
}

test('the long fixture validates', () => {
  assert.ok(validate(load('test/fixtures/long-invoice.json')).ok);
});

test('examples cover the required cases', () => {
  const docs = examples.map((f) => load(`examples/${f}`));
  const currencies = new Set(docs.map((d) => d.currency));
  for (const c of ['EUR', 'USD', 'GBP']) assert.ok(currencies.has(c), `missing ${c}`);
  assert.ok(docs.some((d) => d.type === 'quote'));
  assert.ok(docs.some((d) => d.type === 'credit-note'));
  assert.ok(docs.some((d) => d.taxNote && /reverse charge/i.test(d.taxNote)));
  assert.ok(docs.some((d) => new Set(d.items.map((i) => i.taxRate)).size >= 2));
});

test('example bank details are obvious placeholders', () => {
  for (const f of examples) {
    const p = load(`examples/${f}`).payment || {};
    if (p.iban) assert.match(p.iban, /^XX00[ 0]+$/, f);
    if (p.bic) assert.match(p.bic, /^X+$/, f);
    for (const k of ['accountNumber', 'routingNumber', 'sortCode']) if (p[k]) assert.match(p[k], /^[0-]+$/, `${f} ${k}`);
    if (p.link) assert.match(p.link, /^https:\/\/pay\.example\.com\//, f);
  }
});

const base = () => load('examples/studio-invoice-eur.json');

test('missing must-haves are reported with paths', () => {
  const d = base();
  delete d.seller;
  delete d.currency;
  d.items = [];
  const r = validate(d);
  assert.equal(r.ok, false);
  assert.ok(r.errors.includes('$.seller: is required'));
  assert.ok(r.errors.includes('$.currency: is required'));
  assert.ok(r.errors.some((e) => e.startsWith('$.items: needs at least 1')));
});

test('unknown fields and wrong types fail', () => {
  const d = base();
  d.colour = 'red';
  d.items[0].quantity = true;
  const r = validate(d);
  assert.ok(r.errors.includes('$.colour: is not a known field'));
  assert.ok(r.errors.some((e) => e.startsWith('$.items[0].quantity: expected')));
});

test('dates must be real and in order', () => {
  assert.ok(isRealDate('2028-02-29'));
  assert.ok(!isRealDate('2026-02-30'));
  assert.ok(!isRealDate('30/11/2026'));
  const d = base();
  d.dueDate = '2026-11-01';
  assert.ok(validate(d).errors.includes('$.dueDate: is before issueDate'));
});

test('unknown currency and bad locale fail', () => {
  const d = base();
  d.currency = 'ABC';
  d.locale = 'not a locale';
  const r = validate(d);
  assert.ok(r.errors.some((e) => e.startsWith('$.currency:')));
  assert.ok(r.errors.some((e) => e.startsWith('$.locale:')));
});

test('the totals check catches a wrong total', () => {
  const d = base();
  d.totals = { total: '1710.33' };
  const r = validate(d);
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors, ['$.totals.total: expected 1710.33 but the items add up to 1710.32']);
});

test('money errors from the maths surface as validation errors', () => {
  const d = base();
  d.items[0].discount = '5000.00';
  const r = validate(d);
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /larger than the line subtotal/);
});

test('unsafe logo and payment link schemes are rejected', () => {
  const d = base();
  d.seller.logo = 'javascript:alert(1)';
  d.payment.link = 'http://pay.example.com';
  const r = validate(d);
  assert.ok(r.errors.some((e) => e.startsWith('$.seller.logo:')));
  assert.ok(r.errors.some((e) => e.startsWith('$.payment.link:')));
});

test('accent must be a hex colour', () => {
  const d = base();
  d.style = { accent: 'red;}</style><script>' };
  assert.ok(validate(d).errors.some((e) => e.startsWith('$.style.accent:')));
});

test('type-specific warnings', () => {
  const d = base();
  d.type = 'quote';
  const r = validate(d);
  assert.ok(r.ok);
  assert.ok(r.warnings.some((w) => w.startsWith('$.dueDate:')));
  assert.ok(r.warnings.some((w) => w.startsWith('$.status:')));
});
