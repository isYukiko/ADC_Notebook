import { isDeepStrictEqual } from 'node:util';
import type { DocumentPatch, TransactionRecord } from '../contracts';
import { serialize } from '../math/tokenizer';

// A renderer group covers successive commits from one text editor. Keep the
// original ID, selection and before-value, without retaining intermediate text.
export function mergeFieldEdits(first: TransactionRecord, last: TransactionRecord): TransactionRecord | undefined {
  if (first.pairedDocumentId || last.pairedDocumentId || first.tagTransfer || last.tagTransfer ||
      first.projectId !== last.projectId || first.documentId !== last.documentId ||
      first.resultRevision !== last.baseRevision || first.targetId !== last.targetId ||
      first.label !== last.label || first.operations.length !== 1 || last.operations.length !== 1 ||
      first.inverseOperations.length !== 1 || last.inverseOperations.length !== 1) return;
  const a = first.operations[0]!, b = last.operations[0]!;
  let op: DocumentPatch, inverse: DocumentPatch;
  if (a.op === 'update_inline' && b.op === 'update_inline' && a.hostId === b.hostId && a.field === b.field) {
    op = { ...a, nextNodes: b.nextNodes };
    inverse = { ...a, previousNodes: b.nextNodes, nextNodes: a.previousNodes };
  } else if (a.op === 'update_block' && b.op === 'update_block' && a.blockId === b.blockId &&
      a.previousBlock.kind === b.nextBlock.kind) {
    op = { ...a, nextBlock: b.nextBlock };
    inverse = { ...a, previousBlock: b.nextBlock, nextBlock: a.previousBlock };
  } else return;
  return {
    ...first, resultRevision: last.resultRevision, timestamp: last.timestamp, selectionAfter: last.selectionAfter,
    operations: [op], inverseOperations: [inverse],
  };
}

// If a local text undo returned to the entry value, restore the original
// rich runs or merged cell split lengths as well as dropping the empty step.
export function fieldReturnedToStart(patch: DocumentPatch): boolean {
  if (patch.op === 'update_inline') return serialize(patch.previousNodes) === serialize(patch.nextNodes);
  if (patch.op !== 'update_block') return false;
  const { revision: ar, updatedAt: at, ...a } = patch.previousBlock;
  const { revision: br, updatedAt: bt, ...b } = patch.nextBlock;
  if (a.kind === 'table' && b.kind === 'table') {
    const { spans: oldSpans, ...before } = a;
    const { spans: newSpans, ...after } = b;
    if (oldSpans !== newSpans) {
      if (Object.keys(oldSpans ?? {}).length !== Object.keys(newSpans ?? {}).length) return false;
      for (const [key, span] of Object.entries(oldSpans ?? {})) {
        const next = newSpans?.[key];
        if (span.rows !== next?.rows || span.cols !== next.cols) return false;
      }
    }
    return isDeepStrictEqual(before, after);
  }
  return isDeepStrictEqual(a, b);
}
