import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  BlockId,
  ConclusionBlock,
  InlineNode,
  InlineSelection,
  MathBlock,
  ParagraphBlock,
  SectionId,
} from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import {
  cancelFormulaEditor,
  confirmFormulaEditor,
  deleteInlineAtPoint,
  detectHeadingShortcut,
  getTextOffsetFromInlinePoint,
  handleKeyDelete,
  insertBlockWithTx,
  insertInlineMathAtPoint,
  insertInlineMathAtTextOffset,
  insertInlineMathInHostWithTx,
  insertInlineTextAtPoint,
  openFormulaEditor,
  openFormulaEditorForNode,
  parseRichTextInput,
  reeditMathInHostWithTx,
  renderRichTextReadOnly,
  resolveInlinePointFromTextOffset,
  resolveInlineSelectionFromTextRange,
  shouldParseInlineMathOnInput,
  shouldTriggerSlashMenu,
} from '../../src/editor';
import { insertSectionWithTx, TransactionUndoStack } from '../../src/outline';

test('editor: inserts A_0 and f_u inline in title, body, and conclusion without splitting paragraph', () => {
  for (const field of ['title', 'body', 'conclusion'] as const) {
    const initial: InlineNode[] = [{ kind: 'text', text: '增益 与带宽 的关系' }];
    const p1 = {
      hostId: 'sec-01' as SectionId,
      field,
      nodeIndex: 0,
      utf16Offset: 3, // right after "增益 "
    };

    const res1 = insertInlineMathAtPoint(initial, p1, 'A_0');
    assert.equal(res1.ok, true);
    if (!res1.ok) continue;

    // Insert second math f_u after "与带宽 "
    const afterTextNode = res1.nodes[res1.nextPoint.nodeIndex]!;
    assert.equal(afterTextNode.kind, 'text');
    const res2 = insertInlineMathAtPoint(
      res1.nodes,
      { ...res1.nextPoint, utf16Offset: 4 },
      'f_u',
    );
    assert.equal(res2.ok, true);
    if (!res2.ok) continue;

    const mathNodes = res2.nodes.filter((n) => n.kind === 'math');
    assert.equal(mathNodes.length, 2);
    const rendered = renderRichTextReadOnly(res2.nodes);
    assert.equal(rendered.errorCount, 0);
    assert.ok(rendered.html.includes('katex'));
  }
});

test('editor: formula editor bookmark preserves selection on cancel and supports double-click re-edit', () => {
  const initial: InlineNode[] = [
    { kind: 'text', text: '建立时间 ' },
    { kind: 'math', tex: 't_s', display: false },
  ];
  const sel: InlineSelection = {
    kind: 'inline',
    anchor: { hostId: 'blk-01' as SectionId, field: 'body', nodeIndex: 1, utf16Offset: 0 },
    focus: { hostId: 'blk-01' as SectionId, field: 'body', nodeIndex: 1, utf16Offset: 1 },
  };
  const bm = openFormulaEditor(sel, 5);
  assert.deepEqual(cancelFormulaEditor(bm), sel);

  // Re-edit existing math node
  const updated = confirmFormulaEditor(bm, initial, 5, 't_{s,99\\%}', 1);
  assert.equal(updated.ok, true);
  if (updated.ok) {
    assert.equal(updated.nodes[1]?.kind, 'math');
    if (updated.nodes[1]?.kind === 'math') {
      assert.equal(updated.nodes[1].tex, 't_{s,99\\%}');
    }
  }

  // Invalid TeX preserves last valid value
  const invalid = confirmFormulaEditor(bm, initial, 5, '\\badCmdXYZ', 1);
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.nodes, initial);
});

test('editor: heading shortcut ignores IME composition and code/path contexts', () => {
  assert.deepEqual(detectHeadingShortcut('## 建立误差', false, 'body'), {
    level: 2,
    titleText: '建立误差',
  });
  // During IME composition => must not trigger
  assert.equal(detectHeadingShortcut('## 建立误差', true, 'body'), null);
  // Inside code/path => must not trigger
  assert.equal(detectHeadingShortcut('# comment', false, 'code'), null);
  assert.equal(detectHeadingShortcut('# path', false, 'path'), null);
});

test('editor: title rejects block math delimiters and parseRichTextInput delegates to src/math', () => {
  const parsed = parseRichTextInput('INT1 增益 $A_0$', 'title');
  assert.equal(parsed.hasErrors, false);
  assert.equal(parsed.nodes.length, 2);

  const blockInTitle = insertInlineMathAtPoint(
    [{ kind: 'text', text: '标题' }],
    { hostId: 'sec-01' as SectionId, field: 'title', nodeIndex: 0, utf16Offset: 2 },
    '$$x^2$$',
  );
  assert.equal(blockInTitle.ok, false);
  if (!blockInTitle.ok) {
    assert.equal(blockInTitle.code, 'BLOCK_MATH_IN_TITLE');
  }
});

