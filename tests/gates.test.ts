import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

function fixture() {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-gates-'));
  mkdirSync(resolve(dir, 'scripts/gates'), { recursive: true }); mkdirSync(resolve(dir, 'coverage'));
  writeFileSync(resolve(dir, 'package.json'), '{"type":"module"}');
  for (const file of ['lib.mjs', 'check-coverage.mjs', 'check-file.mjs', 'check-staged.mjs']) copyFileSync(resolve('scripts/gates', file), resolve(dir, 'scripts/gates', file));
  symlinkSync(resolve('node_modules'), resolve(dir, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  return dir;
}
it('rejects coverage regression, ratchets improvements and cannot reset a floor with --init', () => {
  const dir = fixture(); const floor = { lines: 50, statements: 50, functions: 50, branches: 50 };
  writeFileSync(resolve(dir, 'scripts/gates/coverage-floor.json'), JSON.stringify(floor));
  const setCoverage = (pct: number) => writeFileSync(resolve(dir, 'coverage/coverage-summary.json'), JSON.stringify({ total: Object.fromEntries(Object.keys(floor).map((key) => [key, { pct }])) }));
  setCoverage(49); expect(spawnSync(process.execPath, ['scripts/gates/check-coverage.mjs', '--init'], { cwd: dir }).status).toBe(1);
  expect(JSON.parse(readFileSync(resolve(dir, 'scripts/gates/coverage-floor.json'), 'utf8'))).toEqual(floor);
  setCoverage(60); expect(spawnSync(process.execPath, ['scripts/gates/check-coverage.mjs'], { cwd: dir }).status).toBe(0);
  expect(JSON.parse(readFileSync(resolve(dir, 'scripts/gates/coverage-floor.json'), 'utf8')).lines).toBe(59.9);
});
it('file gate emits actual lint failures on stderr with exit 2 and skips non-code files', () => {
  const dir = fixture(); writeFileSync(resolve(dir, 'eslint.config.mjs'), "export default [{ rules: { 'no-eval': 'error' } }];");
  writeFileSync(resolve(dir, 'bad.js'), "eval('1 + 1');\n");
  const result = spawnSync(process.execPath, ['scripts/gates/check-file.mjs', 'bad.js'], { cwd: dir, encoding: 'utf8' });
  expect(result.status).toBe(2); expect(result.stderr).toContain('no-eval');
  expect(spawnSync(process.execPath, ['scripts/gates/check-file.mjs', 'notes.md'], { cwd: dir }).status).toBe(0);
});
it('staged gate fails clearly outside Git instead of silently passing', () => {
  const dir = fixture(); const result = spawnSync(process.execPath, ['scripts/gates/check-staged.mjs'], { cwd: dir, encoding: 'utf8' });
  expect(result.status).toBe(1); expect(result.stderr).toContain('Git repository');
});
