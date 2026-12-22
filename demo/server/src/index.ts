import { createApp } from './app';

type RouterMode = 'jev' | 'lexical' | 'all';

const DEFAULT_ORIGINS = 'http://localhost:5173,http://localhost:5174,http://localhost:5175';
const DEFAULT_PORT = 8787;
const SHUTDOWN_TIMEOUT_MS = 10_000;
const VALID_ROUTERS: readonly RouterMode[] = ['jev', 'lexical', 'all'];

function loadConfig() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('Set OPENROUTER_API_KEY on the server.');
  }

  const token = process.env.SMARTFRONT_AUTH_TOKEN;
  if (process.env.NODE_ENV === 'production' && !token) {
    throw new Error('Production requires SMARTFRONT_AUTH_TOKEN or a custom authenticated server.');
  }

  const route = process.env.SMARTFRONT_ROUTER;
  if (route && !VALID_ROUTERS.includes(route as RouterMode)) {
    throw new Error('Invalid SMARTFRONT_ROUTER.');
  }

  const origins = (process.env.CORS_ORIGINS ?? DEFAULT_ORIGINS)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    token,
    origins,
    port: Number(process.env.PORT ?? DEFAULT_PORT),
    model: {
      apiKey,
      model: process.env.OPENROUTER_MODEL,
      baseUrl: process.env.OPENROUTER_BASE_URL,
      route: route as RouterMode | undefined,
      jev: process.env.JEV_MODEL ? { model: process.env.JEV_MODEL } : undefined,
      allowNoGuard: process.env.SMARTFRONT_ALLOW_NO_GUARD === 'true',
      debug: process.env.SMARTFRONT_DEBUG === 'true',
      appName: process.env.SMARTFRONT_APP_NAME ?? 'Smartfront',
      appDescription: process.env.SMARTFRONT_APP_DESCRIPTION,
    },
  };
}

const config = loadConfig();
const app = createApp({
  token: config.token,
  origins: config.origins,
  model: config.model,
});

// Keep the unauthenticated demo bound to the local machine.
const host = config.token ? '0.0.0.0' : '127.0.0.1';
const server = app.listen(config.port, host, () => {
  console.log(`Smartfront backend listening on http://${host}:${config.port}.`);
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  });
}
