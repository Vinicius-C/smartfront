import { spawnSync } from 'node:child_process';
const check = spawnSync('git', ['rev-parse', '--git-dir'], { encoding: 'utf8' });
if (check.status === 0) {
  const install = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'inherit' });
  if (install.status !== 0) process.exit(1);
} else console.log('Git hooks will be installed after git init and npm run prepare.');
