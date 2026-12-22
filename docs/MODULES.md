# Isolated integration modules

The recommended integration is a new `smartfront/` directory plus one bootstrap change. Import existing application functions, stores or services; keep their implementations and state untouched. Directory names and bundlers are not part of the API contract. The optional Vite comment extractor is unnecessary for modules.

Choose your UI independently of these modules. [Headless chat APIs](HEADLESS_CHAT.md) let you build every control and layout; `SmartChat` is only an unstyled input. The bootstrap examples below explicitly opt into the complete `SmartChatPanel`. Replacing that panel with your own UI does not change module definitions or the execution engine.

Use **operation** for a capability exposed to Smartfront, independent of the application's architecture. An operation can delegate to a service, store action, plain function or an existing Clean Architecture use case. The term does not introduce a business/application layer. A module groups integration definitions by domain; the module's `actions` map declares its operations. Public registration APIs and metadata use `defineOperation`, `registerOperation`, `useSmartOperation` and `@operation`.

The AI understands these capabilities through the metadata you declare and the runtime context you expose. Write clear operation and parameter descriptions, distinguish similar actions and provide representative user requests in `examples`. These help the router and chat choose the intended behavior; installing Smartfront alone does not teach it your source code or business rules. See [writing effective metadata](METADATA.md) for guidance and an example. Descriptive text does not replace schema validation or application authorization.

A fully resolved operation executes directly; otherwise the LLM extracts supplied parameters before a confidently identified single operation falls back to [typed local parameter forms](PARAMETER_FORMS.md) for values still missing or ambiguous. Forms derive controls and requiredness from these same schemas; `input` can override presentation.

Handlers can also accept [an optional `calledBySmartFront = false` second argument](OPERATION_ORIGIN.md). The executor supplies true so existing functions can choose a modal or other Smartfront-specific UI behavior without exposing an AI-controlled parameter.

`defineSmartModule()` validates and snapshots declarative operation metadata, without executing handlers, context getters or dependency factories. Its `actions` map compiles to the existing operation metadata and handlers. `execute` and `preview` infer parameter types, optional fields, arrays and literal enums from `params`. Async handlers use the same sequential execution pipeline. `confirm`/`danger` remain supported; `confirmation: { type: 'confirm' }` and `confirmation: { type: 'danger', word, wait }` are declarative alternatives. Danger always requires confirmation, even if `confirm: false` is also supplied.

`defineSmartfront()` validates endpoint/guard settings and returns initialization configuration; it does not construct a client or invoke factories. Pass it to an adapter or `new SmartClient(config)`. Each client resolves its own module factories, validates the entire batch's names, source context roots and context scopes, and installs modules into its registry. Duplicate module, operation or context names throw, including conflicts with manual registrations. Invalid batches do not partially install. Source paths below their root are checked against current values at execution, since a definition cannot know future application state.

Use `enabled: false` on a definition to omit it. `client.registerModules([moduleOrFactory])` returns an idempotent cleanup function for dynamic features. Dispose before enabling a replacement. Client destruction removes its modules even when a caller supplied the registry; unrelated registrations in that registry survive. Separate clients should use separate registries. Unregistering a pending operation prevents it from running after confirmation. An operation already executing cannot be undone by cleanup; cancellation prevents subsequent operations/results from continuing the turn.

## React with an existing Zustand store

The store below is assumed to exist already and export `useKanbanStore`. Create only the integration files:

```ts
// src/smartfront/modules/kanban.smartfront.ts
import { defineSmartModule, freeText } from '@smartfront/core';
import { useKanbanStore } from '../../stores/kanbanStore';

export default defineSmartModule({
  name: 'kanban',
  actions: {
    moveTask: {
      description: 'Move an existing task to a column',
      groups: ['tasks'],
      params: {
        taskId: { type: 'string', source: 'board.tasks.id' },
        column: { enum: ['todo', 'doing', 'done'] },
      },
      preview: ({ taskId, column }) => `Move ${taskId} to ${column}`,
      execute: ({ taskId, column }) => useKanbanStore.getState().moveTask(taskId, column),
    },
    deleteTask: {
      description: 'Permanently delete an existing task',
      groups: ['tasks'],
      params: { taskId: { source: 'board.tasks.id' } },
      confirmation: { type: 'danger', word: 'DELETE', wait: 3 },
      preview: ({ taskId }) => `Permanently delete ${taskId}`,
      execute: ({ taskId }) => useKanbanStore.getState().deleteTask(taskId),
    },
  },
  contexts: {
    board: {
      groups: ['tasks'],
      get: () => ({ tasks: useKanbanStore.getState().tasks.map(({ id, column, title }) => ({ id, column, title: freeText(title) })) }),
    },
  },
});
```

