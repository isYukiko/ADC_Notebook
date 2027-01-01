/**
 * Document operation & undo/redo transaction contracts (aligned with ADC-007 and ADC-008).
 * A single transaction groups operations and their inverse operations for atomic undo.
 */

import type {
  BlockId,
  DocumentId,
  IsoTimestamp,
  ProjectId,
  Revision,
  SectionId,
  TransactionId,
} from './ids.js';
import type { BlockDropPoint, InlineNode, InlinePoint, RichTextFieldKind, Selection } from './inline.js';
import type { Block, Document, Section, SectionLevel } from './model.js';

export type DocumentOperationKind =
  | 'reorder_headings'
  | 'insert_section'
  | 'move_section'
  | 'delete_section'
  | 'relevel_section'
  | 'insert_block'
  | 'move_block'
  | 'delete_block'
  | 'update_inline'
  | 'section_tags'
  | 'update_block';

export type DocumentPatch =
  | { readonly op:'reorder_headings'; readonly sections:Document['sections']; readonly rootSectionIds:Document['rootSectionIds'] }
  | { readonly op: 'section_tags'; readonly sectionId: SectionId; readonly tags: Section['tags'] }
  | {
      readonly op: 'insert_section';
      readonly section: Section;
      readonly parentSectionId: SectionId | null;
      readonly index: number;
    }
  | {
      readonly op: 'move_section';
      readonly rootLevel?: SectionLevel;
      readonly sectionId: SectionId;
      readonly fromParentId: SectionId | null;
      readonly fromIndex: number;
      readonly toParentId: SectionId | null;
      readonly toIndex: number;
    }
  | {
      readonly op: 'delete_section';
      readonly sectionId: SectionId;
      readonly parentSectionId: SectionId | null;
      readonly index: number;
      readonly removedSubtreeSections?: readonly Section[];
      readonly removedBlocks?: readonly Block[];
    }
  | {
      readonly op: 'relevel_section';
      readonly sectionId: SectionId;
      readonly fromLevel: SectionLevel;
      readonly toLevel: SectionLevel;
    }
  | {
      readonly op: 'insert_block';
      readonly block: Block;
      readonly sectionId: SectionId;
      readonly index: number;
    }
  | {
      readonly op: 'move_block';
      readonly blockId: BlockId;
      readonly fromSectionId: SectionId;
      readonly fromIndex: number;
      readonly toSectionId: SectionId;
      readonly toIndex: number;
    }
  | {
      readonly op: 'delete_block';
      readonly blockId: BlockId;
      readonly sectionId: SectionId;
      readonly index: number;
      readonly removedBlock?: Block;
    }
  | {
      readonly op: 'update_inline';
      readonly hostId: SectionId | BlockId;
      readonly field: RichTextFieldKind;
      readonly previousNodes: readonly InlineNode[];
      readonly nextNodes: readonly InlineNode[];
    }
  | {
      readonly op: 'update_block';
      readonly blockId: BlockId;
      readonly previousBlock: Block;
      readonly nextBlock: Block;
    };

export interface TransactionRecord {
  readonly pairedDocumentId?: DocumentId;
  readonly tagTransfer?: boolean;
  readonly id: TransactionId;
  readonly projectId: ProjectId;
  readonly documentId: DocumentId;
  readonly targetId: string;
  readonly baseRevision: Revision;
  readonly resultRevision: Revision;
  readonly insertPoint?: InlinePoint | BlockDropPoint;
  readonly selectionBefore?: Selection;
  readonly selectionAfter?: Selection;
  readonly operations: readonly DocumentPatch[];
  readonly inverseOperations: readonly DocumentPatch[];
  readonly timestamp: IsoTimestamp;
  readonly label: string;
}
