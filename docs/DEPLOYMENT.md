# Connect and deploy the backend

`@smartfront/server` contains the model pipeline and HTTP adapters. `demo/server` is the Node deployment unit. Frontend packages contain no provider credentials. The server proposes operations; application handlers execute in the user's browser. Authenticate and authorize each sensitive application operation at its actual API boundary.

## Choose a route

| Setup | Client endpoint | Server |
| --- | --- | --- |
| CLI starter or existing app | `/api/smartfront` | Mount a Node.js or Fetch handler in your backend. |
| Kanban demos | `/v1/chat` | Run the included `demo/server` backend on port 8787. |

Install `@smartfront/server` in your backend project with `npm install @smartfront/server`. Keep `OPENROUTER_API_KEY` in its environment. For a runnable local server and a Vite proxy, see the [Node.js example](../packages/server/README.md#local-nodejs-server).

If you use `demo/server` with a CLI-generated frontend, proxy `/v1/chat` to the backend and set `endpoint: '/v1/chat'` in `src/smartfront/smartfront.config.ts`. A relative endpoint is resolved against the frontend origin.

## Docker on a cloud container platform

Use Node 24. From the repository root:

```sh
docker build -f demo/server/Dockerfile -t smartfront-backend .
docker run --rm -p 8787:8787 --env-file demo/server/.env smartfront-backend
# Or: docker compose up --build
```

Set `OPENROUTER_API_KEY`, `SMARTFRONT_AUTH_TOKEN`, `CORS_ORIGINS`, and optionally `PORT`, `OPENROUTER_MODEL`, `OPENROUTER_BASE_URL` and `SMARTFRONT_ROUTER`. The image requires authentication in production, binds to `0.0.0.0`, runs as a non-root user, includes health checks and shuts down gracefully. Use `/health` for platform probes and `/v1/chat` for the client. Secrets enter through environment variables; `.dockerignore` excludes local `.env` files.

The Docker build context is the repository root. The runtime image contains the bundled backend, Express/CORS production dependencies and no workspace source or frontend. The same deployment can be assembled without Docker by copying `demo/server/dist/index.js` plus `demo/server/runtime/package.json` and `package-lock.json` into a new directory, running `npm ci --omit=dev`, then `node index.js`.

Set a private bearer token for a trusted self-hosted gateway. Local demos leave this token empty and bind to the loopback interface. The production server refuses to start without a token. Do not bake it into public JavaScript. For an application with users, replace authentication with verified user sessions/JWTs or place the backend behind your authenticated application gateway. CORS restricts browser origins; it does not authenticate callers. Use HTTPS. The example rate limiter is per process and per authenticated identity; replace it with a distributed quota store for multiple replicas. Anonymous development requests share one bucket.

## Express

```ts
import express from 'express';
import { createNodeHandler, HttpError } from '@smartfront/server';
import { verifySession, quotaStore } from './access';

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error('Set OPENROUTER_API_KEY');

const app = express();
const chat = createNodeHandler({ apiKey, allowNoGuard: false }, {
  authenticate: async (request) => {
    const session = await verifySession(request.headers.get('authorization'));
    if (!session) throw new HttpError(401, 'Sign in', 'UNAUTHORIZED');
    return { tenantId: session.tenantId, userId: session.userId };
  },
  rateLimit: (identity) => {
    if (!identity) return false;
    return quotaStore.allow(identity.tenantId, identity.userId);
  },
  maxBodyBytes: 1_000_000,
});

app.post('/api/smartfront', chat);
app.listen(8787);
```

`verifySession` and `quotaStore` are your application integrations. The handler works with raw Node streams or `express.json` bodies and enforces a byte limit in both paths. Configure a body-parser limit too when using one.

## Fetch and Next.js

```ts
// app/api/smartfront/route.ts (server only)
import { createFetchHandler } from '@smartfront/server';
import { authenticate, rateLimit } from './access';

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error('Set OPENROUTER_API_KEY');

export const POST = createFetchHandler(
  { apiKey, allowNoGuard: false },
  { authenticate, rateLimit },
);
```

The `./access` module represents your own session and quota logic. The two hooks have the same signatures as in the Express example. The Fetch handler accepts a standard `Request` and returns a `Response`.

## Multiple tenants

```tsx
<SmartfrontProvider
  endpoint="https://api.example.com/api/smartfront"
  publishableKey="sf_pk_example"
  headers={async () => ({ authorization: `Bearer ${await session.getAccessToken()}` })}
>
  <App />
</SmartfrontProvider>
```

Replace the example URL and key with your own. `publishableKey` sends a public project identifier in `x-smartfront-key`. Authenticate the user separately. The shared protocol is version 1. Headers can refresh user tokens on every request. Responses contain structured `{ error: { code, message } }` errors; unsupported protocol versions are rejected.

Multi-tenant servers can use `authenticate`, `rateLimit`, and `resolveServer(identity)` to load each tenant's credentials and model options for that request. Verify project/tenant ownership server-side and scope quotas, logging and persistence by authenticated identity. Never use a browser's operation definitions as permission to execute privileged server work.

Debug is off by default. Turning it on returns model prompts/context in diagnostics; use only with trusted development users. Regular error responses hide upstream details. Cancellation reaches provider calls with timeout signals; already executing browser handlers cannot be undone, so application operations should support their own cancellation where applicable.
