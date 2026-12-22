# Help the AI understand your application

The AI's understanding of your project depends on the metadata you provide. Smartfront gives the router and language model the registered operation names, descriptions, parameter schemas and examples, along with selected runtime context and conversation history. Installing the library does not automatically give the chat knowledge of your source code, business rules or every feature in the application.

Good descriptions and representative examples help the chat select the right operation, interpret the user's request and behave as intended. Vague, missing or misleading metadata can lead to incorrect choices, unnecessary questions or unsupported assumptions. Treat metadata as part of the integration and keep it aligned with the functions it exposes.

- Describe what each operation does, when to use it and its important effects. Distinguish similar operations, such as archiving an item versus permanently deleting it.
- Explain each parameter's meaning and any relevant units or formats. Declare types, enums, defaults, optionality and live `source` restrictions in the schema.
- Add a few realistic user requests in `examples`, including common wording, domain terms and languages your users use. Examples are sample requests, not a list of exact phrases users must memorize.
- Supply the live data needed to resolve references and answer questions through context getters. Descriptions explain behavior; context supplies current facts. Fields hidden by `freeText` in strict mode remain unavailable to the AI.
- Keep descriptions and examples concise and specific. More metadata also increases request size; prioritize useful distinctions over long prose or repeated examples.

For example, `description: 'Update item'` gives little guidance. Assuming the existing service archives items without deleting them, expose that behavior explicitly:

```ts
import { defineSmartModule } from '@smartfront/core';
import { catalog } from '../services/catalog';

export const catalogModule = defineSmartModule({
  name: 'catalog',
  actions: {
    archiveItem: {
      description: 'Archive an existing catalog item. Keeps its data; does not permanently delete it.',
      params: {
        itemId: {
          type: 'string',
          description: 'ID of the existing item to archive.',
          source: 'catalog.items.id',
        },
      },
      examples: ['Archive item I-1', 'Mark item I-2 as archived'],
      execute: ({ itemId }) => catalog.archive(itemId),
    },
  },
  contexts: {
    catalog: { get: () => ({ items: catalog.items.map(({ id }) => ({ id })) }) },
  },
});
```

Use the same guidance for explicit operation metadata and optional `@operation` comments (`@description`, `@param` and `@example`). The registration form does not change the importance of the metadata.

Descriptions and examples guide interpretation; they do not enforce business rules or guarantee correct model behavior. Put restrictions in schemas, confirmation settings and existing application authorization and validation. Test representative requests, paraphrases and requests that could match similar operations. Check the selected operation and arguments, then refine metadata when the chat chooses incorrectly. Local parameter forms still derive their controls and requiredness from the declared schema.
