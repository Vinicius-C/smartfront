import { redact, type FreeText, type GuardMode } from './freeText';
import { SmartRegistry } from './registry';
import type { OperationOptions, ParameterSchema, InferParams } from './metadata';
import { chatResponseSchema, PROTOCOL_VERSION } from './protocol';
import { validateArgs } from './validate';
import { freezeSnapshot } from './snapshot';
import { parameterFields, parseParameterValues, type ParameterForm } from './parameterForm';
import type { SmartModuleInput } from './modules';
import { estimateContext, type ContextEstimate, type ChatActivity, type ChatUsage } from './usage';
import { CONVERSATION_CONTEXT, createOperationContext, mergeConversationData, prepareAnswer, prepareConversationData, validateDataName, type AppendAnswerOptions } from './conversation';
import type { ActionCall, ActionResult, ChatRequest, ChatResponse, ContextScope, PendingAction, WireMessage, OperationMeta, OperationHandler } from './types';

export type ActionStatus = 'awaiting_confirm' | 'running' | 'done' | 'error' | 'cancelled' | 'skipped';
export type ChatItem =
  | { id: string; kind: 'user'; text: string }
  | { id: string; kind: 'assistant'; text: string; debug?: Record<string, unknown>[]; origin?: 'application'; data?: unknown }
  | { id: string; kind: 'action'; call: ActionCall; status: ActionStatus; error?: string; result?: unknown;
      debug?: Record<string, unknown>[]; preview?: string; danger?: { word: string; wait: number }; confirmAfter?: number }
  | { id: string; kind: 'error'; text: string };
