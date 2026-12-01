// Validation in two passes:
// 1. Structure: a small interpreter for the JSON Schema subset that
//    schema/invoice.schema.json uses (type, enum, required, properties,
//    additionalProperties, pattern, min/max length and items, format: date, $ref).
// 2. Meaning: real dates, known currency and locale, date order, exact maths,
//    and the optional `totals` check.

import { readFileSync } from 'node:fs';
import { computeTotals } from './totals.mjs';
import { parseDecimal, decimalToMinor, minorToString, MoneyError } from './money.mjs';

const schema = JSON.parse(readFileSync(new URL('../schema/invoice.schema.json', import.meta.url), 'utf8'));
export { schema };

function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function typeMatches(v, t) {
  const actual = typeOf(v);
  if (t === 'number') return actual === 'number' || actual === 'integer';
  return actual === t;
}

function resolve(node) {
  if (node && node.$ref) {
    const path = node.$ref.replace(/^#\//, '').split('/');
    let target = schema;
    for (const p of path) target = target[p];
    const { $ref, ...rest } = node;
    return { ...target, ...rest };
  }
  return node;
}

export function isRealDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function checkNode(value, rawNode, path, errors) {
  const node = resolve(rawNode);
  if (node.enum && !node.enum.includes(value)) {
    errors.push(`${path}: must be one of ${node.enum.map((e) => JSON.stringify(e)).join(', ')}`);
    return;
  }
  if (node.type) {
    const types = Array.isArray(node.type) ? node.type : [node.type];
    if (!types.some((t) => typeMatches(value, t))) {
      errors.push(`${path}: expected ${types.join(' or ')}, got ${typeOf(value)}`);
      return;
    }
  }
  if (typeof value === 'string') {
    if (node.minLength !== undefined && value.length < node.minLength) errors.push(`${path}: must not be empty`);
    if (node.maxLength !== undefined && value.length > node.maxLength) errors.push(`${path}: longer than ${node.maxLength} characters`);
    if (node.pattern && !new RegExp(node.pattern).test(value)) errors.push(`${path}: "${value}" has the wrong format`);
    if (node.format === 'date' && !isRealDate(value)) errors.push(`${path}: "${value}" is not a real date in YYYY-MM-DD form`);
  }
  if (Array.isArray(value)) {
    if (node.minItems !== undefined && value.length < node.minItems) errors.push(`${path}: needs at least ${node.minItems} entr${node.minItems === 1 ? 'y' : 'ies'}`);
    if (node.maxItems !== undefined && value.length > node.maxItems) errors.push(`${path}: more than ${node.maxItems} entries`);
    if (node.items) value.forEach((v, i) => checkNode(v, node.items, `${path}[${i}]`, errors));
  }
  if (typeOf(value) === 'object') {
    for (const key of node.required || []) {
      if (value[key] === undefined) errors.push(`${path}.${key}: is required`);
    }
    for (const [key, v] of Object.entries(value)) {
      const sub = node.properties && node.properties[key];
      if (sub) checkNode(v, sub, `${path}.${key}`, errors);
      else if (node.additionalProperties === false) errors.push(`${path}.${key}: is not a known field`);
      else if (typeof node.additionalProperties === 'object') checkNode(v, node.additionalProperties, `${path}.${key}`, errors);
    }
  }
}

/**
 * Validate a parsed document.
 * Returns { ok, errors: string[], warnings: string[], totals | null }.
 */
export function validate(doc) {
  const errors = [];
  const warnings = [];
  checkNode(doc, schema, '$', errors);
  if (errors.length || typeOf(doc) !== 'object') return { ok: false, errors, warnings, totals: null };

  try {
    if (!Intl.supportedValuesOf('currency').includes(doc.currency)) errors.push(`$.currency: "${doc.currency}" is not a known ISO 4217 currency`);
  } catch {
    /* very old runtimes lack supportedValuesOf; the pattern check already ran */
  }
  if (doc.locale) {
    try {
      Intl.getCanonicalLocales(doc.locale);
    } catch {
      errors.push(`$.locale: "${doc.locale}" is not a valid BCP 47 language tag`);
    }
  }
  if (doc.dueDate && doc.dueDate < doc.issueDate) errors.push('$.dueDate: is before issueDate');
  if (doc.validUntil && doc.validUntil < doc.issueDate) errors.push('$.validUntil: is before issueDate');
  if (doc.type === 'quote' && doc.dueDate) warnings.push('$.dueDate: quotes usually use validUntil, not dueDate');
  if (doc.type !== 'quote' && doc.validUntil) warnings.push('$.validUntil: only quotes show a validity date');
  if (doc.type !== 'credit-note' && doc.creditFor) warnings.push('$.creditFor: only credit notes show this field');
  if (doc.type === 'credit-note' && !doc.creditFor) warnings.push('$.creditFor: credit notes usually name the invoice they credit');
  if (doc.type === 'quote' && doc.status && doc.status !== 'draft') warnings.push(`$.status: "${doc.status}" is unusual on a quote`);
  if (doc.buyer.logo) warnings.push('$.buyer.logo: only the seller logo is printed');

  let totals = null;
  if (!errors.length) {
    try {
      totals = computeTotals(doc);
    } catch (e) {
      if (e instanceof MoneyError) errors.push(`$.${e.message}`);
      else throw e;
    }
  }

  if (totals && doc.totals) {
    for (const key of ['subtotal', 'net', 'tax', 'total']) {
      if (doc.totals[key] === undefined) continue;
      let expected;
      try {
        const stated = parseDecimal(doc.totals[key], `totals.${key}`);
        if (stated.s > totals.digits) {
          throw new MoneyError(`has more decimals than ${doc.currency} allows (${totals.digits})`);
        }
        expected = decimalToMinor(stated, totals.digits);
      } catch (e) {
        errors.push(`$.totals.${key}: ${e.message}`);
        continue;
      }
      if (expected !== totals[key]) {
        errors.push(
          `$.totals.${key}: expected ${minorToString(expected, totals.digits)} but the items add up to ${minorToString(totals[key], totals.digits)}`,
        );
      }
    }
  }
  if (totals && totals.total < 0n && doc.type !== 'credit-note') warnings.push('$.items: the total is negative; did you mean a credit note?');
  return { ok: errors.length === 0, errors, warnings, totals };
}
