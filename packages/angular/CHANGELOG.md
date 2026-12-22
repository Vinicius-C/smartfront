# @smartfront/angular

## 0.2.3

### Patch Changes

- Starting a public repo
- 5794b81: Link each package to its GitHub source and document how to connect the browser to a Smartfront server. The CLI setup guide includes a reusable prompt for adding an operation to an existing feature.
- Updated dependencies
- Updated dependencies [5794b81]
  - @smartfront/core@0.2.3
  - @smartfront/ui@0.2.3

## 0.2.1

### Patch Changes

- Align the SDK packages and internal dependencies at 0.2.1 alongside the CLI patch release.
- Updated dependencies
  - @smartfront/core@0.2.1
  - @smartfront/ui@0.2.1

## 0.2.0

### Minor Changes

- Split the SDK into independently publishable packages with operation terminology, isolated clients, shared confirmation safeguards and a deployable backend.
- Add declarative integration modules and config with per-client factories, live bounded contexts and lifecycle cleanup. React accepts Provider config; Vue resolves factories in app context; Angular resolves options/module factories in DI. Existing operation APIs share the same execution engine. Duplicate operation/context registrations now fail explicitly instead of replacing earlier registrations.

  Generate reviewed framework scaffolds with CLI dry runs, package-manager dependency installation and opt-in AST-based React bootstrap integration. Document additive integration with existing stores/services and explicit bridges for component-local state.
- Collect typed operation parameters locally when a single operation is confidently identified, bypassing the extraction LLM and model result follow-up. Generate controls from schema types, preserve optionality/defaults and support per-parameter input overrides. Keep previews, provenance, live validation, confirmations and cancellation in the shared executor, with ready-made forms in all three adapters and local result rendering.
- Support an optional calledBySmartFront second argument on operation handlers. The shared executor supplies true after validation and confirmation, including local form submissions. Forward the argument through framework adapters without adding model-controlled parameters or changing business argument objects. Existing functions can default it to false for ordinary UI calls and choose modal/toast behavior accordingly.

### Patch Changes

- Updated dependencies
  - @smartfront/core@0.2.0
  - @smartfront/ui@0.2.0