export interface ChatState {
  readonly items: ChatItem[]; readonly busy: boolean; readonly guard: GuardMode; readonly parameterForm: ParameterForm | null;
  readonly activity: ChatActivity; readonly contextEstimate: ContextEstimate | null; readonly contextError: string | null;
  readonly usage: readonly ChatUsage[];
  readonly conversationData: Readonly<Record<string, unknown>>;
}
export interface SmartClientOptions {
  endpoint: string;
  modules?: readonly SmartModuleInput[];
  registry?: SmartRegistry;
  headers?: Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);
  /** Identifies a cloud project. User authentication still belongs in headers. */
  publishableKey?: string;
  credentials?: RequestCredentials;
  transport?: (request: ChatRequest, signal: AbortSignal) => Promise<ChatResponse>;
  maxSteps?: number;
  historyLimit?: number;
  /** Show a large-context notice above this heuristic token estimate. Default 8000. */
  contextWarningTokens?: number;
  persist?: 'local' | 'session' | false;
  persistKey?: string;
  guard?: GuardMode;
  /** Automatically collect unresolved parameters in forms. Set false to keep collecting in chat. Default true. */
  autoParameterForms?: boolean;
}
interface SavedChat { v: 1; guard: GuardMode; items: ChatItem[]; wire: WireMessage[]; pending: PendingAction | null; conversationData?: Readonly<Record<string, unknown>> }
interface Confirmation { resolve: (ok: boolean) => void; deadline: number; word?: string }
let seq = 0;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`;
const clock = () => performance.now();

/** Owns registrations, immutable snapshots, confirmations and the request lifecycle. */
export class SmartClient {
  readonly registry: SmartRegistry;
  private state: ChatState;
  private serverState: ChatState;
  private wire: WireMessage[] = [];
  private pending: PendingAction | null = null;
  private listeners = new Set<() => void>();
  private confirmations = new Map<string, Confirmation>();
  private active: AbortController | null = null;
  private destroyed = false;
  private executed = new Set<string>();
  private moduleCleanups = new Set<() => void>();
  private formRegistration?: { meta: OperationMeta; handler: OperationHandler };
  private previewTimer?: ReturnType<typeof setTimeout>;

  constructor(private options: SmartClientOptions) {
    this.registry = options.registry ?? new SmartRegistry();
    this.state = freezeSnapshot({ items: [], busy: false, guard: options.guard ?? 'strict', parameterForm: null,
      activity: null, contextEstimate: null, contextError: null, usage: [], conversationData: {} });
    this.serverState = this.state;
    this.registerModules(options.modules ?? []);
    this.restore();
  }
  getState = (): ChatState => this.state;
  getServerSnapshot = (): ChatState => this.serverState;
  subscribe = (fn: () => void): (() => void) => {
    if (this.destroyed) return () => {};
    this.listeners.add(fn); return () => { this.listeners.delete(fn); };
  };
  /** Adds an application-authored answer without sending a request or executing an action. */
  appendAnswer(content: string | FreeText, options: AppendAnswerOptions = {}): string {
    this.assertAlive();
    const answer = prepareAnswer(content, options, this.state.guard); const id = uid('app');
    if (options.includeInHistory !== false) this.wire.push({ role: 'assistant', content: answer.text, origin: 'application', data: answer.data });
    this.push({ id, kind: 'assistant', origin: 'application', ...answer }); this.scheduleContextPreview(); return id;
  }
  /** Conversation-scoped data, independent of registered live contexts and user provenance. */
  provideData(name: string, value: unknown): void {
    this.assertAlive(); validateDataName(name);
    if (value === undefined) throw new Error('Conversation data needs a value; use removeData() to remove it.');
    if (this.registry.getContextNames().includes(CONVERSATION_CONTEXT)) throw new Error(`Context "${CONVERSATION_CONTEXT}" is reserved while conversation data is provided.`);
    const conversationData = prepareConversationData({ ...this.state.conversationData, [name]: value }, this.state.guard);
    this.setState({ conversationData }); this.scheduleContextPreview();
  }
  removeData(name: string): boolean {
    this.assertAlive(); validateDataName(name);
    if (!Object.hasOwn(this.state.conversationData, name)) return false;
    const conversationData = { ...this.state.conversationData }; delete conversationData[name];
    this.setState({ conversationData }); this.scheduleContextPreview(); return true;
  }
  /** Refresh on composer edits/focus; previewing does not call a model or modify history. */
  previewContext(draft = ''): void {
    clearTimeout(this.previewTimer);
    if (this.destroyed || this.state.busy) return;
    try {
      const request = this.requestBody();
      if (draft.trim()) request.messages = [...this.wire, { role: 'user' as const, content: draft.trim() }].slice(-this.historyLimit);
      this.setState({ contextEstimate: estimateContext(request, this.options.contextWarningTokens), contextError: null });
    } catch (error) {
      this.setState({ contextEstimate: null, contextError: error instanceof Error ? error.message : String(error) });
    }
  }
  scheduleContextPreview(draft = ''): void {
    clearTimeout(this.previewTimer);
    if (!this.destroyed) this.previewTimer = setTimeout(() => this.previewContext(draft), 200);
  }
  /** Observe registrations; live store changes are read again on focus, edits and send. */
  observeContextPreview(): () => void {
    this.scheduleContextPreview();
    const off = this.registry.subscribe(() => this.scheduleContextPreview());
    return () => { off(); clearTimeout(this.previewTimer); };
  }
  registerOperation<const S extends ParameterSchema>(name: string, handler: OperationHandler<InferParams<S>>, options: OperationOptions<InferParams<S>> & { params: S }): () => void;
  registerOperation<A>(name: string, handler: OperationHandler<A>, options: OperationOptions<A>): () => void;
  registerOperation<A>(name: string, handler: OperationHandler<A>, options: OperationOptions<A>): () => void {
    this.assertAlive(); return this.registry.registerOperation(name, handler, options);
  }
  registerContext(name: string, getter: () => unknown, scope?: ContextScope): () => void {
    this.assertAlive(); return this.registry.registerContext(name, getter, scope);
  }
  registerModules(modules: readonly SmartModuleInput[]): () => void {
    this.assertAlive();
    const dispose = this.registry.registerModules(modules);
    const off = () => { dispose(); this.moduleCleanups.delete(off); };
    this.moduleCleanups.add(off);
    return off;
  }
  cancelParameters(id: string): boolean {
    if (this.state.parameterForm?.id !== id) return false;
    this.clearParameterForm(); return true;
  }
  /** Values submitted by the user become provenance; the operation uses the normal executor. */
  async submitParameters(id: string, values: Record<string, unknown>): Promise<boolean> {
    this.assertAlive();
    const form = this.state.parameterForm;
    if (!form || form.id !== id || this.state.busy) return false;
    const registration = this.currentFormRegistration(form);
    if (!registration) {
      this.setState({ parameterForm: { ...form, errors: ['Operation registration changed. Start the operation again.'] } }); return false;
    }
    const checked = this.validateForm(form, registration.meta, values);
    if (checked.errors.length) { this.setState({ parameterForm: { ...form, errors: checked.errors } }); return false; }
    const content = `Parameters for ${form.operation}: ${checked.userText}`;
    const turn = new AbortController(); this.active = turn; this.setState({ busy: true, activity: 'executing' });
    const call = { id: uid('call'), operation: form.operation, args: checked.args };
    try {
      turn.signal.throwIfAborted(); this.clearParameterForm(); turn.signal.throwIfAborted();
      this.wire.push({ role: 'user', content }); this.push({ id: uid('u'), kind: 'user', text: content });
      turn.signal.throwIfAborted(); this.wire.push({ role: 'assistant', content: '', actions: [call] });
      const results = await this.executeBatch([call], turn.signal); turn.signal.throwIfAborted();
      this.wire.push({ role: 'results', results }); return results.every((result) => result.ok);
    } catch (error) {
      if (!turn.signal.aborted) this.push({ id: uid('e'), kind: 'error', text: error instanceof Error ? error.message : String(error) });
      return false;
    } finally {
      if (this.active === turn) { this.active = null; this.setState({ busy: false, activity: null }); }
    }
  }
  private currentFormRegistration(form: ParameterForm) {
    const registration = this.formRegistration;
    return registration && registration.meta === this.registry.getMeta(form.operation) && registration.handler === this.registry.getHandler(form.operation) ? registration : undefined;
  }
  private validateForm(form: ParameterForm, meta: OperationMeta, values: Record<string, unknown>) {
    try {
      const userText = JSON.stringify(parseParameterValues(form.fields, values));
      const args = parseParameterValues(form.fields, { ...form.args, ...values });
      const checked = validateArgs(meta, args, { context: this.registry.snapshotContext(this.state.guard),
        userText: this.state.guard === 'strict' ? `${this.userText()}\n${userText}` : undefined });
      return { args: checked.args, userText, errors: [...checked.errors, ...checked.missing.map((name) => `Missing ${name}`)] };
    } catch (error) { return { args: {}, userText: '', errors: [error instanceof Error ? error.message : String(error)] }; }
  }
  private openParameterForm(pending: PendingAction): void {
    if (this.options.autoParameterForms === false) return;
    const meta = this.registry.getMeta(pending.operation); const handler = this.registry.getHandler(pending.operation);
    if (!meta || !handler) throw new Error('Operation is not registered.');
    const context = this.registry.snapshotContext(this.state.guard);
    const args = validateArgs(meta, pending.args, { context, userText: this.state.guard === 'strict' ? this.userText() : undefined }).args;
    const fields = parameterFields(meta, context, this.registry.snapshotContext('no-guard'));
    for (const field of fields) if (field.required && field.input.type === 'checkbox' && args[field.name] === undefined) args[field.name] = false;
    this.formRegistration = { meta, handler };
    this.setState({ parameterForm: { id: uid('form'), operation: meta.name, description: meta.description, fields, args, errors: [] } });
  }
  private clearParameterForm(): void {
    if (!this.state.parameterForm) return;
    this.pending = null; this.formRegistration = undefined; this.setState({ parameterForm: null });
  }
  private userText(): string {
    return this.wire.filter((message) => message.role === 'user').map((message) => message.content).join('\n');
  }
  cancel(): void {
    this.active?.abort(); this.active = null;
    for (const confirmation of this.confirmations.values()) confirmation.resolve(false);
    this.confirmations.clear();
    this.clearParameterForm();
    this.setState({ busy: false, activity: null, items: this.state.items.map((item) =>
      item.kind === 'action' && ['running', 'awaiting_confirm'].includes(item.status)
        ? { ...item, status: 'cancelled', error: 'Turn cancelled' } : item) });
  }
  reset(): void {
    this.cancel(); this.wire = []; this.pending = null; this.executed.clear();
    this.setState({ items: [], usage: [], contextEstimate: null, contextError: null, conversationData: {} }); this.scheduleContextPreview();
  }
  setGuard(mode: GuardMode): void { if (mode !== this.state.guard) { this.reset(); this.setState({ guard: mode }); } }
  destroy(): void {
    if (this.destroyed) return;
    clearTimeout(this.previewTimer);
    this.cancel(); this.destroyed = true; this.listeners.clear();
    for (const off of this.moduleCleanups) off();
    if (!this.options.registry) this.registry.clear();
  }
  /** The core verifies the action identity, wait deadline and typed word, even for custom UIs. */
  confirm(itemId: string, approved: boolean, typedWord?: string): boolean {
    const confirmation = this.confirmations.get(itemId);
    if (!confirmation || this.destroyed) return false;
    if (approved && (clock() < confirmation.deadline ||
      (confirmation.word !== undefined && typedWord?.trim().toLowerCase() !== confirmation.word.toLowerCase()))) return false;
    this.confirmations.delete(itemId); confirmation.resolve(approved); return true;
  }
  async send(text: string): Promise<void> {
    this.assertAlive();
    const content = text.trim();
    if (!content || this.state.busy) return;
    const turn = new AbortController(); this.active = turn;
    this.setState({ busy: true, activity: 'preparing', usage: [] });
    try {
      turn.signal.throwIfAborted(); this.clearParameterForm(); turn.signal.throwIfAborted();
      this.wire.push({ role: 'user', content }); this.push({ id: uid('u'), kind: 'user', text: content });
      await this.runTurn(turn.signal);
    }
    catch (error) {
      if (!turn.signal.aborted) this.push({ id: uid('e'), kind: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      if (this.active === turn) { this.active = null; this.setState({ busy: false, activity: null }); }
    }
  }
  private async runTurn(signal: AbortSignal): Promise<void> {
    const rounds: Record<string, unknown>[] = [];
    const maxSteps = Math.min(4, Math.max(1, this.options.maxSteps ?? 4));
    for (let step = 0; step < maxSteps; step++) {
      const response = await this.request(signal); signal.throwIfAborted();
      this.pending = response.pending;
      if (response.pending?.form) this.openParameterForm(response.pending);
      signal.throwIfAborted();
      if (response.debug) rounds.push(response.debug);
      const debug = rounds.length ? [...rounds] : undefined;
      if (!response.actions.length) { this.reply(response.reply, debug); return; }
      this.wire.push({ role: 'assistant', content: response.reply, actions: response.actions });
      const results = await this.executeBatch(response.actions, signal); signal.throwIfAborted();
      this.wire.push({ role: 'results', results });
      if (response.local) { this.attachDebug(debug); return; }
      if (!results.some((result) => !result.ok || result.result !== undefined)) {
        if (response.reply) this.push({ id: uid('a'), kind: 'assistant', text: response.reply, debug });
        else if (debug) this.attachDebug(debug);
        return;
      }
    }
    this.push({ id: uid('e'), kind: 'error', text: `Stopped after ${maxSteps} steps.` });
  }
  private async executeBatch(calls: ActionCall[], signal: AbortSignal): Promise<ActionResult[]> {
    const results: ActionResult[] = [];
    for (const call of calls) {
      signal.throwIfAborted();
      const blocker = results.find((result) => !result.ok);
      results.push(blocker ? this.skip(call, blocker) : await this.runAction(call, signal));
    }
    return results;
  }
  private async request(signal: AbortSignal): Promise<ChatResponse> {
    signal.throwIfAborted();
    this.setState({ activity: 'preparing' });
    const body = this.requestBody();
    this.setState({ contextEstimate: estimateContext(body, this.options.contextWarningTokens), contextError: null, activity: 'waiting' });
    signal.throwIfAborted();
    const response = this.options.transport ? chatResponseSchema.parse(await this.options.transport(body, signal)) : await this.httpRequest(body, signal);
    signal.throwIfAborted();
    if (response.usage) this.setState({ usage: [...this.state.usage, response.usage] });
    return response;
  }
  private get historyLimit(): number { return Math.min(100, Math.max(1, this.options.historyLimit ?? 30)); }
  private requestBody(): ChatRequest {
    return { protocolVersion: PROTOCOL_VERSION, guard: this.state.guard,
      autoParameterForms: this.options.autoParameterForms,
      messages: this.wire.slice(-this.historyLimit),
      operations: this.registry.getAvailableOperations(), context: mergeConversationData(this.registry.snapshotContext(this.state.guard), this.state.conversationData),
      contextScopes: this.registry.getContextScopes(), pending: this.pending };
  }
  private async httpRequest(body: ChatRequest, signal: AbortSignal): Promise<ChatResponse> {
    const headers = typeof this.options.headers === 'function' ? await this.options.headers() : this.options.headers;
    signal.throwIfAborted();
    const response = await fetch(this.options.endpoint, { method: 'POST', signal,
      headers: { 'content-type': 'application/json', ...(this.options.publishableKey && { 'x-smartfront-key': this.options.publishableKey }), ...headers },
      credentials: this.options.credentials, body: JSON.stringify(body) });
    const data: unknown = await response.json();
    if (!response.ok) {
      const error = data as { error?: { message?: string } };
      throw new Error(error.error?.message ?? `Request failed (${response.status})`);
    }
    return chatResponseSchema.parse(data);
  }
  private skip(call: ActionCall, blocker: ActionResult): ActionResult {
    const error = `Not run because "${blocker.operation}" ${blocker.cancelled ? 'was cancelled' : 'failed'}.`;
    this.push({ id: uid('x'), kind: 'action', call, status: 'skipped', error, preview: this.registry.describe(call.operation, call.args) });
    return { ...call, ok: false, skipped: true, error };
  }
  private async runAction(call: ActionCall, signal: AbortSignal): Promise<ActionResult> {
    const meta = this.registry.getMeta(call.operation);
    const handler = this.registry.getHandler(call.operation);
    const itemId = uid('x');
    const invalid = this.validateCall(call);
    if (invalid || !meta || !handler) {
      const error = invalid ?? `Operation "${call.operation}" is unavailable.`;
      this.push({ id: itemId, kind: 'action', call, status: 'error', preview: this.describeCall(call), error });
      return { ...call, ok: false, error };
    }
    call = { ...call, args: this.checkedArgs(call) };
    const preview = this.describeCall(call);
    this.executed.add(call.id);
    const approval = this.presentAction(call, itemId, preview, signal);
    if (approval && !await approval) {
      this.patch(itemId, { status: 'cancelled' });
      return { ...call, ok: false, cancelled: true, error: 'The user declined this operation.' };
    }
    const stale = this.checkBeforeExecution(call, handler, signal);
    if (stale) return this.failed(call, itemId, stale);
    this.patch(itemId, { status: 'running' });
    signal.throwIfAborted();
    this.setState({ activity: 'executing' });
    const execution = createOperationContext(call, signal, {
      appendAnswer: (content, options) => this.appendAnswer(content, options),
      provideData: (name, value) => this.provideData(name, value), removeData: (name) => this.removeData(name),
    });
    try {
      signal.throwIfAborted();
      const result = await handler(call.args, true, execution.context); signal.throwIfAborted();
      execution.close();
      const safeResult = redact(result, this.state.guard).value;
      this.patch(itemId, { status: 'done', result: safeResult });
      return { ...call, ok: true, result: safeResult };
    } catch (error) {
      signal.throwIfAborted();
      execution.close();
      return this.failed(call, itemId, error instanceof Error ? error.message : String(error));
    } finally { execution.close(); }
  }
  private describeCall(call: ActionCall): string {
    return this.registry.describe(call.operation, call.args) ?? `${call.operation}: ${JSON.stringify(call.args)}`;
  }
  private presentAction(call: ActionCall, itemId: string, preview: string, signal: AbortSignal): Promise<boolean> | null {
    const meta = this.registry.getMeta(call.operation)!;
    const approval = meta.confirm || meta.danger ? this.awaitApproval(itemId, meta.danger) : null;
    this.setState({ activity: approval ? 'confirming' : 'executing' });
    signal.throwIfAborted();
    this.push({ id: itemId, kind: 'action', call, status: approval ? 'awaiting_confirm' : 'running', preview,
      danger: meta.danger, confirmAfter: meta.danger ? Date.now() + meta.danger.wait * 1000 : undefined });
    return approval;
  }
  private checkBeforeExecution(call: ActionCall, handler: unknown, signal: AbortSignal): string | undefined {
    signal.throwIfAborted();
    if (handler !== this.registry.getHandler(call.operation)) return 'Operation registration changed during confirmation.';
    return this.validateCall(call, false);
  }
  private checkedArgs(call: ActionCall): Record<string, unknown> {
    return validateArgs(this.registry.getMeta(call.operation)!, call.args).args;
  }
  private validateCall(call: ActionCall, checkDuplicate = true): string | undefined {
    if (checkDuplicate && this.executed.has(call.id)) return 'Duplicate operation id rejected.';
    const meta = this.registry.getMeta(call.operation);
    if (!meta) return 'Operation is not registered.';
    const result = validateArgs(meta, call.args, { context: this.registry.snapshotContext(this.state.guard),
      userText: this.state.guard === 'strict' ? this.userText() : undefined });
    if (result.errors.length || result.missing.length) return [...result.errors, ...result.missing.map((key) => `Missing ${key}`)].join('; ');
  }
  private awaitApproval(id: string, danger?: { wait: number; word: string }): Promise<boolean> {
    return new Promise((resolve) => this.confirmations.set(id, { resolve, deadline: clock() + (danger?.wait ?? 0) * 1000, word: danger?.word }));
  }
  private failed(call: ActionCall, id: string, error: string): ActionResult { this.patch(id, { status: 'error', error }); return { ...call, ok: false, error }; }
  private reply(text: string, debug?: Record<string, unknown>[]): void {
    const reply = text || '…'; this.wire.push({ role: 'assistant', content: reply });
    this.push({ id: uid('a'), kind: 'assistant', text: reply, debug });
  }
  private attachDebug(debug?: Record<string, unknown>[]): void {
    if (!debug) return;
    const item = [...this.state.items].reverse().find((entry) => entry.kind === 'action');
    if (item) this.patch(item.id, { debug });
  }
  private push(item: ChatItem): void { this.setState({ items: [...this.state.items, item] }); }
  private patch(id: string, patch: Partial<Extract<ChatItem, { kind: 'action' }>>): void {
    this.setState({ items: this.state.items.map((item) => item.id === id && item.kind === 'action' ? { ...item, ...patch } : item) });
  }
  private setState(patch: Partial<ChatState>): void {
    if (this.destroyed) return;
    this.state = freezeSnapshot({ ...this.state, ...patch });
    if (!this.state.busy && ('items' in patch || 'busy' in patch || 'guard' in patch || 'parameterForm' in patch || 'conversationData' in patch)) this.save();
    for (const fn of this.listeners) fn();
  }
  private assertAlive(): void { if (this.destroyed) throw new Error('SmartClient has been destroyed.'); }
  private storage(): Storage | null {
    if (!this.options.persist || typeof window === 'undefined') return null;
    try { return this.options.persist === 'local' ? window.localStorage : window.sessionStorage; } catch { return null; }
  }
  private get storageKey(): string { return this.options.persistKey ?? `smartfront:${this.options.endpoint}`; }
  private save(): void {
    const data: SavedChat = { v: 1, guard: this.state.guard, items: this.state.items.slice(-200),
      wire: this.wire.slice(-(this.options.historyLimit ?? 30)), pending: this.pending, conversationData: this.state.conversationData };
    try { this.storage()?.setItem(this.storageKey, JSON.stringify(data)); } catch { /* Persistence is best effort. */ }
  }
  private restore(): void {
    try {
      const data = JSON.parse(this.storage()?.getItem(this.storageKey) ?? 'null') as SavedChat | null;
      if (!data || data.v !== 1 || data.guard !== this.state.guard || !Array.isArray(data.items)) return;
      const conversationData = prepareConversationData(data.conversationData ?? {}, this.state.guard);
      const items = data.items.slice(-200).map((item): ChatItem => item.kind === 'action' && ['awaiting_confirm', 'running'].includes(item.status)
        ? { ...item, status: 'cancelled', error: 'Interrupted by a page reload' } : item);
      this.state = freezeSnapshot({ ...this.state, items, conversationData });
      for (const item of items) if (item.kind === 'action') this.executed.add(item.call.id);
      this.restoreHistory(data);
    } catch { /* Corrupt or unavailable storage starts a fresh conversation. */ }
  }
  private restoreHistory(data: SavedChat): void {
    this.wire = Array.isArray(data.wire) ? data.wire : []; this.pending = data.pending ?? null;
    if (this.pending?.form) this.openParameterForm(this.pending);
  }
}
