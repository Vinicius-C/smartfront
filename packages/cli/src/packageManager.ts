import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const managers = ['npm', 'pnpm', 'yarn', 'bun'] as const;
export type PackageManager = typeof managers[number];
const isManager = (value: string | undefined): value is PackageManager => managers.some((manager) => manager === value);

export function managerOverride(args: string[]): PackageManager | undefined {
  const index = args.findIndex((arg) => arg === '--package-manager' || arg.startsWith('--package-manager='));
  if (index === -1) return;
  const option = args[index];
  const value = option.startsWith('--package-manager=') ? option.slice('--package-manager='.length) : args[index + 1];
  if (!isManager(value)) throw new Error('--package-manager requires npm, pnpm, yarn or bun.');
  return value;
}

export async function detectPackageManager(dir: string, declared?: string, override?: PackageManager): Promise<PackageManager> {
  if (override) return override;
  const manager = declared?.split('@')[0];
  if (isManager(manager)) return manager;
  const locks: [string, PackageManager][] = [
    ['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun'],
  ];
  for (const [lock, candidate] of locks) {
    try { await access(resolve(dir, lock)); return candidate; }
    catch { /* Try the next lockfile. */ }
  }
  return 'npm';
}

export function managerCommand(manager: PackageManager, args: string[], platform = process.platform, env = process.env) {
  const invocation = env.npm_config_user_agent?.split('/')[0];
  if (manager === 'npm' && env.npm_execpath && (!invocation || invocation === 'npm')) {
    return { file: process.execPath, args: [env.npm_execpath, ...args] };
  }
  if (platform !== 'win32') return { file: manager, args };
  // Windows package-manager shims need cmd.exe. Pass one validated command string,
  // without Node's deprecated shell:true argument concatenation.
  const tokens = [manager, ...args];
  if (tokens.some((token) => !/^[\w@/.-]+$/.test(token))) throw new Error('Invalid package-manager command argument.');
  return { file: env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', tokens.join(' ')] };
}

export function ensurePackageManager(manager: PackageManager, dir: string, dependencies: string[]): void {
  if (!dependencies.length) return;
  const command = managerCommand(manager, ['--version']);
  const result = spawnSync(command.file, command.args, { cwd: dir, stdio: 'ignore', windowsHide: true });
  if (result.error || result.status !== 0) {
    throw new Error(`Package manager ${manager} is not available. Install it, retry with --package-manager npm, or use --skip-install and install dependencies yourself.`);
  }
}

export function installDependencies(manager: PackageManager, dependencies: string[], dir: string): void {
  if (!dependencies.length) return;
  const command = managerCommand(manager, [manager === 'npm' ? 'install' : 'add', ...dependencies]);
  const result = spawnSync(command.file, command.args, { cwd: dir, stdio: 'inherit', windowsHide: true });
  if (result.error || result.status !== 0) throw new Error(`Dependency installation failed (${manager}). ${result.error?.message ?? ''}`);
}
