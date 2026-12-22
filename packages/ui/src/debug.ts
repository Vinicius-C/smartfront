export type DebugTab = 'router' | 'llm' | 'response';
export interface DebugTarget { rounds: Record<string, unknown>[]; round: number; tab: DebugTab }
export interface DebugFact { label: string; value: string }
export interface DebugSection { title: string; text: string; collapsed?: boolean }
export interface DebugScore { name: string; probability: number }
export interface DebugPanel { facts: DebugFact[]; sections: DebugSection[]; scores: DebugScore[]; notice?: string }
export interface DebugRound {
  total: string; routerLabel: string; llmLabel: string; model: string;
  tabs: { id: DebugTab; label: string }[];
  panels: Record<DebugTab, DebugPanel>;
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function list(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function text(value: unknown, missing = '—'): string { return value === undefined || value === null ? missing : String(value); }
function ms(value: unknown): string { return `${text(value, '?')}ms`; }
function facts(entries: [string, unknown][]): DebugFact[] {
  return entries.filter(([, value]) => value !== undefined).map(([label, value]) => ({ label, value: text(value) }));
}
export function formatDebugValue(value: unknown): string {
  if (value === undefined) return '(not provided)';
  if (typeof value === 'string') {
    try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; }
  }
  try { return JSON.stringify(value, null, 2); } catch { return '(unable to serialize diagnostics)'; }
}
function section(title: string, value: unknown, collapsed = false): DebugSection {
  return { title, text: formatDebugValue(value), collapsed };
}
function scores(value: unknown): DebugScore[] {
  return list(value).filter((entry) => Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'number')
    .map((entry) => { const [name, probability] = entry as [string, number]; return { name: name.replace(/^__/, ''), probability }; });
}
function routerFacts(router: Record<string, unknown>): DebugFact[] {
  return facts([['Router', router.by], ['Model', router.model], ['Intent', router.intent], ['Time', ms(router.ms)],
    ['Confidence', router.confidence], ['Multiple operations probability', router.multi], ['Cost', router.cost], ['Error', router.error]]);
}
function routerSections(round: Record<string, unknown>, router: Record<string, unknown>): DebugSection[] {
  const params = record(router.params); const direct = record(router.direct); const sections: DebugSection[] = [];
  sections.push(section('Operations and context selection', { fullSchemas: round.shortlisted, namesOnly: round.others, contexts: round.contexts }));
  if (router.direct) sections.push(section('Jev parameter decisions', direct));
  if (router.request !== undefined) sections.push(section('Jev intent request · conversation history', router.request));
  if (router.response !== undefined) sections.push(section('Jev intent response', router.response));
  if (params.request !== undefined) sections.push(section('Jev parameter request', params.request));
  if (params.response !== undefined) sections.push(section('Jev parameter response', params.response));
  if (params.error !== undefined) sections.push(section('Parameter call error', params.error));
  return sections;
}
function routerPanel(round: Record<string, unknown>): DebugPanel {
  const router = record(round.router);
  return { facts: routerFacts(router), scores: scores(router.scores ?? router.top), sections: routerSections(round, router),
    notice: router.request === undefined ? 'This router runs locally; there is no network request.' : undefined };
}
function callSections(value: unknown, index: number): DebugSection[] {
  const call = record(value); const request = record(call.request); const response = record(call.response);
  const choice = record(list(response.choices)[0]); const message = record(choice.message);
  const title = `Attempt ${index + 1}`;
  const sections = [section(`${title} · timing, usage and retry`, { ms: call.ms, retryReason: call.retryReason, model: response.model, provider: response.provider, usage: response.usage, finishReason: choice.finish_reason })];
  sections.push(section(`${title} · messages sent (system / history / results)`, request.messages));
  sections.push(section(`${title} · full request`, call.request));
  const reasoning = message.reasoning ?? message.reasoning_content;
  if (reasoning !== undefined) sections.push(section(`${title} · reasoning`, reasoning));
  sections.push(section(`${title} · answer`, message.content));
  sections.push(section(`${title} · raw response`, call.response, true));
  return sections;
}
function llmPanel(round: Record<string, unknown>): DebugPanel {
  const llm = record(round.llm); const calls = list(llm.calls);
  return { facts: facts([['Model', llm.model], ['Time', llm.ms === undefined ? undefined : ms(llm.ms)], ['Attempts', calls.length], ['Usage', llm.usage === undefined ? undefined : formatDebugValue(llm.usage)]]),
    scores: [], sections: calls.flatMap(callSections),
    notice: calls.length ? undefined : 'No LLM call: the operation is handled locally, with a parameter form when needed.' };
}
export function buildDebugRound(round: Record<string, unknown>): DebugRound {
  const router = record(round.router); const llm = record(round.llm); const top = scores(router.top)[0];
  const routerLabel = `${text(router.by, 'router')}${top ? ` → ${top.name} ${top.probability.toFixed(2)}` : ''} (${ms(router.ms)})`;
  const llmLabel = round.llm ? `LLM ${ms(llm.ms)} · ${list(llm.calls).length} attempt(s)` : 'No LLM call';
  return { total: ms(round.totalMs), routerLabel, llmLabel, model: text(llm.model, 'Direct execution'),
    tabs: [{ id: 'router', label: 'Router · Jev' }, { id: 'llm', label: 'LLM' }, { id: 'response', label: 'Response' }],
    panels: { router: routerPanel(round), llm: llmPanel(round), response: { facts: [], scores: [], sections: [section('Response sent to the browser', round.response)] } } };
}
