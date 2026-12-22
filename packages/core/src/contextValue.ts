import { FreeText } from './freeText';

/** Reject accidental store/service exposure before redaction or JSON serialization. */
export function assertContextValue(value: unknown): void {
  const ancestors = new WeakSet<object>();
  let nodes = 0;
  let characters = 0;
  const walk = (entry: unknown, depth: number): void => {
    if (++nodes > 20_000 || depth > 32) throw new Error('Context exceeds size or depth limit.');
    if (typeof entry === 'string') characters += entry.length;
    if (entry instanceof FreeText) characters += entry.value.length;
    if (characters > 1_000_000) throw new Error('Context exceeds text limit.');
    if (entry instanceof FreeText) return;
    if (entry == null) return;
    if (typeof entry === 'object') { walkObject(entry, depth); return; }
    if (typeof entry === 'number' && !Number.isFinite(entry)) throw new Error('Context contains a non-finite number.');
    if (!['string', 'number', 'boolean'].includes(typeof entry)) throw new Error('Context contains a non-serializable value.');
  };
  const walkObject = (entry: object, depth: number): void => {
    if (Object.getOwnPropertySymbols(entry).length) throw new Error('Context contains symbol keys.');
    if (ancestors.has(entry)) throw new Error('Context contains a cycle.');
    if (entry instanceof Date && Number.isFinite(entry.getTime())) return;
    const prototype: unknown = Object.getPrototypeOf(entry);
    if (!Array.isArray(entry) && prototype !== Object.prototype && prototype !== null) throw new Error('Context must contain plain data, not stores or services.');
    ancestors.add(entry);
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(entry))) {
      characters += key.length;
      if (descriptor.get || descriptor.set) throw new Error('Context contains an accessor; return selected plain values.');
      walk(descriptor.value, depth + 1);
    }
    ancestors.delete(entry);
  };
  walk(value, 0);
}
