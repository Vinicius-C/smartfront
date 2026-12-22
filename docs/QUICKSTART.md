# Framework quick starts

For your own design and controls, start with [headless chat and customizable input](HEADLESS_CHAT.md). `SmartChat` renders only an unstyled input. The complete-interface examples below use `SmartChatPanel` explicitly; all operations work with either your own UI or that panel.

Start with [isolated modules](MODULES.md): `defineSmartModule()` + `defineSmartfront()` is the recommended integration for exported stores and services, with React/Zustand, plain services, Vue/Pinia and Angular DI examples. The component-local hooks below remain alternatives when state or callbacks belong to a component instance. The public API uses operation terminology; no experimental compatibility aliases are required.

Install your framework adapter in the frontend and serve `POST /api/smartfront` from your [backend](../packages/server/README.md). Store the model key on the server. The examples use the CLI starter path. The Kanban demos serve the same protocol at `/v1/chat`.

The AI's understanding of your application depends on the metadata you supply. Clear descriptions and realistic `examples` help it select the right operation and interpret user requests; selected context supplies current facts. Smartfront does not automatically read your project or infer all business rules. Follow the [metadata guide](METADATA.md) when adapting these examples.

## React local state

```tsx
import { useState } from 'react';
import { SmartfrontProvider, SmartChatPanel, useSmartOperation, useSmartContext } from '@smartfront/react';
function Counter() {
  const [count, setCount] = useState(0);
  useSmartContext('counter', () => ({ count }));
  useSmartOperation('increment', ({ amount }) => setCount((value) => value + amount), {
    description: 'Increase the counter', params: { amount: { type: 'integer' } }, examples: ['Increase by 2'],
  });
  return <><p>{count}</p><SmartChatPanel title="Counter assistant" voice /></>;
}
export default function App() {
  return <SmartfrontProvider endpoint="/api/smartfront"><Counter /></SmartfrontProvider>;
}
```

The Provider owns its client and disposes it on unmount, including under Strict Mode. With `client={client}` the caller owns disposal. Options are initialization settings; remount with a new React `key` to change the endpoint. `guard` can change at runtime and starts a fresh chat. Hooks register only while their component is mounted. Keep registrations mounted when switching views.

`<SmartChatPanel endpoint="/api/smartfront" />` works alone and owns a dedicated client. Under a Provider, omit the chat's endpoint to use the shared client. Passing both fails clearly. State hooks use cached snapshots via `useSyncExternalStore`; Context only injects the client. `useSmartfrontClient()`, `useSmartfrontState()` and `useSmartChat()` support custom interfaces. Call `confirm(id, true, typedWord)` for dangerous confirmations; the core enforces the wait and word.

## React + Zustand

```tsx
import { create } from 'zustand';
import { SmartfrontProvider, SmartChatPanel, useSmartContext, useSmartOperation } from '@smartfront/react';
const useCounter = create<{ count: number; increment: (n: number) => void }>((set) => ({
  count: 0, increment: (n) => set((state) => ({ count: state.count + n })),
}));
function AI() {
  useSmartContext('counter', () => ({ count: useCounter.getState().count }));
  useSmartOperation('increment', ({ amount }) => useCounter.getState().increment(amount), {
    description: 'Increase the counter', params: { amount: { type: 'integer' } },
  });
  return <SmartChatPanel />;
}
export default function App() { return <SmartfrontProvider endpoint="/api/smartfront"><AI /></SmartfrontProvider>; }
```

Context getters read current state when needed. They do not subscribe to the whole store or copy it. React handlers use current closures. For global registrations use `client.registerOperation(...)` and `client.registerContext(...)`; both return cleanup functions. Existing Redux/Jotai/MobX stores can use the same selected getters and existing actions.

## Vue 3

```ts
// main.ts
import { createApp } from 'vue';
import { Smartfront } from '@smartfront/vue';
import App from './App.vue';
createApp(App).use(Smartfront, { endpoint: '/api/smartfront', persist: 'local' }).mount('#app');
```

