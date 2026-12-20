/**
 * Document hierarchy contracts: Project -> Document -> Section -> Block.
 * Display numbering is computed from section order and never stored as truth.
 */

import type { FileRecord, ScriptLanguage } from './files.js';
import type {
  BlockId,
  DocumentId,
  FileId,
  FileVersionId,
  IsoTimestamp,
  ProjectId,
  Revision,
  SectionId,
  TemplateId,
} from './ids.js';
import type { InlineNode, MathSyntaxError } from './inline.js';

export type WorkStage = 'draft' | 'pending' | 'running' | 'reviewed' | 'deprecated';

export type VerificationStatus = 'unchecked' | 'PASS' | 'FAIL' | 'ERROR' | 'N/A';

export interface TagMetadata {
  readonly showCoordinates?: boolean;
  readonly showLabels?: boolean;
  readonly numberFigure?: boolean;
  readonly numberTable?: boolean;
  readonly numberEquation?: boolean;
  readonly wrapEquation?: boolean;
  readonly labels: readonly string[];
  /** Legacy file fields. Preserved for round trips, ignored by the editor. */
  readonly locked?: boolean;
  readonly important?: boolean;
  readonly stage?: WorkStage;
}

export type BlockKind =
  | 'paragraph'
  | 'math'
  | 'table'
  | 'image'
  | 'script'
  | 'simulation'
  | 'pvt'
  | 'conclusion'
  | 'code'
  | 'file'
  | 'reference'
  | 'custom';

