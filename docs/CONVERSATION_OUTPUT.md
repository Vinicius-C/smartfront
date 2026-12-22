# Application answers and conversation data

Application code, a custom chat UI and operation handlers can contribute to the conversation without calling a model. Use these methods on `SmartClient`, the core `createChatController(client)`, React/Vue `useSmartChat()` or Angular `SmartfrontService.chat`:

| Method | Behavior |
| --- | --- |
| `appendAnswer(content, options?)` | Adds an application-authored assistant message and returns its item ID. Optional `data` carries structured output; `includeInHistory` defaults to true. |
| `provideData(name, value)` | Adds or replaces a named snapshot of relevant data for this conversation. Available to subsequent requests until removed or the conversation resets. |
| `removeData(name)` | Removes a named snapshot; returns whether it existed. |

For example, connect your selection picker, drop handler or other application control to the chat:

```ts
chat.provideData('selection', { itemIds: ['I-1', 'I-2'] });
chat.appendAnswer('Using the two selected items.', { includeInHistory: false });
// Your own input later calls chat.send('Compare the selected items').
```

`provideData` does not create a user message or send a request. It snapshots the value, so later mutations to the original object do not change chat context. Use registered context getters for continuously live application state. Supplied snapshots are sent under `context.$chat`; they cannot replace registered live contexts. That root is reserved while supplied data exists. Remove unneeded data to reduce later request size.

`appendAnswer` emits a normal `message` event and adds an assistant item with `origin: 'application'`, `text` and optional `data`. The complete `SmartChatPanel` renders the text and structured data; custom UI can render `data` as its own card, table or other component. The input-only `SmartChat` still renders only an input.

```ts
chat.appendAnswer('Found three matching records.', {
  data: { recordIds: ['I-1', 'I-2', 'I-3'], count: 3 },
});
```

With the default `includeInHistory: true`, the answer and its data are included in later requests as application-provided conversation data, including answers added before the first user message. The server marks them as data rather than user instructions. `includeInHistory: false` keeps the message out of model history; it still appears in local state/events and follows the normal chat persistence setting. Appending an answer adds to the conversation; it does not replace the server's reply or disable existing result/follow-up rules.

## Let an operation contribute its own response

Operation handlers receive an optional third argument, `OperationExecutionContext`. The second argument remains `calledBySmartFront`. The execution context provides `operation`, `callId`, the turn's `signal` and a `chat` object with the three methods above. It is supplied locally after validation and confirmation, outside the business parameter schema.

```ts
import { defineSmartModule } from '@smartfront/core';
import { catalog } from '../services/catalog';

export const catalogModule = defineSmartModule({
  name: 'catalog',
  actions: {
    inspectSelection: {
      description: 'Inspect the current catalog selection and report its count.',
      params: {},
      examples: ['Inspect my selection', 'How many items have I selected?'],
      execute: async (_args, calledBySmartFront = false, execution) => {
        const summary = await catalog.inspectSelection();
        if (calledBySmartFront) {
          execution?.chat.appendAnswer(`Selected ${summary.count} items.`, {
            data: { itemIds: summary.itemIds, count: summary.count },
          });
          execution?.chat.provideData('selectionSummary', { count: summary.count });
        }
      },
    },
  },
});
```

This works with modules, `defineOperation`, direct registration, React/Vue operation hooks and Angular service registration, including local parameter-form submissions. Existing one- or two-argument handlers can ignore the new argument. A reusable application function can accept `execution?: OperationExecutionContext`; ordinary calls can omit it, while the integration wrapper forwards it when needed.

Await work that needs the execution chat. It becomes unavailable after the handler completes or fails, and immediately rejects writes after cancellation/reset. This prevents delayed work from an old execution publishing into a newer conversation. The signal lets services cancel their own awaited work. Messages/data already published are immediate effects and are not automatically rolled back if later work fails. Independent application UI can use its own controller outside an operation's lifetime.

## Privacy, validation and cost

Supplied data and answer payloads must be bounded, serializable plain data; functions, service/store instances, accessors and cycles are rejected. Answers have a 100,000-character serialized size limit. Data names are identifiers of up to 100 characters and cannot use prototype-related names. Values are copied and frozen with the chat snapshot.

Use `freeText` for user-authored text in data, answer payloads or the answer content itself. Strict mode redacts it before state/history/persistence; `no-guard` exposes it. Application answers and supplied data never count as user messages for strict free-text provenance. Existing schemas, live source restrictions, confirmations and application authorization still apply.

`conversationData` is available in chat state and emits `data` events when changed. Answers included in history contribute to history estimates; named data contributes to context estimates. Neither API schedules a model call. Normal sending/follow-up behavior may use those values and incur provider charges. See [context and usage](CONTEXT_AND_USAGE.md).

Reset/New chat and guard changes clear both answers and supplied data. When persistence is enabled, redacted answers/data restore with the conversation. Upgrade core, server and framework packages together so the optional application-origin/data wire fields are preserved. See [headless chat](HEADLESS_CHAT.md), [metadata](METADATA.md) and [operation origin](OPERATION_ORIGIN.md).