```vue
<!-- App.vue -->
<script setup lang="ts">
import { ref } from 'vue';
import { SmartChatPanel, useSmartOperation, useSmartContext } from '@smartfront/vue';
const count = ref(0);
useSmartContext('counter', () => ({ count: count.value }));
useSmartOperation('increment', ({ amount }) => { count.value += amount; }, {
  description: 'Increase the counter', params: { amount: { type: 'integer' } },
});
</script>
<template><p>{{ count }}</p><SmartChatPanel voice /></template>
```

With Pinia, install `createPinia()` before the Smartfront plugin; obtain your store in setup, expose selected fields with `useSmartContext('counter', () => ({ count: store.count }))`, and call existing store actions from `useSmartOperation`. See `demo/kanban-vue/src/main.ts` for a working Pinia application.

`useSmartfrontState()` returns a shallow ref, `useSmartChat()` returns that ref plus controls. Registrations/subscriptions are removed on scope disposal. The plugin owns clients it creates and disposes them when the app unmounts. `.use(Smartfront, { client })` uses an externally owned instance. Create a new app/client per SSR request. Standalone `<SmartChatPanel endpoint="/api/smartfront" />` is also supported.

## Angular

```ts
import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { SmartChatPanel, SmartfrontService, provideSmartfront } from '@smartfront/angular';
@Component({ selector: 'app-root', standalone: true, imports: [SmartChatPanel],
  template: '<p>{{ count() }}</p><smart-chat-panel [voice]="true" />' })
class App {
  readonly count = signal(0);
  private smart = inject(SmartfrontService);
  constructor() {
    this.smart.context('counter', () => ({ count: this.count() }));
    this.smart.operation('increment', ({ amount }) => this.count.update((value) => value + amount), {
      description: 'Increase the counter', params: { amount: { type: 'integer' } },
    });
  }
}
bootstrapApplication(App, { providers: [provideSmartfront({ endpoint: '/api/smartfront' })] });
```

`SmartfrontService.state()` is a readonly Signal. Registration methods called in a component constructor use that component's `DestroyRef`. Outside injection context pass a component `DestroyRef` explicitly as the fourth argument to `operation`, or fifth to `context`. This prevents root service lifetime from keeping removed component handlers alive. For component-local clients use `providers: provideScopedSmartfront(options)` on the component. An external `{ client }` remains caller-owned.

The library ships Angular Package Format in partial compilation mode. Angular CLI performs the usual linker step. The included Vite demo uses JIT (and imports `@angular/compiler`); it also runs `ngc` with strict templates during its build. Angular chat currently requires the service provider rather than an endpoint input.

## Operations and metadata

```ts
import { SmartClient, defineOperation } from '@smartfront/core';
const client = new SmartClient({ endpoint: '/api/smartfront' });
const operation = defineOperation({
  name: 'renameItem', description: 'Rename an item',
  params: { itemId: { source: 'catalog.items.id' }, name: { type: 'free-text' } },
  execute: ({ itemId, name }) => store.rename(itemId, name),
  preview: ({ itemId, name }) => `Rename ${itemId} to "${name}"`,
});
client.registerOperation(operation.name, operation.execute, operation);
```

Supported types: string, free-text, number, integer, boolean, string[] and number[]. Enums infer literal types. Parameters are required by default; `required: false` permits omission. `default` is validated too. `source: 'catalog.items.id'` restricts a value to the live context list. Unknown arguments are stripped. Failed or cancelled operations skip the rest of a batch. Returned data is sent back for follow-up, up to four rounds.

Optional JSDoc convenience:

```tsx
/**
 * @operation updateStatus
 * @description Update an item status
 * @param {string} itemId
 * @source itemId catalog.items.id
 * @param {"active"|"archived"} status
 * @group catalog
 * @example Archive item I-1
 */
useSmartOperation('updateStatus', ({ itemId, status }) => store.updateStatus(itemId, status));
```

