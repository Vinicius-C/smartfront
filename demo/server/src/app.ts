import cors from 'cors';
import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { createNodeHandler, HttpError, type SmartfrontServerOptions } from '@smartfront/server';

export interface BackendConfig {
  model: SmartfrontServerOptions;
  token?: string;
  origins: string[];
  requestsPerMinute?: number;
}

interface RateBucket {
  count: number;
  expires: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_REQUESTS_PER_MINUTE = 60;

function createBearerAuthenticator(token: string) {
  const expected = Buffer.from(`Bearer ${token}`);
  return (request: Request) => {
    const provided = Buffer.from(request.headers.get('authorization') ?? '');
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      throw new HttpError(401, 'Authentication required', 'UNAUTHORIZED');
    }
    return { userId: 'self-hosted', tenantId: 'default' };
  };
}

function createRateLimiter(limit: number) {
  // In-memory limits suit a single replica; cloud deployments should use a shared quota store.
  const buckets = new Map<string, RateBucket>();

  return (identity: { userId?: string } | null) => {
    const now = Date.now();
    for (const [key, entry] of buckets) {
      if (entry.expires <= now) {
        buckets.delete(key);
      }
    }

    const key = identity?.userId ?? 'anonymous';
    const bucket = buckets.get(key) ?? { count: 0, expires: now + DEFAULT_WINDOW_MS };
    bucket.count += 1;
    buckets.set(key, bucket);
    return bucket.count <= limit;
  };
}

export function createApp(config: BackendConfig) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    cors({
      origin: config.origins,
      credentials: false,
      allowedHeaders: ['content-type', 'authorization', 'x-smartfront-key'],
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post(
    '/v1/chat',
    createNodeHandler(config.model, {
      authenticate: config.token ? createBearerAuthenticator(config.token) : undefined,
      rateLimit: createRateLimiter(config.requestsPerMinute ?? DEFAULT_REQUESTS_PER_MINUTE),
    }),
  );

  return app;
}
