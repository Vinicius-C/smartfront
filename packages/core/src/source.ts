import { HIDDEN_TEXT } from './index';

/**
 * Resolves a dot-separated `@source` path against live context. When it reaches an array,
 * the remaining path selects each item's value; other fields become its description.
 */
export function resolveSource(context: unknown, path: string, labelItem?: (item: unknown, value: unknown) => string): { value: unknown; label: string }[] | null {
  const segments = path.split('.').filter(Boolean);
  let cur: unknown = context;
  for (let i = 0; i <= segments.length; i++) {
    if (Array.isArray(cur)) {
      const field = segments.slice(i);
      if (!field.length) {
        return cur.filter((v) => v !== null && typeof v !== 'object' && v !== HIDDEN_TEXT).map((v) => ({ value: v, label: String(v) }));
      }
      return cur
        .map((item) => ({ value: getPath(item, field), label: labelItem ? labelItem(item, getPath(item, field)) : describeItem(item, field) }))
        .filter((o) => o.value !== undefined && o.value !== null && typeof o.value !== 'object' && o.value !== HIDDEN_TEXT);
    }
    if (i === segments.length || cur === null || typeof cur !== 'object') return null;
    if (['__proto__', 'prototype', 'constructor'].includes(segments[i])) return null;
    cur = (cur as Record<string, unknown>)[segments[i]];
  }
  return null;
}

function getPath(obj: unknown, path: string[]): unknown {
  return path.reduce<unknown>((acc, key) => (acc && typeof acc === 'object' && !['__proto__', 'prototype', 'constructor'].includes(key) ? (acc as Record<string, unknown>)[key] : undefined), obj);
}

function describeItem(item: unknown, field: string[]): string {
  if (!item || typeof item !== 'object') return String(item);
  const skip = field[0];
  // Hidden free text carries no information; leave it out of the label.
  const parts = Object.entries(item as Record<string, unknown>)
    .filter(([k, v]) => k !== skip && v !== HIDDEN_TEXT && !(Array.isArray(v) && v.every((x) => x === HIDDEN_TEXT)))
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
  return clip(`${String(getPath(item, field))} (${parts.join('; ')})`, 300);
}

function clip(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) + '…' : s;
}
