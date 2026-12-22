# Context size, activity and usage

The optional React, Vue and Angular `SmartChatPanel` components show a rotating activity indicator while waiting for a response or running an operation. The text distinguishes preparing context, waiting for a response, executing and waiting for confirmation. Stop cancels the turn; the animation ends on completion, cancellation or failure. Reduced-motion preferences disable animation. The server currently returns complete responses, so the waiting indicator does not imply streamed output or model reasoning.

For [fully custom UI](HEADLESS_CHAT.md), render that feedback from `activity`, `busy`, `contextEstimate`, `contextError` and `usage`, or subscribe to the corresponding typed events. `SmartChat` is only an unstyled input and does not display a spinner, messages or accounting. The display descriptions below refer to `SmartChatPanel`; headless integrations receive the same underlying behavior and data.

Before sending, expand **Context estimate** to see app data, conversation history, operation schemas and the contribution of each registered context. Previews run locally after privacy redaction and never call a model. They refresh when registrations change, the composer receives focus or its draft changes; **Refresh context** reads current getters explicitly. Sending always reads a fresh snapshot. Invalid contexts show an error and cannot be sent.

The estimate uses serialized UTF-8 bytes divided by four. It measures the browser request, including scoped data that may later be omitted. It is a rough size indicator, not a model tokenizer, context-window percentage or price quote. The server adds system instructions and selects schemas/contexts, and retries can add further input.

Requests estimated at 8,000 tokens or more show a notice about increased model costs. Configure the notice threshold on the client or framework provider:

```ts
const config = defineSmartfront({
  endpoint: '/api/smartfront',
  modules,
  contextWarningTokens: 8_000,
  historyLimit: 30,
});
```

**New chat** clears conversation history and the latest turn's accounting. Registered app data remains available. To reduce app context, expose selected fields and bounded collections through getters, and scope contexts to operation names or groups. The server sends global and relevant scoped contexts to the language model; questions receive all contexts by default (`questionContexts: 'scoped'` changes that). The normal usage response lists context names selected or omitted, without exposing raw values. Exceeding the server's `maxContextChars` limit also displays a truncation notice.

After a response, chat shows provider-reported model input/output tokens and charges, including extraction retries and subsequent rounds in that turn. Router charges appear separately. This works with server debug mode disabled. Missing accounting is shown as unavailable; no language-model call does not imply free routing. OpenRouter reports `usage.cost` in credits; see its [usage accounting documentation](https://openrouter.ai/docs/cookbook/administration/usage-accounting). Custom providers should preserve those cost units when supplying the same field. Very small reported charges remain visible rather than rounding to zero.

Usage is available on `ChatResponse.usage` and `ChatState.usage`; estimates and activity are on `ChatState.contextEstimate` and `ChatState.activity`. Headless integrations can use `previewContext(draft)`, `scheduleContextPreview(draft)` and `observeContextPreview()` (returns cleanup). Only estimates, counts, selected names and reported accounting enter this UI; API keys and full debug exchanges remain server-side unless debug mode is explicitly enabled.

The latest successful responses provide accounting, not a billing ledger: cancelled or failed provider requests may still incur charges without returning usage. Check the provider's accounting for final billing. This UI does not perform automatic paid summarization or extra accounting requests.
