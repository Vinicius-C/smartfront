import { npm, runSteps } from './lib.mjs';
process.exit(runSteps(['lint', 'build', 'typecheck', 'test:coverage', 'crap', 'verify:packages', 'verify:backend'].map((name) => [name, () => npm(name)])));
