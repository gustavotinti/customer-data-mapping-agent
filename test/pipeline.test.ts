import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../src/csv.ts';
import { parseMoney, parseDate, parsePhone } from '../src/normalize.ts';
import { CUSTOMER_SCHEMA } from '../src/schema.ts';
import { plan, apply } from '../src/pipeline.ts';

test('csv: semicolon delimiter, quoted commas, escaped quotes, BOM', () => {
  const { headers, rows } = parseCsv('\uFEFFa;b\n"x, y";"say ""hi"""\n');
  assert.deepEqual(headers, ['a', 'b']);
  assert.deepEqual(rows, [{ a: 'x, y', b: 'say "hi"' }]);
});

test('money: Brazilian and US formats to integer cents', () => {
  assert.equal(parseMoney('R$ 1.299,90'), 129990);
  assert.equal(parseMoney('$1,200.50'), 120050);
  assert.equal(parseMoney('89,9'), 8990);
  assert.equal(parseMoney('abc'), null);
});

test('dates: day first by default, impossible dates rejected', () => {
  assert.equal(parseDate('03/02/2024'), '2024-02-03');
  assert.equal(parseDate('12/25/2024'), '2024-12-25'); // only valid month first
  assert.equal(parseDate('2024-05-17'), '2024-05-17');
  assert.equal(parseDate('31/02/2024'), null);
});

test('phones: E.164 with default country', () => {
  assert.equal(parsePhone('(41) 99870-1111'), '+5541998701111');
  assert.equal(parsePhone('+1 (415) 555-0100'), '+14155550100');
  assert.equal(parsePhone('123'), null);
});

test('sample export: every bad row is quarantined with a reason, duplicates are reported', () => {
  const { headers, rows } = parseCsv(readFileSync(new URL('../data/acme-export.csv', import.meta.url), 'utf8'));
  const p = plan(headers, rows, CUSTOMER_SCHEMA);
  assert.deepEqual(p.unmappedRequired, []);
  assert.deepEqual(p.unusedColumns, ['Obs']);
  const r = apply(rows, p.mappings, CUSTOMER_SCHEMA);
  assert.equal(r.imported.length, 2);
  assert.deepEqual(r.quarantined.map((q) => q.row), [4, 5, 6, 8]);
  assert.deepEqual(r.duplicates, [{ row: 7, external_id: 'C-002' }]);
  assert.deepEqual(r.imported[0], { external_id: 'C-001', full_name: 'Ana Souza', email: 'ana@acme.com.br', phone: '+5541998701111', signup_date: '2024-02-03', mrr: 129990, plan: 'pro' });
});

test('useless headers: mapping falls back to the values and asks for review', () => {
  const csv = 'col1,col2,col3\nX1,joe@a.com,2024-01-02\nX2,ann@b.com,2024-03-04\n';
  const { headers, rows } = parseCsv(csv);
  const p = plan(headers, rows, CUSTOMER_SCHEMA);
  const email = p.mappings.find((m) => m.field === 'email')!;
  assert.equal(email.column, 'col2');
  assert.ok(email.confidence < 0.75);
  assert.ok(p.needsReview.some((m) => m.field === 'email'));
  assert.ok(p.unmappedRequired.includes('external_id')); // nothing says col1 is an id: a person must decide
});
