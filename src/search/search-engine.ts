import {annotation} from '../tags/identity';
import type {
  Block,
  BlockId,
  Document,
  DocumentId,
  FileId,
  Project,
  ReferenceBlock,
  Section,
  SectionId,
} from '../contracts';
import { serialize, type InlineNode as MathInlineNode } from '../math';

export interface SearchEntry {
  readonly documentId: DocumentId;
  readonly documentName: string;
  readonly sectionId: SectionId;
  readonly blockId?: BlockId;
  readonly searchableText: string;
  readonly labels: readonly string[];
  readonly circuitRevision?: string;
  readonly history?: string;
  readonly fileIds: readonly FileId[];
  readonly blockKind?: Block['kind'];
}

export interface SearchFilter {
  readonly keyword?: string;
  readonly moduleLabel?: string;
  readonly circuitRevision?: string;
  readonly blockKind?: Block['kind'];
  readonly fileId?: FileId;
}

export interface ResolvedReferenceView {
  readonly valid: boolean;
  readonly mode: 'live' | 'frozen';
  readonly block: Block | null;
  readonly reason?: string;
}

function serializeNodesSafe(nodes: readonly { kind: string; text?: string; tex?: string }[]): string {
  return serialize(nodes as unknown as MathInlineNode[]);
}

/**
 * Builds an in-memory search index across all documents, sections, blocks,
 * formula TeX sources, captions, filenames, History, and labels.
 */
export function buildProjectSearchIndex(project: Project): SearchEntry[] {
  const entries: SearchEntry[] = [];

  for (const docId of project.documentOrder) {
    const doc = project.documents[docId];
    if (!doc) {
      continue;
    }

    for (const sec of Object.values(doc.sections)) {
      const titleText = serializeNodesSafe(sec.title);
      entries.push({
        documentId: doc.id,
        documentName: doc.name,
        sectionId: sec.id,
        searchableText: titleText,
        labels: sec.tags.labels,
        fileIds: [],
      });

      for (const bId of sec.blockIds) {
        const blk = doc.blocks[bId];
        if (!blk) {
          continue;
        }
        const parts: string[] = [titleText];
        const fileIds: FileId[] = [];
        let circuitRevision: string | undefined;
        let history: string | undefined;

        if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
          const field=annotation(blk);
          if(field)parts.push(field.name);
          parts.push(serializeNodesSafe(blk.nodes));
        } else if (blk.kind === 'math') {
          parts.push(blk.tex);
          if (blk.caption) {
            parts.push(serializeNodesSafe(blk.caption));
          }
        } else if (blk.kind === 'table') {
          parts.push(...blk.headers);
          for (const row of blk.rows) {
            for (const cell of row) {
              parts.push(cell.text);
            }
          }
        } else if (blk.kind === 'script') {
          fileIds.push(blk.fileId);
          parts.push(blk.purpose, blk.parameters ?? '');
          const f = project.files[blk.fileId];
          if (f) {
            parts.push(f.displayName, f.originalPath);
          }
        } else if (blk.kind === 'simulation') {
          circuitRevision = blk.circuitRevision;
          history = blk.history;
          parts.push(blk.name, blk.circuitRevision, blk.history ?? '', serializeNodesSafe(blk.conclusion));
          for (const ref of blk.fileRefs) {
            fileIds.push(ref.fileId);
            const f = project.files[ref.fileId];
            if (f) {
              parts.push(f.displayName, f.originalPath);
            }
          }
        } else if (blk.kind === 'file' || blk.kind === 'image') {
          fileIds.push(blk.fileId);
          const f = project.files[blk.fileId];
          if (f) {
            parts.push(f.displayName, f.originalPath);
          }
          if (blk.kind === 'image' && blk.caption) {
            parts.push(serializeNodesSafe(blk.caption));
          }
        }

        entries.push({
          documentId: doc.id,
          documentName: doc.name,
          sectionId: sec.id,
          blockId: blk.id,
          searchableText: parts.filter(Boolean).join(' '),
          labels: [...new Set([...sec.tags.labels, ...blk.tags.labels])],
          circuitRevision,
          history,
          fileIds,
          blockKind: blk.kind,
        });
      }
    }
  }

  return entries;
}