Add `smartfront()` from `@smartfront/vite` before the framework plugin. It injects normalized metadata into the adjacent registration, including Vue script setup, without a global registry. Supported declarations use literal operation names and direct calls; aliased/computed names, unusual regex literals or other build tools should use explicit options. `options.meta` also accepts a parsed metadata object or an `@operation` comment. Explicit options override comment fields. No manual serialization is needed for ordinary integration.

## Context, guards and dangerous operations

Wrap user-written text in `freeText()` from `@smartfront/core` or an adapter. In strict mode it becomes `[hidden free text]` in requests/results; `preview` stays local and may show full text. `no-guard` exposes text and may be refused by the server. Strict free-text arguments must come from the user's messages. Register browser-side search operations that return IDs to find hidden text.

```ts
client.registerContext('catalog', () => ({ items: store.items.map((item) => ({ id: item.id, name: freeText(item.name) })) }), { groups: ['catalog'] });
client.registerOperation('deleteItem', ({ itemId }: { itemId: string }) => store.remove(itemId), {
  description: 'Permanently delete an item', groups: ['catalog'],
  params: { itemId: { source: 'catalog.items.id' } }, danger: { word: 'delete', wait: 5 },
  preview: ({ itemId }) => `Delete ${itemId} "${store.find(itemId).name}"`,
});
```

`confirm: true` adds ordinary confirmation. `danger` implies confirmation plus a core-enforced delay and typed word, bound to the pending item ID. Cancellation cannot approve another pending item. The core rechecks registration and live source IDs before execution. These are interaction safeguards; your application API must authorize destructive operations independently.

Contexts can target `operations` or `groups`; otherwise they are global. Backend questions receive all context by default, with `questionContexts: 'scoped'` available. Keep getters small: explicitly select, slice and sanitize fields rather than exposing a whole store. Smartfront does not automatically read private state.

## Voice, styling, persistence and SSR

All adapters provide a complete native chat with previews, confirmations, loading/error messages and browser speech input. Voice is opt-in, has a disabled-button fallback and reports permission errors. Browser vendors may process audio remotely. React additionally offers `voiceAutoSend`; React and Vue accept `voiceLang`.

Enable `showDebug` on chat (`:showDebug="true"` in Vue, `[showDebug]="true"` in Angular) and set `SMARTFRONT_DEBUG=true` on the backend. Each framework has an interactive request inspector with round selection and Router · Jev, LLM and Response tabs. Inspect router probabilities, context selection, Jev requests/responses, full model messages/history, retries, reasoning, usage and raw responses. Direct operations explicitly show when no LLM call occurred. Sections expand and copy independently. The Vue/Angular Kanban demos enable this UI during development. See [demo diagnostics](DEMO_DIAGNOSTICS.md).

`theme="auto"`, `theme="light"`, `theme="dark"` and `position="bottom-right"`/`"bottom-left"` are supported (Angular binds inputs). CSS is injected on browser mount and can be overridden with `--sf-*` variables. For SSR/preloaded styling import `@smartfront/ui/styles.css`; install `@smartfront/ui` directly if your package manager requires direct imports to be declared.

`persist: 'local'` or `'session'` saves completed chats; off by default. Use a user-specific `persistKey` on shared devices and reset/destroy clients on logout. Guard changes discard earlier history. Interrupted actions are never resumed after reload. Browser storage failures are tolerated.

Imports are SSR-safe. Create one client/Provider/app injector per SSR request and never cache an application client in a server module. React uses a stable empty server snapshot for hydration; Vue subscribes to current client state after mounting. No provider credentials belong in frontend code.

## Troubleshooting

Missing operation description means metadata extraction did not run: add explicit `description`/`params`, or check plugin order and literal names. Removed operations usually mean their owning component unmounted. A rejected dangerous approval needs the current item ID, elapsed wait and exact typed word. HTTP 400 means malformed/version-mismatched protocol; 401 requires a verified session; 429 means the backend quota was reached. Run `npx smartfront doctor` for basic package detection and `npx smartfront init` for a non-destructive setup guide; the CLI currently checks a small subset of integration issues.
