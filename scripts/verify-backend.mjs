import { mkdirSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
const deployment = resolve('.artifacts/backend'); mkdirSync(deployment, { recursive: true });
for (const file of ['package.json', 'package-lock.json']) copyFileSync(resolve('demo/server/runtime', file), resolve(deployment, file));
copyFileSync(resolve('demo/server/dist/index.js'), resolve(deployment, 'index.js'));
const npmCli = process.env.npm_execpath ?? resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
const install = spawnSync(process.execPath, [npmCli, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: deployment, encoding: 'utf8' });
if (install.status !== 0) throw new Error(install.stderr || 'Runtime installation failed.');
const reservation = createServer(); await new Promise((done) => reservation.listen(0, '127.0.0.1', done));
const port = reservation.address().port; await new Promise((done) => reservation.close(done));
const child = spawn(process.execPath, ['index.js'], { cwd: deployment, stdio: ['ignore', 'ignore', 'pipe'], env: {
  ...process.env, PORT: String(port), NODE_ENV: 'production', OPENROUTER_API_KEY: 'smoke-test-key',
  SMARTFRONT_AUTH_TOKEN: 'smoke-test-token', SMARTFRONT_ROUTER: 'all', SMARTFRONT_DEBUG: 'false',
} });
let errors = ''; child.stderr.on('data', (data) => { errors += data.toString(); });
try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { ready = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* Await startup. */ }
    if (ready) break;
    if (child.exitCode !== null) throw new Error(errors || 'Backend exited during startup.');
    await new Promise((done) => setTimeout(done, 100));
  }
  if (!ready) throw new Error('Backend health probe timed out.');
  const url = `http://127.0.0.1:${port}/v1/chat`;
  const denied = await fetch(url, { method: 'POST', body: '{}' });
  if (denied.status !== 401) throw new Error('Production backend did not enforce authentication.');
  const invalid = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer smoke-test-token', 'content-type': 'application/json' }, body: '{}' });
  if (invalid.status !== 400) throw new Error('Backend did not validate the protocol request.');
  console.log('Standalone backend installation, health, authentication and protocol validation passed; no model calls made.');
} finally { child.kill(); }
