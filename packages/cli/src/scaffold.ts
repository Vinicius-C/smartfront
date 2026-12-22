import ts from 'typescript';
import { widgetFiles } from './widget';
export type Framework = 'react' | 'vue' | 'angular';
export interface PlannedFile { path: string; content: string; before?: string }
const example = `import { defineSmartModule } from '@smartfront/core';

// Import existing services/store APIs here. Only explicitly declared operations are exposed.
export default defineSmartModule({
  name: 'example',
  actions: {
    currentTime: {
      description: 'Read the current time',
      examples: ['What time is it?'],
      params: {},
      execute: () => ({ time: new Date().toISOString() }),
    },
  },
  contexts: { app: { get: () => ({ today: new Date().toISOString().slice(0, 10) }) } },
});
`;
const config = `import { defineSmartfront } from '@smartfront/core';
import example from './modules/example.smartfront';

export default defineSmartfront({
  endpoint: '/api/smartfront',
  guard: 'strict',
  modules: [example],
});
`;
export function bootstrapGuide(framework: Framework): string {
  if (framework === 'react') return "Import `{ Smartfront }` from `./smartfront/Smartfront` and wrap `<App />` once with `root.render(<Smartfront><App /></Smartfront>)`. In a Next.js server layout, render the wrapper around `{children}` and put `'use client'` first in `Smartfront.tsx`.";
  if (framework === 'vue') return "Import `config` from `./smartfront/smartfront.config` and `{ Smartfront }` from `@smartfront/vue`. Call `app.use(Smartfront, config)` after installing your store plugins. Import `SmartfrontChat` from `./smartfront/SmartfrontChat.vue` and render `<SmartfrontChat />` in the root template.";
  return "Import `config` from `./smartfront/smartfront.config` and `{ provideSmartfront }` from `@smartfront/angular`. Add `provideSmartfront(config)` to the application providers. Import `SmartfrontIntegration` from `./smartfront/smartfront.component` into the root standalone component and render `<smartfront-integration />`.";
}
export function scaffold(framework: Framework): PlannedFile[] {
  return [
    { path: 'src/smartfront/smartfront.config.ts', content: config },
    { path: 'src/smartfront/modules/example.smartfront.ts', content: example },
    ...widgetFiles(framework),
    { path: 'smartfront.setup.md', content: setupGuide(framework) },
  ];
}
function setupGuide(framework: Framework): string {
  return `# Smartfront ${framework} setup

The frontend uses \`@smartfront/core\` and \`@smartfront/${framework}\`. Chat also needs a backend route that calls the model.

## 1. Connect the app

${bootstrapGuide(framework)}

The floating **Ask Smartfront** launcher opens the chat panel. Closing it keeps
the conversation and draft. Escape returns focus to the launcher.

## 2. Connect the server

Install [@smartfront/server](https://www.npmjs.com/package/@smartfront/server)
in the backend project. Set \`OPENROUTER_API_KEY\` in the server environment.
Keep credentials out of the browser and source control.

Mount \`createNodeHandler\` in Node.js or Express, or use \`createFetchHandler\`
in a Fetch route. The generated client sends \`POST /api/smartfront\`.
If your backend runs on another port, proxy that path or update \`endpoint\`
in \`src/smartfront/smartfront.config.ts\`.

Before deploying, authenticate requests, limit usage per user and enforce
permissions in each application API.

## 3. Try the integration

Use **“What time is it?”** in **Ask Smartfront**. The server interprets
the request and the browser runs the example operation.

Edit \`src/smartfront/modules/example.smartfront.ts\` to call your existing
services or store. Provide short descriptions and examples, read selected
live values through context getters and mark user-written text with \`freeText()\`.

## Customize the interface

- Edit \`src/smartfront/smartfront.ui.ts\` for the title, launcher text and theme.
- Edit \`src/smartfront/smartfront.css\` for colors, size and position.
- Set operation \`examples\` to suggest requests in the panel.
- Use \`useSmartChat()\` in React or Vue, or \`SmartfrontService.chat\` in Angular,
  for custom controls. \`SmartChat\` is an unstyled input. \`SmartChatPanel\`
  provides the complete interface.

## Prompt for a coding assistant

Replace \`{feat}\` with a feature and a request someone might type, such as *filtering the task list when I say “show completed tasks”*.

\`\`\`text
Implement Smartfront for {feat} in this app.

Inspect the existing UI, store, API and authentication first.
Call the feature's existing handlers from a defineSmartModule()
module. Expose only the operations this feature needs, with typed
parameters, clear descriptions and example requests.
Expose minimal live context, validate IDs against current data
and wrap user-written text in freeText(). Keep strict mode on.
Ask for confirmation before destructive changes.

Reuse the existing Smartfront client or mount SmartChatPanel
once with the app's framework adapter. Connect its endpoint to
an authenticated @smartfront/server POST route. Keep the model
key on the server and enforce permissions in the feature API.

Test a successful request, missing or invalid input, denied
access and cancellation. Run the project's checks. Show the
changed files, required environment variable names and one
request I can try. Never include real secrets.
\`\`\`
`;
}
/** Only the small, recognized React bootstrap is changed. Other entry shapes receive instructions. */
export function reactBootstrap(content: string): string | undefined {
  if (content.includes('Smartfront')) return;
  const source = ts.createSourceFile('main.tsx', content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const imports = source.statements.filter(ts.isImportDeclaration);
  if (!imports.some(importsApp) || !imports.some(importsCreateRoot)) return;
  const roots = rootVariables(source);
  const renders = source.statements.filter(ts.isExpressionStatement).map((statement) => statement.expression).filter(ts.isCallExpression).filter((call) => isRootRender(call, roots));
  if (renders.length !== 1 || renders[0].arguments.length !== 1) return;
  if (!ts.isJsxElement(renders[0].arguments[0]) && !ts.isJsxSelfClosingElement(renders[0].arguments[0])) return;
  const nodes: ts.JsxSelfClosingElement[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === 'App' && !node.attributes.properties.length) nodes.push(node);
    ts.forEachChild(node, visit);
  };
  visit(renders[0].arguments[0]);
  if (nodes.length !== 1) return;
  const app = nodes[0]; const insertion = imports[imports.length - 1].getEnd();
  const changes = [
    { start: app.getStart(source), end: app.getEnd(), text: `<Smartfront>${app.getText(source)}</Smartfront>` },
    { start: insertion, end: insertion, text: "\nimport { Smartfront } from './smartfront/Smartfront';" },
  ].sort((a, b) => b.start - a.start);
  return changes.reduce((text, change) => text.slice(0, change.start) + change.text + text.slice(change.end), content);
}
function importsApp(node: ts.ImportDeclaration): boolean {
  if (!ts.isStringLiteral(node.moduleSpecifier) || node.moduleSpecifier.text !== './App' || node.importClause?.isTypeOnly) return false;
  if (node.importClause?.name?.text === 'App') return true;
  const bindings = node.importClause?.namedBindings;
  return !!bindings && ts.isNamedImports(bindings) && bindings.elements.some((element) => element.name.text === 'App' && !element.isTypeOnly);
}
function importsCreateRoot(node: ts.ImportDeclaration): boolean {
  if (!ts.isStringLiteral(node.moduleSpecifier) || node.moduleSpecifier.text !== 'react-dom/client' || node.importClause?.isTypeOnly) return false;
  const bindings = node.importClause?.namedBindings;
  return !!bindings && ts.isNamedImports(bindings) && bindings.elements.some((element) => element.name.text === 'createRoot' && !element.propertyName && !element.isTypeOnly);
}
function rootVariables(source: ts.SourceFile): Set<string> {
  const roots = new Set<string>();
  for (const statement of source.statements.filter(ts.isVariableStatement)) {
    if (!(statement.declarationList.flags & ts.NodeFlags.Const)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer && isCreateRoot(declaration.initializer)) roots.add(declaration.name.text);
    }
  }
  return roots;
}
function isCreateRoot(node: ts.Node): boolean {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'createRoot';
}
function isRootRender(call: ts.CallExpression, roots: Set<string>): boolean {
  const access = call.expression;
  if (!ts.isPropertyAccessExpression(access) || access.name.text !== 'render') return false;
  return isCreateRoot(access.expression) || ts.isIdentifier(access.expression) && roots.has(access.expression.text);
}
