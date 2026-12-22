import { PROTOCOL_VERSION, type ActionCall, type ChatResponse, type OperationMeta, type PendingAction } from '@smartfront/core';
import type { parseModelResponse } from './model';
import { sanitizePartialArgs, validateArgs, type ValidateOptions } from './validate';
import { operationId } from './direct';

type ParsedResponse = NonNullable<ReturnType<typeof parseModelResponse>>;
export function interpret(parsed: ParsedResponse, byName: Map<string, OperationMeta>, checks: ValidateOptions, maxActions: number) {
  const actions: ActionCall[] = [];
  const problems: string[] = [];
  let pending: PendingAction | null = null;
  if (parsed.actions.length > maxActions) problems.push(`too many actions (${parsed.actions.length}); at most ${maxActions} per answer: do the first ${maxActions} and tell the user the rest needs another message`);
  for (const raw of parsed.actions.slice(0, maxActions)) {
    const meta = byName.get(raw.operation);
    if (!meta) { problems.push(`"${raw.operation}" is not an available operation`); continue; }
    const checked = checkOperation(meta, raw.args, checks);
    problems.push(...checked.problems);
    if (checked.pending) { pending = checked.pending; break; }
    actions.push({ id: operationId(), operation: meta.name, args: checked.args });
  }
  pending ??= modelPending(parsed, byName);
  const intent = actions.length || pending ? 'action' : parsed.intent ?? 'chitchat';
  const response: ChatResponse = { protocolVersion: PROTOCOL_VERSION, intent, reply: parsed.reply ?? '', actions, pending };
  return { response, problems };
}
function checkOperation(meta: OperationMeta, args: unknown, checks: ValidateOptions) {
  const checked = validateArgs(meta, args, checks);
  const problems: string[] = [];
  let pending: PendingAction | null = null;
  if (checked.missing.length || checked.errors.length) {
    const invalid = meta.params.filter((param) => checked.errors.some((error) => error.startsWith(`"${param.name}"`))).map((param) => param.name);
    pending = { operation: meta.name, args: sanitizePartialArgs(meta, args), missing: [...checked.missing, ...invalid] };
    if (checked.missing.length) problems.push(`${meta.name}: missing required ${checked.missing.join(', ')}`);
    problems.push(...checked.errors.map((error) => `${meta.name}: ${error}`));
  }
  return { args: checked.args, pending, problems };
}
function modelPending(parsed: ParsedResponse, byName: Map<string, OperationMeta>): PendingAction | null {
  const missing = parsed.missing;
  if (!missing) return null;
  const meta = byName.get(missing.operation);
  if (!meta) return null;
  const args = sanitizePartialArgs(meta, missing.args);
  const declared = new Set(meta.params.map((param) => param.name));
  let params = (missing.params ?? []).filter((name) => declared.has(name));
  if (!params.length) params = validateArgs(meta, args).missing;
  return params.length ? { operation: meta.name, args, missing: params } : null;
}
export function fallbackQuestion(pending: PendingAction, byName: Map<string, OperationMeta>): string {
  const meta = byName.get(pending.operation);
  const asks = pending.missing.map((name) => {
    const param = meta?.params.find((entry) => entry.name === name);
    const options = param?.enum ? ` (${param.enum.join(', ')})` : '';
    return `• ${name}${param?.description ? ` — ${param.description}` : ''}${options}`;
  });
  return `To ${pending.operation} I still need:\n${asks.join('\n')}`;
}
