# Build your own chat UI

Smartfront provides chat behavior independently of presentation. Developers can create the entire interface: input, send/stop buttons, message layout, loading indicators, context/cost display, parameter forms and confirmation dialogs. Calling the controller or framework hooks does not mount components or inject CSS.

`SmartChat` is an optional, unstyled textarea connected to that behavior. It renders only the input. Enter sends; Shift+Enter inserts a newline; composing text with an IME does not send. The input respects busy/disabled state. `SmartChatPanel` is the explicit choice for the complete supplied interface, including history, spinner, context/usage, forms, confirmations and voice.

Existing integrations that used the complete `SmartChat` should use `SmartChatPanel` instead (Angular: `<smart-chat-panel>`). Panel options such as `voice`, `theme`, `title`, `position`, `suggestions` and `showDebug` belong to the panel. The demos and CLI scaffolds use that complete panel. CLI starters wrap it in a floating launcher with close/Escape controls, focus return and an adaptive layout. Closing the widget preserves the mounted panel and its draft.

The initializer creates `smartfront.ui.ts` for its title, launcher text and theme, and `smartfront.css` for scoped appearance changes through `--smartfront-*` variables. These are application-owned files. For a custom headless interface, replace the generated wrapper with your own components and the hooks below; `SmartChat` itself remains input-only.

## Use your own input and design

The examples assume the usual Provider/plugin/DI configuration from [isolated modules](MODULES.md). No Smartfront UI component is required.

React exposes reactive state and bound commands through `useSmartChat()`:

```tsx
import { useState } from 'react';
import { useSmartChat } from '@smartfront/react';

export function MyChat() {
  const chat = useSmartChat();
  const [draft, setDraft] = useState('');
  return <section className="my-chat">
    <ol>{chat.items.map((item) => <li key={item.id}>
      {item.kind === 'action' ? `${item.call.operation}: ${item.status}` : item.text}
    </li>)}</ol>
    <form onSubmit={(event) => { event.preventDefault(); void chat.send(draft); }}>
      <input value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Request" />
      <button disabled={chat.busy}>Send</button>
    </form>
    {chat.busy && <button onClick={chat.cancel}>Stop</button>}
  </section>;
}
```

Vue exposes the same commands, with reactive state in `chat.state`:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { useSmartChat } from '@smartfront/vue';
const chat = useSmartChat();
const state = chat.state;
const draft = ref('');
</script>
<template>
  <form @submit.prevent="chat.send(draft)">
    <input v-model="draft" aria-label="Request" />
    <button :disabled="state.busy">Send</button>
    <button v-if="state.busy" type="button" @click="chat.cancel()">Stop</button>
  </form>
</template>
```

Angular exposes bound commands as `SmartfrontService.chat` and readonly Signal state as `SmartfrontService.state()`:

```ts
import { Component, inject } from '@angular/core';
import { SmartfrontService } from '@smartfront/angular';

