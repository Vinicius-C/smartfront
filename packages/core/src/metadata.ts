import type { OperationHandler, OperationMeta, OperationParam, ParamType, ParameterInput } from './types';
import { parseOperationComment } from './parser';
import { parameterInputSchema } from './protocol';

export interface ParamSchema {
  type?: ParamType;
  description?: string;
  enum?: readonly (string | number)[];
  source?: string;
  required?: boolean;
  default?: unknown;
  input?: ParameterInput;
}
export type ParameterSchema = Record<string, ParamSchema>;
type ParamValue<P extends ParamSchema> = P['enum'] extends readonly (infer V)[] ? V
  : P['type'] extends 'number' | 'integer' ? number
  : P['type'] extends 'boolean' ? boolean
  : P['type'] extends 'string[]' ? string[]
  : P['type'] extends 'number[]' ? number[] : string;
export type InferParams<S extends ParameterSchema> = {
  [K in keyof S as S[K]['required'] extends false ? never : K]: ParamValue<S[K]>
} & { [K in keyof S as S[K]['required'] extends false ? K : never]?: ParamValue<S[K]> };

export interface OperationOptions<A = Record<string, unknown>> {
  description?: string;
  params?: ParameterSchema;
  examples?: string[];
  groups?: string[];
  confirm?: boolean;
  danger?: { word: string; wait: number };
  meta?: OperationMeta | string;
  preview?: (args: A) => string | undefined;
}

export function normalizeOperation(name: string, options: OperationOptions): OperationMeta {
  const parsed = typeof options.meta === 'string' ? parseOperationComment(options.meta) : options.meta;
  if (!options.description && !parsed) throw new Error(`Operation "${name}" needs a description or @operation metadata.`);
  const params = options.params ? Object.entries(options.params).map(([key, value]): OperationParam => ({
    name: key, type: value.type ?? (typeof value.enum?.[0] === 'number' ? 'number' : 'string'),
    description: value.description ?? '', required: value.required ?? true,
    ...(value.enum && { enum: [...value.enum] }), ...(value.source && { source: value.source }),
    ...(value.default !== undefined && { default: value.default }),
    ...(value.input !== undefined && { input: parameterInputSchema.parse(value.input) }),
  })) : parsed?.params ?? [];
  const danger = normalizeDanger(options.danger ?? parsed?.danger);
  return { ...staticFields(name, options, parsed), params, danger, confirm: confirmationRequired(danger, options, parsed) };
}
function confirmationRequired(danger: OperationOptions['danger'], options: OperationOptions, parsed: OperationMeta | null | undefined): boolean {
  return !!danger || (options.confirm ?? parsed?.confirm ?? false);
}
function staticFields(name: string, options: OperationOptions, parsed: OperationMeta | null | undefined) {
  return {
    name, description: options.description ?? parsed?.description ?? '',
    examples: options.examples ?? parsed?.examples ?? [], groups: options.groups ?? parsed?.groups,
  };
}
function normalizeDanger(danger: OperationOptions['danger']) {
  if (!danger) return undefined;
  if (!danger.word.trim() || !Number.isFinite(danger.wait) || danger.wait < 0) throw new Error('Invalid dangerous confirmation');
  return { ...danger };
}

export function defineOperation<const S extends ParameterSchema>(definition: {
  name: string; params: S; execute: OperationHandler<InferParams<S>>;
} & Omit<OperationOptions<InferParams<S>>, 'params'>) {
  return definition;
}
