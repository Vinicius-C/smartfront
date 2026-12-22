import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmCli = process.env.npm_execpath ?? resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
const artifacts = resolve(root, '.artifacts/packs'); mkdirSync(artifacts, { recursive: true });
const names = ['core', 'ui', 'server', 'react', 'vue', 'vite', 'cli', 'angular'];
const tarballs = [];
function execute(args, cwd = root) {
  const result = spawnSync(process.execPath, [npmCli, ...args], { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `Command failed: ${args[0]}`);
  return result.stdout;
}
for (const name of names) {
  const directory = resolve(root, `packages/${name}${name === 'angular' ? '/dist' : ''}`);
  const manifest = JSON.parse(readFileSync(resolve(directory, 'package.json'), 'utf8'));
  if (manifest.private) throw new Error(`${manifest.name} is private`);
  const output = JSON.parse(execute(['pack', directory, '--json', '--pack-destination', artifacts]));
  // npm 12 returns an object keyed by package name; older npm releases return an array.
  const packed = Array.isArray(output) ? output[0] : (output[manifest.name] ?? Object.values(output)[0]);
  if (!packed?.files) throw new Error(`Unexpected npm pack --json output for ${manifest.name}`);
  for (const file of packed.files) {
    if (/(?:^|\/)\.env(?:\.|$)|node_modules|(?:^|\/)src\//.test(file.path)) throw new Error(`Unexpected published file: ${file.path}`);
  }
  for (const required of ['README.md', 'LICENSE']) if (!packed.files.some((file) => file.path === required)) throw new Error(`Missing ${required} in ${manifest.name}`);
  if (manifest.exports?.['.']) {
    for (const field of ['types', 'import']) {
      const target = manifest.exports['.'][field] ?? manifest.exports['.'].default;
      if (!target || !existsSync(resolve(directory, target))) throw new Error(`Missing ${field} entry in ${manifest.name}`);
    }
  }
  tarballs.push(resolve(artifacts, packed.filename)); console.log(`${manifest.name}: ${packed.files.length} package files checked`);
}
const consumer = resolve(root, '.artifacts/consumer'); mkdirSync(consumer, { recursive: true });
writeFileSync(resolve(consumer, 'package.json'), JSON.stringify({ name: 'smartfront-packed-consumer', private: true, type: 'module', dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1', vue: '^3.5.0', '@angular/core': '~20.3.33', '@angular/common': '~20.3.33', '@angular/compiler': '~20.3.33', rxjs: '^7.8.2' } }));
execute(['install', '--ignore-scripts', '--no-audit', '--no-fund', ...tarballs], consumer);
writeFileSync(resolve(consumer, 'smoke.mjs'), `
import '@angular/compiler';
import { SmartClient, createChatController, freeText, defineSmartModule, defineSmartfront } from '@smartfront/core';
import { createFetchHandler } from '@smartfront/server';
import { SmartChat as ReactInput, SmartChatPanel as ReactChat } from '@smartfront/react';
import { SmartChat as VueInput, SmartChatPanel as VueChat } from '@smartfront/vue';
import { SmartChat as AngularInput, SmartChatPanel as AngularChat } from '@smartfront/angular';
import { smartfront } from '@smartfront/vite';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
if (!VueChat || !AngularChat || !VueInput || !AngularInput || !smartfront || !createFetchHandler || !freeText) throw new Error('Missing public exports');
renderToString(createElement(ReactChat, { endpoint: '/chat' }));
const module = defineSmartModule({ name: 'packed', actions: { noop: { description: 'Noop', execute: () => {} } }, contexts: { selected: { get: () => ({ value: freeText('private') }) } } });
const config = defineSmartfront({ endpoint: '/chat', modules: [module] });
const client = new SmartClient(config);
const controller = createChatController(client);
if (typeof controller.subscribeEvents !== 'function' || typeof controller.submitParameters !== 'function') throw new Error('Missing headless behavior');
const inputHtml = renderToString(createElement(ReactInput, { client, className: 'custom-input' }));
if (!inputHtml.startsWith('<textarea') || inputHtml.includes('sf-chat')) throw new Error('SmartChat must be input-only');
if (client.registry.getAvailableOperations().length !== 1) throw new Error('Packed core failed');
client.destroy();
if (client.registry.getAvailableOperations().length) throw new Error('Packed module cleanup failed');
renderToString(createElement((await import('@smartfront/react')).SmartfrontProvider, { config }, createElement(ReactChat)));
let calledFromSmartfront = false;
const formClient = new SmartClient({ endpoint: '/chat', modules: [defineSmartModule({ name: 'form', actions: {
  create: { description: 'Create', params: { quantity: { type: 'integer', input: 'number' } }, execute: ({ quantity }, calledBySmartFront = false, execution) => {
    calledFromSmartfront = calledBySmartFront; execution?.chat.appendAnswer('Created', { data: { quantity } }); execution?.chat.provideData('created', { quantity }); return { quantity };
  } }
} })], transport: async () => ({ protocolVersion: 1, intent: 'action', reply: 'Complete the form.', actions: [], local: true,
  pending: { operation: 'create', args: {}, missing: ['quantity'], form: true } }) });
await formClient.send('create');
const form = formClient.getState().parameterForm;
if (!form || !await formClient.submitParameters(form.id, { quantity: '2' })) throw new Error('Packed form submission failed');
if (!calledFromSmartfront) throw new Error('Packed operation origin flag failed');
if (formClient.getState().conversationData.created?.quantity !== 2) throw new Error('Packed operation chat data failed');
if (!formClient.getState().items.some((item) => item.kind === 'assistant' && item.origin === 'application' && item.text === 'Created')) throw new Error('Packed appended answer failed');
formClient.destroy();
console.log('Packed SDK imports and React SSR passed.');
`);
const result = spawnSync(process.execPath, ['smoke.mjs'], { cwd: consumer, stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
writeFileSync(resolve(consumer, 'module-types.ts'), `
import { defineSmartModule } from '@smartfront/core';
defineSmartModule({ name: 'typed', actions: { run: {
  description: 'Run', params: { amount: { type: 'integer', default: 1, input: 'number' }, column: { enum: ['todo', 'done'], input: 'select' }, extra: { type: 'number', required: false, input: { type: 'text', label: 'Optional quantity' } } },
  execute: ({ amount, column, extra }, calledBySmartFront = false, execution) => {
    const n: number = amount; const choice: 'todo' | 'done' = column; const optional: number | undefined = extra;
    // @ts-expect-error Enum values cannot be assigned to numbers.
    const invalid: number = column;
    const origin: boolean = calledBySmartFront;
    execution?.chat.appendAnswer('Received', { data: { amount } }); execution?.chat.provideData('quantity', amount);
    return [n, choice, optional, invalid, origin];
  }
} } });
`);
const typecheck = spawnSync(process.execPath, [resolve(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict', '--skipLibCheck', '--target', 'ES2022', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', 'module-types.ts'], { cwd: consumer, stdio: 'inherit' });
if (typecheck.status !== 0) process.exit(typecheck.status ?? 1);
