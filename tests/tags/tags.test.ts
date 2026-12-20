import test from 'node:test';
import assert from 'node:assert/strict';
import type { DocumentId, SectionId } from '../../src/contracts';
import {
  addAttributeLabel,
  BUILTIN_TOOLBOX_TAGS,
  previewTagDrop,
  resolveTagDropAction,
  searchToolboxTags,
} from '../../src/tags';

test('tags: routes math tag drop to inline vs block gap and blocks invalid/readonly/cancelled drops', () => {
  const mathTag = BUILTIN_TOOLBOX_TAGS.find((t) => t.id === 'tag-math')!;
  const inlineDrop = resolveTagDropAction(mathTag, {
    kind: 'inline',
    point: { hostId: 'sec-01' as SectionId, field: 'title', nodeIndex: 0, utf16Offset: 2 },
  });
  assert.equal(inlineDrop.ok, true);
  if (inlineDrop.ok) {
    assert.equal(inlineDrop.action, 'insert_inline_math');
  }

  const blockDrop = resolveTagDropAction(mathTag, {
    kind: 'block_gap',
    dropPoint: { kind: 'block', documentId: 'doc-1' as DocumentId, parentSectionId: 'sec-01' as SectionId, index: 0 },
  });
  assert.equal(blockDrop.ok, true);
  if (blockDrop.ok) {
    assert.equal(blockDrop.action, 'insert_block');
    if (blockDrop.action === 'insert_block') {
      assert.equal(blockDrop.blockKind, 'math');
    }
  }

  // Esc cancel & read-only & text selection guard
  const cancelled = resolveTagDropAction(
    mathTag,
    { kind: 'inline', point: { hostId: 'sec-01' as SectionId, field: 'body', nodeIndex: 0, utf16Offset: 0 } },
    { cancelled: true },
  );
  assert.equal(cancelled.ok, false);

  const readOnly = resolveTagDropAction(mathTag, {
    kind: 'block_gap',
    dropPoint: { kind: 'block', documentId: 'doc-1' as DocumentId, parentSectionId: null, index: 0 },
    readOnly: true,
  });
  assert.equal(readOnly.ok, false);

  const selecting = resolveTagDropAction(
    mathTag,
    { kind: 'block_gap', dropPoint: { kind: 'block', documentId: 'doc-1' as DocumentId, parentSectionId: null, index: 0 } },
    { isSelectingText: true },
  );
  assert.equal(selecting.ok, false);
});

test('tags: searches by Chinese/English/slash and deduplicates attribute labels', () => {
  const pvtMatches = searchToolboxTags('/pvt');
  assert.ok(pvtMatches.some((t) => t.id === 'tag-pvt'));

  const zhMatches = searchToolboxTags('公式');
  assert.ok(zhMatches.some((t) => t.id === 'tag-math'));

  const base = { labels: ['INT1'], important: false, stage: 'draft' as const };
  const deduped = addAttributeLabel(base, 'INT1');
  assert.deepEqual(deduped.labels, ['INT1']);
  const added = addAttributeLabel(base, '待复测');
  assert.deepEqual(added.labels, ['INT1', '待复测']);

  const mathTag = BUILTIN_TOOLBOX_TAGS.find((t) => t.id === 'tag-math')!;
  const inlinePreview = previewTagDrop(mathTag, {
    kind: 'inline',
    point: { hostId: 'sec-01' as SectionId, field: 'body', nodeIndex: 0, utf16Offset: 0 },
  });
  assert.equal(inlinePreview.visible, true);
  assert.equal(inlinePreview.indicator, 'inline_bookmark');

  const blockPreview = previewTagDrop(mathTag, {
    kind: 'block_gap',
    dropPoint: { kind: 'block', documentId: 'doc-1' as DocumentId, parentSectionId: 'sec-01' as SectionId, index: 0 },
  });
  assert.equal(blockPreview.visible, true);
  assert.equal(blockPreview.indicator, 'block_insertion_line');

  const cancelledPreview = previewTagDrop(
    mathTag,
    { kind: 'inline', point: { hostId: 'sec-01' as SectionId, field: 'body', nodeIndex: 0, utf16Offset: 0 } },
    { cancelled: true },
  );
  assert.equal(cancelledPreview.visible, false);
  assert.equal(cancelledPreview.indicator, 'none');
});