export interface BaseBlock {
  readonly id: BlockId;
  readonly kind: BlockKind;
  readonly revision: Revision;
  readonly tags: TagMetadata;
  readonly collapsed?: boolean;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export interface ParagraphBlock extends BaseBlock {
  readonly centered?: boolean;
  readonly kind: 'paragraph';
  readonly nodes: readonly InlineNode[];
}

/** Standalone display-math block ($$...$$). */
export interface MathBlock extends BaseBlock {
  readonly kind: 'math';
  readonly tex: string;
  readonly caption?: readonly InlineNode[];
  readonly error?: MathSyntaxError;
}

export interface ConclusionBlock extends BaseBlock {
  readonly kind: 'conclusion';
  readonly nodes: readonly InlineNode[];
  readonly status?: VerificationStatus;
}

export interface TableCell {
  readonly id: string;
  readonly text: string;
  readonly nodes?: readonly InlineNode[];
}

export type MediaAlignment = 'left' | 'center' | 'right';

export interface CellStyle {
  borders?:number; // top, right, bottom, left bits
  engineering?:boolean;
  rule?:{op:string;a:string;b:string;color:string};
  bold?:boolean;
  italic?:boolean;
  underline?:boolean;
  strike?:boolean;
  color?:string;
  fill?:string;
  align?:MediaAlignment;
  size?:number;
}
export interface CellSpan {
  rows:number;
  cols:number;
  /** Original lengths in reading order, discarded when merged text changes. */
  lengths?:readonly number[];
}
export interface TableBlock extends BaseBlock {
  /** Sparse cells keyed by row:column. Header row is -1. */
  readonly cellStyles?:Readonly<Record<string,CellStyle>>;
  readonly spans?:Readonly<Record<string,CellSpan>>;
  readonly alignment?: MediaAlignment;
  readonly kind: 'table';
  readonly columnWidthsPx?: readonly number[];
  /** Includes the header at index zero. */
  readonly rowHeightsPx?: readonly number[];
  readonly headers: readonly string[];
  readonly rows: readonly (readonly TableCell[])[];
  readonly caption?: readonly InlineNode[];
}

export interface ImageBlock extends BaseBlock {
  readonly alignment?: MediaAlignment;
  readonly kind: 'image';
  readonly fileId: FileId;
  readonly caption?: readonly InlineNode[];
  readonly widthPx?: number;
  readonly heightPx?: number;
  readonly lockAspect?: boolean;
}

export interface ScriptBlock extends BaseBlock {
  readonly kind: 'script';
  readonly fileId: FileId;
  readonly versionId: FileVersionId;
  readonly language: ScriptLanguage;
  readonly purpose: string;
  readonly parameters?: string;
  readonly note?: readonly InlineNode[];
}

export interface SimulationFileRef {
  readonly fileId: FileId;
  readonly versionId?: FileVersionId;
}

export interface SimulationBlock extends BaseBlock {
  readonly kind: 'simulation';
  readonly name: string;
  readonly circuitRevision: string;
  readonly library?: string;
  readonly cell?: string;
  readonly view?: string;
  readonly test?: string;
  readonly run?: string;
  readonly history?: string;
  readonly corner?: string;
  readonly temperature?: string;
  readonly supply?: string;
  readonly fileRefs: readonly SimulationFileRef[];
  readonly conclusion: readonly InlineNode[];
}

/**
 * Single PVT verification record (aligned with ADC-013).
 * Preserves raw input strings, units, limits, corner, and error reason;
 * invalid values must never be coerced to 0.
 */
export interface PvtMetricRecord {
  readonly planPointId?: string;
  readonly parameter: string;
  readonly unit: string;
  readonly lowerLimit?: string;
  readonly upperLimit?: string;
  readonly rawValue: string;
  readonly corner: string;
  readonly margin?: number;
  readonly status: VerificationStatus;
  readonly reason?: string;
}

export interface PvtBlock extends BaseBlock {
  readonly kind: 'pvt';
  readonly plannedPoints: number;
  readonly validPoints: number;
  readonly records: readonly PvtMetricRecord[];
  readonly note?: readonly InlineNode[];
}

export interface CodeBlock extends BaseBlock {
  readonly kind: 'code';
  readonly language: ScriptLanguage;
  readonly code: string;
}

export interface FileBlock extends BaseBlock {
  readonly kind: 'file';
  readonly fileId: FileId;
  readonly versionId?: FileVersionId;
  readonly note?: readonly InlineNode[];
}

export interface ReferenceBlock extends BaseBlock {
  readonly kind: 'reference';
  readonly targetDocumentId: DocumentId;
  readonly targetBlockId: BlockId;
  readonly mode: 'live' | 'frozen';
  readonly frozenSnapshot?: Block;
}

export interface CustomBlock extends BaseBlock {
  readonly kind: 'custom';
  readonly templateId: TemplateId;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly note?: readonly InlineNode[];
}

export type Block =
  | ParagraphBlock
  | MathBlock
  | ConclusionBlock
  | TableBlock
  | ImageBlock
  | ScriptBlock
  | SimulationBlock
  | PvtBlock
  | CodeBlock
  | FileBlock
  | ReferenceBlock
  | CustomBlock;

export type SectionLevel = 1 | 2 | 3 | 4;

export interface Section {
  readonly preamble?: boolean; // Unnumbered content preceding the first heading.
  readonly id: SectionId;
  readonly documentId: DocumentId;
  readonly parentSectionId: SectionId | null;
  readonly level: SectionLevel;
  readonly title: readonly InlineNode[];
  readonly revision: Revision;
  readonly collapsed?: boolean;
  readonly childSectionIds: readonly SectionId[];
  readonly blockIds: readonly BlockId[];
  readonly tags: TagMetadata;
}

export interface Document {
  readonly starred?: boolean;
  readonly id: DocumentId;
  readonly projectId: ProjectId;
  readonly name: string;
  readonly order: number;
  readonly revision: Revision;
  readonly rootSectionIds: readonly SectionId[];
  readonly sections: Readonly<Record<SectionId, Section>>;
  readonly blocks: Readonly<Record<BlockId, Block>>;
  readonly tags: TagMetadata;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export interface Project {
  readonly deletedDocuments?: readonly Document[];
  readonly schemaVersion: string;
  readonly id: ProjectId;
  readonly name: string;
  readonly revision: Revision;
  readonly documentOrder: readonly DocumentId[];
  readonly documents: Readonly<Record<DocumentId, Document>>;
  readonly files: Readonly<Record<FileId, FileRecord>>;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}
