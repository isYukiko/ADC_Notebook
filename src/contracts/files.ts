/**
 * File association and script version contracts (aligned with ADC-010, ADC-013, ADC-014).
 * Separates reference, managed copy, and externalText (Linux path text records).
 */

import type { BlockId, FileId, FileVersionId, IsoTimestamp } from './ids.js';

export type FileAssociationKind = 'reference' | 'copy' | 'externalText';

export type ScriptLanguage =
  | 'systemverilog' | 'verilog' | 'bash' | 'tcl' | 'spectre'
  | 'matlab'
  | 'python'
  | 'veriloga'
  | 'verilogams'
  | 'skill'
  | 'ocean'
  | 'shell'
  | 'text';

export type FileAccessStatus = 'accessible' | 'inaccessible' | 'externalUnchecked';

export interface FileVersionRecord {
  readonly versionId: FileVersionId;
  readonly fileId: FileId;
  readonly versionLabel: string;
  readonly sha256: string;
  readonly byteSize: number;
  readonly createdAt: IsoTimestamp;
  readonly note?: string;
}

/**
 * File metadata record. Multiple FileRecords may share the same `displayName`
 * when located at different paths or registered separately.
 */
export interface FileRecord {
  readonly id: FileId;
  readonly kind: FileAssociationKind;
  readonly displayName: string;
  readonly originalPath: string;
  readonly accessStatus: FileAccessStatus;
  readonly language?: ScriptLanguage;
  readonly currentVersionId?: FileVersionId;
  readonly versions: readonly FileVersionRecord[];
  readonly referencedByBlockIds: readonly BlockId[];
  readonly registeredAt: IsoTimestamp;
}