```ts
// src/smartfront/smartfront.config.ts
import { defineSmartfront } from '@smartfront/core';
import kanban from './modules/kanban.smartfront';
export default defineSmartfront({ endpoint: '/api/smartfront', guard: 'strict', persist: 'local', modules: [kanban] });
```

```tsx
// src/smartfront/Smartfront.tsx
import type { PropsWithChildren } from 'react';
import { SmartfrontProvider, SmartChatPanel } from '@smartfront/react';
import config from './smartfront.config';
export function Smartfront({ children }: PropsWithChildren) {
  return <SmartfrontProvider config={config}>{children}<SmartChatPanel voice position="bottom-right" /></SmartfrontProvider>;
}
// main.tsx: root.render(<Smartfront><App /></Smartfront>);
```

No subscription or second state store is created. Calling the store's existing action preserves its middleware and async behavior. `getState()` is evaluated when needed, not captured during import. Provider Context injects a stable client; message subscriptions use `useSyncExternalStore`. Owned clients survive Strict Mode effect replay and are destroyed after real unmount. `config` and ordinary options are initialization settings; remount with a new key to change modules on an owned client, or use `registerModules` for dynamic features. `guard` is reactive and resets conversation history when changed.

With `<SmartfrontProvider client={client} config={config}>`, the Provider registers only `config.modules` for its lifetime and leaves client transport, persistence and ownership with the caller. Do not also pass a config containing the same modules to that client's constructor. Without `config`, direct Provider option props remain supported; when both are supplied, `config` takes precedence.

## React without Zustand; modules with dependency injection

Ordinary exported services require no React dependency:

```ts
// src/smartfront/modules/counter.smartfront.ts
import { defineSmartModule } from '@smartfront/core';
export interface CounterPort {
  current(): number;
  increment(amount: number): void | Promise<void>;
}
export function createCounterModule(counter: CounterPort) {
  return defineSmartModule({
    name: 'counter',
    actions: {
      increment: {
        description: 'Increase the counter',
        params: { amount: { type: 'integer' } },
        execute: ({ amount }) => counter.increment(amount),
        preview: ({ amount }) => `Increase by ${amount}`,
      },
    },
    contexts: { counter: { get: () => ({ count: counter.current() }) } },
  });
}
```

```tsx
// Integration for an existing per-app service instance:
import { useMemo, type PropsWithChildren } from 'react';
import { defineSmartfront } from '@smartfront/core';
import { SmartfrontProvider, SmartChatPanel } from '@smartfront/react';
import { createCounterModule, type CounterPort } from './modules/counter.smartfront';
export function Smartfront({ counter, children }: PropsWithChildren<{ counter: CounterPort }>) {
  const config = useMemo(() => defineSmartfront({
    endpoint: '/api/smartfront', modules: [() => createCounterModule(counter)],
  }), [counter]);
  return <SmartfrontProvider config={config}>{children}<SmartChatPanel /></SmartfrontProvider>;
}
```

Keep this dependency stable for the Provider lifetime, or remount the Provider when replacing it. For Provider-scoped Zustand stores, accept the actual `StoreApi<State>` in the module factory and close over `store.getState()`. Pass the correct store from its existing Provider to the integration. Do not import a global store as a substitute. React hooks cannot be called from a module factory; read dependencies in an integration component first.

Functions trapped inside `useState` closures cannot be imported. The supported alternatives remain `useSmartOperation()` and `useSmartContext()` with the actual component lifetime, or one explicit port passed to an integration hook. Extract reusable logic only if appropriate for that application. No React internals, DOM inspection or automatic function discovery is used.

## Vue with Pinia and Vue injection

Reuse the same module factory pattern for existing Pinia stores:

```ts
// src/smartfront/smartfront.config.ts
import { defineSmartfront, defineSmartModule, freeText } from '@smartfront/core';
import { useKanbanStore } from '../stores/kanbanStore';

export default defineSmartfront({
  endpoint: '/api/smartfront',
  modules: [() => {
    const board = useKanbanStore(); // resolved during plugin installation, after Pinia
    return defineSmartModule({
      name: 'kanban',
      actions: {
        moveTask: {
          description: 'Move a task',
          params: { taskId: { source: 'board.tasks.id' }, column: { enum: ['todo', 'doing', 'done'] } },
          execute: ({ taskId, column }) => board.moveTask(taskId, column),
        },
      },
      contexts: { board: { get: () => ({ tasks: board.tasks.map(({ id, title }) => ({ id, title: freeText(title) })) }) } },
    });
  }],
});
// main.ts:
// const app = createApp(App);
// app.use(createPinia());
// app.use(Smartfront, config);
// app.mount('#app');
// Root template: <SmartChatPanel voice position="bottom-right" />
// import { Smartfront, SmartChatPanel } from '@smartfront/vue';
```

