import type { ContextScope, OperationMeta } from '@smartfront/core';

/** True when the scope targets one of these operations, by name or by `@group`. */
function targets(scope: ContextScope, operations: OperationMeta[]): boolean {
  return operations.some(
    (uc) => scope.operations?.includes(uc.name) || (uc.groups ?? []).some((g) => scope.groups?.includes(g)),
  );
}

/**
 * Picks the contexts the LLM gets for this message: every global context, plus the scoped ones
 * whose operations or groups are in play. `all` (used for questions) keeps everything.
 */
export function selectContexts(
  context: Record<string, unknown>,
  scopes: Record<string, ContextScope> | undefined,
  inPlay: OperationMeta[],
  all: boolean,
): { context: Record<string, unknown>; sent: string[]; omitted: string[] } {
  const selected: Record<string, unknown> = {};
  const omitted: string[] = [];
  for (const [name, value] of Object.entries(context)) {
    const scope = scopes?.[name];
    if (all || !scope || targets(scope, inPlay)) selected[name] = value;
    else omitted.push(name);
  }
  return { context: selected, sent: Object.keys(selected), omitted };
}

/** Scoped contexts that these operations need but weren't sent yet (for retries). */
export function missingContexts(
  context: Record<string, unknown>,
  scopes: Record<string, ContextScope> | undefined,
  operations: OperationMeta[],
  alreadySent: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, scope] of Object.entries(scopes ?? {})) {
    if (!alreadySent.includes(name) && name in context && targets(scope, operations)) out[name] = context[name];
  }
  return out;
}
