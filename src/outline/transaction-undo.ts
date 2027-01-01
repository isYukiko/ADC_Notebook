import type {
  Block,
  BlockId,
  Document,
  DocumentPatch,
  Section,
  SectionId,
  TransactionRecord,
} from '../contracts';
import { moveSection } from '../contracts';
import { fieldReturnedToStart, mergeFieldEdits } from './field-edits';
import { HistoryBudget } from './history-budget';

/**
 * Applies a single DocumentPatch to a Document immutably.
 */
export function applyDocumentPatch(doc: Document, patch: DocumentPatch): Document {
  switch (patch.op) {
    case 'reorder_headings': return {...doc,sections:patch.sections,rootSectionIds:patch.rootSectionIds};
    case 'section_tags': {
      const section = doc.sections[patch.sectionId];
      return section ? { ...doc, sections: { ...doc.sections, [section.id]: {...section, tags: patch.tags} } } : doc;
    }
    case 'insert_section': {
      // Preserve childSectionIds/blockIds only for sections already present;
      // when restoring a parent before children, start with empty childSectionIds if children aren't yet inserted.
      const existingSection = {
        ...patch.section,
        childSectionIds: patch.section.childSectionIds.filter((cid) => Boolean(doc.sections[cid])),
        blockIds: patch.section.blockIds.filter((bid) => Boolean(doc.blocks[bid])),
      };
      const nextSections: Record<SectionId, Section> = {
        ...doc.sections,
        [patch.section.id]: existingSection,
      };
      let nextRootIds = [...doc.rootSectionIds];
      if (patch.parentSectionId === null) {
        if (!nextRootIds.includes(patch.section.id)) {
          const idx = Math.max(0, Math.min(patch.index, nextRootIds.length));
          nextRootIds.splice(idx, 0, patch.section.id);
        }
      } else {
        const parent = nextSections[patch.parentSectionId];
        if (parent && !parent.childSectionIds.includes(patch.section.id)) {
          const children = [...parent.childSectionIds];
          const idx = Math.max(0, Math.min(patch.index, children.length));
          children.splice(idx, 0, patch.section.id);
          nextSections[parent.id] = { ...parent, childSectionIds: children };
        }
      }
      return { ...doc, rootSectionIds: nextRootIds, sections: nextSections };
    }

    case 'move_section': {
      const moved = moveSection(doc, patch.sectionId, patch.toParentId, patch.toIndex, patch.rootLevel);
      return moved.ok ? moved.document : doc;
    }

    case 'delete_section': {
      const nextSections: Record<SectionId, Section> = { ...doc.sections };
      const nextBlocks: Record<BlockId, Block> = { ...doc.blocks };
      const toRemove = new Set<SectionId>(
        patch.removedSubtreeSections?.map((s) => s.id) ?? [patch.sectionId],
      );
      for (const id of toRemove) {
        const sec = nextSections[id];
        if (sec) {
          for (const bId of sec.blockIds) {
            delete nextBlocks[bId];
          }
          delete nextSections[id];
        }
      }
      let nextRootIds = doc.rootSectionIds.filter((id) => !toRemove.has(id));
      if (patch.parentSectionId !== null && nextSections[patch.parentSectionId]) {
        const parent = nextSections[patch.parentSectionId]!;
        nextSections[parent.id] = {
          ...parent,
          childSectionIds: parent.childSectionIds.filter((id) => !toRemove.has(id)),
        };
      }
      return { ...doc, rootSectionIds: nextRootIds, sections: nextSections, blocks: nextBlocks };
    }

    case 'relevel_section': {
      const sec = doc.sections[patch.sectionId];
      if (!sec) {
        return doc;
      }
      return {
        ...doc,
        sections: {
          ...doc.sections,
          [sec.id]: { ...sec, level: patch.toLevel },
        },
      };
    }

    case 'insert_block': {
      const sec = doc.sections[patch.sectionId];
      if (!sec) {
        return doc;
      }
      const nextBlocks: Record<BlockId, Block> = {
        ...doc.blocks,
        [patch.block.id]: patch.block,
      };
      const blockIds = [...sec.blockIds];
      if (!blockIds.includes(patch.block.id)) {
        const idx = Math.max(0, Math.min(patch.index, blockIds.length));
        blockIds.splice(idx, 0, patch.block.id);
      }
      return {
        ...doc,
        blocks: nextBlocks,
        sections: {
          ...doc.sections,
          [sec.id]: { ...sec, blockIds },
        },
      };
    }

    case 'move_block': {
      const fromSec = doc.sections[patch.fromSectionId];
      const toSec = doc.sections[patch.toSectionId];
      if (!fromSec || !toSec) {
        return doc;
      }
      const nextSections = { ...doc.sections };
      const fromIds = fromSec.blockIds.filter((id) => id !== patch.blockId);
      nextSections[fromSec.id] = { ...fromSec, blockIds: fromIds };
      const targetBase = patch.fromSectionId === patch.toSectionId ? fromIds : [...toSec.blockIds];
      const idx = Math.max(0, Math.min(patch.toIndex, targetBase.length));
      targetBase.splice(idx, 0, patch.blockId);
      nextSections[toSec.id] = { ...nextSections[toSec.id]!, blockIds: targetBase };
      return { ...doc, sections: nextSections };
    }

    case 'delete_block': {
      const sec = doc.sections[patch.sectionId];
      if (!sec) {
        return doc;
      }
      const nextBlocks = { ...doc.blocks };
      delete nextBlocks[patch.blockId];
      return {
        ...doc,
        blocks: nextBlocks,
        sections: {
          ...doc.sections,
          [sec.id]: {
            ...sec,
            blockIds: sec.blockIds.filter((id) => id !== patch.blockId),
          },
        },
      };
    }

    case 'update_inline': {
      const sec = doc.sections[patch.hostId as SectionId];
      if (sec && patch.field === 'title') {
        return {
          ...doc,
          sections: {
            ...doc.sections,
            [sec.id]: { ...sec, title: patch.nextNodes },
          },
        };
      }
      const blk = doc.blocks[patch.hostId as BlockId];
      if (!blk) {
        return doc;
      }
      if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
        return {
          ...doc,
          blocks: {
            ...doc.blocks,
            [blk.id]: { ...blk, nodes: patch.nextNodes },
          },
        };
      }
      return doc;
    }

    case 'update_block': {
      if (!doc.blocks[patch.blockId]) {
        return doc;
      }
      return {
        ...doc,
        blocks: {
          ...doc.blocks,
          [patch.blockId]: patch.nextBlock,
        },
      };
    }
  }
}

