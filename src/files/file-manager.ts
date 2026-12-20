import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  BlockId,
  FileId,
  FileRecord,
  FileVersionId,
  FileVersionRecord,
  Project,
  ScriptLanguage,
} from '../contracts';

export const MAX_PREVIEW_LINES = 200;
export const MAX_PREVIEW_BYTES = 1024 * 1024; // 1 MiB

export interface PreviewResult {
  readonly ok: true;
  readonly content: string;
  readonly truncated: boolean;
  readonly totalLinesShown: number;
  readonly byteSize: number;
}

export interface PreviewError {
  readonly ok: false;
  readonly code: 'NOT_FOUND' | 'BINARY_FILE' | 'IO_ERROR';
  readonly message: string;
}

export interface DiffLine {
  readonly type: 'unchanged' | 'added' | 'removed';
  readonly line: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function sha256OfBuffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function isLikelyBinary(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  return sample.includes(0);
}

/**
 * Registers a Windows-accessible file or simulation directory as a path reference
 * without scanning or copying directory contents.
 */
export function registerFileReference(
  project: Project,
  input: {
    fileId: FileId;
    displayName: string;
    originalPath: string;
    blockId?: BlockId;
    language?: ScriptLanguage;
  },
): Project {
  const ts = nowIso();
  const record: FileRecord = {
    id: input.fileId,
    kind: 'reference',
    displayName: input.displayName,
    originalPath: input.originalPath,
    accessStatus: 'accessible',
    language: input.language,
    versions: [],
    referencedByBlockIds: input.blockId ? [input.blockId] : [],
    registeredAt: ts,
  };
  return {
    ...project,
    files: { ...project.files, [record.id]: record },
    updatedAt: ts,
  };
}

/**
 * Registers a Linux path / script / History as an offline text-only external record.
 * Never connects to Linux or checks existence.
 */
export function registerExternalLinuxText(
  project: Project,
  input: {
    fileId: FileId;
    displayName: string;
    linuxPath: string;
    blockId?: BlockId;
  },
): Project {
  const ts = nowIso();
  const record: FileRecord = {
    id: input.fileId,
    kind: 'externalText',
    displayName: input.displayName,
    originalPath: input.linuxPath,
    accessStatus: 'externalUnchecked',
    versions: [],
    referencedByBlockIds: input.blockId ? [input.blockId] : [],
    registeredAt: ts,
  };
  return {
    ...project,
    files: { ...project.files, [record.id]: record },
    updatedAt: ts,
  };
}

export function versionStoragePath(
  libraryFilesDir: string,
  fileId: FileId,
  versionId: FileVersionId,
  displayName: string,
): string {
  const safeName = path.basename(displayName).replace(/[<>:"/\\|?*]/g, '_');
  return path.join(libraryFilesDir, fileId, `${versionId}_${safeName}`);
}

/**
 * Saves an immutable managed copy (new version) of a script or waveform file inside the library.
 * Never modifies, moves, or executes the original file.
 */
export function saveManagedFileVersion(
  project: Project,
  libraryFilesDir: string,
  input: {
    fileId: FileId;
    sourcePath: string;
    bytes?: Buffer;
    displayName: string;
    language?: ScriptLanguage;
    versionLabel: string;
    note?: string;
    blockId?: BlockId;
  },
): { project: Project; version: FileVersionRecord } {
  const contentBuf = input.bytes ?? fs.readFileSync(input.sourcePath);
  const ts = nowIso();
  const existing = project.files[input.fileId];
  const nextIndex = (existing?.versions.length ?? 0) + 1;
  const versionId = `ver-${nextIndex}-${crypto.randomUUID()}` as FileVersionId;

  const destPath = versionStoragePath(libraryFilesDir, input.fileId, versionId, input.displayName);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, contentBuf);

  const version: FileVersionRecord = {
    versionId,
    fileId: input.fileId,
    versionLabel: input.versionLabel,
    sha256: sha256OfBuffer(contentBuf),
    byteSize: contentBuf.byteLength,
    createdAt: ts,
    note: input.note,
  };

  const referencedByBlockIds = new Set(existing?.referencedByBlockIds ?? []);
  if (input.blockId) {
    referencedByBlockIds.add(input.blockId);
  }

  const nextRecord: FileRecord = {
    id: input.fileId,
    kind: 'copy',
    displayName: input.displayName,
    originalPath: input.sourcePath,
    accessStatus: 'accessible',
    language: input.language ?? existing?.language,
    currentVersionId: versionId,
    versions: [...(existing?.versions ?? []), version],
    referencedByBlockIds: [...referencedByBlockIds],
    registeredAt: existing?.registeredAt ?? ts,
  };

  return {
    version,
    project: {
      ...project,
      files: { ...project.files, [input.fileId]: nextRecord },
      updatedAt: ts,
    },
  };
}

/**
 * Relocates a missing/renamed external file only when explicitly confirmed by the user.
 */
export function relocateFileReference(
  project: Project,
  fileId: FileId,
  newPath: string,
  userConfirmed: boolean,
): { ok: true; project: Project } | { ok: false; message: string } {
  if (!userConfirmed) {
    return { ok: false, message: '重新定位外部文件必须经用户确认' };
  }
  const existing = project.files[fileId];
  if (!existing) {
    return { ok: false, message: `文件记录 ${fileId} 不存在` };
  }
  const nextRecord: FileRecord = {
    ...existing,
    originalPath: newPath,
    displayName: path.basename(newPath) || existing.displayName,
    accessStatus: existing.kind === 'externalText' ? 'externalUnchecked' : 'accessible',
  };
  return {
    ok: true,
    project: {
      ...project,
      files: { ...project.files, [fileId]: nextRecord },
      updatedAt: nowIso(),
    },
  };
}

/**
 * Unlinks a file from a block. Never deletes external original files on disk.
 */
export function unlinkFileFromBlock(project: Project, fileId: FileId, blockId: BlockId): Project {
  const existing = project.files[fileId];
  if (!existing) {
    return project;
  }
  const nextRefs = existing.referencedByBlockIds.filter((id) => id !== blockId);
  return {
    ...project,
    files: {
      ...project.files,
      [fileId]: { ...existing, referencedByBlockIds: nextRefs },
    },
    updatedAt: nowIso(),
  };
}

/**
 * Previews a text file up to MAX_PREVIEW_LINES (200) and MAX_PREVIEW_BYTES (1 MiB).
 */
export function previewTextFile(filePath: string): PreviewResult | PreviewError {
  if (!fs.existsSync(filePath)) {
    return { ok: false, code: 'NOT_FOUND', message: `文件不可访问: ${filePath}` };
  }
  try {
    const stat = fs.statSync(filePath);
    const readSize = Math.min(stat.size, MAX_PREVIEW_BYTES);
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(readSize);
    try {
      fs.readSync(fd, buf, 0, readSize, 0);
    } finally {
      fs.closeSync(fd);
    }

    if (isLikelyBinary(buf)) {
      return { ok: false, code: 'BINARY_FILE', message: '二进制文件不支持按纯文本预览' };
    }

    const rawText = buf.toString('utf8').replace(/\r\n/g, '\n');
    const allLines = rawText.split('\n');
    const linesTruncated = allLines.length > MAX_PREVIEW_LINES;
    const bytesTruncated = stat.size > MAX_PREVIEW_BYTES;
    const shownLines = allLines.slice(0, MAX_PREVIEW_LINES);

    return {
      ok: true,
      content: shownLines.join('\n'),
      truncated: linesTruncated || bytesTruncated,
      totalLinesShown: shownLines.length,
      byteSize: stat.size,
    };
  } catch (err) {
    return {
      ok: false,
      code: 'IO_ERROR',
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export function previewManagedVersion(
  libraryFilesDir: string,
  record: FileRecord,
  versionId: FileVersionId,
): PreviewResult | PreviewError {
  const verPath = versionStoragePath(libraryFilesDir, record.id, versionId, record.displayName);
  return previewTextFile(verPath);
}

/**
 * Line-by-line diff between two managed script versions.
 */
export function diffManagedScriptVersions(
  libraryFilesDir: string,
  record: FileRecord,
  versionA: FileVersionId,
  versionB: FileVersionId,
): { ok: true; lines: DiffLine[] } | { ok: false; message: string } {
  const pathA = versionStoragePath(libraryFilesDir, record.id, versionA, record.displayName);
  const pathB = versionStoragePath(libraryFilesDir, record.id, versionB, record.displayName);
  if (!fs.existsSync(pathA) || !fs.existsSync(pathB)) {
    return { ok: false, message: '对比版本文件不存在' };
  }
  const linesA = fs.readFileSync(pathA, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const linesB = fs.readFileSync(pathB, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const setA = new Set(linesA);
  const setB = new Set(linesB);

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < linesA.length || j < linesB.length) {
    const a = linesA[i];
    const b = linesB[j];
    if (a !== undefined && b !== undefined && a === b) {
      result.push({ type: 'unchanged', line: a });
      i += 1;
      j += 1;
    } else if (a !== undefined && !setB.has(a)) {
      result.push({ type: 'removed', line: a });
      i += 1;
    } else if (b !== undefined && !setA.has(b)) {
      result.push({ type: 'added', line: b });
      j += 1;
    } else {
      if (a !== undefined) {
        result.push({ type: 'removed', line: a });
        i += 1;
      }
      if (b !== undefined) {
        result.push({ type: 'added', line: b });
        j += 1;
      }
    }
  }
  return { ok: true, lines: result };
}
