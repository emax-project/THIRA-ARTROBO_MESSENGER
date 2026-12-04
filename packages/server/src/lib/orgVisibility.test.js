import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pruneHiddenDepartments } from './orgVisibility.js';

describe('pruneHiddenDepartments', () => {
  it('removes a hidden department', () => {
    const tree = [
      { id: 'a', children: [] },
      { id: 'b', hidden: true, children: [] },
    ];
    const out = pruneHiddenDepartments(tree);
    assert.deepEqual(out.map((d) => d.id), ['a']);
  });

  it('removes hidden children recursively', () => {
    const tree = [
      {
        id: 'root',
        children: [
          { id: 'keep', children: [] },
          { id: 'gone', hidden: true, children: [] },
        ],
      },
    ];
    pruneHiddenDepartments(tree);
    assert.deepEqual(tree[0].children.map((d) => d.id), ['keep']);
  });

  it('drops the whole subtree when a parent is hidden (visible children disappear too)', () => {
    const tree = [
      {
        id: 'hiddenParent',
        hidden: true,
        children: [{ id: 'visibleChild', children: [] }],
      },
    ];
    const out = pruneHiddenDepartments(tree);
    assert.equal(out.length, 0);
  });

  it('strips the internal hidden flag from surviving nodes', () => {
    const tree = [{ id: 'a', hidden: false, children: [{ id: 'b', hidden: false, children: [] }] }];
    pruneHiddenDepartments(tree);
    assert.equal('hidden' in tree[0], false);
    assert.equal('hidden' in tree[0].children[0], false);
  });

  it('keeps everything when nothing is hidden', () => {
    const tree = [
      { id: 'a', children: [{ id: 'a1', children: [] }] },
      { id: 'b', children: [] },
    ];
    pruneHiddenDepartments(tree);
    assert.deepEqual(tree.map((d) => d.id), ['a', 'b']);
    assert.deepEqual(tree[0].children.map((d) => d.id), ['a1']);
  });

  it('handles multiple hidden siblings without skipping any (reverse iteration)', () => {
    const tree = [
      { id: 'h1', hidden: true, children: [] },
      { id: 'h2', hidden: true, children: [] },
      { id: 'keep', children: [] },
      { id: 'h3', hidden: true, children: [] },
    ];
    const out = pruneHiddenDepartments(tree);
    assert.deepEqual(out.map((d) => d.id), ['keep']);
  });

  it('tolerates nodes without a children array', () => {
    const tree = [{ id: 'a' }, { id: 'b', hidden: true }];
    const out = pruneHiddenDepartments(tree);
    assert.deepEqual(out.map((d) => d.id), ['a']);
  });
});
