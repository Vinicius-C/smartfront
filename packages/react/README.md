# @smartfront/react

Add a chat panel to a React 18+ app. Register operations with hooks or connect an existing store using a module. The browser runs your handler after it checks the arguments.

```sh
npm install @smartfront/react
```

This example needs a backend that accepts `POST /api/smartfront`. Install [@smartfront/server](https://www.npmjs.com/package/@smartfront/server) in the backend project and keep `OPENROUTER_API_KEY` there. Use a same-origin route or a development proxy. Authenticate users before exposing the route.

## Try it in App.tsx

Ask **“Set the counter to 5”**. The same React state drives the number on the page and the context available to chat.

```tsx
import { useState } from 'react';
import {
  SmartfrontProvider,
  SmartChatPanel,
  useSmartContext,
  useSmartOperation,
} from '@smartfront/react';

function Counter() {
  const [count, setCount] = useState(0);

  useSmartContext('counter', () => ({ count }));
  useSmartOperation('setCount', ({ value }) => setCount(value), {
    description: 'Set the counter to a specific integer',
    examples: ['Set the counter to 5'],
    params: { value: { type: 'integer' } },
  });

  return <p>Count: {count}</p>;
}

export default function App() {
  return (
    <SmartfrontProvider endpoint="/api/smartfront">
      <Counter />
      <SmartChatPanel />
    </SmartfrontProvider>
  );
}
```

## Connect your app

- Keep the provider above the panel and the components that register operations. Hooks use current handlers and unregister when the component unmounts.
- For shared services or Zustand, use [modules and context getters](https://github.com/Vinicius-C/smartfront/blob/main/docs/MODULES.md). Pass your configuration to `<SmartfrontProvider config={config}>`.
- A standalone `<SmartChatPanel endpoint="/api/smartfront" />` owns its client. With a provider, set the endpoint on the provider only. Create a separate client per SSR request. Dispose of externally supplied clients yourself.

## Customize chat

`SmartChatPanel` includes history, forms and confirmations. `useSmartChat()` exposes chat state, typed events and controls for a custom UI. `SmartChat` renders an unstyled textarea with native props, refs, `value`, `onValueChange`, `onSend` and `onEvent`.

[Custom UI examples](https://github.com/Vinicius-C/smartfront/blob/main/docs/HEADLESS_CHAT.md) · [Floating panel starter](https://www.npmjs.com/package/smartfront) · [Server setup](https://www.npmjs.com/package/@smartfront/server)
