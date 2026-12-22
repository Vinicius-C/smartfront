import { redact, type GuardMode } from './freeText';
import { normalizeOperation, type OperationOptions } from './metadata';
import type { ContextScope, OperationHandler, OperationMeta } from './types';
import { freezeSnapshot } from './snapshot';
import { assertContextValue } from './contextValue';
import { bindModules } from './moduleBinding';
import type { SmartModuleInput } from './modules';

/** Every client owns a registry. No mutable application state is shared across requests. */
export class SmartRegistry {
  private operations = new Map<string, { meta: OperationMeta; handler: OperationHandler; preview?: OperationOptions['preview'] }>();
  private contexts = new Map<string, { getter: () => unknown; scope?: ContextScope }>();
  private listeners = new Set<() => void>();
  private available: OperationMeta[] = [];
  private modules = new Map<string, object>();

  hasModule(name: string): boolean { return this.modules.has(name); }
  getContextNames(): string[] { return [...this.contexts.keys()]; }
  claimModule(name: string): () => void {
    if (this.modules.has(name)) throw new Error(`Duplicate module "${name}".`);
    const token = {};
    this.modules.set(name, token);
    return () => { if (this.modules.get(name) === token) this.modules.delete(name); };
  }
  registerModules(modules: readonly SmartModuleInput[]): () => void { return bindModules(this, modules); }

  registerOperation<A>(name: string, handler: OperationHandler<A>, options: OperationOptions<A>): () => void {
    if (this.operations.has(name)) throw new Error(`Duplicate operation "${name}".`);
    const entry = { meta: freezeSnapshot(structuredClone(normalizeOperation(name, options as OperationOptions))), handler: handler as OperationHandler, preview: options.preview as OperationOptions['preview'] };
    this.operations.set(name, entry);
    this.emit();
    return () => {
      if (this.operations.get(name) !== entry) return;
      this.operations.delete(name);
      this.emit();
    };
  }

  registerContext(name: string, getter: () => unknown, scope?: ContextScope): () => void {
    if (this.contexts.has(name)) throw new Error(`Duplicate context "${name}".`);
    const entry = { getter, scope };
    this.contexts.set(name, entry);
    this.emit();
    return () => { if (this.contexts.get(name) === entry) { this.contexts.delete(name); this.emit(); } };
  }
  getAvailableOperations = (): OperationMeta[] => this.available;
  getContextScopes(): Record<string, ContextScope> {
    return Object.fromEntries([...this.contexts].filter(([, c]) => c.scope).map(([name, c]) => [name, c.scope!]));
  }
  getMeta(name: string): OperationMeta | undefined { return this.operations.get(name)?.meta; }
  getHandler(name: string): OperationHandler | undefined { return this.operations.get(name)?.handler; }
  describe(name: string, args: Record<string, unknown>): string | undefined {
    try { return this.operations.get(name)?.preview?.(args); } catch { return undefined; }
  }
  snapshotContext(mode: GuardMode = 'strict'): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    for (const [name, entry] of this.contexts) values[name] = entry.getter();
    assertContextValue(values);
    return redact(values, mode).value as Record<string, unknown>;
  }
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  clear(): void { this.operations.clear(); this.contexts.clear(); this.modules.clear(); this.emit(); this.listeners.clear(); }
  private emit(): void {
    this.available = freezeSnapshot([...this.operations.values()].map((entry) => entry.meta));
    for (const listener of this.listeners) listener();
  }
}
