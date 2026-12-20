import test from 'node:test';
import assert from 'node:assert/strict';
import type { SectionId } from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import {
  buildOutlineItems,
  deleteSectionWithTx,
  insertSectionWithTx,
  moveSectionWithTx,
  setAllSectionsCollapsed,
  toggleSectionCollapsed,
  TransactionUndoStack,
} from '../../src/outline';

test('outline: moves chapter 2 before chapter 1, updates numbering, and preserves inline math', () => {
  const project = createSyntheticProject();
  const doc = project.documents['doc-presim']!;
  const stack = new TransactionUndoStack();

  const moved = moveSectionWithTx(doc, project.id, 'sec-02' as SectionId, null, 0);
  assert.equal(moved.ok, true);
  if (!moved.ok) return;

  stack.push(moved.transaction);
  assert.equal(moved.numbers['sec-02' as SectionId], '1');
  assert.equal(moved.numbers['sec-02-01' as SectionId], '1.1');
  assert.equal(moved.numbers['sec-01' as SectionId], '2');

  const items = buildOutlineItems(moved.document);
  const sec02Item = items.find((i) => i.sectionId === 'sec-02');
  assert.ok(sec02Item?.titleText.includes('$A_0$'));
  assert.ok(sec02Item?.titleHtml.includes('katex'));

  // Undo restores original order
  const undone = stack.undo(moved.document);
  const undoneItems = buildOutlineItems(undone.document);
  assert.equal(undoneItems.find((i) => i.sectionId === 'sec-01')?.number, '1');
  assert.equal(undoneItems.find((i) => i.sectionId === 'sec-02')?.number, '2');
});

test('outline: rejects level-skipping, self-containment, and text-editing Delete', () => {
  const project = createSyntheticProject();
  const doc = project.documents['doc-presim']!;

  // Level-skipping: H3 directly under root
  const skipRes = insertSectionWithTx(doc, project.id, {
    sectionId: 'sec-bad' as SectionId,
    parentSectionId: null,
    index: 0,
    level: 3,
    title: [{ kind: 'text', text: '非法跳级' }],
  });
  assert.equal(skipRes.ok, false);
  if (!skipRes.ok) {
    assert.equal(skipRes.code, 'INVALID_SECTION_LEVEL');
  }

  // Self-containment
  const cycleRes = moveSectionWithTx(doc, project.id, 'sec-02' as SectionId, 'sec-02-01' as SectionId, 0);
  assert.equal(cycleRes.ok, false);
  if (!cycleRes.ok) {
    assert.equal(cycleRes.code, 'TREE_CYCLE');
  }

  // Delete while editing text is blocked
  const guarded = deleteSectionWithTx(doc, project.id, 'sec-02' as SectionId, { isEditingText: true });
  assert.equal(guarded.ok, false);
  if (!guarded.ok) {
    assert.equal(guarded.code, 'TEXT_EDITING_ACTIVE');
  }
});

test('outline: deletes subtree and restores entire subtree + blocks in single undo', () => {
  const project = createSyntheticProject();
  const doc = project.documents['doc-presim']!;
  const stack = new TransactionUndoStack();

  const deleted = deleteSectionWithTx(doc, project.id, 'sec-02' as SectionId);
  assert.equal(deleted.ok, true);
  if (!deleted.ok) return;

  assert.ok(deleted.cascadeImpact.removedSectionIds.includes('sec-02' as SectionId));
  assert.ok(deleted.cascadeImpact.removedSectionIds.includes('sec-02-01' as SectionId));
  assert.equal(deleted.document.sections['sec-02' as SectionId], undefined);

  stack.push(deleted.transaction);
  const restored = stack.undo(deleted.document);
  assert.ok(restored.document.sections['sec-02' as SectionId]);
  assert.ok(restored.document.sections['sec-02-01' as SectionId]);
  assert.deepEqual(
    restored.document.sections['sec-02' as SectionId]?.childSectionIds,
    doc.sections['sec-02' as SectionId]?.childSectionIds,
  );
  assert.deepEqual(
    restored.document.sections['sec-02-01' as SectionId]?.blockIds,
    doc.sections['sec-02-01' as SectionId]?.blockIds,
  );
});

test('outline: toggles single section collapse and collapse-all', () => {
  const project = createSyntheticProject();
  const doc = project.documents['doc-presim']!;

  const collapsedOne = toggleSectionCollapsed(doc, 'sec-02' as SectionId, true);
  assert.equal(collapsedOne.sections['sec-02' as SectionId]?.collapsed, true);

  const collapsedAll = setAllSectionsCollapsed(collapsedOne, true);
  assert.equal(collapsedAll.sections['sec-01' as SectionId]?.collapsed, true);
  assert.equal(collapsedAll.sections['sec-02-01' as SectionId]?.collapsed, true);
});
