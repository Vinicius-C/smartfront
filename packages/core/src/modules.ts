import type { SmartClientOptions } from './client';
import { normalizeOperation, type InferParams, type OperationOptions, type ParameterSchema } from './metadata';
import { contextScopeSchema, operationMetaSchema } from './protocol';
import { freezeSnapshot } from './snapshot';
import { validateArgs } from './validate';
import type { ContextScope, OperationHandler, OperationMeta } from './types';

export interface SmartModuleContext extends ContextScope {
  get: () => unknown;
}
export type SmartConfirmation = { type: 'confirm' } | { type: 'danger'; word: string; wait: number };
export type SmartModuleOperation<S extends ParameterSchema> = Omit<OperationOptions, 'params' | 'preview'> & {
  params?: S;
  confirmation?: SmartConfirmation;
  execute: OperationHandler<InferParams<S>>;
  preview?: (args: InferParams<S>) => string | undefined;
};
export interface SmartModule {
  readonly name: string;
  readonly description?: string;
  readonly enabled: boolean;
  readonly operations: readonly { meta: OperationMeta; execute: OperationHandler; preview?: OperationOptions['preview'] }[];
  readonly contexts: Readonly<Record<string, SmartModuleContext>>;
}
/** Factories are resolved per client, in the adapter's application/injection context. */
export type SmartModuleInput = SmartModule | (() => SmartModule);
export interface SmartfrontConfig extends SmartClientOptions {
  modules?: readonly SmartModuleInput[];
}

/** Defines metadata only. No getter, operation or factory is invoked here. */
export function defineSmartModule<const S extends Record<string, ParameterSchema>>(definition: {
  name: string;
  description?: string;
  enabled?: boolean;
  actions?: { [K in keyof S]: SmartModuleOperation<S[K]> };
  contexts?: Record<string, SmartModuleContext>;
}): SmartModule {
  if (!definition.name.trim()) throw new Error('Smart module needs a name.');
  const operations = Object.entries(definition.actions ?? {}).map(([name, operation]) => normalizeModuleOperation(name,
    operation as unknown as OperationOptions & { execute: OperationHandler; confirmation?: SmartConfirmation }));
  const contexts = Object.fromEntries(Object.entries(definition.contexts ?? {}).map(([name, context]) => {
    if (!name.trim() || typeof context.get !== 'function') throw new Error(`Invalid context "${name}".`);
    return [name, { ...contextScopeSchema.parse(context), get: context.get }];
  }));
  return freezeSnapshot({ name: definition.name, description: definition.description, enabled: definition.enabled ?? true, operations, contexts });
}

function normalizeModuleOperation(name: string, operation: OperationOptions & { execute: OperationHandler; confirmation?: SmartConfirmation }) {
  if (typeof operation.execute !== 'function') throw new Error(`Operation "${name}" needs execute.`);
  const confirmation = operation.confirmation;
  if (confirmation && !['confirm', 'danger'].includes(confirmation.type)) throw new Error('Invalid confirmation type.');
  const options = { ...operation,
    confirm: confirmation ? true : operation.confirm,
    danger: confirmation?.type === 'danger' ? { word: confirmation.word, wait: confirmation.wait } : operation.danger,
  };
  const meta = operationMetaSchema.parse(normalizeOperation(name, options));
  if (!meta.description.trim()) throw new Error(`Operation "${name}" needs a description.`);
  for (const param of meta.params) validateModuleParam(meta, param.name);
  return { meta, execute: operation.execute, preview: operation.preview };
}

function validateModuleParam(meta: OperationMeta, name: string): void {
  const param = meta.params.find((entry) => entry.name === name)!;
  if (param.enum && (!param.enum.length || !['string', 'number', 'integer'].includes(param.type))) {
    throw new Error(`Invalid enum for "${name}".`);
  }
  if (param.source && !/^[\w-]+(?:\.[\w-]+)+$/.test(param.source)) throw new Error(`Invalid source "${param.source}".`);
  if (param.default === undefined) return;
  const checked = validateArgs({ ...meta, params: [param] }, { [name]: param.default });
  if (checked.errors.length || checked.missing.length) throw new Error(`Invalid default for "${name}".`);
}

/** Keeps configuration declarative; adapters or new SmartClient(config) own initialization. */
export function defineSmartfront<const C extends SmartfrontConfig>(config: C): C {
  if (!config.endpoint.trim()) throw new Error('Smartfront needs an endpoint.');
  if (config.guard !== undefined && !['strict', 'no-guard'].includes(config.guard)) throw new Error('Invalid guard mode.');
  return config;
}