@Component({
  standalone: true,
  selector: 'app-chat',
  template: `<form (submit)="$event.preventDefault(); smart.chat.send(draft.value)">
    <input #draft aria-label="Request" />
    <button [disabled]="smart.state().busy">Send</button>
    <button type="button" (click)="smart.chat.cancel()">Stop</button>
  </form>`,
})
export class MyChat { readonly smart = inject(SmartfrontService); }
```

For plain JavaScript/TypeScript or another UI framework, use `createChatController(client)` from `@smartfront/core`. Read `getState()`, subscribe with `subscribe(renderCallback)` and call the same commands. Dispose subscriptions when your UI unmounts; dispose the client only if your integration owns it. React/Vue hooks and Angular state subscriptions already follow their framework lifetimes.

## State, commands and events

| UI behavior | State and command |
| --- | --- |
| Messages, action progress and failures | `items`; `send(text)` |
| Application-authored answers and supplied data | `appendAnswer(content, options?)`, `provideData(name, value)`, `removeData(name)`; `conversationData` |
| Loading and cancellation | `busy`, `activity`; `cancel()` |
| Conversation reset/privacy mode | `guard`; `reset()`, `setGuard(mode)` |
| Missing parameter collection | `parameterForm`; `submitParameters(id, values)`, `cancelParameters(id)` |
| Normal/dangerous confirmation | Action items with `status: 'awaiting_confirm'`; `confirm(id, approved, typedWord?)` |
| Context size and provider accounting | `contextEstimate`, `contextError`, `usage`; `previewContext(draft)`, `scheduleContextPreview(draft)`, `observeContextPreview()` |

The state is an immutable snapshot. React returns these fields directly from the hook, Vue uses `state.value` in script, and Angular uses `state()`. The plain controller uses `getState()`. Snapshots include previews, results, form field definitions/errors and confirmation deadlines so your UI can render every step.

`subscribeEvents(listener)` returns an unsubscribe function and emits typed `ChatEvent` objects for future changes: `message`, `action`, `activity`, `parameters`, `context`, `usage`, `data` and `reset` (conversation items cleared). Action events carry updated items, including status/result changes. Context events carry estimates/errors; `data` events carry the supplied conversation-data snapshot. Read the initial snapshot separately. For example:

```ts
const off = chat.subscribeEvents((event) => {
  if (event.type === 'action') updateMyActionRow(event.item);
  if (event.type === 'parameters') showMyParameterForm(event.form);
});
// Call off() when the custom UI unmounts.
```

In React attach subscriptions in an effect and return the unsubscribe function. In Vue use `onScopeDispose(off)`; in Angular use `DestroyRef.onDestroy(off)`. Event callback failures are logged without changing operation execution.

Custom UI must collect missing fields and respond to pending confirmations. It must also show activity, context-size notices and usage if users need cost visibility. Use `activityLabel`, `contextSummary`, `contextDetails` and `usageSummary` from core for optional text formatting. Sending a message through an input alone does not display responses or dialogs. Validation, provenance, source rechecks, confirmation words/wait times and execution limits remain enforced by the shared engine.

Connect selection/paste/drop controls to `provideData(name, value)` and use `appendAnswer` for application-authored replies or structured output. Operation handlers receive a per-execution chat API as their third argument. Neither method calls a model by itself. See [answers and conversation data](CONVERSATION_OUTPUT.md) for history visibility, privacy and examples.

## Customize the supplied input

- React: `<SmartChat className="my-input" style={styles} value={draft} onValueChange={setDraft} />`. Native textarea attributes, handlers and refs are forwarded. `onSend(message)` reports accepted sends; `onEvent(event)` reports behavior changes. Supply `client` directly or use a Provider.
- Vue: `<SmartChat v-model="draft" class="my-input" :style="styles" @send="onSend" @event="onChatEvent" />`. Native attributes/listeners are forwarded. Supply `client` directly or install the plugin. A component ref exposes `send()` and `focus()`.
- Angular: `<smart-chat [(value)]="draft" inputClass="my-input" [inputStyle]="styles" (sent)="onSend($event)" (chatEvent)="onChatEvent($event)" />`. Configure `placeholder`, `ariaLabel`, `inputId`, `name`, `rows`, `required` and `disabled` as inputs. Supply `client` or use DI. A component reference exposes `send()`.

All inputs support `submitOnEnter: false` to leave Enter behavior to the developer. With fully custom controls, call the headless `send(text)` handler directly.

Inputs never destroy externally supplied clients. Vue and Angular resolve the input's client at mount; remount the input when switching client instances. Provider/plugin/DI configuration and client ownership follow the normal adapter lifecycle.

Optional exported `ParameterFormView`, `ChatProgress`, `ContextStatus` and debug components can be composed into your own layout. Import `@smartfront/ui/styles.css` if you want their default classes styled. `SmartChatPanel` injects those styles automatically. See [parameter forms](PARAMETER_FORMS.md), [context and usage](CONTEXT_AND_USAGE.md) and [operation origin](OPERATION_ORIGIN.md) for the shared behavior.
