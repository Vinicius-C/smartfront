# @smartfront/vue

Add a chat panel to a Vue 3.5+ app. Composables connect operations to local refs or a Pinia store. The browser runs your handler after it checks the arguments.

```sh
npm install @smartfront/vue
```

This example needs a backend that accepts `POST /api/smartfront`. Install [@smartfront/server](https://www.npmjs.com/package/@smartfront/server) in the backend project and keep `OPENROUTER_API_KEY` there. Use a same-origin route or a development proxy. Authenticate users before exposing the route.

## Install the plugin

Register Smartfront in `src/main.ts` after your store plugins and before mounting the app.

```ts
import { createApp } from 'vue';
import { Smartfront } from '@smartfront/vue';
import App from './App.vue';

const app = createApp(App);
app.use(Smartfront, { endpoint: '/api/smartfront' });
app.mount('#app');
```

## Try it in App.vue

Ask **“Set the counter to 5”**. The same ref drives the number on the page and the context available to chat.

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  SmartChatPanel,
  useSmartContext,
  useSmartOperation,
} from '@smartfront/vue';

const count = ref(0);

useSmartContext('counter', () => ({ count: count.value }));
useSmartOperation('setCount', ({ value }) => {
  count.value = value;
}, {
  description: 'Set the counter to a specific integer',
  examples: ['Set the counter to 5'],
  params: { value: { type: 'integer' } },
});
</script>

<template>
  <p>Count: {{ count }}</p>
  <SmartChatPanel />
</template>
```

## Connect your app

- For Pinia, resolve `useStore()` in a [module factory](https://github.com/Vinicius-C/smartfront/blob/main/docs/MODULES.md) after installing Pinia. Context getters read the current state on demand.
- Registrations follow the component scope. The plugin disposes its own client on unmount. Create one client per SSR request and dispose of externally supplied clients yourself.
- A standalone panel accepts an endpoint. When using the plugin, set the endpoint on the plugin only.

## Customize chat

`SmartChatPanel` includes history, forms and confirmations. Use `useSmartChat()` for a reactive state ref, typed events and custom controls. `SmartChat` is an unstyled textarea with `v-model`, native attributes and `send` and `event` emissions.

[Custom UI examples](https://github.com/Vinicius-C/smartfront/blob/main/docs/HEADLESS_CHAT.md) · [Floating panel starter](https://www.npmjs.com/package/smartfront) · [Server setup](https://www.npmjs.com/package/@smartfront/server)
