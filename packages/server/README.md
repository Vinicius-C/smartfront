# @smartfront/server

Connect a Smartfront chat panel to a model from **Node.js, Express or a Fetch route**. The server reads the user's message and the operation metadata sent by the app. It returns validated operation proposals, questions or replies. Your browser runs the registered handlers.

## What you need

- A backend project with `@smartfront/server` installed.
- A model API key in the server environment. The examples use OpenRouter.
- A [Smartfront client](https://www.npmjs.com/package/smartfront) pointing to the same route. The CLI uses `POST /api/smartfront`.

```sh
npm install @smartfront/server
```

Choose **one** of the following handlers. The local examples assume a trusted development environment. [Protect the route](#protect-the-route) before exposing it to users.

## Local Node.js server

Save this as `server.mjs` in the backend project. It listens only on the local machine and requires no web framework.

```js
import { createServer } from 'node:http';
import { createNodeHandler } from '@smartfront/server';

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error('Set OPENROUTER_API_KEY');

const chat = createNodeHandler({ apiKey, allowNoGuard: false });

createServer((req, res) => {
  if (req.url !== '/api/smartfront') {
    res.writeHead(404).end();
    return;
  }
  return chat(req, res);
}).listen(8787, '127.0.0.1');
```

With Node.js 24, put `OPENROUTER_API_KEY` in an ignored backend `.env` file and start the server.

```sh
node --env-file=.env server.mjs
```

If you already use **Express**, mount the same `chat` handler on your existing app with `app.post('/api/smartfront', chat)`. It accepts raw request streams and bodies parsed by `express.json()`.

## Next.js and Fetch

For the Next.js App Router, set `OPENROUTER_API_KEY` on the server and create this file. Other Fetch runtimes can pass a standard `Request` to the returned handler.

```ts
// app/api/smartfront/route.ts
import { createFetchHandler } from '@smartfront/server';

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error('Set OPENROUTER_API_KEY');

export const POST = createFetchHandler({
  apiKey,
  allowNoGuard: false,
});
```

## Connect the frontend

The generated `src/smartfront/smartfront.config.ts` uses `endpoint: '/api/smartfront'`. When the app serves that route on the same origin, the browser can call it directly.

If you run Vite and the local Node.js example on different ports, merge this setting into your existing Vite config and restart Vite.

```ts
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    proxy: { '/api/smartfront': 'http://127.0.0.1:8787' },
  },
});
```

Open **Ask Smartfront** and ask **“What time is it?”** with the CLI starter. A 404 usually means the URL or proxy path differs. A 401 means the request needs a valid session.

## Protect the route

Both handler factories accept a second argument for authentication, quotas and request size. In this example, `verifySession` and `quota` come from your backend. The session verifier must return a trusted user and tenant or reject the request.

```ts
import { createFetchHandler, HttpError } from '@smartfront/server';
import { verifySession, quota } from './access';

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error('Set OPENROUTER_API_KEY');

export const POST = createFetchHandler(
  { apiKey, allowNoGuard: false },
  {
    async authenticate(request) {
      const session = await verifySession(request);
      if (!session) throw new HttpError(401, 'Sign in', 'UNAUTHORIZED');
      return { userId: session.userId, tenantId: session.tenantId };
    },
    rateLimit(identity) {
      if (!identity) return false;
      return quota.allow(identity.tenantId, identity.userId);
    },
    maxBodyBytes: 1_000_000,
  },
);
```

- Keep provider credentials server-side. A publishable key identifies a project, while the authenticated session identifies the user.
- Check permissions again in each application API. The browser supplies the operation list.
- Leave `debug` off in production. Diagnostics can include prompts, context and raw model responses.
- Use `resolveServer(identity)` to select model settings or credentials per authenticated tenant.

## How requests are resolved

A confident router decision with complete, validated arguments can skip the extraction model. Otherwise the model first tries to extract values from the conversation. For a single identified operation, the client can collect remaining values in a typed form.

Set `autoParameterForms: false` on either the client or server to collect missing values through chat. Direct operations and form responses finish locally. Model-extracted operations can send results back for a follow-up.

[Deployment guide](https://github.com/Vinicius-C/smartfront/blob/main/docs/DEPLOYMENT.md) · [Standalone backend](https://github.com/Vinicius-C/smartfront/tree/main/demo/server) · [Setup CLI](https://www.npmjs.com/package/smartfront) · [Core client](https://www.npmjs.com/package/@smartfront/core)
