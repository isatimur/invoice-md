// Render a document to one self-contained, print-ready HTML file.
// Every piece of user text goes through esc(). Nothing from the JSON reaches
// the page as raw HTML, CSS or script.

import { readFileSync, existsSync } from 'node:fs';
import { extname, resolve as resolvePath } from 'node:path';
import { computeTotals } from './totals.mjs';
import { minorToString } from './money.mjs';
import { THEMES, themeCSS, baseCSS } from './themes.mjs';

export const PAPERS = {
  a4: { css: 'A4', width: '210mm', height: '297mm' },
  letter: { css: 'letter', width: '8.5in', height: '11in' },
};

export const DEFAULT_LABELS = {
  invoice: 'Invoice',
  quote: 'Quote',
  'credit-note': 'Credit note',
  number: 'Number',
  issueDate: 'Issue date',
  dueDate: 'Due date',
  validUntil: 'Valid until',
  paymentTerms: 'Terms',
  reference: 'Reference',
  creditFor: 'Credits invoice',
  from: 'From',
  billTo: 'Bill to',
  quoteFor: 'Prepared for',
  creditTo: 'Credit to',
  description: 'Description',
  quantity: 'Qty',
  unitPrice: 'Unit price',
  discount: 'Discount',
  taxRate: 'Tax',
  amount: 'Amount',
  subtotal: 'Subtotal',
  discounts: 'Discounts',
  net: 'Net',
  tax: 'Tax',
  totalDue: 'Total due',
  quoteTotal: 'Quote total',
  creditTotal: 'Total credit',
  amountPaid: 'Paid',
  balanceDue: 'Balance due',
  amountDue: 'Amount due',
  taxSummary: 'Tax summary',
  rate: 'Rate',
  taxable: 'Taxable',
  payment: 'Payment details',
  bankName: 'Bank',
  accountName: 'Account name',
  iban: 'IBAN',
  bic: 'BIC / SWIFT',
  accountNumber: 'Account no.',
  sortCode: 'Sort code',
  routingNumber: 'Routing no.',
  paymentReference: 'Payment reference',
  payOnline: 'Pay online',
  notes: 'Notes',
  page: 'Page',
  of: 'of',
  paid: 'Paid',
  overdue: 'Overdue',
  draft: 'Draft',
  taxId: 'Tax ID',
};

/** Escape text for HTML element content and quoted attribute values. */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escaped text with line breaks kept. */
const escLines = (value) => esc(value).replace(/\r?\n/g, '<br>');

/** Escape text for a double-quoted CSS string (used in @page footers). */
export function cssString(value) {
  return '"' + String(value ?? '').replace(/[\\"<>\n\r]/g, (c) => '\\' + c.charCodeAt(0).toString(16) + ' ') + '"';
}

function makeFormatters(doc, theme) {
  const locale = doc.locale || 'en-US';
  const money = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: doc.currency,
    currencyDisplay: THEMES[theme].currencyDisplay,
  });
  const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return {
    locale,
    // Intl formats decimal strings exactly, so no float conversion happens here.
    money: (minor, digits) => money.format(minorToString(minor, digits)),
    // Unit prices may carry more decimals than the currency (0.005); show them all.
    unitPrice: (dec, digits) =>
      new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: doc.currency,
        currencyDisplay: THEMES[theme].currencyDisplay,
        minimumFractionDigits: digits,
        maximumFractionDigits: Math.max(digits, (dec.split('.')[1] || '').length),
      }).format(dec),
    number: (dec) => plain.format(dec),
    percent: (dec) => plain.format(dec) + '%',
    date: (iso) => dates.format(new Date(iso + 'T00:00:00Z')),
  };
}

function addressLines(address) {
  if (!address) return [];
  return Array.isArray(address) ? address : String(address).split(/\r?\n/);
}

