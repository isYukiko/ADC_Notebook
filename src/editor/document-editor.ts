import type {
  Block,
  BlockId,
  Document,
  DocumentPatch,
  EditorBookmark,
  InlineNode,
  InlinePoint,
  ProjectId,
  RichTextFieldKind,
  SectionId,
  Selection,
  TransactionId,
  TransactionRecord,
} from '../contracts';
import { deleteBlockWithTx, deleteSectionWithTx } from '../outline';
import {
  confirmFormulaEditor,
  deleteInlineAtPoint,
  insertInlineMathAtPoint,
  insertInlineMathAtTextOffset,
} from './inline-host';

export type DocumentEditorResult<T extends object = object> =
  | ({ readonly ok: true; readonly document: Document; readonly transaction: TransactionRecord } & T)
  | { readonly ok: false; readonly code: string; readonly message: string };

function nowIso(): string {
  return new Date().toISOString();
}

function nextTxId(): TransactionId {
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` as TransactionId;
}

function readHostInlineNodes(
  doc: Document,
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
): { ok: true; nodes: readonly InlineNode[] } | { ok: false; code: string; message: string } {
  const sec = doc.sections[hostId as SectionId];
  if (sec && field === 'title') {
    return { ok: true, nodes: sec.title };
  }
  const blk = doc.blocks[hostId as BlockId];
  if (blk && (blk.kind === 'paragraph' || blk.kind === 'conclusion')) {
    return { ok: true, nodes: blk.nodes };
  }
  return { ok: false, code: 'ORPHAN_REFERENCE', message: `宿主 ${hostId} (${field}) 不存在或不支持行内富文本` };
}

function writeHostInlineNodes(
  doc: Document,
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
  nextNodes: readonly InlineNode[],
  ts: string,
): Document {
  const sec = doc.sections[hostId as SectionId];
  if (sec && field === 'title') {
    return {
      ...doc,
      revision: doc.revision + 1,
      sections: {
        ...doc.sections,
        [sec.id]: { ...sec, title: nextNodes, revision: sec.revision + 1 },
      },
      updatedAt: ts,
    };
  }
  const blk = doc.blocks[hostId as BlockId];
  if (blk && (blk.kind === 'paragraph' || blk.kind === 'conclusion')) {
    return {
      ...doc,
      revision: doc.revision + 1,
      blocks: {
        ...doc.blocks,
        [blk.id]: { ...blk, nodes: nextNodes, revision: blk.revision + 1 },
      },
      updatedAt: ts,
    };
  }
  return doc;
}

/**
 * 更新指定宿主字段（章节标题、正文或结论）的行内节点并生成可撤销事务。
 */
export function updateInlineFieldWithTx(
  doc: Document,
  projectId: ProjectId,
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
  nextNodes: readonly InlineNode[],
  label = '更新行内内容',
): DocumentEditorResult<{ readonly nodes: readonly InlineNode[] }> {
  const current = readHostInlineNodes(doc, hostId, field);
  if (!current.ok) {
    return current;
  }

  const ts = nowIso();
  const nextDoc = writeHostInlineNodes(doc, hostId, field, nextNodes, ts);
  const op: DocumentPatch = {
    op: 'update_inline',
    hostId,
    field,
    previousNodes: current.nodes,
    nextNodes,
  };
  const inv: DocumentPatch = {
    op: 'update_inline',
    hostId,
    field,
    previousNodes: nextNodes,
    nextNodes: current.nodes,
  };

  return {
    ok: true,
    document: nextDoc,
    nodes: nextNodes,
    transaction: {
      id: nextTxId(),
      projectId,
      documentId: doc.id,
      targetId: hostId,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: [op],
      inverseOperations: [inv],
      timestamp: ts,
      label,
    },
  };
}

/**
 * 在 H1–H3 标题、正文或结论的任意节点/文本偏移位置插入行内公式并生成可撤销事务。
 * 支持在同一宿主段内连续插入多个公式而不拆分段落。
 */
export function insertInlineMathInHostWithTx(
  doc: Document,
  projectId: ProjectId,
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
  target: InlinePoint | { readonly textUtf16Offset: number },
  rawTex: string,
): DocumentEditorResult<{ readonly nodes: readonly InlineNode[]; readonly nextPoint: InlinePoint }> {
  const current = readHostInlineNodes(doc, hostId, field);
  if (!current.ok) {
    return current;
  }

  const inserted =
    'textUtf16Offset' in target
      ? insertInlineMathAtTextOffset(current.nodes, hostId, field, target.textUtf16Offset, rawTex)
      : insertInlineMathAtPoint(current.nodes, target, rawTex);

  if (!inserted.ok) {
    return { ok: false, code: inserted.code, message: inserted.message };
  }

  const committed = updateInlineFieldWithTx(doc, projectId, hostId, field, inserted.nodes, '插入行内公式');
  if (!committed.ok) {
    return committed;
  }
  return {
    ...committed,
    nextPoint: inserted.nextPoint,
  };
}

/**
 * 通过书签确认双击回改已有公式，失败时保留原有效公式且不生成事务。
 */
export function reeditMathInHostWithTx(
  doc: Document,
  projectId: ProjectId,
  bookmark: EditorBookmark,
  mathNodeIndex: number,
  rawTex: string,
): DocumentEditorResult<{ readonly nodes: readonly InlineNode[]; readonly nextPoint: InlinePoint }> {
  const current = readHostInlineNodes(doc, bookmark.hostId, bookmark.field);
  if (!current.ok) {
    return current;
  }

  const confirmed = confirmFormulaEditor(bookmark, current.nodes, doc.revision, rawTex, mathNodeIndex);
  if (!confirmed.ok) {
    return { ok: false, code: confirmed.code, message: confirmed.message };
  }

  const committed = updateInlineFieldWithTx(
    doc,
    projectId,
    bookmark.hostId,
    bookmark.field,
    confirmed.nodes,
    '回改行内公式',
  );
  if (!committed.ok) {
    return committed;
  }
  return {
    ...committed,
    nextPoint: confirmed.nextPoint,
  };
}

/**
 * 在章节内插入独立内容块（如段间拖放产生的独立公式块）并生成可撤销事务。
 */
export function insertBlockWithTx(
  doc: Document,
  projectId: ProjectId,
  sectionId: SectionId,
  index: number,
  block: Block,
  label = '插入内容块',
): DocumentEditorResult {
  const sec = doc.sections[sectionId];
  if (!sec) {
    return { ok: false, code: 'ORPHAN_REFERENCE', message: `目标章节 "${sectionId}" 不存在` };
  }
  if (doc.blocks[block.id]) {
    return { ok: false, code: 'DUPLICATE_ID', message: `内容块 ID "${block.id}" 已存在` };
  }

  const clampedIndex = Math.max(0, Math.min(index, sec.blockIds.length));
  const nextBlockIds = [...sec.blockIds];
  nextBlockIds.splice(clampedIndex, 0, block.id);

  const ts = nowIso();
  const nextDoc: Document = {
    ...doc,
    revision: doc.revision + 1,
    sections: {
      ...doc.sections,
      [sectionId]: { ...sec, blockIds: nextBlockIds },
    },
    blocks: {
      ...doc.blocks,
      [block.id]: block,
    },
    updatedAt: ts,
  };

  const op: DocumentPatch = { op: 'insert_block', block, sectionId, index: clampedIndex };
  const inv: DocumentPatch = {
    op: 'delete_block',
    blockId: block.id,
    sectionId,
    index: clampedIndex,
    removedBlock: block,
  };

  return {
    ok: true,
    document: nextDoc,
    transaction: {
      id: nextTxId(),
      projectId,
      documentId: doc.id,
      targetId: block.id,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: [op],
      inverseOperations: [inv],
      timestamp: ts,
      label,
    },
  };
}

export interface HandleKeyDeleteContext {
  readonly isEditingText: boolean;
  readonly isComposing?: boolean;
  readonly direction?: 'backward' | 'forward';
}

/**
 * 统一处理 Delete / Backspace 按键：
 * - 文本编辑态或输入法组词态：仅执行字符/行内公式删除，绝不删除章节或内容块；
 * - 对象选中态（非文本编辑）：执行可撤销的章节子树或内容块删除。
 */
export function handleKeyDelete(
  doc: Document,
  projectId: ProjectId,
  selection: Selection,
  context: HandleKeyDeleteContext,
): DocumentEditorResult<{ readonly nextPoint?: InlinePoint }> {
  if (selection.kind === 'inline') {
    if (context.isComposing) {
      return {
        ok: false,
        code: 'IME_COMPOSING_ACTIVE',
        message: '输入法组词期间不触发对象删除',
      };
    }
    const current = readHostInlineNodes(doc, selection.anchor.hostId, selection.anchor.field);
    if (!current.ok) {
      return current;
    }
    const deleted = deleteInlineAtPoint(
      current.nodes,
      selection.anchor,
      context.direction ?? 'forward',
    );
    if (!deleted.ok) {
      return { ok: false, code: deleted.code, message: deleted.message };
    }
    const committed = updateInlineFieldWithTx(
      doc,
      projectId,
      selection.anchor.hostId,
      selection.anchor.field,
      deleted.nodes,
      '编辑行内文本',
    );
    if (!committed.ok) {
      return committed;
    }
    return { ...committed, nextPoint: deleted.nextPoint };
  }

  if (context.isEditingText || context.isComposing) {
    return {
      ok: false,
      code: 'TEXT_EDITING_ACTIVE',
      message: '文本编辑期间 Delete 仅用于文本编辑，不删除对象',
    };
  }

  if (selection.targetKind === 'section') {
    return deleteSectionWithTx(doc, projectId, selection.targetId as SectionId, {
      isEditingText: false,
    });
  }

  if (selection.targetKind === 'block') {
    const blockId = selection.targetId as BlockId;
    const owner = Object.values(doc.sections).find((s) => s.blockIds.includes(blockId));
    if (!owner) {
      return { ok: false, code: 'ORPHAN_REFERENCE', message: `未找到内容块 "${blockId}" 所属章节` };
    }
    return deleteBlockWithTx(doc, projectId, owner.id, blockId, { isEditingText: false });
  }

  return {
    ok: false,
    code: 'UNSUPPORTED_SELECTION',
    message: `不支持的删除对象类型: ${selection.targetKind}`,
  };
}
