import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextNumber } from '../lib/next-number.mjs';
import { toCSV, csvText } from '../lib/csv.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(root, 'scripts', 'invoice-md.mjs');
const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', cwd: root });

test('next-number increments and keeps padding', () => {
  assert.equal(nextNumber('INV-2026-0042'), 'INV-2026-0043');
  assert.equal(nextNumber('INV-2026-0099'), 'INV-2026-0100');
  assert.equal(nextNumber('INV-2026-0999'), 'INV-2026-1000');
  assert.equal(nextNumber('Q-9999'), 'Q-10000');
  assert.equal(nextNumber('7'), '8');
  assert.equal(nextNumber('0009'), '0010');
  assert.equal(nextNumber('TW-0117'), 'TW-0118');
  assert.equal(nextNumber('2026/12/001'), '2026/12/002');
});

test('next-number appends -2 when there is no trailing number', () => {
  assert.equal(nextNumber('ACME'), 'ACME-2');
  assert.equal(nextNumber('INV-2026-A'), 'INV-2026-A-2');
  assert.equal(nextNumber('INV-'), 'INV-2');
  assert.throws(() => nextNumber(''));
});

test('next-number handles very long digit runs exactly', () => {
  assert.equal(nextNumber('N-99999999999999999999'), 'N-100000000000000000000');
});

test('csvText quotes and defuses formulas', () => {
  assert.equal(csvText('plain'), 'plain');
  assert.equal(csvText('a, b'), '"a, b"');
  assert.equal(csvText('say "hi"'), '"say ""hi"""');
  assert.equal(csvText('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvText('@cmd'), "'@cmd");
  assert.equal(csvText(undefined), '');
});

test('csv export has one row per item and exact numbers', () => {
  const doc = JSON.parse(readFileSync(join(root, 'examples/studio-invoice-eur.json'), 'utf8'));
  const lines = toCSV(doc).trimEnd().split('\r\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0], 'description,detail,quantity,unit,unit_price,discount,net,tax_rate,tax,gross,currency');
  assert.ok(lines[3].endsWith(',1,,145.00,14.50,130.50,23,30.02,160.52,EUR'));
});

test('cli validate passes for examples and fails for a bad file', () => {
  const ok = run('validate', 'examples/copywriter-quote-gbp.json');
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /total 4188\.00 GBP/);
  const bad = run('validate', 'package.json');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /\$\.number: is required/);
  assert.match(bad.stderr, /is not valid/);
});

test('cli totals prints JSON', () => {
  const out = JSON.parse(execFileSync(process.execPath, [bin, 'totals', 'examples/developer-invoice-usd.json'], { cwd: root, encoding: 'utf8' }));
  assert.equal(out.total, '4318.99');
  assert.equal(out.balanceDue, '2818.99');
});

test('cli render, preview and csv write files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'invoice-md-'));
  const out = join(dir, 'x.html');
  const r = run('render', 'examples/studio-invoice-eur.json', '--theme', 'ledger', '--paper', 'letter', '--out', out);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(readFileSync(out, 'utf8').includes('size: letter'));
  const p = run('preview', 'examples/studio-invoice-eur.json', '--out-dir', join(dir, 'pv'));
  assert.equal(p.status, 0, p.stderr);
  for (const f of ['index.html', 'swiss.html', 'ledger.html', 'studio.html']) assert.ok(existsSync(join(dir, 'pv', f)), f);
  const c = run('csv', 'examples/studio-invoice-eur.json', '--out', join(dir, 'x.csv'));
  assert.equal(c.status, 0, c.stderr);
  assert.ok(readFileSync(join(dir, 'x.csv'), 'utf8').startsWith('description,'));
});

test('cli rejects unknown theme, paper and command', () => {
  assert.equal(run('render', 'examples/studio-invoice-eur.json', '--theme', 'neon').status, 1);
  assert.equal(run('render', 'examples/studio-invoice-eur.json', '--paper', 'a5').status, 1);
  assert.equal(run('frobnicate').status, 1);
});

test('cli next-number and help', () => {
  assert.equal(run('next-number', 'INV-2026-0042').stdout.trim(), 'INV-2026-0043');
  assert.match(run('--help').stdout, /does not give tax or legal advice/);
});
