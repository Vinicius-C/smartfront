import { bin, stagedFiles, lintable, npm, runSteps } from './lib.mjs';
let files;
try { files = stagedFiles(); } catch (error) { console.error(error.message); process.exit(1); }
const source = files.filter((file) => lintable.test(file));
if (!files.length) process.exit(0);
process.exit(runSteps([
  ['staged lint', () => source.length ? bin('eslint', ['--max-warnings', '0', '--no-warn-ignored', ...source]) : 0],
  ['typecheck', () => npm('typecheck')],
  ['related tests', () => source.length ? bin('vitest', ['related', '--run', '--passWithNoTests', ...source]) : 0],
]));