Factories run within `app.runWithContext`, so Vue `inject(ServiceKey)` and the app's Pinia instance are available. Never call `useStore()` at module import time. For SSR, create a new Vue app and Pinia for every request; an explicitly supplied Pinia/store can also be closed over in a per-request config. Plugin unmount cleans configured modules and destroys only owned clients. SSR renderers generally do not unmount apps: when request teardown matters, supply a request-owned `SmartClient` and call `destroy()` in the server's `finally` block. No context getter is evaluated during rendering unless the application explicitly asks for a snapshot or sends a message.

## Angular with existing services

```ts
// src/smartfront/kanban.smartfront.ts
import { inject } from '@angular/core';
import { defineSmartModule, freeText } from '@smartfront/core';
import { TaskService } from '../services/task.service';

export function createKanbanModule() {
  const tasks = inject(TaskService); // factory invoked in SmartfrontService's DI context
  return defineSmartModule({
    name: 'kanban',
    actions: {
      moveTask: {
        description: 'Move a task',
        params: { taskId: { source: 'board.tasks.id' }, column: { enum: ['todo', 'doing', 'done'] } },
        execute: ({ taskId, column }) => tasks.moveTask(taskId, column),
      },
    },
    contexts: { board: { get: () => ({ tasks: tasks.tasks().map(({ id, title }) => ({ id, title: freeText(title) })) }) } },
  });
}
// Application providers:
// provideSmartfront({ endpoint: '/api/smartfront', modules: [createKanbanModule] })
// Or provideSmartfront(() => ({ endpoint: '/api/smartfront', modules: [createKanbanModule] }))
```

Import standalone `SmartChatPanel` into the integration component and render `<smart-chat-panel [voice]="true" />`. The existing service remains unchanged. Factories and optional options factories run lazily in the injector that creates `SmartfrontService`; `inject()` is valid there. Angular Signals remain the source of domain state; the adapter's readonly Signal represents chat state only. `DestroyRef` removes configured modules/subscriptions and destroys an owned client. Component-local providers remain available via `provideScopedSmartfront`. The library retains its APF partial-Ivy build.

## Context safety and the existing engine

Every request and execution-time source validation reads getters afresh. Contexts expose only chosen data, never whole stores. `groups` and `operations` on context definitions are scopes matching operation metadata; omit them for global context. The backend's existing scope filter still applies. `freeText()` remains hidden in strict mode and readable in no-guard mode; strict free-text parameters still require provenance from the user's messages. Local previews may read the original text for the user.

Context snapshots accept plain objects/arrays, null, finite numbers, strings, booleans, undefined fields, valid Dates and `FreeText`. They reject cycles, functions, accessors, symbols/bigints and store/service instances. Limits per combined snapshot: 20,000 visited values, depth 32 and 1,000,000 text/key characters. Return selected plain values rather than a store object. Getters must be synchronous; an exception or invalid snapshot fails the send before transport. No persistent domain-state copy is retained.

The unchanged engine still handles Jev routing, closed parameters, OpenRouter/DeepSeek, retries, a maximum of five operations per response and four rounds, sequential execution, results, cancellation, persistence, voice and debug inspection. Schemas are validated again immediately before execution and after approval. Modules do not grant application backend authorization.

## CLI and demos

`npx smartfront init --dry-run` shows generated module/config/chat files and the dependency command without writes or installation. Normal `init` asks before applying; `--yes` authorizes the displayed plan noninteractively. `--skip-install` creates files without dependency installation. `--integrate` also previews/updates a recognized React `src/main.tsx`; unsupported bootstrap shapes, Vue and Angular get precise manual instructions instead. All generated paths refuse overwrites. Dependency installation uses npm, pnpm, yarn or bun selected from `packageManager`/lockfiles. No functions are discovered or automatically exposed. Registry packages must actually be published/available before public `npx` installation works; this change does not publish them.

The React Kanban now imports its domain operations/context from `src/smartfront/kanban.smartfront.ts` through config at bootstrap, leaving the original board store unchanged. Its local popup/navigation callbacks use `useViewIntegration`; local app/view contexts remain scoped hooks. Vue/Angular share `demo/demo-shared/smartfront/kanban.smartfront.ts`, bound once through integration files to their existing instance ports. Their popup callbacks (and Angular's component-owned board Signals) still require that explicit component bridge. The adapters also support bootstrap-only service/store integrations, as tested above. The existing Vite plugin and original registration hooks remain available as alternatives; experimental APIs absent from this repository were not invented.
