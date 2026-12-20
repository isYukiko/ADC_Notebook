/**
 * Persistence, snapshot, and backup/restore contracts (aligned with ADC-006, ADC-014, ADC-018).
 */

import type { FileId, IsoTimestamp, ProjectId, Revision, SnapshotId } from './ids.js';
import type { Project } from './model.js';

export type StorageErrorCode =
  | 'REVISION_CONFLICT'
  | 'READ_ONLY'
  | 'DISK_FULL'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'IO_ERROR';

export interface StorageError {
  readonly code: StorageErrorCode;
  readonly message: string;
  readonly expectedRevision?: Revision;
  readonly actualRevision?: Revision;
  readonly path?: string;
}

export type StorageResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: StorageError };

export interface UnsealedExternalFileRef {
  readonly fileId: FileId;
  readonly displayName: string;
  readonly originalPath: string;
}

export interface SnapshotRecord {
  readonly id: SnapshotId;
  readonly projectId: ProjectId;
  readonly label: string;
  readonly createdAt: IsoTimestamp;
  readonly projectRevision: Revision;
  readonly projectData: Project;
  readonly unsealedExternalFiles: readonly UnsealedExternalFileRef[];
}

export interface BrokenExternalRef {
  readonly fileId: FileId;
  readonly displayName: string;
  readonly originalPath: string;
  readonly reason: string;
}

export interface RestoreReport {
  readonly restoredLibraryPath: string;
  readonly snapshotId: SnapshotId;
  readonly brokenExternalRefs: readonly BrokenExternalRef[];
}

export interface CommitResult {
  readonly projectId: ProjectId;
  readonly committedRevision: Revision;
  readonly savedAt: IsoTimestamp;
}

export interface StorageRepository {
  load(projectId: ProjectId): Promise<StorageResult<Project>>;
  commit(project: Project, expectedRevision: Revision): Promise<StorageResult<CommitResult>>;
  snapshot(projectId: ProjectId, label: string): Promise<StorageResult<SnapshotRecord>>;
  restoreToNewLibrary(
    snapshotId: SnapshotId,
    targetDirectory: string,
  ): Promise<StorageResult<RestoreReport>>;
}
