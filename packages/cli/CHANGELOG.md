# smartfront

## 0.2.3

### Patch Changes

- Starting a public repo
- 5794b81: Link each package to its GitHub source and document how to connect the browser to a Smartfront server. The CLI setup guide includes a reusable prompt for adding an operation to an existing feature.

## 0.2.2

### Patch Changes

- Generate a complete styled floating assistant for React, Vue and Angular instead
  of a bare input. Include a launcher, keyboard close/focus behavior, retained draft
  and conversation state, starter prompts, adaptive sizing and application-owned UI
  settings and CSS for customization.

## 0.2.1

### Patch Changes

- Allow an explicit package manager with `init --package-manager npm|pnpm|yarn|bun`.
  Check that the selected manager is available before asking to install dependencies,
  and report recovery commands when it is missing. Launch Windows package-manager
  shims without deprecated shell argument concatenation.

## 0.2.0

### Minor Changes

- Split the SDK into independently publishable packages with operation terminology, isolated clients, shared confirmation safeguards and a deployable backend.
- Add declarative integration modules and config with per-client factories, live bounded contexts and lifecycle cleanup. React accepts Provider config; Vue resolves factories in app context; Angular resolves options/module factories in DI. Existing operation APIs share the same execution engine. Duplicate operation/context registrations now fail explicitly instead of replacing earlier registrations.

  Generate reviewed framework scaffolds with CLI dry runs, package-manager dependency installation and opt-in AST-based React bootstrap integration. Document additive integration with existing stores/services and explicit bridges for component-local state.
