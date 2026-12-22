/**
 * Free text is anything a person can type: titles, descriptions, names, comments, tags.
 * It is the main prompt-injection vector, so in `strict` guard mode it never reaches the AI.
 * Wrap such values with `freeText()` in your contexts and in handler results; the browser
 * replaces them with a placeholder before anything is sent.
 */
export class FreeText {
  constructor(readonly value: string) {}
  toString(): string {
    return HIDDEN_TEXT;
  }
  toJSON(): string {
    // Safety net: if a FreeText is ever serialized without going through redact(), it stays hidden.
    return HIDDEN_TEXT;
  }
}

/** What the AI sees instead of a free-text value in `strict` mode. */
export const HIDDEN_TEXT = '[hidden free text]';

/**
 * - `strict` (default): free text is hidden from the AI (CaMeL-style). Finding items by their text
 *   needs a operation that filters in the browser.
 * - `no-guard`: free text is sent to the AI as plain text. More convenient, but any text a person
 *   wrote can try to steer the AI (prompt injection).
 */
export type GuardMode = 'strict' | 'no-guard';

/** Marks a value as free text. Arrays are marked element by element. */
export function freeText(value: string | null | undefined): FreeText | undefined;
export function freeText(value: Array<string | null | undefined>): FreeText[];
export function freeText(value: string | null | undefined | Array<string | null | undefined>): FreeText | FreeText[] | undefined {
  if (Array.isArray(value)) return value.filter((v): v is string => v != null && v !== '').map((v) => new FreeText(v));
  return value == null || value === '' ? undefined : new FreeText(String(value));
}

export function isFreeText(value: unknown): value is FreeText {
  return value instanceof FreeText;
}

/**
 * Returns a JSON-safe copy of `value` where every FreeText is replaced by HIDDEN_TEXT (`strict`)
 * or by its plain string (`no-guard`). Functions are dropped, Dates become ISO strings and cycles
 * are cut, so the result can always be sent.
 */
export function redact(value: unknown, mode: GuardMode = 'strict'): { value: unknown; hidden: number } {
  let hidden = 0;
  const seen = new WeakSet<object>();
  const walk = (v: unknown): unknown => {
    if (v instanceof FreeText) {
      if (mode === 'no-guard') return v.value;
      hidden++;
      return HIDDEN_TEXT;
    }
    if (v === null || typeof v !== 'object') return typeof v === 'function' || typeof v === 'symbol' ? undefined : v;
    if (v instanceof Date) return v.toISOString();
    if (seen.has(v)) return undefined;
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const entries: [string, unknown][] = [];
    for (const [k, inner] of Object.entries(v)) {
      const r = walk(inner);
      if (r !== undefined) entries.push([k, r]);
    }
    return Object.fromEntries(entries);
  };
  return { value: walk(value), hidden };
}
