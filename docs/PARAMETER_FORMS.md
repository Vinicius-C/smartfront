# Typed local parameter forms

When the router resolves an operation and all its parameters, Smartfront executes it without the extraction LLM. Otherwise the model first interprets the conversation and fills parameters the user already supplied. For example, "list all test tasks" can run with `text: "test"` instead of asking the user to re-enter the filter. Optional values that Jev confidently determines are absent stay omitted, with schema defaults applied normally. Extracted arguments still pass type, enum, live source and free-text provenance validation; model-extracted actions retain normal result follow-ups.

If interpretation still leaves a confidently identified single operation with missing or ambiguous values, Smartfront produces `parameterForm` state. The optional React, Vue and Angular `SmartChatPanel` components render that form automatically. Custom UI collects values with the same state and `submitParameters`/`cancelParameters` handlers; the input-only `SmartChat` does not mount a form. See [headless chat](HEADLESS_CHAT.md). Submitting the form executes that operation locally and exposes its result, without an LLM follow-up. Questions, ambiguous operation intent and responses containing several operations retain the existing model pipeline.

The Jev decision call still identifies the intent. The default single-operation thresholds remain operation probability at least `0.75` and multiple-operation probability at most `0.3`, configurable through existing Jev options. An exact operation name can also be selected by the offline lexical router; operations with parameters still go through interpretation. A custom router can explicitly return `direct: { operation, args, complete: false, form: true }` to request a form immediately. Low confidence alone, or merely having one operation in the catalog, does not authorize execution.

## Collecting parameters through chat

Set `autoParameterForms: false` in the client configuration to have the model ask follow-up questions for missing or ambiguous parameters, including free text, numbers, dates and unresolved choices. This works with `SmartClient`, `defineSmartfront` and all framework adapters:

```ts
const config = defineSmartfront({
  endpoint: '/api/smartfront',
  modules: [reportsModule],
  autoParameterForms: false,
});
```

The flag defaults to `true`. To enforce chat collection for every client, set the same option on `createSmartfront`, `createNodeHandler` or `createFetchHandler`:

```ts
const server = createSmartfront({
  apiKey: process.env.OPENROUTER_API_KEY!,
  autoParameterForms: false,
});
```

Either a client or server value of `false` disables parameter forms, including explicit custom-router `form: true` selections. Missing values go through model interpretation and remain pending across chat messages. Existing pending forms restored with the client flag disabled resume through chat. Fully resolved, validated router decisions still execute directly; validation, free-text provenance, previews and confirmations remain enforced. This controls parameter collection rather than form visibility.

## Exposing an operation

```ts
import { defineSmartModule } from '@smartfront/core';
import { reports } from '../services/reports';

export default defineSmartModule({
  name: 'reports',
  actions: {
    createReport: {
      description: 'Create a report',
      params: {
        title: { type: 'free-text' },
        copies: { type: 'integer', default: 1 },
        budget: { type: 'number', required: false },
        format: { enum: ['pdf', 'csv'] },
        notes: { type: 'free-text', required: false, input: 'textarea' },
        dueDate: {
          type: 'string', required: false,
          input: { type: 'date', label: 'Due date', placeholder: 'Optional' },
        },
      },
      preview: ({ title, copies }) => `Create ${copies} copies of ${title}`,
      execute: (args) => reports.create(args),
    },
  },
});
```

The same `input` property works with `registerOperation`, `defineOperation` and the existing registration hooks. It is normalized and validated with the rest of the metadata. The Kanban integration modules demonstrate date and textarea overrides without changes to their stores.

## Default controls

| Declared parameter | Default control |
| --- | --- |
| `string`, `free-text` | Text input |
| `number` | Number input with arbitrary decimal step |
| `integer` | Number input with step 1 |
| `boolean` | Yes/No select; optional values can remain unset and false is a valid answer |
| Scalar enum or `source` list | Select |
| Array with a `source` list | Multiple select |
| `string[]`, `number[]` without a list | Textarea accepting comma/newline-separated items |

`required: false` produces a non-required control. An omitted optional value stays absent unless the schema declares a default. Defaults and resolved values prefill the form. All declared fields are available for review, including closed values, when an operation needs a form.

Source selects display each item's `label`, `displayName`, `name`, `title` or `fullName` (in that order) from local context, while submitting its original source value. Duplicate names include the source value to distinguish them; items without a name fall back to that value. Local labels can show `freeText()` names in strict mode without sending those names to the AI or treating them as user-authored parameters. Enum labels expand camel case, underscores and hyphens into readable words; their submitted values stay unchanged. This applies to single and multiple selects across all adapters and headless forms.

Override controls with a string or `{ type, label?, placeholder? }`. Supported controls are `text`, `textarea`, `number`, `select`, `checkbox`, `date`, `datetime-local`, `email`, `url` and `tel`. Select overrides need an enum, boolean or source list to offer choices. A required boolean checkbox override starts at false; false remains valid. An optional untouched checkbox stays omitted. Array controls always produce arrays of the declared element type after validation.

Defaults are derived from the operation's runtime parameter schema, which also types `execute` in TypeScript. JavaScript does not retain a function's TypeScript parameter annotations at runtime; importing an existing function does not expose its types through reflection. Supply its parameter schema when exposing it. An input override changes presentation, while the declared type remains authoritative: `type: 'integer', input: 'text'` still rejects fractional values. HTML date/email controls help entry; domain-specific business rules remain in the existing application service.

## Execution and lifecycle

The client validates submitted values with the existing type, enum, live source and provenance validator. Only fields supplied through the form count as new user text. Suggested free text is not automatically trusted. Previews, ordinary confirmations, dangerous typed words/waits and the post-confirmation live validation still run through the existing executor. No operation is executed just by opening the form.

Forms can be cancelled. A new message, reset, guard change or client destruction removes the active form. Form identities prevent duplicate or stale submissions, and removed/replaced operation registrations cannot execute an old form. Persisted pending forms rebuild against current registrations on reload. A running operation still follows normal cancellation rules.

Form-submitted handlers receive the same optional second `calledBySmartFront` argument as other Smartfront executions. The executor supplies true; the marker is never rendered as a parameter field. [Operation origin examples](OPERATION_ORIGIN.md).

Headless integrations can read `client.getState().parameterForm`, call `await client.submitParameters(form.id, values)` and cancel with `client.cancelParameters(form.id)`. Submission returns false for validation errors, stale identities, cancellation or operation failure; validation errors remain in `parameterForm.errors` for correction. React Context, Vue injection and Angular DI continue to use the same per-client state.

The optional wire fields `pending.form` and response `local` use protocol version 1. Upgrade server and client together to render local forms and suppress unnecessary result follow-ups. Existing clients without form rendering do not gain this behavior automatically. Diagnostics record extraction calls and whether the remaining parameters required a form; fully resolved router decisions and explicit form selections show that the LLM was skipped.
