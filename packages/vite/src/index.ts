import type { Plugin } from 'vite';
import { parseOperationComments, type OperationMeta } from '@smartfront/core';
import MagicString from 'magic-string';
import ts from 'typescript';

/** Optional comment extraction. The same normalized metadata is attached to each scoped call. */
export function smartfront(): Plugin {
  return {
    name: 'smartfront-operations', enforce: 'pre',
    transform(code, id) {
      if (id.replaceAll('\\', '/').includes('/node_modules/') || !/\.(?:[cm]?[jt]sx?|vue)(?:\?|$)/.test(id) || !code.includes('@operation')) return null;
      const source = ts.createSourceFile(id, scriptSource(code, id), ts.ScriptTarget.Latest, true, /\.[jt]sx/.test(id) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const comments = operationComments(code);
      const edits = new MagicString(code);
      const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node)) injectCall(node, source, code, comments, edits);
        ts.forEachChild(node, visit);
      };
      visit(source);
      if (!edits.hasChanged()) return null;
      return { code: edits.toString(), map: edits.generateMap({ hires: true, source: id, includeContent: true }) };
    },
  };
}
function scriptSource(code: string, id: string): string {
  if (!id.split('?')[0].endsWith('.vue') || id.includes('type=script')) return code;
  const match = /<script\b[^>]*>([\s\S]*?)<\/script>/.exec(code);
  if (!match || match.index === undefined) return '';
  const start = match.index + match[0].indexOf('>') + 1;
  return ' '.repeat(start) + match[1] + ' '.repeat(code.length - start - match[1].length);
}
function operationComments(code: string): { end: number; meta: OperationMeta }[] {
  const comments: { end: number; meta: OperationMeta }[] = [];
  for (const match of code.matchAll(/\/\*\*[\s\S]*?\*\//g)) {
    const meta = parseOperationComments(match[0])[0];
    if (meta && match.index !== undefined) comments.push({ end: match.index + match[0].length, meta });
  }
  return comments;
}
function injectCall(node: ts.CallExpression, source: ts.SourceFile, code: string,
  comments: { end: number; meta: OperationMeta }[], edits: MagicString): void {
  const callee = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : node.expression.getText(source);
  if (!['useSmartOperation', 'registerOperation', 'operation'].includes(callee)) return;
  const name = node.arguments[0];
  if (!name || !ts.isStringLiteral(name) || node.arguments.length < 2) return;
  const start = node.getStart(source);
  const comment = comments.find((item) => item.end <= start && !code.slice(item.end, start).trim());
  if (!comment || comment.meta.name !== name.text) return;
  const metadata = JSON.stringify(comment.meta);
  const options = node.arguments[2];
  if (options) edits.overwrite(options.getStart(source), options.getEnd(), `{ meta: ${metadata}, ...(${options.getText(source)}) }`);
  else edits.appendLeft(node.getEnd() - 1, `${node.arguments.hasTrailingComma ? '' : ','} { meta: ${metadata} }`);
}
export default smartfront;
