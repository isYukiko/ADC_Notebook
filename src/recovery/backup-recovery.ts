import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  Block,
  Document,
  Project,
  Section,
  SnapshotRecord,
  StorageResult,
} from '../contracts';
import { LocalLibraryStorage } from '../storage';

export interface TrashItem {
  readonly id: string;
  readonly kind: 'document' | 'section' | 'block';
  readonly deletedAt: string;
  readonly payload: Document | Section | Block;
}

export interface BackupManifestEntry {
  readonly relativePath: string;
  readonly sha256: string;
  readonly byteSize: number;
}

export interface BackupManifest {
  readonly formatVersion: number;
  readonly createdAt: string;
  readonly entries: readonly BackupManifestEntry[];
}

function sha256File(filePath: string): { sha256: string; byteSize: number } {
  const buf = fs.readFileSync(filePath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    byteSize: buf.byteLength,
  };
}

function walkFilesRelative(rootDir: string, currentDir = rootDir): string[] {
  if (!fs.existsSync(currentDir)) {
    return [];
  }
  const results: string[] = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name === '.writer.lock' || entry.name.endsWith('.tmp')) {
      continue;
    }
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesRelative(rootDir, full));
    } else if (entry.isFile()) {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

/**
 * In-memory/serializable Trash Bin for deleted documents, sections, and blocks.
 */
export class TrashBin {
  private items = new Map<string, TrashItem>();

  public moveToTrash(item: TrashItem): void {
    this.items.set(item.id, item);
  }

  public list(): TrashItem[] {
    return [...this.items.values()];
  }

  public restore(id: string): TrashItem | null {
    const item = this.items.get(id) ?? null;
    if (item) {
      this.items.delete(id);
    }
    return item;
  }

  public empty(): number {
    const count = this.items.size;
    this.items.clear();
    return count;
  }
}

/**
 * Exports an offline library backup with SHA-256 manifest, excluding external simulation directories.
 */
export function exportVerifiedBackup(
  libraryRoot: string,
  backupDir: string,
): { ok: true; manifest: BackupManifest } | { ok: false; message: string } {
  if (!fs.existsSync(libraryRoot)) {
    return { ok: false, message: `源资料库目录不存在: ${libraryRoot}` };
  }

  fs.mkdirSync(backupDir, { recursive: true });
  const relFiles = walkFilesRelative(libraryRoot);
  const entries: BackupManifestEntry[] = [];

  for (const rel of relFiles) {
    const src = path.join(libraryRoot, rel);
    const dst = path.join(backupDir, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    const { sha256, byteSize } = sha256File(dst);
    entries.push({ relativePath: rel, sha256, byteSize });
  }

  const manifest: BackupManifest = {
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    entries,
  };
  fs.writeFileSync(path.join(backupDir, 'backup.manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return { ok: true, manifest };
}

/**
 * Verifies every file in a backup directory against backup.manifest.json.
 */
export function verifyBackupIntegrity(
  backupDir: string,
): { ok: true; manifest: BackupManifest } | { ok: false; code: 'CORRUPT_BACKUP'; message: string } {
  const manifestPath = path.join(backupDir, 'backup.manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, code: 'CORRUPT_BACKUP', message: '缺少备份校验清单 backup.manifest.json' };
  }

  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupManifest;
    for (const entry of manifest.entries) {
      const target = path.join(backupDir, entry.relativePath);
      if (!fs.existsSync(target)) {
        return {
          ok: false,
          code: 'CORRUPT_BACKUP',
          message: `备份文件缺失: ${entry.relativePath}`,
        };
      }
      const actual = sha256File(target);
      if (actual.sha256 !== entry.sha256 || actual.byteSize !== entry.byteSize) {
        return {
          ok: false,
          code: 'CORRUPT_BACKUP',
          message: `备份校验失败（文件已损坏）: ${entry.relativePath}`,
        };
      }
    }
    return { ok: true, manifest };
  } catch (err) {
    return {
      ok: false,
      code: 'CORRUPT_BACKUP',
      message: `无法解析备份清单: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Restores a verified backup into a brand-new empty directory, leaving the source library untouched.
 */
export async function restoreBackupToEmptyDirectory(
  backupDir: string,
  targetDir: string,
): Promise<{ ok: true; restoredFiles: number; brokenExternalRefs: string[] } | { ok: false; code: string; message: string }> {
  const verified = verifyBackupIntegrity(backupDir);
  if (!verified.ok) {
    return verified;
  }

  fs.mkdirSync(targetDir, { recursive: true });
  if (fs.readdirSync(targetDir).length > 0) {
    return { ok: false, code: 'TARGET_NOT_EMPTY', message: '恢复目标目录必须为空目录，禁止覆盖已有库' };
  }

  for (const entry of verified.manifest.entries) {
    const src = path.join(backupDir, entry.relativePath);
    const dst = path.join(targetDir, entry.relativePath);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }

  const brokenExternalRefs: string[] = [];
  const storage = new LocalLibraryStorage(targetDir, { instanceId: 'restore-check' });
  for (const projId of storage.listProjectIds()) {
    const res: StorageResult<Project> = await storage.load(projId);
    if (res.ok) {
      for (const f of Object.values(res.value.files)) {
        if (f.kind === 'reference' || f.kind === 'externalText') {
          if (f.kind === 'externalText' || !fs.existsSync(f.originalPath)) {
            brokenExternalRefs.push(`${f.displayName} (${f.originalPath})`);
          }
        }
      }
    }
  }
  storage.releaseLock();

  return {
    ok: true,
    restoredFiles: verified.manifest.entries.length,
    brokenExternalRefs,
  };
}

export function freezeSnapshotImmutable(snapshot: SnapshotRecord): SnapshotRecord {
  return JSON.parse(JSON.stringify(snapshot)) as SnapshotRecord;
}
