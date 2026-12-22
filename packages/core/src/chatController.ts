import type { ChatItem, ChatState, SmartClient } from './client';
import type { GuardMode } from './freeText';
import type { FreeText } from './freeText';
import type { AppendAnswerOptions } from './conversation';

export type ChatEvent =
  | { type: 'message'; item: Exclude<ChatItem, { kind: 'action' }> }
  | { type: 'action'; item: Extract<ChatItem, { kind: 'action' }> }
  | { type: 'activity'; activity: ChatState['activity']; busy: boolean }
  | { type: 'parameters'; form: ChatState['parameterForm'] }
  | { type: 'context'; estimate: ChatState['contextEstimate']; error: ChatState['contextError'] }
  | { type: 'usage'; usage: ChatState['usage'] }
  | { type: 'data'; data: ChatState['conversationData'] }
  | { type: 'reset' };
export type ChatEventListener = (event: ChatEvent) => void;

/** UI-independent, bound commands. Calling them never mounts UI or injects styles. */
export function createChatController(client: SmartClient) {
  return {
    client, getState: client.getState, getServerSnapshot: client.getServerSnapshot, subscribe: client.subscribe,
    send: (text: string) => client.send(text), cancel: () => client.cancel(), reset: () => client.reset(),
    appendAnswer: (content: string | FreeText, options?: AppendAnswerOptions) => client.appendAnswer(content, options),
    provideData: (name: string, value: unknown) => client.provideData(name, value), removeData: (name: string) => client.removeData(name),
    confirm: (id: string, approved: boolean, word?: string) => client.confirm(id, approved, word),
    submitParameters: (id: string, values: Record<string, unknown>) => client.submitParameters(id, values),
    cancelParameters: (id: string) => client.cancelParameters(id), setGuard: (mode: GuardMode) => client.setGuard(mode),
    previewContext: (draft?: string) => client.previewContext(draft),
    scheduleContextPreview: (draft?: string) => client.scheduleContextPreview(draft),
    observeContextPreview: () => client.observeContextPreview(),
    subscribeEvents: (listener: ChatEventListener) => subscribeChatEvents(client, listener),
  };
}
export type ChatController = ReturnType<typeof createChatController>;

/** Subscribes to future changes; getState() supplies the initial snapshot. */
export function subscribeChatEvents(client: SmartClient, listener: ChatEventListener): () => void {
  let previous = client.getState();
  return client.subscribe(() => {
    const next = client.getState(); const events = changes(previous, next); previous = next;
    for (const event of events) {
      try { listener(event); }
      catch (error) { console.error('[smartfront] Chat event listener failed', error); }
    }
  });
}
function changes(previous: ChatState, next: ChatState): ChatEvent[] {
  const events: ChatEvent[] = [];
  const items = new Map(previous.items.map((item) => [item.id, item]));
  for (const item of next.items) {
    if (items.get(item.id) === item) continue;
    if (item.kind === 'action') events.push({ type: 'action', item });
    else if (!items.has(item.id)) events.push({ type: 'message', item });
  }
  if (previous.items.length && !next.items.length) events.push({ type: 'reset' });
  addStatusChanges(events, previous, next);
  return events;
}
function addStatusChanges(events: ChatEvent[], previous: ChatState, next: ChatState): void {
  if (previous.activity !== next.activity || previous.busy !== next.busy) events.push({ type: 'activity', activity: next.activity, busy: next.busy });
  if (previous.parameterForm !== next.parameterForm) events.push({ type: 'parameters', form: next.parameterForm });
  if (previous.contextEstimate !== next.contextEstimate || previous.contextError !== next.contextError) events.push({ type: 'context', estimate: next.contextEstimate, error: next.contextError });
  if (previous.usage !== next.usage) events.push({ type: 'usage', usage: next.usage });
  if (previous.conversationData !== next.conversationData) events.push({ type: 'data', data: next.conversationData });
}
