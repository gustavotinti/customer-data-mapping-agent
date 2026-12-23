// node src/cli.ts data/acme-export.csv            -> mapping plan + dry run
// node src/cli.ts data/acme-export.csv --write    -> also writes out/<name>.json
// The plan is printed first on purpose: on a real engagement a person signs
// off on the mapping with the customer before anything is loaded.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename } from 'node:path';
import { parseCsv } from './csv.ts';
import { CUSTOMER_SCHEMA } from './schema.ts';
import { plan, apply, summary } from './pipeline.ts';

const file = process.argv[2];
if (!file) {
  console.error('usage: node src/cli.ts <export.csv> [--write]');
  process.exit(1);
}

const { headers, rows } = parseCsv(readFileSync(file, 'utf8'));
const p = plan(headers, rows, CUSTOMER_SCHEMA);
if (p.unmappedRequired.length) {
  console.log(summary(p, { imported: [], quarantined: [], duplicates: [] }, rows.length));
  console.error(`\nstop: required fields without a column: ${p.unmappedRequired.join(', ')}`);
  process.exit(2);
}
const result = apply(rows, p.mappings, CUSTOMER_SCHEMA);
console.log(summary(p, result, rows.length));

if (process.argv.includes('--write')) {
  mkdirSync('out', { recursive: true });
  const target = `out/${basename(file, '.csv')}.json`;
  writeFileSync(target, JSON.stringify({ mapping: p.mappings, ...result }, null, 2));
  console.log(`\nwrote ${target}`);
}
