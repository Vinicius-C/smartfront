import type { ChatRequest, ChatResponse, ActionCall } from '../packages/core/src';
export const answer = (actions: ActionCall[] = [], reply = 'Done'): ChatResponse => ({ protocolVersion: 1, intent: actions.length ? 'action' : 'question', actions, pending: null, reply });
export const action = (operation = 'move', args: Record<string, unknown> = {}, id = 'a1'): ActionCall => ({ id, operation, args });
export const request = (): ChatRequest => ({ protocolVersion: 1, messages: [{ role: 'user', content: 'move T-1 to done' }], operations: [], context: {} });
export async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 100; i++) { if (check()) return; await Promise.resolve(); }
  throw new Error('Expected state was not reached');
}