function party(p, heading, L, cls) {
  const lines = addressLines(p.address).map((l) => `<span class="line">${esc(l)}</span>`).join('');
  const contact = [p.email, p.phone, p.website].filter(Boolean).map((c) => `<span class="line">${esc(c)}</span>`).join('');
  return `<div class="party party--${cls}">
  <h2 class="label">${esc(heading)}</h2>
  <p class="party-name">${esc(p.name)}</p>
  ${p.contact ? `<p class="party-contact">${esc(p.contact)}</p>` : ''}
  ${lines ? `<p class="party-address">${lines}</p>` : ''}
  ${p.taxId ? `<p class="party-tax"><span class="party-tax-label">${esc(p.taxIdLabel || L.taxId)}</span> <span class="party-tax-id">${esc(p.taxId)}</span></p>` : ''}
  ${contact ? `<p class="party-reach">${contact}</p>` : ''}
</div>`;
}

const row = (cls, dt, dd) => `<div class="${cls}"><dt>${dt}</dt><dd>${dd}</dd></div>`;

const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

/**
 * A relative logo path is read from disk (next to the JSON) and embedded as a
 * data URI, so the HTML stays one self-contained file. URLs and data URIs pass through.
 */
function inlineLogo(logo, baseDir) {
  if (!logo) return '';
  if (/^(https?:|data:image\/)/.test(logo) || !baseDir) return logo;
  const ext = (extname(logo).slice(1) || '').toLowerCase();
  const path = resolvePath(baseDir, logo);
  if (!IMAGE_TYPES[ext] || !existsSync(path)) return logo;
  return `data:${IMAGE_TYPES[ext]};base64,${readFileSync(path).toString('base64')}`;
}

