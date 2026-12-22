import { expect, it } from 'vitest';
import { smartfront } from '../packages/vite/src';
async function transform(code: string, id = '/src/App.tsx') {
  const hook = smartfront().transform; const fn = typeof hook === 'function' ? hook : hook?.handler;
  return await fn!.call({} as never, code, id) as { code: string; map: unknown } | null;
}
it('injects operation metadata into the adjacent call without a global registry', async () => {
  const result = await transform('/**\n * @operation move\n * @description Move\n */\nuseSmartOperation("move", ({ id, column }) => move(id, column));');
  expect(result?.code).toContain('meta: {'); expect(result?.code).toContain('"name":"move"'); expect(result?.code).not.toContain('__register'); expect(result?.map).toBeTruthy();
});
it('merges existing options and preserves previews', async () => {
  const result = await transform('/**\n * @operation move\n * @description Move\n */\nuseSmartOperation("move", fn, { preview: () => `Move task` });'); expect(result?.code).toContain('preview'); expect(result?.code).toContain('meta:');
});
it('supports Vue script setup and ignores dependencies or mismatched names', async () => {
  const code = '<script setup>/**\n * @operation move\n * @description Move\n */\nuseSmartOperation("move", fn);</script>';
  expect((await transform(code, '/src/App.vue'))?.code).toContain('meta:'); expect(await transform(code, '/node_modules/App.vue')).toBeNull();
  expect(await transform(code.replace('"move"', '"other"'), '/src/App.vue')).toBeNull();
});
