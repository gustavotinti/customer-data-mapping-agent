import type { Field } from './schema.ts';
import { normalize } from './normalize.ts';
import { HeuristicProposer, NEEDS_REVIEW, type ColumnMapping, type MappingProposer } from './mapper.ts';

export interface Plan {
  mappings: ColumnMapping[];
  needsReview: ColumnMapping[];
  unmappedRequired: string[];
  unusedColumns: string[];
}

export interface ImportResult {
  imported: Record<string, string | number | null>[];
  quarantined: { row: number; errors: string[]; raw: Record<string, string> }[];
  duplicates: { row: number; external_id: string }[];
}

/** Step 1: propose a mapping. Nothing is imported until a person approves it. */
export function plan(headers: string[], rows: Record<string, string>[], schema: Field[], proposer: MappingProposer = new HeuristicProposer()): Plan {
  const mappings = proposer.propose(headers, rows.slice(0, 50), schema);
  const mapped = new Set(mappings.map((m) => m.column).filter(Boolean));
  return {
    mappings,
    needsReview: mappings.filter((m) => m.column && m.confidence < NEEDS_REVIEW),
    unmappedRequired: schema.filter((f) => f.required && !mappings.find((m) => m.field === f.name)?.column).map((f) => f.name),
    unusedColumns: headers.filter((h) => !mapped.has(h)),
  };
}

/** Step 2: apply an approved mapping. Bad rows are quarantined with reasons, never dropped silently. */
export function apply(rows: Record<string, string>[], mappings: ColumnMapping[], schema: Field[]): ImportResult {
  const byField = new Map(mappings.map((m) => [m.field, m.column]));
  const out: ImportResult = { imported: [], quarantined: [], duplicates: [] };
  const seen = new Set<string>();
  rows.forEach((raw, i) => {
    const record: Record<string, string | number | null> = {};
    const errors: string[] = [];
    for (const field of schema) {
      const column = byField.get(field.name);
      const r = normalize(field, column ? raw[column] : undefined);
      if (r.ok) record[field.name] = r.value;
      else errors.push(r.error);
    }
    const row = i + 2; // spreadsheet row number, header is row 1
    if (errors.length) return void out.quarantined.push({ row, errors, raw });
    const id = String(record.external_id);
    if (seen.has(id)) return void out.duplicates.push({ row, external_id: id });
    seen.add(id);
    out.imported.push(record);
  });
  return out;
}

export function summary(p: Plan, r: ImportResult, total: number): string {
  const lines = [
    'mapping',
    ...p.mappings.map((m) => `  ${m.field.padEnd(12)} <- ${(m.column ?? '(none)').padEnd(16)} ${m.confidence.toFixed(2)}  ${m.reason}`),
    '',
    `review needed     ${p.needsReview.map((m) => m.field).join(', ') || 'none'}`,
    `missing required  ${p.unmappedRequired.join(', ') || 'none'}`,
    `unused columns    ${p.unusedColumns.join(', ') || 'none'}`,
    '',
    `rows ${total}  imported ${r.imported.length}  quarantined ${r.quarantined.length}  duplicates ${r.duplicates.length}`,
    ...r.quarantined.map((q) => `  row ${q.row}: ${q.errors.join('; ')}`),
    ...r.duplicates.map((d) => `  row ${d.row}: duplicate external_id ${d.external_id}`),
  ];
  return lines.join('\n');
}
