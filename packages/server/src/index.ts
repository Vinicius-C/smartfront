import type { ChatResponse } from '@smartfront/core';
import { jevRouter } from './jev';
import { allRouter, lexicalRouter, type OperationRouter } from './router';
import type { LlmOptions } from './llm';
import type { SmartfrontServerOptions } from './options';
import { prepareChat } from './pipeline';
import { directResponse } from './direct';
import { inferResponse } from './inference';
import { withDiagnostics } from './diagnostics';
import { chatUsage } from './usage';

export { HttpError } from './errors';
export { createNodeHandler, createFetchHandler } from './handlers';
export type { RequestPolicy, RequestIdentity, HandlerOptions } from './handlers';
export type { SmartfrontServerOptions } from './options';
export { allRouter, lexicalRouter, type OperationRouter, type LexicalRouterOptions, type RouteInput, type RouteResult } from './router';
export { jevRouter, type JevRouterOptions } from './jev';
export { validateArgs } from './validate';

export function createSmartfront(options: SmartfrontServerOptions) {
  if (!options.apiKey) throw new Error('smartfront: missing apiKey');
  const llm: LlmOptions = { apiKey: options.apiKey, model: options.model ?? 'deepseek/deepseek-v4.1-flash',
    baseUrl: options.baseUrl ?? 'https://openrouter.ai/api/v1', temperature: options.temperature ?? 0.2,
    maxTokens: options.maxTokens ?? 1500, appName: options.appName };
  const route = createRouter(options, llm);
  return { async chat(body: unknown, signal?: AbortSignal): Promise<ChatResponse> {
    const run = await prepareChat(body, options, route, signal);
    const result = directResponse(run, options) ?? await inferResponse(run, llm, options, signal);
    const response = { ...result, usage: chatUsage(run, options.maxContextChars ?? 20000) };
    return options.debug ? withDiagnostics(response, run, llm) : response;
  } };
}
function createRouter(options: SmartfrontServerOptions, llm: LlmOptions): OperationRouter {
  const choice = options.route ?? (llm.baseUrl.includes('openrouter.ai') ? 'jev' : 'lexical');
  if (typeof choice === 'function') return choice;
  if (choice === 'jev') return jevRouter({ apiKey: options.apiKey, ...options.jev });
  return choice === 'all' ? allRouter : lexicalRouter();
}
