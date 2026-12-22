# Smartfront

Let users control your React, Vue or Angular app through chat. When someone asks **“Move T-4 to done”**, Smartfront identifies the operation, checks the task ID and calls your existing move handler.

> **Backend required.** Smartfront uses your backend as a proxy to the AI provider. Your backend keeps the API key private and validates proposed operations. You can [add the route](#2-add-the-backend-route) to your existing backend or use a serverless API route.
>
> `Frontend → Smartfront backend → AI provider`

[Quick start](#quick-start) · [Try the demos](#try-the-kanban-demos) · [Copy a feature prompt](#prompt-for-a-coding-assistant) · [npm](https://www.npmjs.com/package/smartfront)

## How it works

| Where | What you provide | What Smartfront does |
| --- | --- | --- |
| Browser | A framework adapter, operation descriptions, allowed parameters and handlers | Renders chat, collects missing values, checks live data and asks for confirmation when configured. |
| Server | A chat route, a model API key and your access policy | Selects operations, calls the model and validates proposed arguments before returning them to the browser. |

You choose which operations and data the assistant can use. Your application keeps its state and business logic. Use `SmartChatPanel` for the full interface or [build your own controls](docs/HEADLESS_CHAT.md).

## Quick start

### 1. Set up the frontend

Run the CLI from the directory containing your frontend's `package.json`.

```sh
npx smartfront init --dry-run
npx smartfront init
```

The first command previews the changes. The second asks before installing `@smartfront/core` and your framework adapter. It creates a floating **Ask Smartfront** panel, editable styles and an example operation under `src/smartfront/`.

Follow `smartfront.setup.md` to mount the panel once.

| Framework | Connect the generated files |
| --- | --- |
| React | Wrap `<App />` in `<Smartfront>` from `./smartfront/Smartfront`. |
| Vue | Call `app.use(Smartfront, config)` after installing your store and render `<SmartfrontChat />`. |
| Angular | Add `provideSmartfront(config)` to the app providers and render `<smartfront-integration />`. |

### 2. Add the backend route

Install the server package in your **backend** project.

```sh
npm install @smartfront/server
```

Set `OPENROUTER_API_KEY` in the server environment. The CLI points the browser at `POST /api/smartfront`. For local development with the [Next.js App Router](https://nextjs.org/docs/app/getting-started/route-handlers), create this route.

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

If a Next.js server layout renders the generated React wrapper, put [`'use client'`](https://nextjs.org/docs/app/api-reference/directives/use-client) before the imports in `src/smartfront/Smartfront.tsx`.

For **Node.js or Express**, use [`createNodeHandler`](packages/server#local-nodejs-server). If your frontend runs on a separate development server, [proxy the chat route](packages/server#connect-the-frontend) to your backend.

**Before deploying**, verify user sessions, rate-limit requests and enforce permissions in the API that changes your data. Keep the model key on the server. See [deployment and authentication](docs/DEPLOYMENT.md).

### 3. Connect a feature

Open **Ask Smartfront** and ask **“What time is it?”** to check the generated operation. Then replace `src/smartfront/modules/example.smartfront.ts` with a module that changes the page's color scheme.

```ts
import { defineSmartModule } from '@smartfront/core';

export default defineSmartModule({
  name: 'appearance',
  actions: {
    setTheme: {
      description: 'Change the page color scheme',
      examples: ['Switch to dark mode', 'Use the light theme'],
      params: { theme: { enum: ['light', 'dark'] } },
      execute: ({ theme }) => {
        document.documentElement.style.colorScheme = theme;
        return { theme };
      },
    },
  },
});
```

Try **“Switch to dark mode”**. The browser applies the color scheme to native controls and default page colors. In an existing app, call your theme service inside `execute`. The schema restricts the value to `light` or `dark`.

For a feature that uses live data, see how the [Kanban module](demo/kanban-react/src/smartfront/kanban.smartfront.ts) checks a task ID against the board before moving it.

## Prompt for a coding assistant

Replace `{feat}` with a feature and a request someone might type, such as *filtering the task list when I say “show completed tasks”*.

```text
Implement Smartfront for {feat} in this app.

Inspect the existing UI, store, API and authentication first.
Call the feature's existing handlers from a defineSmartModule()
module. Expose only the operations this feature needs, with typed
parameters, clear descriptions and example requests.
Expose minimal live context, validate IDs against current data
and wrap user-written text in freeText(). Keep strict mode on.
Ask for confirmation before destructive changes.

Reuse the existing Smartfront client or mount SmartChatPanel
once with the app's framework adapter. Connect its endpoint to
an authenticated @smartfront/server POST route. Keep the model
key on the server and enforce permissions in the feature API.

Test a successful request, missing or invalid input, denied
access and cancellation. Run the project's checks. Show the
changed files, required environment variable names and one
request I can try. Never include real secrets.
```

## Try the Kanban demos

Use Node.js 24 and npm. From the repository root, run `npm ci` and copy [demo/server/.env.example](demo/server/.env.example) to `demo/server/.env`. Set `OPENROUTER_API_KEY` in that file. Leave `SMARTFRONT_AUTH_TOKEN` empty for local demos so the backend listens only on `127.0.0.1`.

```sh
npm run dev
```

Open the [React demo](http://localhost:5173), switch to **AI mode** and try **“Move T-4 to done”**. Return to the board to see the change.

The demos proxy `/v1/chat` to the [included backend](demo/server) on port 8787. The CLI starter uses `/api/smartfront`. Both paths serve the same protocol. [Check backend health](http://127.0.0.1:8787/health).

Keep the backend running to try another demo in a separate terminal.

| Demo | Command | URL |
| --- | --- | --- |
| [React](demo/kanban-react) | `npm run dev -w @smartfront/kanban-react` | http://localhost:5173 |
| [Vue with Pinia](demo/kanban-vue) | `npm run dev -w @smartfront/kanban-vue` | http://localhost:5174 |
| [Angular with Signals](demo/kanban-angular) | `npm run dev -w @smartfront/kanban-angular` | http://localhost:5175 |

## Documentation

- [Framework quick starts](docs/QUICKSTART.md) and [modules for existing stores and services](docs/MODULES.md)
- [Operation metadata](docs/METADATA.md), [parameter forms](docs/PARAMETER_FORMS.md) and [operation origin](docs/OPERATION_ORIGIN.md)
- [Application answers and conversation data](docs/CONVERSATION_OUTPUT.md)
- [Context and usage](docs/CONTEXT_AND_USAGE.md) and [demo diagnostics](docs/DEMO_DIAGNOSTICS.md)
- [Backend deployment and authentication](docs/DEPLOYMENT.md)

## Packages

| Package | Purpose |
| --- | --- |
| [@smartfront/core](packages/core) | Client, operations, validation and chat state |
| [@smartfront/react](packages/react) · [@smartfront/vue](packages/vue) · [@smartfront/angular](packages/angular) | Framework integrations and native chat controls |
| [@smartfront/server](packages/server) | Model routing and validation for Node.js, Express and Fetch |
| [@smartfront/ui](packages/ui) | Shared styles and UI helpers |
| [@smartfront/vite](packages/vite) | Optional extraction of `@operation` metadata |
| [smartfront](packages/cli) | Frontend setup and dependency checks |

## Development

```sh
npm ci
npm run gate
```

The gate builds the workspace and runs lint, type checks, tests, coverage checks, package installation and backend smoke tests. It runs without model credentials. See the [contributor checks](QUALITY.md) and [package release guide](docs/RELEASING.md).

## License

[MIT](LICENSE)
