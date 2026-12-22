# smartfront

Add an AI assistant to an existing **React, Vue or Angular** app. The CLI sets up the chat panel and connects it to operations you define, such as filtering a list or updating a task.

**You need a frontend and a server.** The CLI creates the frontend integration. Your backend calls the model and validates proposed operations. The browser checks the arguments again and runs your app's own handlers.

## 1. Add the chat panel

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

## 2. Connect the server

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

Using Express, plain Node.js or a separate backend? See [@smartfront/server](https://www.npmjs.com/package/@smartfront/server) for the Node handler and proxy setup. The browser URL in `src/smartfront/smartfront.config.ts` must reach that route.

**Before deploying**, authenticate requests and apply per-user limits. Keep the provider key out of the frontend. Enforce permissions in the API that changes your data.

## 3. Try an operation

Open **Ask Smartfront** and ask **“What time is it?”** to test the generated operation. Then replace `src/smartfront/modules/example.smartfront.ts` with this example.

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

Ask **“Switch to dark mode”**. The browser applies the selected color scheme to native controls and default page colors. If your app already has a theme service, call it inside `execute`.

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

## CLI reference

| Command or option | What it does |
| --- | --- |
| `npx smartfront doctor` | Checks framework and adapter dependencies. Test the endpoint separately. |
| `init --dry-run` | Preview files and the install command without writing or installing. |
| `init --integrate` | Preview a wrapper for a recognized React `src/main.tsx`. Other entry points get manual steps. |
| `init --skip-install` | Create the files and leave dependency installation to you. |
| `init --package-manager npm` | Override detection with npm, pnpm, yarn or bun. |
| `init --yes` | Apply the plan without the confirmation prompt. |

The CLI refuses to overwrite generated files. Customize the title and theme in `smartfront.ui.ts` and edit `smartfront.css` for layout and colors.

[GitHub source and Kanban demos](https://github.com/Vinicius-C/smartfront)

[React](https://www.npmjs.com/package/@smartfront/react) · [Vue](https://www.npmjs.com/package/@smartfront/vue) · [Angular](https://www.npmjs.com/package/@smartfront/angular) · [Core](https://www.npmjs.com/package/@smartfront/core) · [Server](https://www.npmjs.com/package/@smartfront/server)
