import type { Field } from './schema.ts';

// Proposes which source column feeds each target field, with a confidence
// and a reason. Two proposers: header/alias matching and sampling the values.
// An LLM proposer can be added behind `MappingProposer`; whatever proposes,
// low-confidence mappings go to a human before any row is imported.

export interface ColumnMapping {
  field: string;
  column: string | null;
  confidence: number; // 0..1
  reason: string;
}

export interface MappingProposer {
  propose(headers: string[], sample: Record<string, string>[], schema: Field[]): ColumnMapping[];
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const looksLike: Record<string, RegExp> = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  phone: /^\+?[\d\s().-]{8,}$/,
  date: /^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})$/,
  money: /^(R\$|\$|US\$)?\s?-?[\d.,]+$/,
};

export class HeuristicProposer implements MappingProposer {
  propose(headers: string[], sample: Record<string, string>[], schema: Field[]): ColumnMapping[] {
    const used = new Set<string>();
    return schema.map((field) => {
      let best: ColumnMapping = { field: field.name, column: null, confidence: 0, reason: 'no candidate column' };
      for (const h of headers) {
        if (used.has(h)) continue;
        const nh = norm(h);
        let score = 0;
        let reason = '';
        if (nh === norm(field.name) || field.aliases.some((a) => norm(a) === nh)) { score = 0.9; reason = `header "${h}" is a known alias`; }
        else if (field.aliases.some((a) => nh.includes(norm(a)) || norm(a).includes(nh))) { score = 0.6; reason = `header "${h}" partially matches an alias`; }
        // Values decide when the header is unhelpful ("col3", "info").
        const values = sample.map((r) => (r[h] ?? '').trim()).filter(Boolean);
        const re = looksLike[field.type];
        if (re && values.length) {
          const share = values.filter((v) => re.test(v)).length / values.length;
          if (share >= 0.8) { score = Math.max(score, 0.5) + 0.1; reason += `${reason ? '; ' : ''}${Math.round(share * 100)}% of values look like ${field.type}`; }
          else if (score > 0 && share < 0.3) { score -= 0.3; reason += '; values do not match the type'; }
        }
        if (field.type === 'enum' && values.length && field.values) {
          const share = values.filter((v) => field.values!.includes(v.toLowerCase())).length / values.length;
          if (share >= 0.8) { score = Math.max(score, 0.5) + 0.1; reason += `${reason ? '; ' : ''}values are ${field.values.join('/')}`; }
        }
        if (score > best.confidence) best = { field: field.name, column: h, confidence: Math.min(1, Number(score.toFixed(2))), reason };
      }
      if (best.column && best.confidence >= 0.5) used.add(best.column);
      else best = { ...best, column: best.confidence >= 0.5 ? best.column : null };
      return best;
    });
  }
}

export const NEEDS_REVIEW = 0.75;
