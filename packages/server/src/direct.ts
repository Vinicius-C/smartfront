import { PROTOCOL_VERSION, type ChatResponse, type OperationMeta } from '@smartfront/core';
import { validateArgs } from './validate';
import type { ChatRun } from './pipeline';
import type { SmartfrontServerOptions } from './options';

/** Complete decisions execute directly; only an explicit form selection skips interpretation. */
export function directResponse(run: ChatRun, options: SmartfrontServerOptions): ChatResponse | undefined {
  const direct = run.routed.direct;
  if (!direct) return;
  const meta = run.byName.get(direct.operation);
  if (!meta || !singleOperation(run, options)) return;
  const checked = validateArgs(meta, direct.args, run.checks);
  if (direct.complete && !checked.missing.length && !checked.errors.length) {
    return { protocolVersion: PROTOCOL_VERSION, intent: 'action', reply: '', local: true,
      actions: [{ id: operationId(), operation: meta.name, args: checked.args }], pending: null };
  }
  if (!direct.form || !parameterFormsEnabled(run, options)) return;
  direct.reason = 'Collect parameters in a typed local form';
  direct.form = true;
  return { protocolVersion: PROTOCOL_VERSION, intent: 'action', reply: `Complete the form to run ${meta.name}.`, actions: [], local: true,
    pending: { operation: meta.name, args: checked.args, missing: unresolved(meta, checked.args), form: true } };
}
/** Ask for values only after the model has tried to resolve a single-operation request. */
export function parameterFallback(run: ChatRun, options: SmartfrontServerOptions, response: ChatResponse): ChatResponse {
  if (!parameterFormsEnabled(run, options)) return response;
  const pending = response.pending;
  if (!pending || response.actions.length || pending.operation !== run.routed.direct?.operation) return response;
  if (!singleOperation(run, options)) return response;
  const meta = run.byName.get(pending.operation);
  if (!meta) return response;
  const checked = validateArgs(meta, pending.args, run.checks);
  run.routed.direct!.form = true;
  run.routed.direct!.reason = 'Collect unresolved parameters after interpretation';
  return { ...response, local: true, pending: { ...pending, args: checked.args, form: true } };
}
function singleOperation(run: ChatRun, options: SmartfrontServerOptions): boolean {
  const direct = run.routed.direct!;
  if (direct.complete || direct.form) return true;
  const confident = (run.routed.confidence ?? 0) >= (options.jev?.directAbove ?? 0.75);
  const multi = Number(run.routed.meta?.multi ?? 1);
  return confident && multi <= (options.jev?.multiAbove ?? 0.3);
}
function parameterFormsEnabled(run: ChatRun, options: SmartfrontServerOptions): boolean {
  return options.autoParameterForms !== false && run.req.autoParameterForms !== false;
}
function unresolved(meta: OperationMeta, args: Record<string, unknown>): string[] {
  return meta.params.filter((param) => param.required && args[param.name] === undefined).map((param) => param.name);
}
export function operationId(): string { return Math.random().toString(36).slice(2, 10); }
