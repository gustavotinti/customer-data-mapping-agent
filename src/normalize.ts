import type { Field } from './schema.ts';

export type Normalized = { ok: true; value: string | number | null } | { ok: false; error: string };

const ok = (value: string | number | null): Normalized => ({ ok: true, value });
const bad = (error: string): Normalized => ({ ok: false, error });

/** Parses "1.234,56", "1,234.56", "R$ 99,90", "$1,200" into integer cents. */
export function parseMoney(raw: string): number | null {
  let s = raw.replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56
  else s = s.replace(/,/g, ''); // 1,234.56
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY (day first, as Brazilian and most non-US exports) and MM/DD/YYYY when unambiguous. */
export function parseDate(raw: string, dayFirst = true): string | null {
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return valid(+iso[1], +iso[2], +iso[3]);
  const m = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (!m) return null;
  let [a, b, y] = [+m[1], +m[2], +m[3]];
  if (y < 100) y += 2000;
  if (a > 12) return valid(y, b, a); // must be day first
  if (b > 12) return valid(y, a, b); // must be month first
  return dayFirst ? valid(y, b, a) : valid(y, a, b);
}

function valid(y: number, mo: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** E.164. Numbers without a country code get the default one. */
export function parsePhone(raw: string, defaultCountry = '55'): string | null {
  const plus = raw.trim().startsWith('+');
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8) return null;
  if (plus) return `+${digits}`;
  if (digits.startsWith(defaultCountry) && digits.length >= 12) return `+${digits}`;
  return `+${defaultCountry}${digits.replace(/^0+/, '')}`;
}

export function normalize(field: Field, raw: string | undefined): Normalized {
  const v = (raw ?? '').trim();
  if (!v) return field.required ? bad(`${field.name} is required`) : ok(null);
  switch (field.type) {
    case 'string':
      return ok(v.replace(/\s+/g, ' '));
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? ok(v.toLowerCase()) : bad(`invalid email "${v}"`);
    case 'phone': {
      const p = parsePhone(v);
      return p ? ok(p) : bad(`invalid phone "${v}"`);
    }
    case 'date': {
      const d = parseDate(v);
      return d ? ok(d) : bad(`invalid date "${v}"`);
    }
    case 'money': {
      const c = parseMoney(v);
      return c === null || c < 0 ? bad(`invalid amount "${v}"`) : ok(c);
    }
    case 'enum': {
      const k = v.toLowerCase();
      return field.values?.includes(k) ? ok(k) : bad(`"${v}" is not one of ${field.values?.join(', ')}`);
    }
  }
}
