import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Publish through the explicitly approved npm-release GitHub environment.');

function npmCommand() {
  if (process.env.npm_execpath) return [process.execPath, process.env.npm_execpath];
  // Direct Node invocations use the npm installed on PATH by the workflow.
  if (process.platform === 'win32') return [process.env.ComSpec || 'cmd.exe', '/d', '/s', '/c', 'npm'];
  return ['npm'];
}

const [command, ...prefix] = npmCommand();
const retrySeconds = [60, 120, 240];

function npm(...args) {
  const result = spawnSync(command, [...prefix, ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

function publishIfMissing(path, name, version) {
  const spec = `${name}@${version}`;
  const lookup = npm('view', spec, 'dist.integrity', '--prefer-online');
  if (lookup.status === 0) {
    // Only resume a partial release if npm has the exact tarball verified by the gate.
    const filename = `${name.replace(/^@/, '').replace('/', '-')}-${version}.tgz`;
    const tarball = readFileSync(`.artifacts/packs/${filename}`);
    const integrity = `sha512-${createHash('sha512').update(tarball).digest('base64')}`;
    if (lookup.stdout.trim() !== integrity) throw new Error(`${spec} exists on npm with different contents. Stopping release.`);
    console.log(`Skipping ${spec} (already published and verified).`);
    return;
  }
  if (!/\bE404\b/.test(lookup.stderr)) return lookup;
  return npm('publish', path, '--access', 'public', '--provenance');
}

async function publish(path) {
  const { name, version } = JSON.parse(readFileSync(`${path}/package.json`, 'utf8'));
  for (let attempt = 0; ; attempt++) {
    const result = publishIfMissing(path, name, version);
    if (!result) return 0;
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    if (result.status === 0) return 0;

    const seconds = retrySeconds[attempt];
    if (!seconds || !/\bE429\b|\b429 Too Many Requests\b/i.test(result.stderr)) return result.status ?? 1;
    console.warn(`npm rate limited ${name}@${version}. Checking again in ${seconds}s.`);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }
}

for (const name of ['core', 'ui', 'server', 'react', 'vue', 'vite', 'cli', 'angular']) {
  const path = `./packages/${name}${name === 'angular' ? '/dist' : ''}`;
  process.exitCode = await publish(path);
  if (process.exitCode !== 0) break;
}