/** Render a validated document. Throws on bad money input. */
export function renderHTML(doc, { theme = 'swiss', paper = 'a4', baseDir = null } = {}) {
  if (!THEMES[theme]) throw new Error(`unknown theme "${theme}". Themes: ${Object.keys(THEMES).join(', ')}`);
  if (!PAPERS[paper]) throw new Error(`unknown paper "${paper}". Use a4 or letter`);
  const L = { ...DEFAULT_LABELS, ...(doc.labels || {}) };
  const f = makeFormatters(doc, theme);
  const t = computeTotals(doc);
  const money = (v) => f.money(v, t.digits);
  const type = doc.type;
  const title = L.title || L[type];

  const anyDiscount = t.lines.some((l) => l.discount !== 0n);
  // Show tax when any line states a rate, even 0% (reverse charge, exempt).
  const anyTax = t.lines.some((l) => l.item.taxRate !== undefined);
  const multiRate = t.taxSummary.length > 1;

  // Masthead
  const logoSrc = inlineLogo(doc.seller.logo, baseDir);
  const logo = logoSrc ? `<img class="logo" src="${esc(logoSrc)}" alt="${esc(doc.seller.name)} logo">` : '';
  const stamp = doc.status ? `<div class="stamp stamp--${esc(doc.status)}" aria-label="${esc(L[doc.status])}">${esc(L[doc.status])}</div>` : '';
  const grandLabel = type === 'quote' ? L.quoteTotal : type === 'credit-note' ? L.creditTotal : L.amountDue;
  const grandValue = t.balanceDue !== null ? t.balanceDue : t.total;
  const whenDate = type === 'quote' ? doc.validUntil : type === 'invoice' ? doc.dueDate : null;
  const dueHero = `<div class="due-hero">
    <span class="due-hero-label">${esc(grandLabel)}</span>
    <span class="due-hero-amount">${esc(money(grandValue))}</span>
    ${whenDate ? `<span class="due-hero-date">${esc(type === 'quote' ? L.validUntil : L.dueDate)} ${esc(f.date(whenDate))}</span>` : ''}
  </div>`;

  // Meta
  const meta = [
    row('meta-row meta-row--number', esc(L.number), esc(doc.number)),
    row('meta-row', esc(L.issueDate), esc(f.date(doc.issueDate))),
    doc.dueDate ? row('meta-row meta-row--due', esc(L.dueDate), esc(f.date(doc.dueDate))) : '',
    doc.validUntil ? row('meta-row meta-row--due', esc(L.validUntil), esc(f.date(doc.validUntil))) : '',
    doc.paymentTerms ? row('meta-row', esc(L.paymentTerms), esc(doc.paymentTerms)) : '',
    doc.reference ? row('meta-row', esc(L.reference), esc(doc.reference)) : '',
    doc.creditFor ? row('meta-row', esc(L.creditFor), esc(doc.creditFor)) : '',
  ].join('');

  const buyerHeading = type === 'quote' ? L.quoteFor : type === 'credit-note' ? L.creditTo : L.billTo;

  // Items
  const head = `<tr>
      <th class="c-desc" scope="col">${esc(L.description)}</th>
      <th class="c-qty num" scope="col">${esc(L.quantity)}</th>
      <th class="c-price num" scope="col">${esc(L.unitPrice)}</th>
      ${anyDiscount ? `<th class="c-disc num" scope="col">${esc(L.discount)}</th>` : ''}
      ${anyTax ? `<th class="c-tax num" scope="col">${esc(L.taxRate)}</th>` : ''}
      <th class="c-amt num" scope="col">${esc(L.amount)}</th>
    </tr>`;
  const body = t.lines
    .map((l, i) => {
      const it = l.item;
      const disc = l.discountLabel
        ? l.discountLabel.endsWith('%')
          ? f.percent(l.discountLabel.slice(0, -1))
          : money(l.discount)
        : '';
      return `<tr class="item${i % 2 ? ' item--even' : ''}">
      <td class="c-desc"><span class="item-desc">${esc(it.description)}</span>${it.detail ? `<span class="item-detail">${escLines(it.detail)}</span>` : ''}</td>
      <td class="c-qty num">${esc(f.number(l.quantity))}${it.unit ? `<span class="unit">${esc(it.unit)}</span>` : ''}</td>
      <td class="c-price num">${esc(f.unitPrice(l.unitPrice, t.digits))}</td>
      ${anyDiscount ? `<td class="c-disc num">${esc(disc)}</td>` : ''}
      ${anyTax ? `<td class="c-tax num">${esc(f.percent(l.rate))}</td>` : ''}
      <td class="c-amt num">${esc(money(l.net))}</td>
    </tr>`;
    })
    .join('\n');

  // Totals
  const totalLabel = type === 'quote' ? L.quoteTotal : type === 'credit-note' ? L.creditTotal : L.totalDue;
  const totals = [
    anyDiscount ? row('totals-row', esc(L.subtotal), esc(money(t.subtotal))) : '',
    anyDiscount ? row('totals-row totals-row--discount', esc(L.discounts), esc(money(-t.discount))) : '',
    row('totals-row', esc(anyDiscount ? L.net : L.subtotal), esc(money(t.net))),
    anyTax && !multiRate ? row('totals-row', `${esc(L.tax)} ${esc(f.percent(t.taxSummary[0].rate))}`, esc(money(t.tax))) : '',
    anyTax && multiRate ? row('totals-row', esc(L.tax), esc(money(t.tax))) : '',
    row('totals-row totals-row--grand', esc(totalLabel), esc(money(t.total))),
    t.amountPaid !== null ? row('totals-row', esc(L.amountPaid), esc(money(-t.amountPaid))) : '',
    t.balanceDue !== null ? row('totals-row totals-row--balance', esc(L.balanceDue), esc(money(t.balanceDue))) : '',
  ].join('');

  const taxTable =
    anyTax && multiRate
      ? `<table class="tax-summary">
      <caption class="label">${esc(L.taxSummary)}</caption>
      <thead><tr><th scope="col">${esc(L.rate)}</th><th class="num" scope="col">${esc(L.taxable)}</th><th class="num" scope="col">${esc(L.tax)}</th></tr></thead>
      <tbody>${t.taxSummary
        .map((g) => `<tr><td>${esc(f.percent(g.rate))}</td><td class="num">${esc(money(g.net))}</td><td class="num">${esc(money(g.tax))}</td></tr>`)
        .join('')}</tbody>
    </table>`
      : '';

  // Payment block: every value exactly as given.
  const p = doc.payment;
  let payment = '';
  if (p) {
    const rows = [
      ['bankName', p.bankName],
      ['accountName', p.accountName],
      ['iban', p.iban],
      ['bic', p.bic],
      ['accountNumber', p.accountNumber],
      ['sortCode', p.sortCode],
      ['routingNumber', p.routingNumber],
      ['paymentReference', p.reference],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => row(`pay-row pay-row--${k}`, esc(L[k]), `<span class="pay-value">${esc(v)}</span>`));
    for (const o of p.other || []) rows.push(row('pay-row', esc(o.label), `<span class="pay-value">${esc(o.value)}</span>`));
    if (p.link) rows.push(row('pay-row pay-row--link', esc(L.payOnline), `<a class="pay-value" href="${esc(p.link)}">${esc(p.link)}</a>`));
    payment = `<section class="payment">
    <h2 class="label">${esc(L.payment)}</h2>
    ${p.instructions ? `<p class="pay-instructions">${escLines(p.instructions)}</p>` : ''}
    ${rows.length ? `<dl class="pay-list">${rows.join('')}</dl>` : ''}
  </section>`;
  }

  const notes = doc.notes ? `<section class="notes"><h2 class="label">${esc(L.notes)}</h2><p>${escLines(doc.notes)}</p></section>` : '';
  const taxNote = doc.taxNote ? `<p class="tax-note">${escLines(doc.taxNote)}</p>` : '';

  const pp = PAPERS[paper];
  const footLeft = `${doc.seller.name} · ${title} ${doc.number}`;
  const pageCSS = `@page { size: ${pp.css}; margin: 12mm 15mm 16mm 15mm;
  @bottom-left { content: ${cssString(footLeft)}; font: 7.5pt/1 var(--font-body, sans-serif); color: #777; }
  @bottom-right { content: ${cssString(L.page + ' ')} counter(page) ${cssString(' ' + L.of + ' ')} counter(pages); font: 7.5pt/1 var(--font-body, sans-serif); color: #777; }
}
:root { --paper-w: ${pp.width}; --paper-h: ${pp.height}; }`;
  const accent = doc.style && doc.style.accent && /^#[0-9a-fA-F]{6}$/.test(doc.style.accent) ? `:root { --accent: ${doc.style.accent}; }` : '';

  const lang = esc(f.locale.split('-')[0]);
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="invoice-md">
<title>${esc(title)} ${esc(doc.number)} · ${esc(doc.seller.name)}</title>
<style>
${baseCSS()}
${themeCSS(theme)}
${pageCSS}
${accent}
</style>
</head>
<body class="t-${theme} type-${esc(type)} paper-${paper}${doc.status ? ' status-' + esc(doc.status) : ''}">
<article class="sheet">
  <header class="masthead">
    <div class="brand">${logo}<span class="brand-name">${esc(doc.seller.name)}</span></div>
    <div class="titleblock">
      <h1 class="doc-title">${esc(title)}</h1>
      <p class="doc-number">${esc(doc.number)}</p>
    </div>
    ${dueHero}
    ${stamp}
  </header>
  <section class="meta"><dl class="meta-list">${meta}</dl></section>
  <section class="parties">
    ${party(doc.seller, L.from, L, 'seller')}
    ${party(doc.buyer, buyerHeading, L, 'buyer')}
  </section>
  <table class="items">
    <thead>${head}</thead>
    <tbody>
${body}
    </tbody>
  </table>
  <section class="summary">
    ${taxTable}
    <dl class="totals">${totals}</dl>
  </section>
  ${taxNote}
  <div class="closing">
  ${payment}
  ${notes}
  </div>
  <footer class="foot"><span>${esc(doc.seller.name)}${doc.seller.taxId ? ` · ${esc(doc.seller.taxIdLabel || L.taxId)} ${esc(doc.seller.taxId)}` : ''}</span><span>${esc(title)} ${esc(doc.number)}</span></footer>
</article>
</body>
</html>
`;
}
