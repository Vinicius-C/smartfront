import { readFileSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { bin, root, lintable } from './lib.mjs';
let target = process.argv[2];
if (!target) {
  try { const payload = JSON.parse(readFileSync(0, 'utf8')); target = payload.tool_input?.file_path ?? payload.tool_input?.path; }
  catch { console.error('Usage: npm run gate:file -- <file>'); process.exit(2); }
}
if (!target) process.exit(0);
const path = resolve(root, target); const rel = relative(root, path);
if (rel.startsWith('..') || isAbsolute(rel) || !lintable.test(path)) process.exit(0);
// Hook errors are emitted on stderr so agents receive actionable feedback.
const result = bin('eslint', ['--fix', '--max-warnings', '0', '--no-warn-ignored', path], true);
if (result) console.error(`File gate failed: ${rel}. Correct the ESLint diagnostics above.`);
process.exit(result ? 2 : 0);
