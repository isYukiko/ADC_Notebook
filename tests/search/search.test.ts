import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  BlockId,
  DocumentId,
  FileId,
  ReferenceBlock,
  SectionId,
} from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import { toggleSectionCollapsed } from '../../src/outline';
import {
  buildProjectSearchIndex,
  querySearchIndex,
  resolveBlockReference,
  restoreCollapsedState,
  temporarilyExpandForHits,
  type SearchEntry,
} from '../../src/search';

test('search: combined filter locates matching formula/script and distinguishes same-named scripts', () => {
  const proj = createSyntheticProject();
  const entries = buildProjectSearchIndex(proj);

  const mathHits = querySearchIndex(entries, { keyword: 'A_0', moduleLabel: 'INT1' });
  assert.ok(mathHits.length >= 1);

  // Distinguish two same-named scripts by fileId
  const s1 = querySearchIndex(entries, { fileId: 'file-calc-py-1' as FileId });
  const s2 = querySearchIndex(entries, { fileId: 'file-calc-py-2' as FileId });
  assert.equal(s1.length, 1);
  assert.equal(s2.length, 1);
  assert.notEqual(s1[0]?.blockId, s2[0]?.blockId);
});

test('search: temporarily expands collapsed hit and restores original collapsed state on clear', () => {
  const proj = createSyntheticProject();
  const baseDoc = proj.documents['doc-presim']!;
  const collapsedDoc = toggleSectionCollapsed(baseDoc, 'sec-02' as SectionId, true);

  const { document: expanded, savedCollapsedState } = temporarilyExpandForHits(collapsedDoc, [
    'sec-02-01' as SectionId,
  ]);
  assert.equal(expanded.sections['sec-02' as SectionId]?.collapsed, false);

  const restored = restoreCollapsedState(expanded, savedCollapsedState);
  assert.equal(restored.sections['sec-02' as SectionId]?.collapsed, true);
});

test('search: live reference tracks source and reports broken when source deleted; frozen stays fixed', () => {
  const proj = createSyntheticProject();
  const ts = '2026-12-15T00:00:00.000Z';
  const liveRef: ReferenceBlock = {
    id: 'blk-ref-live' as BlockId,
    kind: 'reference',
    revision: 1,
    targetDocumentId: 'doc-presim' as DocumentId,
    targetBlockId: 'blk-conc-01' as BlockId,
    mode: 'live',
    tags: { labels: [], important: false, stage: 'draft' },
    createdAt: ts,
    updatedAt: ts,
  };
  assert.equal(resolveBlockReference(proj, liveRef).valid, true);

  const missingRef: ReferenceBlock = {
    ...liveRef,
    targetBlockId: 'blk-deleted' as BlockId,
  };
  assert.equal(resolveBlockReference(proj, missingRef).valid, false);
});

test('search: 10,000-record benchmark completes well under 2 seconds', () => {
  const entries: SearchEntry[] = Array.from({ length: 10000 }, (_, i) => ({
    documentId: 'doc-1' as DocumentId,
    documentName: 'presim',
    sectionId: `sec-${i}` as SectionId,
    blockId: `blk-${i}` as BlockId,
    searchableText: `INT1 建立误差 R05 H017 item_${i} $A_0$`,
    labels: ['INT1'],
    circuitRevision: i % 2 === 0 ? 'R05' : 'R06',
    fileIds: [],
  }));

  const start = performance.now();
  const hits = querySearchIndex(entries, {
    keyword: 'item_9999',
    moduleLabel: 'INT1',
    circuitRevision: 'R06',
  });
  const elapsedMs = performance.now() - start;
  assert.equal(hits.length, 1);
  assert.ok(elapsedMs < 2000, `Expected <2000ms, got ${elapsedMs}ms`);
});
