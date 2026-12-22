import js from '@eslint/js';
import ts from 'typescript-eslint';
import globals from 'globals';
export default ts.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.compiled/**', 'coverage/**', '.artifacts/**', '.worktrees/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { languageOptions: { globals: { ...globals.node, ...globals.browser } }, rules: { 'no-eval': 'error', 'no-new-func': 'error', '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
  { files: ['packages/*/src/**/*.{ts,tsx}', 'demo/*/src/**/*.{ts,tsx}'], rules: {
    complexity: ['warn', 12], 'max-lines-per-function': ['warn', { max: 80, skipBlankLines: true, skipComments: true }], 'max-depth': ['warn', 3],
    'no-restricted-syntax': ['warn', ...['Property', 'AssignmentExpression'].map((parent) => ({
      selector: `${parent} > LogicalExpression[operator="||"]:not([right.type="BinaryExpression"]) > LogicalExpression[operator="||"]`,
      message: 'Resolve chained value fallbacks at their source. See QUALITY.md.',
    }))],
  } },
  { files: ['tests/**/*.{ts,tsx}'], rules: { 'max-lines-per-function': 'off', complexity: 'off', 'max-depth': 'off' } },
);
