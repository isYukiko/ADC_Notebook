import type {
  Block,
  BlockId,
  Document,
  DocumentPatch,
  InlineNode,
  ProjectId,
  Section,
  SectionId,
  SectionLevel,
  TagMetadata,
  TransactionId,
  TransactionRecord,
} from '../contracts';
import { computeSectionNumbers, moveSection } from '../contracts';
import { serialize } from '../math';
import { renderRichTextReadOnly } from '../editor/inline-host';

export interface OutlineItem {
  readonly sectionId: SectionId;
  readonly parentSectionId: SectionId | null;
  readonly level: SectionLevel;
  readonly number: string;
  readonly titleText: string;
  readonly titleHtml: string;
  readonly collapsed: boolean;
  readonly childCount: number;
  readonly blockCount: number;
}

export interface DeleteGuardContext {
  readonly isEditingText?: boolean;
}

export interface CascadeImpact {
  readonly removedSectionIds: readonly SectionId[];
  readonly removedBlockIds: readonly BlockId[];
}

export type OutlineOpResult<T extends object = object> =
  | ({ readonly ok: true; readonly document: Document; readonly transaction: TransactionRecord } & T)
  | { readonly ok: false; readonly code: string; readonly message: string };

function defaultTags(): TagMetadata {
  return { labels: [] };
}

function nowIso(): string {
  return new Date().toISOString();
}

