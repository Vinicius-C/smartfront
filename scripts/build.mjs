import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
const npmCli = process.env.npm_execpath ?? resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
const packages = ['core', 'ui', 'server', 'react', 'vue', 'vite', 'cli', 'angular'];
for (const name of packages) {
  const result = spawnSync(process.execPath, [npmCli, 'run', 'build', '-w', `packages/${name}`], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!process.argv.includes('--packages-only')) {
  for (const name of ['kanban-react', 'kanban-vue', 'kanban-angular', 'server']) {
    const result = spawnSync(process.execPath, [npmCli, 'run', 'build', '-w', `demo/${name}`], { stdio: 'inherit' });
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
