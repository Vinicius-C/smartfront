import { describe, expect, it } from 'vitest';
import { parseOperationComment, parseOperationComments } from '../packages/core/src';

describe('operation comments', () => {
  it('reads domain-independent metadata, continuation lines and live sources', () => {
    const operation = parseOperationComment(`/**
     * Update an item
     * @operation updateStatus
     * @source itemId catalog.items.id
     * @source absent catalog.items.id
     * @source incomplete
     * @param {string} itemId - Existing item
     * @param {"active"|"archived"} [status="active"] - New status
     * @param malformed
     * @example "Archive item I-1"
     * @example
     * @description Update the status
     * of an existing item.
     *
     * @group catalog, inventory
     * @group catalog
     * @group
     * @confirm
     * @unknown ignored
     */`);
    expect(operation).toEqual({
      name: 'updateStatus', description: 'Update the status of an existing item.',
      params: [
        { name: 'itemId', type: 'string', description: 'Existing item', required: true, source: 'catalog.items.id' },
        { name: 'status', type: 'string', description: 'New status', required: false, default: 'active', enum: ['active', 'archived'] },
      ],
      examples: ['Archive item I-1'], groups: ['catalog', 'inventory'], confirm: true,
    });
  });

  it('uses leading text and ignores blocks without an operation name', () => {
    expect(parseOperationComment('/** A description\n * @operation inspect */')?.description).toBe('A description');
    expect(parseOperationComment('/** @operation */')).toBeNull();
    expect(parseOperationComments('/** Ordinary documentation */\n/** @operation */')).toEqual([]);
  });

  it.each([
    ['', { word: 'delete', wait: 5 }],
    ['word="REMOVE ITEM" wait=0', { word: 'REMOVE ITEM', wait: 0 }],
    ['word=remove wait=2', { word: 'remove', wait: 2 }],
    ['word="" wait=-1', { word: 'delete', wait: 5 }],
    ['wait=Infinity', { word: 'delete', wait: 5 }],
  ])('preserves dangerous-operation confirmation settings: %s', (options, danger) => {
    expect(parseOperationComment(`/** @operation remove\n * @danger ${options} */`)).toMatchObject({ confirm: true, danger });
  });

  it.each([
    ['float', 'number'], ['int', 'integer'], ['bool', 'boolean'],
    ['freetext', 'free-text'], ['array<string>', 'string[]'], ['array<number>', 'number[]'],
    ['NUMBER', 'number'], ['custom', 'string'], ['constructor', 'string'],
  ])('normalizes parameter type %s to %s', (declared, type) => {
    expect(parseOperationComment(`/** @operation inspect\n * @param {${declared}} [value] */`)?.params)
      .toEqual([{ name: 'value', type, description: '', required: false }]);
  });

  it('preserves numeric enums and boolean defaults', () => {
    expect(parseOperationComment(`/** @operation configure
     * @param {1|2} [level=2]
     * @param {boolean} [enabled=false]
     */`)?.params).toEqual([
      { name: 'level', type: 'number', description: '', required: false, enum: [1, 2], default: 2 },
      { name: 'enabled', type: 'boolean', description: '', required: false, default: false },
    ]);
  });
});