test('editor: multi-node flat text offset resolution inserts A_0 at 2 and f_u at 5 in "建立时间分析"', () => {
  const hostId = 'sec-01' as SectionId;
  const initial: InlineNode[] = [{ kind: 'text', text: '建立时间分析' }];

  const r1 = insertInlineMathAtTextOffset(initial, hostId, 'title', 2, 'A_0');
  assert.equal(r1.ok, true);
  if (!r1.ok) return;

  // Now nodes are ["建立", $A_0$, "时间分析"]; flat text offset 5 lands inside "时间分析" at offset 3
  const r2 = insertInlineMathAtTextOffset(r1.nodes, hostId, 'title', 5, 'f_u');
  assert.equal(r2.ok, true);
  if (!r2.ok) return;

  const mathNodes = r2.nodes.filter((n) => n.kind === 'math');
  assert.equal(mathNodes.length, 2);
  assert.equal(
    r2.nodes.map((n) => (n.kind === 'text' ? n.text : `$${n.tex}$`)).join(''),
    '建立$A_0$时间分$f_u$析',
  );

  // Round-trip point <-> flat offset and multi-node selection
  const sel = resolveInlineSelectionFromTextRange(r2.nodes, hostId, 'title', 1, 5);
  assert.equal(sel.ok, true);
  if (sel.ok) {
    assert.equal(getTextOffsetFromInlinePoint(r2.nodes, sel.selection.anchor), 1);
    assert.equal(getTextOffsetFromInlinePoint(r2.nodes, sel.selection.focus), 5);
  }

  // Surrogate pair boundary check
  const withEmoji: InlineNode[] = [{ kind: 'text', text: '波形😀分析' }];
  const badOffset = resolveInlinePointFromTextOffset(withEmoji, hostId, 'body', 3);
  assert.equal(badOffset.ok, false);
  if (!badOffset.ok) {
    assert.equal(badOffset.code, 'INVALID_UTF16_OFFSET');
  }
});

