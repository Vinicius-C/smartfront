export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmOptions {
  apiKey: string;
  model: string;
  baseUrl: string;
  temperature: number;
  maxTokens: number;
  appName?: string;
  appUrl?: string;
}

export interface LlmResult {
  content: string;
  usage?: unknown;
  /** Exact body sent to the provider and its raw JSON answer, for debugging. */
  request: Record<string, unknown>;
  raw: unknown;
  ms: number;
}

/** Calls an OpenAI-compatible chat completions endpoint (OpenRouter by default). */
export async function chatCompletion(opts: LlmOptions, messages: LlmMessage[], signal?: AbortSignal): Promise<LlmResult> {
  const request = {
    model: opts.model,
    messages,
    temperature: opts.temperature,
    max_tokens: opts.maxTokens,
  };
  const start = Date.now();
  const res = await fetch(`${opts.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000),
    headers: {
      authorization: `Bearer ${opts.apiKey}`,
      'content-type': 'application/json',
      ...(opts.appUrl ? { 'HTTP-Referer': opts.appUrl } : {}),
      ...(opts.appName ? { 'X-Title': opts.appName } : {}),
    },
    body: JSON.stringify(request),
  });

  const { data, content } = await readCompletion(res);
  // Copy the messages: the caller keeps appending to the same array on retries.
  return { content, usage: data?.usage, request: { ...request, messages: [...messages] }, raw: data, ms: Date.now() - start };
}

async function readCompletion(res: Response) {
  const data = await res.json().catch(() => null) as { error?: { message?: string }; choices?: { message?: { content?: string } }[]; usage?: unknown } | null;
  if (!res.ok || data?.error) {
    const msg = data?.error?.message ?? `HTTP ${res.status}`;
    throw new Error(`LLM provider error: ${msg}`);
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('LLM provider returned an empty response');
  return { data, content };
}

/** Extracts the first JSON object from a model answer (tolerates code fences and prose). */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}
