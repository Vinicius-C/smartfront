# Optional calledBySmartFront argument

Operation handlers accept an optional second argument named `calledBySmartFront`. Default it to false in your function. Smartfront passes true only when the shared executor actually invokes that handler, including direct routing, LLM-proposed operations and local parameter-form submissions.

An optional third `OperationExecutionContext` argument supplies the turn's abort signal and chat methods for appending answers or providing relevant data. The second argument and business arguments keep their existing meaning. See [application answers and conversation data](CONVERSATION_OUTPUT.md).

```ts
// Existing application function: ordinary UI calls keep the default behavior.
export async function createTask(title: string, calledBySmartFront = false) {
  const task = await tasks.create(title);
  if (calledBySmartFront) showTaskModal(task);
  else showToast('Task created');
}
```

```ts
// Separate Smartfront integration file:
import { defineSmartModule } from '@smartfront/core';
import { createTask } from '../services/tasks';

export default defineSmartModule({
  name: 'tasks',
  actions: {
    createTask: {
      description: 'Create a task',
      params: { title: { type: 'free-text' } },
      execute: ({ title }, calledBySmartFront = false) =>
        createTask(title, calledBySmartFront),
    },
  },
});
```

`createTask('Manual task')` uses a toast. A Smartfront execution forwards true and opens the modal. For an existing function accepting `(args, calledBySmartFront = false)`, you can use `execute: existingFunction` directly. For methods that depend on `this`, use a wrapper that calls the original object method and forwards the flag. For functions with several positional arguments, forward it as their final optional argument.

The same second argument is typed and supported in `defineOperation`, `client.registerOperation`, React/Vue `useSmartOperation` and Angular `SmartfrontService.operation`. Existing one-argument handlers can continue ignoring it. `OperationHandler<Args>` is the public handler type; without a default initializer its second argument has type `boolean | undefined`, and with `calledBySmartFront = false` the callback sees a boolean.

Do not add this marker to `params`. It is supplied locally at invocation, never requested in a form or selected by the model. It does not change the business argument object, schema, wire protocol or persisted action arguments. A model/form field with the same name cannot override the second argument. If the function calls another service that needs the distinction, forward the argument explicitly.

The flag is a UI behavior signal, not an authorization credential. Opening a form, generating a preview or waiting for confirmation does not invoke the operation. Validation and confirmation still run first, and cancellation prevents the invocation entirely.