test('editor: H1-H3, body, conclusion consecutive two-formula insertion, Chinese typing, re-edit and undo', () => {
  const project = createSyntheticProject();
  let doc = project.documents['doc-presim']!;
  const stack = new TransactionUndoStack();

  // Add an H3 section under sec-02-01 (which is H2)
  const h3Res = insertSectionWithTx(doc, project.id, {
    sectionId: 'sec-02-01-01' as SectionId,
    parentSectionId: 'sec-02-01' as SectionId,
    index: 0,
    level: 3,
    title: [{ kind: 'text', text: '建立时间分析' }],
  });
  assert.equal(h3Res.ok, true);
  if (!h3Res.ok) return;
  doc = h3Res.document;

  // Also add a conclusion block under sec-02-01-01
  const conclId = 'blk-concl-01' as BlockId;
  const now = new Date().toISOString();
  const conclBlock: ConclusionBlock = {
    id: conclId,
    kind: 'conclusion',
    nodes: [{ kind: 'text', text: '最终增益与带宽结论' }],
    tags: { labels: [], important: false, stage: 'draft' },
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
  const insConcl = insertBlockWithTx(doc, project.id, 'sec-02-01-01' as SectionId, 0, conclBlock);
  assert.equal(insConcl.ok, true);
  if (!insConcl.ok) return;
  doc = insConcl.document;

  // Test H1 (sec-01), H2 (sec-02-01), H3 (sec-02-01-01), body (blk-para-01), conclusion (blk-concl-01)
  const hosts: Array<{ id: SectionId | BlockId; field: 'title' | 'body' | 'conclusion' }> = [
    { id: 'sec-01' as SectionId, field: 'title' },
    { id: 'sec-02-01' as SectionId, field: 'title' },
    { id: 'sec-02-01-01' as SectionId, field: 'title' },
    { id: 'blk-para-01' as BlockId, field: 'body' },
    { id: conclId, field: 'conclusion' },
  ];

  for (const host of hosts) {
    const r1 = insertInlineMathInHostWithTx(doc, project.id, host.id, host.field, { textUtf16Offset: 2 }, 'A_0');
    assert.equal(r1.ok, true);
    if (!r1.ok) continue;
    stack.push(r1.transaction);
    doc = r1.document;

    const r2 = insertInlineMathInHostWithTx(doc, project.id, host.id, host.field, { textUtf16Offset: 4 }, 'f_u');
    assert.equal(r2.ok, true);
    if (!r2.ok) continue;
    stack.push(r2.transaction);
    doc = r2.document;

    // Double-click re-edit first math node
    const mathIdx = r2.nodes.findIndex((n) => n.kind === 'math');
    assert.ok(mathIdx >= 0);
    const bm = openFormulaEditorForNode(host.id, host.field, mathIdx, doc.revision);
    const reedit = reeditMathInHostWithTx(doc, project.id, bm, mathIdx, 'A_{dc}');
    assert.equal(reedit.ok, true);
    if (!reedit.ok) continue;
    stack.push(reedit.transaction);
    doc = reedit.document;

    // Undo re-edit restores A_0
    const undone = stack.undo(doc);
    doc = undone.document;
    const restoredNodes =
      host.field === 'title'
        ? doc.sections[host.id as SectionId]!.title
        : (doc.blocks[host.id as BlockId] as ParagraphBlock | ConclusionBlock).nodes;
    const firstMath = restoredNodes.find((n) => n.kind === 'math');
    assert.equal(firstMath?.kind === 'math' ? firstMath.tex : '', 'A_0');
  }

  // Continue typing Chinese after inserting math
  const afterMath = insertInlineTextAtPoint(
    [{ kind: 'text', text: '增益' }, { kind: 'math', tex: 'A_0', display: false }],
    { hostId: 'blk-01' as BlockId, field: 'body', nodeIndex: 1, utf16Offset: 1 },
    '满足要求',
  );
  assert.equal(afterMath.ok, true);
  if (afterMath.ok) {
    assert.equal(afterMath.nodes.length, 3);
    assert.equal(afterMath.nextPoint.utf16Offset, 4);
  }
});

test('editor: IME composition guards slash menu and inline math parsing', () => {
  assert.equal(shouldTriggerSlashMenu('/pvt', true, 'body'), false);
  assert.equal(shouldTriggerSlashMenu('/pvt', false, 'body'), true);
  assert.equal(shouldTriggerSlashMenu('/pvt', false, 'code'), false);

  assert.equal(shouldParseInlineMathOnInput(true, 'body'), false);
  assert.equal(shouldParseInlineMathOnInput(false, 'body'), true);
  assert.equal(shouldParseInlineMathOnInput(false, 'path'), false);
});

test('editor: handleKeyDelete protects objects during text editing and handles surrogate pairs', () => {
  const project = createSyntheticProject();
  let doc = project.documents['doc-presim']!;
  const stack = new TransactionUndoStack();

  // Object selection while isEditingText=true must be blocked
  const blocked = handleKeyDelete(
    doc,
    project.id,
    { kind: 'object', targetKind: 'section', targetId: 'sec-02' },
    { isEditingText: true },
  );
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.code, 'TEXT_EDITING_ACTIVE');
  }

  // Inline character delete inside body does not delete block and is undoable
  const inlineDel = handleKeyDelete(
    doc,
    project.id,
    {
      kind: 'inline',
      anchor: { hostId: 'blk-para-01' as BlockId, field: 'body', nodeIndex: 0, utf16Offset: 0 },
      focus: { hostId: 'blk-para-01' as BlockId, field: 'body', nodeIndex: 0, utf16Offset: 0 },
    },
    { isEditingText: true, direction: 'forward' },
  );
  assert.equal(inlineDel.ok, true);
  if (!inlineDel.ok) return;
  stack.push(inlineDel.transaction);
  doc = inlineDel.document;
  assert.ok(doc.blocks['blk-para-01' as BlockId]);

  const undone = stack.undo(doc);
  doc = undone.document;
  assert.deepEqual(
    (doc.blocks['blk-para-01' as BlockId] as ParagraphBlock).nodes,
    (project.documents['doc-presim']!.blocks['blk-para-01' as BlockId] as ParagraphBlock).nodes,
  );

  // Surrogate pair delete removes full emoji in one step
  const emojiRes = deleteInlineAtPoint(
    [{ kind: 'text', text: 'A😀B' }],
    { hostId: 'blk-01' as BlockId, field: 'body', nodeIndex: 0, utf16Offset: 3 },
    'backward',
  );
  assert.equal(emojiRes.ok, true);
  if (emojiRes.ok) {
    assert.deepEqual(emojiRes.nodes, [{ kind: 'text', text: 'AB' }]);
    assert.equal(emojiRes.nextPoint.utf16Offset, 1);
  }

  // Block-gap MathBlock insert + undo
  const now = new Date().toISOString();
  const mathBlock: MathBlock = {
    id: 'blk-math-drop' as BlockId,
    kind: 'math',
    tex: '\\frac{kT}{C}',
    tags: { labels: [], important: false, stage: 'draft' },
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
  const insBlock = insertBlockWithTx(doc, project.id, 'sec-01' as SectionId, 0, mathBlock);
  assert.equal(insBlock.ok, true);
  if (!insBlock.ok) return;
  stack.push(insBlock.transaction);
  doc = insBlock.document;
  assert.ok(doc.blocks['blk-math-drop' as BlockId]);
  const undoneBlock = stack.undo(doc);
  assert.equal(undoneBlock.document.blocks['blk-math-drop' as BlockId], undefined);
});
