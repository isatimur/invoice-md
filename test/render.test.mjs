import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderHTML, esc, cssString } from '../lib/render.mjs';
import { THEME_NAMES } from '../lib/themes.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const exDir = join(root, 'examples');
const load = (f) => JSON.parse(readFileSync(join(exDir, f), 'utf8'));
const examples = readdirSync(exDir).filter((f) => f.endsWith('.json'));

test('there are five themes', () => {
  assert.deepEqual(THEME_NAMES, ['swiss', 'ledger', 'studio', 'terminal', 'soft']);
});

for (const theme of THEME_NAMES) {
  for (const f of examples) {
    test(`renders ${f} in ${theme}`, () => {
      const doc = load(f);
      const html = renderHTML(doc, { theme, paper: 'a4', baseDir: exDir });
      assert.match(html, /^<!doctype html>/);
      assert.ok(html.includes(`class="t-${theme} `));
      assert.ok(html.includes(esc(doc.number)));
      assert.ok(html.includes('size: A4'));
      assert.ok(html.includes('<thead>'));
      assert.ok(!html.includes('undefined'));
      assert.ok(!html.includes('NaN'));
      assert.ok(!/<script/i.test(html));
    });
  }
}

test('letter paper sets the page size', () => {
  const html = renderHTML(load('studio-invoice-eur.json'), { paper: 'letter' });
  assert.ok(html.includes('size: letter'));
  assert.ok(html.includes('--paper-w: 8.5in'));
});

test('unknown theme or paper throws', () => {
  assert.throws(() => renderHTML(load('studio-invoice-eur.json'), { theme: 'neon' }), /unknown theme/);
  assert.throws(() => renderHTML(load('studio-invoice-eur.json'), { paper: 'a5' }), /unknown paper/);
});

test('relative logos are inlined as data URIs', () => {
  const html = renderHTML(load('studio-invoice-eur.json'), { baseDir: exDir });
  assert.match(html, /<img class="logo" src="data:image\/svg\+xml;base64,/);
});

test('money is formatted for the locale', () => {
  const de = renderHTML(load('photographer-two-rates-eur.json'), { theme: 'swiss' });
  assert.ok(de.includes('3.545,49'));
  assert.ok(de.includes('Rechnung'));
  const gb = renderHTML(load('copywriter-quote-gbp.json'), { theme: 'ledger' });
  assert.ok(gb.includes('£4,188.00'));
  const term = renderHTML(load('developer-invoice-usd.json'), { theme: 'terminal' });
  assert.ok(term.includes('USD'));
});

test('two tax rates show a tax summary table; one rate does not', () => {
  assert.ok(renderHTML(load('photographer-two-rates-eur.json')).includes('class="tax-summary"'));
  assert.ok(!renderHTML(load('studio-invoice-eur.json')).includes('class="tax-summary"'));
});

test('payment details appear exactly as given', () => {
  const html = renderHTML(load('studio-invoice-eur.json'));
  assert.ok(html.includes('XX00 0000 0000 0000 0000 0000 0'));
  assert.ok(html.includes('href="https://pay.example.com/inv-2026-0042"'));
});

test('stamps, quotes and credit notes', () => {
  assert.ok(renderHTML(load('studio-invoice-eur.json')).includes('stamp--paid'));
  assert.ok(renderHTML(load('developer-invoice-usd.json')).includes('stamp--overdue'));
  const q = renderHTML(load('copywriter-quote-gbp.json'));
  assert.ok(q.includes('Valid until') && q.includes('Quote total') && q.includes('Prepared for'));
  const cn = renderHTML(load('translator-credit-note-eur.json'));
  assert.ok(cn.includes('Credit note') && cn.includes('Total credit') && cn.includes('INV-2026-0031'));
  assert.ok(cn.includes('Reverse charge: the customer accounts'));
});

test('esc covers the five HTML specials', () => {
  assert.equal(esc(`<a href="x" onclick='y'>&</a>`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.equal(esc(undefined), '');
});

test('cssString cannot break out of the style block', () => {
  const s = cssString('a"} </style><script>alert(1)</script>\\');
  assert.ok(!s.slice(1, -1).includes('"'));
  assert.ok(!s.includes('<'));
  assert.ok(!s.includes('>'));
});

test('user text is escaped everywhere (XSS)', () => {
  const evil = `<img src=x onerror=alert(1)>"'&`;
  const doc = {
    type: 'invoice',
    number: `INV-1${evil}`,
    issueDate: '2026-01-01',
    currency: 'EUR',
    status: 'paid',
    paymentTerms: evil,
    reference: evil,
    seller: { name: `</style><script>alert(1)</script>${evil}`, address: [evil], taxId: evil, taxIdLabel: evil, email: evil, phone: evil, website: evil, contact: evil },
    buyer: { name: evil, address: `${evil}\n${evil}` },
    items: [{ description: evil, detail: evil, quantity: '1', unit: evil, unitPrice: '1.00', taxRate: '0' }],
    taxNote: evil,
    payment: { bankName: evil, iban: evil, bic: evil, reference: evil, instructions: evil, other: [{ label: evil, value: evil }], link: `https://x.example/"><script>alert(1)</script>` },
    notes: evil,
    labels: { invoice: evil, from: evil, page: '"}</style><script>alert(2)</script>' },
  };
  for (const theme of THEME_NAMES) {
    const html = renderHTML(doc, { theme });
    assert.ok(!/<script/i.test(html), `${theme}: raw <script>`);
    assert.ok(!/<img src=x/i.test(html), `${theme}: raw <img>`);
    assert.ok(!html.includes('</style><script'), `${theme}: style break-out`);
    assert.equal((html.match(/<\/style>/g) || []).length, 1, `${theme}: one style block`);
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;'));
  }
});
