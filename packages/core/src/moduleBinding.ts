import type { SmartRegistry } from './registry';
import type { SmartModule, SmartModuleInput } from './modules';
import type { ContextScope, OperationMeta } from './types';

/** Validate the entire batch before changing the registry; rollback on any installation error. */
export function bindModules(registry: SmartRegistry, inputs: readonly SmartModuleInput[]): () => void {
  const modules = inputs.map(resolveModule).filter((module) => module.enabled);
  validateNames(registry, modules);
  validateReferences(registry, modules);
  const cleanup: (() => void)[] = [];
  const dispose = () => { cleanup.splice(0).reverse().forEach((off) => off()); };
  try {
    for (const module of modules) installModule(registry, module, cleanup);
  } catch (error) { dispose(); throw error; }
  return dispose;
}
function resolveModule(input: SmartModuleInput): SmartModule {
  const module = typeof input === 'function' ? input() : input;
  if (!module || typeof module.name !== 'string' || typeof module.enabled !== 'boolean' || !Array.isArray(module.operations) || !module.contexts) {
    throw new Error('Expected defineSmartModule() output or a synchronous module factory.');
  }
  return module;
}
function validateNames(registry: SmartRegistry, modules: SmartModule[]): void {
  const names = new Set<string>();
  const operations = new Set(registry.getAvailableOperations().map((meta) => meta.name));
  const contexts = new Set(registry.getContextNames());
  for (const module of modules) {
    if (registry.hasModule(module.name)) throw new Error(`Duplicate module "${module.name}".`);
    unique(names, module.name, 'module');
    for (const { meta } of module.operations) unique(operations, meta.name, 'operation');
    for (const name of Object.keys(module.contexts)) unique(contexts, name, 'context');
  }
}
function unique(names: Set<string>, name: string, kind: string): void {
  if (names.has(name)) throw new Error(`Duplicate ${kind} "${name}".`);
  names.add(name);
}
function validateReferences(registry: SmartRegistry, modules: SmartModule[]): void {
  const contexts = new Set([...registry.getContextNames(), ...modules.flatMap((module) => Object.keys(module.contexts))]);
  const operations = [...registry.getAvailableOperations(), ...modules.flatMap((module) => module.operations.map(({ meta }) => meta))];
  const names = new Set(operations.map((meta) => meta.name));
  const groups = new Set(operations.flatMap((meta) => meta.groups ?? []));
  for (const module of modules) {
    for (const { meta } of module.operations) validateSources(meta, contexts);
    for (const context of Object.values(module.contexts)) validateScope(context, names, groups);
  }
}
function validateSources(meta: OperationMeta, contexts: Set<string>): void {
  for (const param of meta.params) {
    if (param.source && !contexts.has(param.source.split('.')[0])) throw new Error(`Unknown context in source "${param.source}".`);
  }
}
function validateScope(context: ContextScope, names: Set<string>, groups: Set<string>): void {
  for (const name of context.operations ?? []) if (!names.has(name)) throw new Error(`Unknown scoped operation "${name}".`);
  for (const group of context.groups ?? []) if (!groups.has(group)) throw new Error(`Unknown context group "${group}".`);
}
function installModule(registry: SmartRegistry, module: SmartModule, cleanup: (() => void)[]): void {
  cleanup.push(registry.claimModule(module.name));
  for (const [name, { get, ...scope }] of Object.entries(module.contexts)) cleanup.push(registry.registerContext(name, get, scope));
  for (const { meta, execute, preview } of module.operations) cleanup.push(registry.registerOperation(meta.name, execute, { meta, preview }));
}
