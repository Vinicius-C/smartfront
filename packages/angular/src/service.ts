import { DestroyRef, Injectable, InjectionToken, inject, makeEnvironmentProviders, signal, type Provider } from '@angular/core';
import { SmartClient, createChatController, type ChatController, type ContextScope, type OperationOptions, type OperationHandler, type ParameterSchema, type InferParams, type SmartClientOptions, type SmartModuleInput } from '@smartfront/core';

export type SmartfrontOptions = SmartClientOptions | { client: SmartClient; modules?: readonly SmartModuleInput[] };
export type SmartfrontOptionsInput = SmartfrontOptions | (() => SmartfrontOptions);
const optionsToken = new InjectionToken<SmartfrontOptionsInput>('SMARTFRONT_OPTIONS');
export function provideScopedSmartfront(options: SmartfrontOptionsInput): Provider[] {
  return [{ provide: optionsToken, useValue: options }, SmartfrontService];
}
export function provideSmartfront(options: SmartfrontOptionsInput) { return makeEnvironmentProviders(provideScopedSmartfront(options)); }
@Injectable()
export class SmartfrontService {
  readonly client: SmartClient;
  readonly chat: ChatController;
  private mutableState;
  readonly state;
  constructor() {
    const input = inject(optionsToken);
    const options = typeof input === 'function' ? input() : input;
    const owned = !('client' in options);
    this.client = 'client' in options ? options.client : new SmartClient(options);
    this.chat = createChatController(this.client);
    const offModules = 'client' in options ? this.client.registerModules(options.modules ?? []) : () => {};
    this.mutableState = signal(this.client.getState()); this.state = this.mutableState.asReadonly();
    const off = this.client.subscribe(() => this.mutableState.set(this.client.getState()));
    inject(DestroyRef).onDestroy(() => { off(); offModules(); if (owned) this.client.destroy(); });
  }
  operation<const S extends ParameterSchema>(name: string, handler: OperationHandler<InferParams<S>>, options: OperationOptions<InferParams<S>> & { params: S }, owner?: DestroyRef): void;
  operation<A>(name: string, handler: OperationHandler<A>, options: OperationOptions<A>, owner?: DestroyRef): void;
  operation<A>(name: string, handler: OperationHandler<A>, options: OperationOptions<A>, owner = inject(DestroyRef)): void {
    owner.onDestroy(this.client.registerOperation(name, handler, options));
  }
  context(name: string, getter: () => unknown, scope?: ContextScope, owner = inject(DestroyRef)): void {
    owner.onDestroy(this.client.registerContext(name, getter, scope));
  }
}
