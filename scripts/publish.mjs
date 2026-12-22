import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Publish through the explicitly approved npm-release GitHub environment.');
for (const name of ['core', 'ui', 'server', 'react', 'vue', 'vite', 'cli', 'angular']) {
  const path = resolve(`packages/${name}${name === 'angular' ? '/dist' : ''}`);
  const npmCli = process.env.npm_execpath ?? resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
  const result = spawnSync(process.execPath, [npmCli, 'publish', path, '--access', 'public', '--provenance'], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
