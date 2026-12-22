import { spawnSync } from 'node:child_process';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Publish through the explicitly approved npm-release GitHub environment.');

function npmCommand() {
  if (process.env.npm_execpath) return [process.execPath, process.env.npm_execpath];
  // Direct Node invocations use the npm installed on PATH by the workflow.
  if (process.platform === 'win32') return [process.env.ComSpec || 'cmd.exe', '/d', '/s', '/c', 'npm'];
  return ['npm'];
}

const [command, ...prefix] = npmCommand();
for (const name of ['core', 'ui', 'server', 'react', 'vue', 'vite', 'cli', 'angular']) {
  const path = `./packages/${name}${name === 'angular' ? '/dist' : ''}`;
  const result = spawnSync(command, [...prefix, 'publish', path, '--access', 'public', '--provenance'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