function nextTxId(): TransactionId {
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` as TransactionId;
}

/**
 * Builds the flat ordered outline from Document using computeSectionNumbers
 * and renders section titles through src/math without storing duplicate title strings.
 */
export function buildOutlineItems(doc: Document): OutlineItem[] {
  const numbers = computeSectionNumbers(doc);
  const items: OutlineItem[] = [];

  const visit = (sectionId: SectionId): void => {
    const section = doc.sections[sectionId];
    if (!section) {
      return;
    }
    const rendered=renderRichTextReadOnly(section.title);
    items.push({
      sectionId: section.id,
      parentSectionId: section.parentSectionId,
      level: section.level,
      number: numbers[section.id] ?? '',
      titleText: serialize(section.title),
      titleHtml: rendered.html,
      collapsed: Boolean(section.collapsed),
      childCount: section.childSectionIds.length,
      blockCount: section.blockIds.length,
    });
    for (const childId of section.childSectionIds) {
      visit(childId);
    }
  };

  for (const rootId of doc.rootSectionIds) {
    visit(rootId);
  }
  return items;
}

export interface InsertSectionInput {
  readonly rootLevel?: 1|2;
  readonly sectionId: SectionId;
  readonly parentSectionId: SectionId | null;
  readonly index: number;
  readonly level: SectionLevel;
  readonly title: readonly InlineNode[];
}

export function insertSectionWithTx(
  doc: Document,
  projectId: ProjectId,
  input: InsertSectionInput,
): OutlineOpResult {
  if (doc.sections[input.sectionId]) {
    return {
      ok: false,
      code: 'DUPLICATE_ID',
      message: `章节 ID "${input.sectionId}" 已存在`,
    };
  }

  const expectedLevel: number =
    input.parentSectionId === null
      ? input.rootLevel??1
      : (doc.sections[input.parentSectionId]?.level ?? 0) + 1;

  if (input.parentSectionId !== null && !doc.sections[input.parentSectionId]) {
    return {
      ok: false,
      code: 'ORPHAN_REFERENCE',
      message: `父章节 "${input.parentSectionId}" 不存在`,
    };
  }

  if (input.level !== expectedLevel || expectedLevel > 4) {
    return {
      ok: false,
      code: 'INVALID_SECTION_LEVEL',
      message: `禁止越级或超深插入：期望层级 ${expectedLevel}，实际 ${input.level}`,
    };
  }

  const ts = nowIso();
  const newSection: Section = {
    id: input.sectionId,
    documentId: doc.id,
    parentSectionId: input.parentSectionId,
    level: input.level,
    title: input.title,
    childSectionIds: [],
    blockIds: [],
    tags: defaultTags(),
    revision: 1,
  };

  const nextSections: Record<SectionId, Section> = {
    ...doc.sections,
    [newSection.id]: newSection,
  };
  let nextRootIds = [...doc.rootSectionIds];
  let clampedIndex = input.index;

  if (input.parentSectionId === null) {
    clampedIndex = Math.max(0, Math.min(input.index, nextRootIds.length));
    nextRootIds.splice(clampedIndex, 0, newSection.id);
  } else {
    const parent = nextSections[input.parentSectionId]!;
    const nextChildren = [...parent.childSectionIds];
    clampedIndex = Math.max(0, Math.min(input.index, nextChildren.length));
    nextChildren.splice(clampedIndex, 0, newSection.id);
    nextSections[parent.id] = { ...parent, childSectionIds: nextChildren };
  }

  const nextDoc: Document = {
    ...doc,
    revision: doc.revision + 1,
    rootSectionIds: nextRootIds,
    sections: nextSections,
    updatedAt: ts,
  };

  const op: DocumentPatch = {
    op: 'insert_section',
    section: newSection,
    parentSectionId: input.parentSectionId,
    index: clampedIndex,
  };
  const inv: DocumentPatch = {
    op: 'delete_section',
    sectionId: newSection.id,
    parentSectionId: input.parentSectionId,
    index: clampedIndex,
    removedSubtreeSections: [newSection],
    removedBlocks: [],
  };

  const transaction: TransactionRecord = {
    id: nextTxId(),
    projectId,
    documentId: doc.id,
    targetId: newSection.id,
    baseRevision: doc.revision,
    resultRevision: nextDoc.revision,
    operations: [op],
    inverseOperations: [inv],
    timestamp: ts,
    label: '插入章节',
  };

  return { ok: true, document: nextDoc, transaction };
}

export function moveSectionWithTx(
  doc: Document,
  projectId: ProjectId,
  sectionId: SectionId,
  targetParentId: SectionId | null,
  targetIndex: number,
  rootLevel: 1|2 = 1,
): OutlineOpResult<{ readonly numbers: Record<SectionId, string> }> {
  const existing = doc.sections[sectionId];
  if (!existing) {
    return { ok: false, code: 'ORPHAN_REFERENCE', message: `章节 "${sectionId}" 不存在` };
  }

  const fromParentId = existing.parentSectionId;
  const oldSiblings =
    fromParentId === null
      ? doc.rootSectionIds
      : (doc.sections[fromParentId]?.childSectionIds ?? []);
  const fromIndex = Math.max(0, oldSiblings.indexOf(sectionId));

  const moved = moveSection(doc, sectionId, targetParentId, targetIndex, rootLevel);
  if (!moved.ok) {
    return moved;
  }

  const ts = nowIso();
  const nextDoc: Document = {
    ...moved.document,
    revision: doc.revision + 1,
    updatedAt: ts,
  };

  const op: DocumentPatch = {
    op: 'move_section',
    sectionId,
    fromParentId,
    fromIndex,
    toParentId: targetParentId,
    toIndex: targetIndex,
    ...(rootLevel===2&&targetParentId===null&&{rootLevel}),
  };
  const inv: DocumentPatch = {
    op: 'move_section',
    sectionId,
    fromParentId: targetParentId,
    fromIndex: targetIndex,
    toParentId: fromParentId,
    toIndex: fromIndex,
    ...(rootLevel===2&&fromParentId===null&&{rootLevel:existing.level}),
  };

  return {
    ok: true,
    document: nextDoc,
    numbers: computeSectionNumbers(nextDoc),
    transaction: {
      id: nextTxId(),
      projectId,
      documentId: doc.id,
      targetId: sectionId,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: [op],
      inverseOperations: [inv],
      timestamp: ts,
      label: '移动章节',
    },
  };
}

function collectSubtreeIds(doc: Document, rootId: SectionId): SectionId[] {
  const result: SectionId[] = [];
  const stack: SectionId[] = [rootId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const sec = doc.sections[current];
    if (!sec) {
      continue;
    }
    result.push(current);
    for (let i = sec.childSectionIds.length - 1; i >= 0; i--) {
      stack.push(sec.childSectionIds[i]!);
    }
  }
  return result;
}

export function deleteSectionWithTx(
  doc: Document,
  projectId: ProjectId,
  sectionId: SectionId,
  guard: DeleteGuardContext = {},
): OutlineOpResult<{ readonly cascadeImpact: CascadeImpact }> {
  if (guard.isEditingText) {
    return {
      ok: false,
      code: 'TEXT_EDITING_ACTIVE',
      message: '文本编辑期间 Delete 仅用于文本编辑，不删除章节对象',
    };
  }

  const target = doc.sections[sectionId];
  if (!target) {
    return { ok: false, code: 'ORPHAN_REFERENCE', message: `章节 "${sectionId}" 不存在` };
  }

  const subtreeIds = collectSubtreeIds(doc, sectionId);
  const removedSections: Section[] = [];
  const removedBlocks: Block[] = [];
  const removedBlockIds: BlockId[] = [];

  const nextSections: Record<SectionId, Section> = { ...doc.sections };
  const nextBlocks: Record<BlockId, Block> = { ...doc.blocks };

  for (const id of subtreeIds) {
    const sec = nextSections[id];
    if (!sec) {
      continue;
    }
    removedSections.push(sec);
    for (const blockId of sec.blockIds) {
      const blk = nextBlocks[blockId];
      if (blk) {
        removedBlocks.push(blk);
        removedBlockIds.push(blockId);
        delete nextBlocks[blockId];
      }
    }
    delete nextSections[id];
  }

  let nextRootIds = [...doc.rootSectionIds];
  let index = 0;
  if (target.parentSectionId === null) {
    index = Math.max(0, nextRootIds.indexOf(sectionId));
    nextRootIds = nextRootIds.filter((id) => id !== sectionId);
  } else {
    const parent = nextSections[target.parentSectionId];
    if (parent) {
      index = Math.max(0, parent.childSectionIds.indexOf(sectionId));
      nextSections[parent.id] = {
        ...parent,
        childSectionIds: parent.childSectionIds.filter((id) => id !== sectionId),
      };
    }
  }

  const ts = nowIso();
  const nextDoc: Document = {
    ...doc,
    revision: doc.revision + 1,
    rootSectionIds: nextRootIds,
    sections: nextSections,
    blocks: nextBlocks,
    updatedAt: ts,
  };

  const deleteOp: DocumentPatch = {
    op: 'delete_section',
    sectionId,
    parentSectionId: target.parentSectionId,
    index,
    removedSubtreeSections: removedSections,
    removedBlocks,
  };

  // Inverse restores the root section first, then all descendant sections and blocks.
  const restoreOps: DocumentPatch[] = [
    {
      op: 'insert_section',
      section: target,
      parentSectionId: target.parentSectionId,
      index,
    },
  ];
  for (const sec of removedSections.slice(1)) {
    const parent = removedSections.find((s) => s.id === sec.parentSectionId);
    const childIdx = parent ? parent.childSectionIds.indexOf(sec.id) : 0;
    restoreOps.push({
      op: 'insert_section',
      section: sec,
      parentSectionId: sec.parentSectionId,
      index: Math.max(0, childIdx),
    });
  }
  for (const sec of removedSections) {
    sec.blockIds.forEach((bId, bIdx) => {
      const blk = removedBlocks.find((b) => b.id === bId);
      if (blk) {
        restoreOps.push({
          op: 'insert_block',
          block: blk,
          sectionId: sec.id,
          index: bIdx,
        });
      }
    });
  }

  return {
    ok: true,
    document: nextDoc,
    cascadeImpact: {
      removedSectionIds: subtreeIds,
      removedBlockIds,
    },
    transaction: {
      id: nextTxId(),
      projectId,
      documentId: doc.id,
      targetId: sectionId,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: [deleteOp],
      inverseOperations: restoreOps,
      timestamp: ts,
      label: '删除章节子树',
    },
  };
}

export function deleteBlockWithTx(
  doc: Document,
  projectId: ProjectId,
  sectionId: SectionId,
  blockId: BlockId,
  guard: DeleteGuardContext = {},
): OutlineOpResult {
  if (guard.isEditingText) {
    return {
      ok: false,
      code: 'TEXT_EDITING_ACTIVE',
      message: '文本编辑期间 Delete 仅用于文本编辑，不删除内容块',
    };
  }

  const section = doc.sections[sectionId];
  const block = doc.blocks[blockId];
  if (!section || !block) {
    return { ok: false, code: 'ORPHAN_REFERENCE', message: '目标章节或内容块不存在' };
  }

  const index = section.blockIds.indexOf(blockId);
  if (index < 0) {
    return { ok: false, code: 'ORPHAN_REFERENCE', message: '内容块不属于指定章节' };
  }

  const nextBlocks = { ...doc.blocks };
  delete nextBlocks[blockId];
  const nextSections = {
    ...doc.sections,
    [sectionId]: {
      ...section,
      blockIds: section.blockIds.filter((id) => id !== blockId),
    },
  };

  const ts = nowIso();
  const nextDoc: Document = {
    ...doc,
    revision: doc.revision + 1,
    sections: nextSections,
    blocks: nextBlocks,
    updatedAt: ts,
  };

  return {
    ok: true,
    document: nextDoc,
    transaction: {
      id: nextTxId(),
      projectId,
      documentId: doc.id,
      targetId: blockId,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: [{ op: 'delete_block', blockId, sectionId, index, removedBlock: block }],
      inverseOperations: [{ op: 'insert_block', block, sectionId, index }],
      timestamp: ts,
      label: '删除内容块',
    },
  };
}

export function toggleSectionCollapsed(
  doc: Document,
  sectionId: SectionId,
  collapsed?: boolean,
): Document {
  const sec = doc.sections[sectionId];
  if (!sec) {
    return doc;
  }
  const nextCollapsed = collapsed ?? !Boolean(sec.collapsed);
  return {
    ...doc,
    sections: {
      ...doc.sections,
      [sectionId]: { ...sec, collapsed: nextCollapsed },
    },
  };
}

export function setAllSectionsCollapsed(doc: Document, collapsed: boolean): Document {
  const nextSections: Record<SectionId, Section> = {};
  for (const [id, sec] of Object.entries(doc.sections)) {
    nextSections[id as SectionId] = { ...sec, collapsed };
  }
  return { ...doc, sections: nextSections };
}
