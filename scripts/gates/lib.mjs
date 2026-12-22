import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const lintable = /\.(?:[cm]?[jt]sx?)$/;
export function run(command, args = []) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: false });
  if (result.error) console.error(result.error.message);
  return result.status ?? 1;
}
export function npm(script) { return run(process.execPath, [process.env.npm_execpath ?? resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), 'run', script]); }
export function bin(name, args, diagnosticsToStderr = false) {
  const paths = { eslint: 'eslint/bin/eslint.js', vitest: 'vitest/vitest.mjs' };
  if (!diagnosticsToStderr) return run(process.execPath, [resolve(root, 'node_modules', paths[name]), ...args]);
  const result = spawnSync(process.execPath, [resolve(root, 'node_modules', paths[name]), ...args], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) process.stderr.write((result.stdout ?? '') + (result.stderr ?? ''));
  return result.status ?? 1;
}
export function runSteps(steps) {
  const failed = [];
  for (const [name, fn] of steps) { console.log(`\nGate: ${name}`); if (fn() !== 0) failed.push(name); }
  if (failed.length) console.error(`\nFailed: ${failed.join(', ')}`);
  return failed.length ? 1 : 0;
}
export function stagedFiles() {
  const result = spawnSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('gate:staged needs a Git repository. Run git init first.');
  return result.stdout.split('\0').filter(Boolean);
}
