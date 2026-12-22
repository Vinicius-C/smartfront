import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { beforeEach, expect, it } from 'vitest';

let cwd: string;
beforeEach(() => {
  cwd = mkdtempSync(resolve(tmpdir(), 'smartfront-publish-'));
  return () => rmSync(cwd, { recursive: true, force: true });
});

function publish(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, [resolve('scripts/publish.mjs')], {
    cwd, encoding: 'utf8', env: { PATH: cwd, ComSpec: process.env.ComSpec, ...env },
  });
}

it('finds npm on PATH when GitHub Actions runs the publish script directly', () => {
  if (process.platform === 'win32') writeFileSync(resolve(cwd, 'npm.cmd'), '@echo %*\r\n');
  else writeFileSync(resolve(cwd, 'npm'), '#!/bin/sh\necho "$@"\n', { mode: 0o755 });

  const result = publish({ GITHUB_ACTIONS: 'true' });
  expect(result.status, result.stderr).toBe(0);
  const packages = ['core', 'ui', 'server', 'react', 'vue', 'vite', 'cli', 'angular/dist'];
  expect(result.stdout.trim().split(/\r?\n/)).toEqual(
    packages.map((name) => `publish ./packages/${name} --access public --provenance`),
  );
});

it('uses the supplied npm CLI and stops on the first failure', () => {
  const cli = resolve(cwd, 'fake npm.cjs');
  writeFileSync(cli, 'console.log(process.argv[3]); process.exitCode = 13;');
  const result = publish({ GITHUB_ACTIONS: 'true', npm_execpath: cli });
  expect(result.status, result.stderr).toBe(13);
  expect(result.stdout.trim()).toBe('./packages/core');
});

it('refuses to publish outside GitHub Actions', () => {
  const result = publish({});
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('npm-release');
});
