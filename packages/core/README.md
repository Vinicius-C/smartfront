# @smartfront/core

Connect chat to your application's existing operations. This framework-independent
TypeScript client owns the conversation, checks arguments against live data
and runs your registered handlers in the browser.

The package ships as ESM with type declarations and supports server-side rendering.

## Install

```sh
npm install @smartfront/core
```

## What you can build

- A chat interface that calls existing services, store operations or use cases.
- A completely custom UI using observable chat state and typed events.
- Operations with typed parameters, live context and optional confirmations.
- Parameter forms for requests that still need user input.
- Application-authored answers and conversation data without a model request.

Each client owns its state and registrations. Core mounts no UI and injects no
styles. React, Vue and Angular integrations are available separately below.

## Quick start

### Connect a server

Mount [@smartfront/server](https://www.npmjs.com/package/@smartfront/server)
at `POST /api/smartfront` in your backend. Use `createNodeHandler` with
Node.js or Express and `createFetchHandler` with Fetch routes. Store
`OPENROUTER_API_KEY` in the server environment. Authenticate requests
and check permissions in the API that modifies your data.

### Register an operation

The following browser example exposes one operation. It sends task IDs
and statuses to the server and hides marked titles in strict mode.

```ts
import {
  SmartClient,
  defineSmartModule,
  defineSmartfront,
  freeText,
} from '@smartfront/core';

// Replace this example state with your existing store or service.
const tasks = [
  { id: 'T-1', title: 'Draft release notes', status: 'active' },
];

const taskModule = defineSmartModule({
  name: 'tasks',
  actions: {
    archiveTask: {
      description: 'Archive an existing task without deleting it',
      examples: ['Archive task T-1'],
      params: {
        taskId: {
          type: 'string',
          description: 'ID of the task to archive',
          source: 'board.tasks.id',
        },
      },
      execute: ({ taskId }) => {
        const task = tasks.find((item) => item.id === taskId);
        if (!task) throw new Error('Task not found');

        task.status = 'archived';
        return { id: task.id, status: task.status };
      },
    },
  },
  contexts: {
    board: {
      get: () => ({
        tasks: tasks.map(({ id, title, status }) => ({
          id,
          title: freeText(title),
          status,
        })),
      }),
    },
  },
});
```

In the same file, create the client and send a request.

```ts
const config = defineSmartfront({
  endpoint: '/api/smartfront',
  guard: 'strict',
  modules: [taskModule],
});

const client = new SmartClient(config);
await client.send('Archive task T-1');

// Read messages, operation results, pending forms and activity.
console.log(client.getState());
```

The backend interprets the request using your operation metadata and selected
context. Core validates the returned arguments before calling `execute` in your
application. The `source` constraint above checks the task ID against live state.

Write clear operation and parameter descriptions and representative `examples`.
Smartfront learns the capabilities you declare; it does not discover your source
code or business rules automatically.

## Build your own chat UI

Use the same client with a headless controller. Render its state with your own
components and connect your controls to its bound methods:

```ts
import { createChatController } from '@smartfront/core';

const chat = createChatController(client);

// Read once for the initial render; subscribe to subsequent changes.
console.log(chat.getState());
const unsubscribe = chat.subscribe(() => {
  console.log(chat.getState());
});

const unsubscribeEvents = chat.subscribeEvents((event) => {
  console.log(event.type, event);
});
```

Snapshots are cached and frozen. Typed events cover messages, operations,
activity, parameter forms, context estimates, usage, conversation data and resets.

| Controller method | Purpose |
| --- | --- |
| `send(text)` | Send a user message. |
| `cancel()` | Cancel the active turn. |
| `reset()` | Reset the conversation. |
| `confirm(id, approved, word?)` | Approve or reject a pending operation. |
| `submitParameters(id, values)` | Submit a pending parameter form. |
| `cancelParameters(id)` | Dismiss a pending parameter form. |
| `previewContext(draft?)` | Estimate request size without calling a model. |

## Validation, free text and confirmations

- **Parameter schemas:** declare types, enums, defaults and optional fields.
  Operation handlers and previews infer their argument types from `params`.
- **Live context:** getters read selected state when needed. Use `source` paths
  such as `board.tasks.id` to constrain arguments to existing values.
- **Free text:** wrap user-written names, titles, comments and similar values
  with `freeText()` in contexts and handler results. In the default `strict` guard
  mode, these values are hidden from the model. Refer to IDs or expose a local
  filtering operation when users need to find items by their text.
- **Missing parameters:** a confidently identified single operation can open a
  typed form for values still missing or ambiguous after interpretation. Render
  `getState().parameterForm` and submit it through `submitParameters`.
- **Confirmations:** add `confirmation: { type: 'confirm' }` to an operation
  definition to request approval before execution. Dangerous operations can use
  `confirmation: { type: 'danger', word: 'DELETE', wait: 3 }` to require a typed
  word and a waiting period in seconds. Your UI supplies the user's decision
  through `confirm`; core checks the pending item ID, deadline and word.

Schema validation and confirmations complement your application's security.
Enforce authentication and authorization at the application API boundary.

## Add application answers and data

These methods update the conversation without making a model request:

```ts
client.appendAnswer('Task archived.', {
  data: { taskId: 'T-1', status: 'archived' },
});
client.provideData('selection', { taskId: 'T-1' });
client.removeData('selection');
```

Set `includeInHistory: false` in `appendAnswer` options for display-only output.
Operation handlers can also receive `(args, calledBySmartFront, execution)`:
Smartfront supplies `true` as the second argument, while the optional third
argument provides scoped `execution.chat` methods and a cancellation signal.
The origin flag stays outside the operation's schema and business arguments.

## Configuration

Pass these options to `defineSmartfront()` or directly to `new SmartClient()`:

| Option | Purpose |
| --- | --- |
| `endpoint` | Required backend chat URL. |
| `modules` | Operation/context modules or factories resolved per client. |
| `guard` | Defaults to `'strict'`; `'no-guard'` sends marked free text. |
| `headers` | Request headers or a function returning them; supports async. |
| `credentials` | Fetch credentials policy for your backend. |
| `persist` | `'local'`, `'session'` or `false` for browser persistence. |
| `persistKey` | Storage key for persisted conversations. |
| `autoParameterForms` | Defaults to `true`; set `false` to collect through chat. |
| `contextWarningTokens` | Heuristic context warning threshold; defaults to 8000. |

Chat state exposes activity, redacted request-size estimates and provider-reported
usage. Context estimates are heuristic; they are not the provider's exact token
count or a billing guarantee.

## Dynamic registration and lifecycle

For component-local or dynamic integrations, use `defineOperation()`,
`client.registerOperation()` and `client.registerContext()` directly.
`client.registerModules()` supports adding modules after initialization.
Registrations and subscriptions return cleanup functions; duplicate names throw.

Clean up the subscriptions above and destroy the client when its owner is disposed:

```ts
unsubscribe();
unsubscribeEvents();
client.destroy();
```

For SSR, keep clients and application dependencies separate for each request and
destroy request-owned clients during teardown. Module factories resolve
dependencies per client.

## Related packages

| Package | Use it for |
| --- | --- |
| [`@smartfront/server`](https://www.npmjs.com/package/@smartfront/server) | Backend routing, model integration and protocol handlers. |
| [`@smartfront/react`](https://www.npmjs.com/package/@smartfront/react) | React providers, hooks and optional chat UI. |
| [`@smartfront/vue`](https://www.npmjs.com/package/@smartfront/vue) | Vue plugin, composables and optional chat UI. |
| [`@smartfront/angular`](https://www.npmjs.com/package/@smartfront/angular) | Angular service, Signals and optional chat UI. |
| [`@smartfront/vite`](https://www.npmjs.com/package/@smartfront/vite) | Optional extraction of `@operation` comment metadata. |

Framework adapters expose the same headless behavior. Their `SmartChat` component
is an unstyled input; choose `SmartChatPanel` for the complete supplied interface.

## License

MIT.
