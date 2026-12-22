import type { ParamType, OperationMeta, OperationParam } from './types';

/**
 * Parses every `@operation` JSDoc block found in a source string.
 *
 * Free text before the first tag is used as the description when `@description` is absent.
 * Lines that do not start with a tag continue the previous tag.
 */
export function parseOperationComments(source: string): OperationMeta[] {
  const metas: OperationMeta[] = [];
  const blockRe = /\/\*\*([\s\S]*?)\*\//g;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(source))) {
    if (!/@operation\b/.test(match[1])) continue;
    const meta = parseBlock(match[1]);
    if (meta) metas.push(meta);
  }
  return metas;
}

/** Parses a single comment block (with or without the surrounding comment markers). */
export function parseOperationComment(comment: string): OperationMeta | null {
  const body = comment.replace(/^\s*\/\*\*?/, '').replace(/\*\/\s*$/, '');
  return parseBlock(body);
}

interface RawTag {
  tag: string;
  text: string;
}

function readTags(body: string): { leading: string[]; tags: RawTag[] } {
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\*?\s?/, '').trimEnd());

  const leading: string[] = [];
  const tags: RawTag[] = [];
  for (const line of lines) {
    const tagMatch = /^@(\w+)\s*(.*)$/.exec(line.trim());
    if (tagMatch) {
      tags.push({ tag: tagMatch[1], text: tagMatch[2] });
    } else if (tags.length) {
      if (line.trim()) tags[tags.length - 1].text += ' ' + line.trim();
    } else if (line.trim()) {
      leading.push(line.trim());
    }
  }
  return { leading, tags };
}

function parseBlock(body: string): OperationMeta | null {
  const { leading, tags } = readTags(body);
  const nameTag = tags.find((t) => t.tag === 'operation');
  const name = nameTag?.text.trim().split(/\s+/)[0];
  if (!name) return null;

  const descriptionTag = tags.find((t) => t.tag === 'description');
  const meta: OperationMeta = {
    name,
    description: (descriptionTag?.text ?? leading.join(' ')).trim(),
    params: [],
    examples: [],
    confirm: false,
  };

  const sources: [string, string][] = [];
  for (const { tag, text } of tags) {
    if (tag === 'source') {
      const [param, path] = text.trim().split(/\s+/);
      if (param && path) sources.push([param, path]);
    } else {
      applyTag(meta, tag, text);
    }
  }
  for (const [name, path] of sources) {
    const param = meta.params.find((p) => p.name === name);
    if (param) param.source = path;
  }
  return meta;
}

function applyTag(meta: OperationMeta, tag: string, text: string): void {
  switch (tag) {
    case 'param': {
      const param = parseParam(text);
      if (param) meta.params.push(param);
      break;
    }
    case 'example':
      if (text.trim()) meta.examples.push(stripQuotes(text.trim()));
      break;
    case 'confirm':
      meta.confirm = true;
      break;
    case 'group': {
      const groups = text.split(/[\s,]+/).filter(Boolean);
      if (groups.length) meta.groups = [...new Set([...(meta.groups ?? []), ...groups])];
      break;
    }
    case 'danger':
      meta.confirm = true;
      meta.danger = parseDanger(text);
      break;
  }
}

function parseDanger(text: string): OperationMeta['danger'] {
  const opts = Object.fromEntries([...text.matchAll(/(\w+)=("[^"]*"|\S+)/g)].map((m) => [m[1], stripQuotes(m[2])]));
  const wait = Number(opts.wait);
  return { word: opts.word || 'delete', wait: Number.isFinite(wait) && wait >= 0 ? wait : 5 };
}

/** `{type} name - description`, `{type} [name] - ...`, `{type} [name=default] - ...` */
function parseParam(text: string): OperationParam | null {
  const m = /^\{([^}]+)\}\s+(\[[^\]]+\]|[\w$]+)\s*(?:-\s*)?(.*)$/.exec(text.trim());
  if (!m) return null;
  const [, rawType, rawName, description] = m;

  let name = rawName;
  let required = true;
  let defaultValue: unknown;
  if (rawName.startsWith('[')) {
    required = false;
    const inner = rawName.slice(1, -1);
    const eq = inner.indexOf('=');
    if (eq >= 0) {
      name = inner.slice(0, eq).trim();
      defaultValue = parseLiteral(inner.slice(eq + 1).trim());
    } else {
      name = inner.trim();
    }
  }

  const { type, enumValues } = parseType(rawType.trim());
  const param: OperationParam = { name, type, description: description.trim(), required };
  if (enumValues) param.enum = enumValues;
  if (defaultValue !== undefined) param.default = defaultValue;
  return param;
}

const parameterTypes = new Map<string, ParamType>([
  ['number', 'number'], ['float', 'number'],
  ['integer', 'integer'], ['int', 'integer'],
  ['boolean', 'boolean'], ['bool', 'boolean'],
  ['free-text', 'free-text'], ['freetext', 'free-text'],
  ['string[]', 'string[]'], ['array<string>', 'string[]'],
  ['number[]', 'number[]'], ['array<number>', 'number[]'],
]);

function parseType(raw: string): { type: ParamType; enumValues?: Array<string | number> } {
  const parts = raw.split('|').map((p) => p.trim());
  const literals = parts.map(parseLiteral);
  if (parts.length > 0 && parts.every((p) => /^(["']).*\1$/.test(p) || /^-?\d+(\.\d+)?$/.test(p))) {
    const isNumeric = literals.every((l) => typeof l === 'number');
    return { type: isNumeric ? 'number' : 'string', enumValues: literals as Array<string | number> };
  }
  return { type: parameterTypes.get(raw.toLowerCase()) ?? 'string' };
}

function parseLiteral(value: string): unknown {
  const v = value.trim();
  if (/^(["']).*\1$/.test(v)) return v.slice(1, -1);
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

function stripQuotes(s: string): string {
  return /^(["']).*\1$/.test(s) ? s.slice(1, -1) : s;
}
