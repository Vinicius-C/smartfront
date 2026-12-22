import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { root } from './lib.mjs';
const baselinePath = resolve(root, 'scripts/gates/coverage-floor.json');
const totals = JSON.parse(readFileSync(resolve(root, 'coverage/coverage-summary.json'), 'utf8')).total;
const floor = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : null;
if (!floor && !process.argv.includes('--init')) throw new Error('Coverage floor missing. Initialize once with --init after reviewing the measured coverage.');
let failed = false;
const next = { ...floor };
for (const metric of ['lines', 'statements', 'functions', 'branches']) {
  const pct = totals[metric].pct;
  if (floor && pct < floor[metric]) { console.error(`${metric}: ${pct}% < ${floor[metric]}%`); failed = true; }
  next[metric] = Math.max(floor?.[metric] ?? 0, Math.floor((pct - 0.1) * 10) / 10);
}
if (failed) process.exit(1);
if (JSON.stringify(next) !== JSON.stringify(floor)) writeFileSync(baselinePath, JSON.stringify(next, null, 2) + '\n');
console.log('Coverage meets the ratcheting floor:', next);
