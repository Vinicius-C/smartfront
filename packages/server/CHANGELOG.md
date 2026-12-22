# @smartfront/server

## 0.2.3

### Patch Changes

- Starting a public repo
- 5794b81: Link each package to its GitHub source and document how to connect the browser to a Smartfront server. The CLI setup guide includes a reusable prompt for adding an operation to an existing feature.
- Updated dependencies
- Updated dependencies [5794b81]
  - @smartfront/core@0.2.3

## 0.2.1

### Patch Changes

- Align the SDK packages and internal dependencies at 0.2.1 alongside the CLI patch release.
- Updated dependencies
  - @smartfront/core@0.2.1

## 0.2.0

### Minor Changes

- Split the SDK into independently publishable packages with operation terminology, isolated clients, shared confirmation safeguards and a deployable backend.
- Collect typed operation parameters locally when a single operation is confidently identified, bypassing the extraction LLM and model result follow-up. Generate controls from schema types, preserve optionality/defaults and support per-parameter input overrides. Keep previews, provenance, live validation, confirmations and cancellation in the shared executor, with ready-made forms in all three adapters and local result rendering.

### Patch Changes

- Updated dependencies
  - @smartfront/core@0.2.0
