import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateReport } from '@sebassdc/crap4ts';
import { root } from './lib.mjs';
const baselinePath = resolve(root, 'scripts/gates/crap-baseline.json');
if (!existsSync(resolve(root, 'coverage/coverage-final.json'))) throw new Error('Run test:coverage before CRAP.');
const entries = ['core', 'server', 'vite'].flatMap((name) => generateReport({ srcDir: resolve(root, `packages/${name}/src`), coverageDir: resolve(root, 'coverage') }).entries.map((entry) => ({ ...entry, module: `${name}/${entry.module.replaceAll('\\', '/')}` })));
const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : null;
if (!baseline && !process.argv.includes('--init')) throw new Error('CRAP baseline missing. Initialize once with --init after reviewing retained code.');
const next = {}; const failed = [];
for (const entry of entries) {
  if (entry.crap <= 12) continue;
  const key = `${entry.module}::${entry.name}`;
  if (baseline && (baseline[key] === undefined || entry.crap > baseline[key])) failed.push(`${key}: CRAP ${entry.crap} (CC ${entry.complexity}, coverage ${entry.coverage}%)`);
  next[key] = entry.crap;
}
if (failed.length) { console.error(failed.join('\n')); process.exit(1); }
if (JSON.stringify(next) !== JSON.stringify(baseline)) writeFileSync(baselinePath, JSON.stringify(next, null, 2) + '\n');
console.log(`CRAP passed. ${Object.keys(next).length} retained functions above 12; baseline only shrinks.`);
