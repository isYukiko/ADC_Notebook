import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  BlockId,
  DocumentId,
  FileId,
  FileVersionId,
  ProjectId,
  SectionId,
  TemplateId,
} from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import { TransactionUndoStack } from '../../src/outline';
import {
  extractCompositeBlockTemplate,
  extractSectionSubtreeTemplate,
  hasTemplateCycle,
  instantiateCompositeIntoSection,
  instantiateDocumentFromTemplate,
  type NotebookTemplate,
} from '../../src/templates';

test('templates: OTA Design composite inserts twice independently and undoes in one step', () => {
  const proj = createSyntheticProject();
  const doc = proj.documents['doc-presim']!;
  const stack = new TransactionUndoStack();

  const tpl = extractCompositeBlockTemplate(
    doc,
    ['blk-math-01' as BlockId, 'blk-conc-01' as BlockId],
    { templateId: 'tpl-ota' as TemplateId, name: 'OTA Design', preserveFormulas: true },
  );

  // Conclusion status is cleansed back to unchecked
  assert.equal((tpl.blocks['blk-conc-01' as BlockId] as { status?: string }).status, 'unchecked');
  // Formula is preserved when preserveFormulas=true
  assert.ok((tpl.blocks['blk-math-01' as BlockId] as { tex: string }).tex.length > 0);

  const ins1 = instantiateCompositeIntoSection(doc, proj.id, 'sec-01' as SectionId, tpl);
  assert.equal(ins1.ok, true);
  if (!ins1.ok) return;

  const ins2 = instantiateCompositeIntoSection(ins1.document, proj.id, 'sec-01' as SectionId, tpl);
  assert.equal(ins2.ok, true);
  if (!ins2.ok) return;

  // Two insertions have completely distinct block IDs
  assert.notEqual(ins1.insertedBlockIds[0], ins2.insertedBlockIds[0]);
  stack.push(ins2.transaction);

  // One undo removes the entire second composite insertion
  const undone = stack.undo(ins2.document);
  assert.equal(undone.document.blocks[ins2.insertedBlockIds[0]!], undefined);
  assert.ok(undone.document.blocks[ins1.insertedBlockIds[0]!]);
});

test('templates: document template instantiates cleanly across projects and blocks cycles', () => {
  const proj = createSyntheticProject();
  const doc = proj.documents['doc-presim']!;

  const docTpl = extractSectionSubtreeTemplate(doc, doc.rootSectionIds, 'document', {
    templateId: 'tpl-presim' as TemplateId,
    name: 'ADC 前仿标准模板',
    preserveFormulas: true,
  });

  const newDoc = instantiateDocumentFromTemplate(
    docTpl,
    'proj-adc-b' as ProjectId,
    'doc-b-presim' as DocumentId,
    'presim',
  );
  assert.equal(newDoc.projectId, 'proj-adc-b');
  assert.equal(newDoc.rootSectionIds.length, 2);
  assert.notEqual(newDoc.rootSectionIds[0], doc.rootSectionIds[0]);

  // Cycle detection
  const tMap: Record<TemplateId, NotebookTemplate> = {
    't-a': { ...docTpl, id: 't-a' as TemplateId, childTemplateIds: ['t-b' as TemplateId] },
    't-b': { ...docTpl, id: 't-b' as TemplateId, childTemplateIds: [] },
  } as Record<TemplateId, NotebookTemplate>;
  assert.equal(hasTemplateCycle(tMap, 't-a' as TemplateId, 't-a' as TemplateId), true);
  assert.equal(hasTemplateCycle(tMap, 't-b' as TemplateId, 't-a' as TemplateId), true);
});

test('templates: default extraction clears script paths, fileId, versionId, and file/image refs', () => {
  const proj = createSyntheticProject();
  const baseDoc = proj.documents['doc-presim']!;
  const ts = new Date().toISOString();
  const scriptId = 'blk-script-cleanse' as BlockId;
  const fileId = 'blk-file-cleanse' as BlockId;
  const sec = baseDoc.sections['sec-01' as SectionId]!;

  const docWithRefs = {
    ...baseDoc,
    sections: {
      ...baseDoc.sections,
      'sec-01': { ...sec, blockIds: [...sec.blockIds, scriptId, fileId] },
    },
    blocks: {
      ...baseDoc.blocks,
      [scriptId]: {
        id: scriptId,
        kind: 'script' as const,
        revision: 1,
        tags: { labels: [], important: false, stage: 'reviewed' as const },
        fileId: 'file-old-script' as FileId,
        versionId: 'ver-old-001' as FileVersionId,
        language: 'python' as const,
        purpose: '计算建立误差',
        parameters: 'D:\\Synthetic\\old.py --corner tt',
        note: [{ kind: 'text' as const, text: '旧备注' }],
        createdAt: ts,
        updatedAt: ts,
      },
      [fileId]: {
        id: fileId,
        kind: 'file' as const,
        revision: 1,
        tags: { labels: [], important: false, stage: 'draft' as const },
        fileId: 'file-old-csv' as FileId,
        versionId: 'ver-csv-1' as FileVersionId,
        createdAt: ts,
        updatedAt: ts,
      },
    },
  };

  const tpl = extractSectionSubtreeTemplate(docWithRefs, ['sec-01' as SectionId], 'section', {
    templateId: 'tpl-clean' as TemplateId,
    name: 'Clean Section',
  });

  const cleansedScript = tpl.blocks[scriptId] as {
    fileId: string;
    versionId: string;
    parameters?: string;
    purpose: string;
    note?: unknown;
  };
  assert.equal(cleansedScript.fileId, '');
  assert.equal(cleansedScript.versionId, '');
  assert.equal(cleansedScript.parameters, undefined);
  assert.equal(cleansedScript.purpose, '计算建立误差');
  assert.equal(cleansedScript.note, undefined);

  const cleansedFile = tpl.blocks[fileId] as { fileId: string; versionId?: string };
  assert.equal(cleansedFile.fileId, '');
  assert.equal(cleansedFile.versionId, undefined);
});
