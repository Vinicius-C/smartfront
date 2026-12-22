#!/usr/bin/env node
import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { bootstrapGuide, reactBootstrap, scaffold, type Framework, type PlannedFile } from './scaffold';
import { detectPackageManager, ensurePackageManager, installDependencies, managerOverride, type PackageManager } from './packageManager';

interface Manifest { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; packageManager?: string }
async function exists(path: string): Promise<boolean> { try { await access(path); return true; } catch { return false; } }
function detectFramework(deps: Record<string, string>): Framework {
  if (deps['@angular/core']) return 'angular';
  if (deps.vue) return 'vue';
  if (deps.react) return 'react';
  throw new Error('No React, Vue or Angular dependency detected.');
}
async function planBootstrap(dir: string, framework: Framework, files: PlannedFile[]): Promise<void> {
  if (framework === 'react') {
    const path = 'src/main.tsx';
    if (await exists(resolve(dir, path))) {
      const before = await readFile(resolve(dir, path), 'utf8'); const content = reactBootstrap(before);
      if (content) { files.push({ path, before, content }); return; }
    }
  }
  console.log(`Bootstrap requires a manual change: ${bootstrapGuide(framework)}`);
}
async function confirm(): Promise<boolean> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await prompt.question('Apply this plan? [y/N] ')).toLowerCase() === 'y'; }
  finally { prompt.close(); }
}
async function applyFiles(dir: string, files: PlannedFile[]): Promise<void> {
  for (const file of files) {
    const target = resolve(dir, file.path);
    if (file.before !== undefined && await readFile(target, 'utf8') !== file.before) throw new Error(`File changed since preview: ${file.path}`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.content, { flag: file.before === undefined ? 'wx' : 'w' });
  }
}
async function doctor(dir: string, framework: Framework, deps: Record<string, string>): Promise<void> {
  console.log(`Framework: ${framework}. Adapter: ${deps[`@smartfront/${framework}`] ?? 'missing'}.`);
  console.log(await exists(resolve(dir, 'smartfront.setup.md')) ? 'Setup guide found.' : 'Run smartfront init for setup guidance.');
  if (!deps[`@smartfront/${framework}`]) process.exitCode = 1;
}
function printPlan(files: PlannedFile[], manager: string, missing: string[]): void {
  for (const file of files) console.log(`${file.before === undefined ? 'CREATE' : 'UPDATE'} ${file.path}\n${file.content}`);
  console.log(`Dependencies: ${missing.length ? `${manager} ${manager === 'npm' ? 'install' : 'add'} ${missing.join(' ')}` : 'already installed'}.`);
}
async function applyPlan(dir: string, files: PlannedFile[], manager: PackageManager, missing: string[]): Promise<void> {
  if (process.argv.includes('--dry-run')) return;
  const skipInstall = process.argv.includes('--skip-install');
  if (!skipInstall) ensurePackageManager(manager, dir, missing);
  if (!process.argv.includes('--yes') && !await confirm()) return;
  if (!skipInstall) installDependencies(manager, missing, dir);
  await applyFiles(dir, files);
  console.log('Smartfront integration created. See smartfront.setup.md for bootstrap and backend setup.');
}
async function main(): Promise<void> {
  const command = process.argv[2]; const dir = process.cwd();
  const pkg = JSON.parse(await readFile(resolve(dir, 'package.json'), 'utf8')) as Manifest;
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }; const framework = detectFramework(deps);
  if (command === 'doctor') {
    await doctor(dir, framework, deps);
    return;
  }
  if (command !== 'init') throw new Error('Usage: smartfront init [--yes] [--dry-run] [--skip-install] [--integrate] [--package-manager npm|pnpm|yarn|bun] | smartfront doctor');
  const manager = await detectPackageManager(dir, pkg.packageManager, managerOverride(process.argv.slice(3)));
  const files = scaffold(framework);
  for (const file of files) if (await exists(resolve(dir, file.path))) throw new Error(`Refusing to overwrite ${file.path}.`);
  const missing = ['@smartfront/core', `@smartfront/${framework}`].filter((name) => !deps[name]);
  console.log(`Detected ${framework}; package manager: ${manager}.`);
  if (process.argv.includes('--integrate')) await planBootstrap(dir, framework, files);
  else console.log(`Bootstrap: ${bootstrapGuide(framework)}`);
  printPlan(files, manager, missing);
  await applyPlan(dir, files, manager, missing);
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