/**
 * Searches indexed entries with Chinese substring + case-insensitive English matching
 * and combined module/revision/blockKind/fileId filters.
 */
export function querySearchIndex(
  entries: readonly SearchEntry[],
  filter: SearchFilter,
): SearchEntry[] {
  const kw = filter.keyword?.trim().toLowerCase() ?? '';
  const mod = filter.moduleLabel?.trim().toLowerCase() ?? '';
  const rev = filter.circuitRevision?.trim().toLowerCase() ?? '';

  return entries.filter((e) => {
    if (mod && !e.labels.some((l) => l.toLowerCase() === mod)) {
      return false;
    }
    if (rev && (e.circuitRevision?.toLowerCase() ?? '') !== rev) {
      return false;
    }
    if (filter.blockKind && e.blockKind !== filter.blockKind) {
      return false;
    }
    if (filter.fileId && !e.fileIds.includes(filter.fileId)) {
      return false;
    }
    if (kw && !e.searchableText.toLowerCase().includes(kw)) {
      return false;
    }
    return true;
  });
}

/**
 * Resolves a live or frozen ReferenceBlock.
 * Frozen references return their frozenSnapshot even if the source changes or is deleted.
 * Live references track the source and report invalidation if the source was deleted.
 */
export function resolveBlockReference(
  project: Project,
  refBlock: ReferenceBlock,
): ResolvedReferenceView {
  if (refBlock.mode === 'frozen') {
    return {
      valid: Boolean(refBlock.frozenSnapshot),
      mode: 'frozen',
      block: refBlock.frozenSnapshot ?? null,
    };
  }

  const targetDoc = project.documents[refBlock.targetDocumentId];
  const targetBlk = targetDoc?.blocks[refBlock.targetBlockId];
  if (!targetBlk) {
    return {
      valid: false,
      mode: 'live',
      block: null,
      reason: '引用源条目已被删除',
    };
  }
  return {
    valid: true,
    mode: 'live',
    block: targetBlk,
  };
}

/**
 * Temporarily expands collapsed sections containing search hits and returns a snapshot
 * of prior collapsed states so clearing the filter restores the exact original view.
 */
export function temporarilyExpandForHits(
  doc: Document,
  hitSectionIds: readonly SectionId[],
): { document: Document; savedCollapsedState: Record<SectionId, boolean> } {
  const savedCollapsedState: Record<SectionId, boolean> = {};
  const nextSections = { ...doc.sections };

  for (const [id, sec] of Object.entries(doc.sections) as [SectionId, Document['sections'][SectionId]][]) {
    savedCollapsedState[id] = Boolean(sec.collapsed);
  }

  for (const hitId of hitSectionIds) {
    let curr: SectionId | null = hitId;
    while (curr) {
      const sec: Section | undefined = nextSections[curr];
      if (!sec) {
        break;
      }
      if (sec.collapsed) {
        nextSections[curr] = { ...sec, collapsed: false };
      }
      curr = sec.parentSectionId;
    }
  }

  return {
    document: { ...doc, sections: nextSections },
    savedCollapsedState,
  };
}

export function restoreCollapsedState(
  doc: Document,
  savedCollapsedState: Readonly<Record<SectionId, boolean>>,
): Document {
  const nextSections = { ...doc.sections };
  for (const [id, wasCollapsed] of Object.entries(savedCollapsedState) as [SectionId, boolean][]) {
    const sec = nextSections[id];
    if (sec) {
      nextSections[id] = { ...sec, collapsed: wasCollapsed };
    }
  }
  return { ...doc, sections: nextSections };
}
