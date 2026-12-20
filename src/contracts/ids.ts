/**
 * Stable identifier types and validation helpers.
 * All entity IDs are immutable across moves, renames, and renumbering.
 */

export type ProjectId = string;
export type DocumentId = string;
export type SectionId = string;
export type BlockId = string;
export type FileId = string;
export type FileVersionId = string;
export type TemplateId = string;
export type SnapshotId = string;
export type TransactionId = string;

/** Monotonically increasing revision number (>= 0). */
export type Revision = number;

/** ISO-8601 UTC or offset timestamp string. */
export type IsoTimestamp = string;

const CONTROL_OR_WHITESPACE_RE = /[\s\u0000-\u001f\u007f]/;

/**
 * Returns true if the given string is a valid non-empty stable identifier
 * without leading/trailing/internal whitespace or control characters.
 */
export function isValidStableId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && !CONTROL_OR_WHITESPACE_RE.test(id);
}

/**
 * Asserts that `id` is a valid stable identifier, throwing an Error otherwise.
 */
export function assertStableId(id: string, label = 'id'): void {
  if (!isValidStableId(id)) {
    throw new Error(`Invalid stable ${label}: ${JSON.stringify(id)}`);
  }
}
