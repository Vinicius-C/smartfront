import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { beforeEach, expect, it } from 'vitest';

const packages = ['core', 'ui', 'server', 'react', 'vue', 'vite', 'cli', 'angular/dist'];
const viewCore = 'view @smartfront/core@1.2.3 dist.integrity --prefer-online';
const publishCore = 'publish ./packages/core --access public --provenance';
let cwd: string;
beforeEach(() => {
  cwd = mkdtempSync(resolve(tmpdir(), 'smartfront-publish-'));
  for (const directory of packages) {
    const path = resolve(cwd, 'packages', directory);
    const name = directory === 'cli' ? 'smartfront' : `@smartfront/${directory.split('/')[0]}`;
    mkdirSync(path, { recursive: true });
    writeFileSync(resolve(path, 'package.json'), JSON.stringify({ name, version: '1.2.3' }));
  }
  writeFileSync(resolve(cwd, 'clock.cjs'), 'global.setTimeout = (done, ms) => { console.log("wait", ms); done(); };');
  return () => rmSync(cwd, { recursive: true, force: true });
});

function publish(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, ['--require', './clock.cjs', resolve('scripts/publish.mjs')], {
    cwd, encoding: 'utf8', env: { PATH: cwd, ComSpec: process.env.ComSpec, ...env },
  });
}

function fakeNpm(...replies: string[]) {
  const cli = resolve(cwd, 'fake npm.cjs');
  writeFileSync(resolve(cwd, 'calls'), '');
  writeFileSync(cli, `
    const { appendFileSync, readFileSync } = require('node:fs');
    const index = readFileSync('calls', 'utf8').split('\\n').length - 1;
    const args = process.argv.slice(2);
    appendFileSync('calls', args.join(' ') + '\\n');
    const reply = ${JSON.stringify(replies)}[index] ?? (args[0] === 'view' ? 'E404' : args.join(' '));
    if (reply.startsWith('E')) {
      console.error('npm error code', reply);
      process.exitCode = 13;
    } else console.log(reply);
  `);
  return cli;
}

function calls() {
  return readFileSync(resolve(cwd, 'calls'), 'utf8').trim().split('\n');
}

it('finds npm on PATH when GitHub Actions runs the publish script directly', () => {
  const cli = fakeNpm();
  if (process.platform === 'win32') writeFileSync(resolve(cwd, 'npm.cmd'), `@"${process.execPath}" "${cli}" %*\r\n`);
  else writeFileSync(resolve(cwd, 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${cli}" "$@"\n`, { mode: 0o755 });

  const result = publish({ GITHUB_ACTIONS: 'true' });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.trim().split(/\r?\n/)).toEqual(
    packages.map((name) => `publish ./packages/${name} --access public --provenance`),
  );
  expect(calls()).toContain('view smartfront@1.2.3 dist.integrity --prefer-online');
  expect(calls()).toContain('view @smartfront/angular@1.2.3 dist.integrity --prefer-online');
});

it('uses the supplied npm CLI and stops on the first failure', () => {
  const result = publish({ GITHUB_ACTIONS: 'true', npm_execpath: fakeNpm('E404', 'E403') });
  expect(result.status, result.stderr).toBe(13);
  expect(result.stderr).toContain('E403');
  expect(calls()).toEqual([viewCore, publishCore]);
});

it('backs off on a rate-limited lookup or publish and checks the version again', () => {
  const result = publish({ GITHUB_ACTIONS: 'true', npm_execpath: fakeNpm('E429', 'E404', 'E429') });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout.trim().split(/\r?\n/).slice(0, 3)).toEqual(['wait 60000', 'wait 120000', publishCore]);
  expect(calls().slice(0, 5)).toEqual([viewCore, viewCore, publishCore, viewCore, publishCore]);
});

it('stops after bounded retries and preserves the npm exit code', () => {
  const cli = fakeNpm(...Array(4).fill(['E404', 'E429']).flat());
  const result = publish({ GITHUB_ACTIONS: 'true', npm_execpath: cli });
  expect(result.status).toBe(13);
  expect(result.stdout.trim().split(/\r?\n/)).toEqual(['wait 60000', 'wait 120000', 'wait 240000']);
  expect(calls()).toEqual(Array(4).fill([viewCore, publishCore]).flat());
});

it('resumes after a matching publish and stops on an unexpected lookup failure', () => {
  mkdirSync(resolve(cwd, '.artifacts/packs'), { recursive: true });
  writeFileSync(resolve(cwd, '.artifacts/packs/smartfront-core-1.2.3.tgz'), 'verified');
  const integrity = 'sha512-' + createHash('sha512').update('verified').digest('base64');
  const cli = fakeNpm('E404', 'E429', integrity, 'E401');
  const result = publish({ GITHUB_ACTIONS: 'true', npm_execpath: cli });
  expect(result.status).toBe(13);
  expect(result.stdout).toContain('Skipping @smartfront/core@1.2.3');
  expect(result.stderr).toContain('E401');
  expect(calls()).toEqual([viewCore, publishCore, viewCore, 'view @smartfront/ui@1.2.3 dist.integrity --prefer-online']);
});

it('refuses to skip a version that differs from the verified tarball', () => {
  mkdirSync(resolve(cwd, '.artifacts/packs'), { recursive: true });
  writeFileSync(resolve(cwd, '.artifacts/packs/smartfront-core-1.2.3.tgz'), 'verified');
  const result = publish({ GITHUB_ACTIONS: 'true', npm_execpath: fakeNpm('sha512-other') });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('different contents');
  expect(calls()).toEqual([viewCore]);
});

it('refuses to publish outside GitHub Actions', () => {
  const result = publish({});
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('npm-release');
});