/**
 * Undo/redo stack for Document transactions.
 */
export class TransactionUndoStack {
  private readonly undoStack: TransactionRecord[] = [];
  private readonly redoStack: TransactionRecord[] = [];
  private readonly budget = new HistoryBudget();
  private group?: string;
  private expiredRedo = false;

  constructor(private readonly maxBytes = 32 * 1024 * 1024) {}

  public endGroup(): void { this.group = undefined; }

  public ids() {
    return [...this.undoStack, ...this.redoStack.slice().reverse()].map(tx => tx.id);
  }

  public push(tx: TransactionRecord, group?: string): {
    restore?: DocumentPatch;
    evicted: TransactionRecord[];
    invalidated: TransactionRecord[];
  } {
    const last = this.peekUndo();
    const merged = last && group && group === this.group ? mergeFieldEdits(last, tx) : undefined;
    if (merged) tx = merged;
    if (group && tx.operations.length === 1 && tx.inverseOperations.length === 1 &&
        fieldReturnedToStart(tx.operations[0]!)) {
      if (merged) this.budget.account(this.undoStack.pop(), -1);
      this.endGroup();
      return { restore: tx.inverseOperations[0], evicted: [], invalidated: [] };
    }
    this.group = group;
    this.budget.account(tx, 1);
    if (merged) this.budget.account(this.undoStack.pop(), -1);
    const invalidated = this.paired('redo');
    for (const old of this.redoStack) this.budget.account(old, -1);
    this.redoStack.length = 0;
    this.expiredRedo = false;
    this.undoStack.push(tx);
    // Undo and redo move the same entries between stacks. Only a new edit
    // can increase their combined size. Always keep the latest action usable.
    const evicted: TransactionRecord[] = [];
    while (this.undoStack.length > 1 && (this.undoStack.length > 200 || this.budget.bytes > this.maxBytes)) {
      const old = this.undoStack.shift()!;
      this.budget.account(old, -1);
      evicted.push(old);
    }
    return { evicted, invalidated };
  }

  // Earlier actions depend on a paired cut that can no longer be replayed.
  // Keep all newer, still independent actions on this side.
  public forgetThrough(direction: 'undo' | 'redo', paired: TransactionRecord): TransactionRecord[] {
    const stack = direction === 'undo' ? this.undoStack : this.redoStack;
    const index = stack.findIndex(tx => tx.id === paired.id && tx.pairedDocumentId === paired.documentId);
    if (index < 0) return [];
    const forgotten = stack.splice(0, index + 1);
    for (const old of forgotten) this.budget.account(old, -1);
    if (direction === 'redo') this.expiredRedo = true;
    if (!this.undoStack.length) this.endGroup();
    return forgotten;
  }

  public paired(direction: 'undo' | 'redo') {
    return (direction === 'undo' ? this.undoStack : this.redoStack).filter(tx => tx.pairedDocumentId);
  }

  // Keep the paired-redo error without retaining the invalidated transactions.
  public atExpiredRedo(): boolean { return this.expiredRedo && !this.redoStack.length; }

  public peekRedo(){return this.redoStack.at(-1)}
  public peekUndo(){return this.undoStack.at(-1)}

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(doc: Document): { document: Document; transaction?: TransactionRecord } {
    this.endGroup();
    const tx = this.undoStack.pop();
    if (!tx) {
      return { document: doc };
    }
    let next = doc;
    for (const patch of tx.inverseOperations) {
      next = applyDocumentPatch(next, patch);
    }
    next = { ...next, revision: next.revision + 1 };
    this.redoStack.push(tx);
    return { document: next, transaction: tx };
  }

  public redo(doc: Document): { document: Document; transaction?: TransactionRecord } {
    this.endGroup();
    const tx = this.redoStack.pop();
    if (!tx) {
      return { document: doc };
    }
    let next = doc;
    for (const patch of tx.operations) {
      next = applyDocumentPatch(next, patch);
    }
    next = { ...next, revision: next.revision + 1 };
    this.undoStack.push(tx);
    return { document: next, transaction: tx };
  }
}
