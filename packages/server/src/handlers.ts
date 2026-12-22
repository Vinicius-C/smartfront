import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ChatResponse, ProtocolError } from '@smartfront/core';
import { createSmartfront, type SmartfrontServerOptions } from './index';
import { HttpError } from './errors';

export interface RequestIdentity { tenantId: string; userId: string }
export interface RequestPolicy {
  /** Must verify a session or token. A publishable project key alone is not authentication. */
  authenticate?: (request: Request) => RequestIdentity | Promise<RequestIdentity>;
  rateLimit?: (identity: RequestIdentity | null, request: Request) => boolean | Promise<boolean>;
  /** Resolve tenant-owned model config/credentials on each request. Never use client metadata for authorization. */
  resolveServer?: (identity: RequestIdentity) => SmartfrontServerOptions | Promise<SmartfrontServerOptions>;
}
export interface HandlerOptions extends RequestPolicy { maxBodyBytes?: number }
type ChatServer = { chat: (body: unknown, signal?: AbortSignal) => Promise<ChatResponse> };
type HandlerInput = SmartfrontServerOptions | ChatServer;

function errorResponse(error: unknown): [number, ProtocolError] {
  if (error instanceof HttpError) return [error.status, { error: { code: error.code, message: error.message } }];
  if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) return [408, { error: { code: 'REQUEST_ABORTED', message: 'Request aborted or timed out.' } }];
  return [502, { error: { code: 'UPSTREAM_ERROR', message: 'Unable to complete the model request.' } }];
}
async function readBody(request: Request, limit: number): Promise<unknown> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) throw new HttpError(413, 'Body too large', 'BODY_TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'Missing JSON body', 'INVALID_JSON');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) { await reader.cancel(); throw new HttpError(413, 'Body too large', 'BODY_TOO_LARGE'); }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new HttpError(400, 'Invalid JSON body', 'INVALID_JSON'); }
}
/** Framework-independent Fetch handler, with policy hooks shared by the Node adapter. */
export function createFetchHandler(input: HandlerInput, policy: HandlerOptions = {}) {
  if (policy.resolveServer && !policy.authenticate) throw new Error('Tenant resolution requires authentication.');
  const shared = 'chat' in input ? input : createSmartfront(input);
  return async (request: Request): Promise<Response> => {
    try {
      if (request.method !== 'POST') throw new HttpError(405, 'Use POST', 'METHOD_NOT_ALLOWED');
      const identity = await authorizeRequest(request, policy);
      const body = await readBody(request, policy.maxBodyBytes ?? 1_000_000);
      const server = policy.resolveServer && identity ? createSmartfront(await policy.resolveServer(identity)) : shared;
      return Response.json(await server.chat(body, request.signal));
    } catch (error) {
      const [status, payload] = errorResponse(error);
      return Response.json(payload, { status, headers: status === 405 ? { allow: 'POST' } : undefined });
    }
  };
}
async function authorizeRequest(request: Request, policy: RequestPolicy): Promise<RequestIdentity | null> {
  const identity = policy.authenticate ? await policy.authenticate(request) : null;
  if (policy.authenticate && (!identity?.userId || !identity.tenantId)) throw new HttpError(401, 'Authentication required', 'UNAUTHORIZED');
  if (policy.rateLimit && !await policy.rateLimit(identity, request)) throw new HttpError(429, 'Too many requests', 'RATE_LIMITED');
  return identity;
}
/** Express/Connect/Node handler. JSON-parser and raw-stream inputs have the same size limit. */
export function createNodeHandler(input: HandlerInput, policy: HandlerOptions = {}) {
  const handle = createFetchHandler(input, policy);
  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> => {
    const controller = new AbortController();
    const abort = () => { if (!res.writableEnded) controller.abort(); };
    req.once('aborted', abort); res.once('close', abort);
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      const method = req.method ?? 'GET';
      const body = req.body !== undefined ? JSON.stringify(req.body) : req;
      const request = new Request('http://smartfront.internal' + (req.url ?? '/'), {
        method, headers, signal: controller.signal,
        ...(method === 'POST' && { body: body as BodyInit, duplex: 'half' }),
      } as RequestInit);
      const response = await handle(request);
      if (res.destroyed) return;
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await response.text());
    } catch (error) {
      if (!res.destroyed) { const [status, payload] = errorResponse(error); res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(payload)); }
    } finally { req.off('aborted', abort); res.off('close', abort); }
  };
}
