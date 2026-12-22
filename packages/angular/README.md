# @smartfront/angular

Add a chat panel to an Angular 20 app. The injected `SmartfrontService` connects operations to your services and signals. The browser runs your handler after it checks the arguments.

```sh
npm install @smartfront/angular
```

This example needs a backend that accepts `POST /api/smartfront`. Install [@smartfront/server](https://www.npmjs.com/package/@smartfront/server) in the backend project and keep `OPENROUTER_API_KEY` there. Use a same-origin route or a development proxy. Authenticate users before exposing the route.

## Try it in a standalone app

For a minimal `src/main.ts`, use the component below with an `<app-root>` host. In an existing app, add `provideSmartfront` to your current providers and keep your existing bootstrap.

```ts
import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  SmartChatPanel,
  SmartfrontService,
  provideSmartfront,
} from '@smartfront/angular';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [SmartChatPanel],
  template: `
    <p>Count: {{ count() }}</p>
    <smart-chat-panel />
  `,
})
class App {
  readonly count = signal(0);

  constructor() {
    const smart = inject(SmartfrontService);
    smart.context('counter', () => ({ count: this.count() }));
    smart.operation('setCount', ({ value }) => this.count.set(value), {
      description: 'Set the counter to a specific integer',
      examples: ['Set the counter to 5'],
      params: { value: { type: 'integer' } },
    });
  }
}

bootstrapApplication(App, {
  providers: [provideSmartfront({ endpoint: '/api/smartfront' })],
});
```

Ask **“Set the counter to 5”**. The same signal drives the number on the page and the context available to chat.

## Connect your app

- For shared application services, use [module factories](https://github.com/Vinicius-C/smartfront/blob/main/docs/MODULES.md) with `inject(Service)` inside the factory. Pass them in `provideSmartfront({ endpoint, modules })`.
- Registrations in the constructor follow the component's `DestroyRef`. Outside an injection context, pass the owner's `DestroyRef` explicitly.
- Use `provideScopedSmartfront` for a component-local client and dispose of externally supplied clients yourself.

## Customize chat

`<smart-chat-panel />` includes history, forms and confirmations. Use `SmartfrontService.chat` and `state()` for custom controls and typed events. `<smart-chat />` provides an unstyled input with `value` and `valueChange` bindings.

[Custom UI examples](https://github.com/Vinicius-C/smartfront/blob/main/docs/HEADLESS_CHAT.md) · [Floating panel starter](https://www.npmjs.com/package/smartfront) · [Server setup](https://www.npmjs.com/package/@smartfront/server)
