/**
 * Versioned contract metadata and changelog for ADC Notebook data models.
 */

export const CONTRACT_SCHEMA_VERSION = '1.0.0' as const;

export const SUPPORTED_CONTRACT_VERSIONS: readonly string[] = [
  CONTRACT_SCHEMA_VERSION,
];

export interface ContractChangelogEntry {
  readonly version: string;
  readonly date: string;
  readonly summary: string;
  readonly breakingChanges: readonly string[];
  readonly affectedModules: readonly string[];
}

export const CONTRACT_CHANGELOG: readonly ContractChangelogEntry[] = [
  {
    version: '1.0.0',
    date: '2026-12-15',
    summary:
      'Initial M0 contract release: Project -> Document -> Section -> Block hierarchy, immutable IDs, revision tracking, UTF-16 inline text/math nodes, transactions, file/script versioning, verification records, and storage repository interfaces.',
    breakingChanges: [],
    affectedModules: ['002', '003', '004', '006', '007', '008', '010', '013', '014', '017', '018'],
  },
];
