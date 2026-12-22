import type { OperationMeta, OperationParam } from './index';
import { resolveSource } from './source';

export interface ValidateOptions {
  /** Live context: when given, `@source` values must exist in their list. */
  context?: Record<string, unknown>;
  /**
   * The user's own messages: when given, `free-text` values must be copied from them (strict guard).
   * This stops the AI from inventing text or carrying it over from anywhere else.
   */
  userText?: string;
}

export interface ValidationResult {
  /** Coerced args with defaults applied; unknown keys removed. */
  args: Record<string, unknown>;
  /** Required params with no usable value. */
  missing: string[];
  /** Human-readable problems with provided values. */
  errors: string[];
}

export function validateArgs(meta: OperationMeta, raw: unknown, opts: ValidateOptions = {}): ValidationResult {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result: ValidationResult = { args: {}, missing: [], errors: [] };

  for (const param of meta.params) {
    const value = isEmpty(input[param.name]) && param.default !== undefined ? param.default : input[param.name];
    if (isEmpty(value)) {
      if (param.required) result.missing.push(param.name);
      continue;
    }
    const coerced = coerce(param, value);
    if (coerced.error) {
      result.errors.push(coerced.error);
      continue;
    }
    const problem = checkProvenance(param, coerced.value, opts);
    if (problem) result.errors.push(problem);
    else result.args[param.name] = coerced.value;
  }
  return result;
}

/** Where a value may come from: the `@source` list, or the user's own words for free text. */
function checkProvenance(param: OperationParam, value: unknown, opts: ValidateOptions): string | undefined {
  if (param.type === 'free-text') {
    if (opts.userText !== undefined && (!normalize(String(value)) || !normalize(opts.userText).includes(normalize(String(value))))) {
      return `"${param.name}" is free text and must be the user's own words, copied from their message (got ${JSON.stringify(value)})`;
    }
    return undefined;
  }
  if (param.source && opts.context) {
    const items = resolveSource(opts.context, param.source);
    const values = Array.isArray(value) ? value : [value];
    if (!items || !values.every((entry) => items.some((item) => String(item.value) === String(entry)))) {
      return `"${param.name}" must be one of the existing ${param.source} values (got ${JSON.stringify(value)})`;
    }
  }
  return undefined;
}

/** Case, accents, punctuation and spacing don't matter when comparing free text. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Keeps only declared params that coerce cleanly — used for partial args of a pending action. */
export function sanitizePartialArgs(meta: OperationMeta, raw: unknown): Record<string, unknown> {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  for (const param of meta.params) {
    if (isEmpty(input[param.name])) continue;
    const coerced = coerce(param, input[param.name]);
    if (!coerced.error) out[param.name] = coerced.value;
  }
  return out;
}

function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

function coerce(param: OperationParam, value: unknown): { value?: unknown; error?: string } {
  const fail = (why: string) => ({ error: `"${param.name}" ${why}` });

  switch (param.type) {
    case 'number':
    case 'integer': {
      const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
      if (!Number.isFinite(n)) return fail(`must be a number (got ${JSON.stringify(value)})`);
      if (param.type === 'integer' && !Number.isInteger(n)) return fail('must be an integer');
      return checkEnum(param, n);
    }
    case 'boolean':
      return coerceBoolean(param, value);
    case 'string[]':
    case 'number[]':
      return coerceList(param, value);
    default: {
      const s = typeof value === 'object' ? JSON.stringify(value) : String(value).trim();
      return checkEnum(param, s);
    }
  }
}

function coerceBoolean(param: OperationParam, value: unknown) {
  if (typeof value === 'boolean') return { value };
  const s = String(value).toLowerCase().trim();
  if (['true', 'yes', 'y', '1', 'sim', 'on'].includes(s)) return { value: true };
  if (['false', 'no', 'n', '0', 'nao', 'não', 'off'].includes(s)) return { value: false };
  return { error: `"${param.name}" must be true or false` };
}

function coerceList(param: OperationParam, value: unknown) {
  const list = Array.isArray(value) ? value : String(value).split(',');
  const items = list.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => !isEmpty(v));
  if (param.type === 'string[]') return { value: items.map(String) };
  const nums = items.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return { error: `"${param.name}" must be a list of numbers` };
  return { value: nums };
}

function checkEnum(param: OperationParam, value: string | number): { value?: unknown; error?: string } {
  if (!param.enum) return { value };
  const hit = param.enum.find((opt) => String(opt).toLowerCase() === String(value).toLowerCase());
  if (hit === undefined) {
    return { error: `"${param.name}" must be one of ${param.enum.map((e) => JSON.stringify(e)).join(', ')} (got ${JSON.stringify(value)})` };
  }
  return { value: hit };
}
