import * as fs from 'node:fs';
import * as path from 'node:path';
import {createHash} from 'node:crypto';
import type {
  CommitResult,
  IsoTimestamp,
  Project,
  ProjectId,
  RestoreReport,
  Revision,
  SnapshotId,
  SnapshotRecord,
  StorageError,
  StorageRepository,
  StorageResult,
  UnsealedExternalFileRef,
} from '../contracts';
import { validateProject } from '../contracts';

export const LIBRARY_SCHEMA_VERSION = 1;

export interface LibraryMetadata {
  schemaVersion: number;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  instanceId: string;
}

export interface WriterLockInfo {
  directoryId?: string;
  instanceId: string;
  pid: number;
  acquiredAt: IsoTimestamp;
}

let nextInstanceSeq = 0;
const activeInProcessLocks = new Map<string, string>();

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    return code === 'EPERM';
  }
}

// A copied lock belongs to a different directory even if the source PID
// is still alive. Older locks and filesystems without IDs remain conservative.
function directoryId(folder:string){
  try{
    const info=fs.statSync(folder,{bigint:true});
    if(info.ino)return info.dev+':'+info.ino;
  }catch{/* Use the normal PID check. */}
}
function parseLockFile(raw: string): { instanceId: string; pid: number | null; directoryId?:string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { instanceId: '', pid: null };
  }
  try {
    const parsed = JSON.parse(trimmed) as Partial<WriterLockInfo>;
    if (parsed && typeof parsed === 'object' && typeof parsed.instanceId === 'string') {
      const pid =
        typeof parsed.pid === 'number' && Number.isInteger(parsed.pid) && parsed.pid > 0
          ? parsed.pid
          : null;
      return { instanceId: parsed.instanceId, pid, directoryId: parsed.directoryId };
    }
  } catch {
    // Fall back to legacy plain-text lock format.
  }
  const match = /^inst-(\d+)(?:-|$)/.exec(trimmed);
  return {
    instanceId: trimmed,
    pid: match ? Number(match[1]) : null,
  };
}

export interface StorageOptions {
  readOnly?: boolean;
  instanceId?: string;
  now?: () => IsoTimestamp;
}

export interface FsAdapter {
  existsSync(p: string): boolean;
  mkdirSync(p: string, opts?: { recursive?: boolean }): void;
  readFileSync(p: string, enc: BufferEncoding): string;
  writeFileSync(p: string, data: string, enc: BufferEncoding): void;
  renameSync(oldPath: string, newPath: string): void;
  readdirSync(p: string): string[];
  unlinkSync(p: string): void;
}

const defaultFs: FsAdapter = {
  existsSync: (p) => fs.existsSync(p),
  mkdirSync: (p, opts) => fs.mkdirSync(p, opts),
  readFileSync: (p, enc) => fs.readFileSync(p, enc),
  writeFileSync: (p, data, enc) => fs.writeFileSync(p, data, enc),
  renameSync: (o, n) => fs.renameSync(o, n),
  readdirSync: (p) => fs.readdirSync(p),
  unlinkSync: (p) => fs.unlinkSync(p),
};

function mapFsError(err: unknown, targetPath: string): StorageError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const message = err instanceof Error ? err.message : String(err);

  if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
    return { code: 'READ_ONLY', message: `目录只读或无写入权限: ${message}`, path: targetPath };
  }
  if (code === 'ENOSPC') {
    return { code: 'DISK_FULL', message: `磁盘空间不足: ${message}`, path: targetPath };
  }
  if (code === 'ENOENT') {
    return { code: 'NOT_FOUND', message: `文件或目录不存在: ${message}`, path: targetPath };
  }
  return { code: 'IO_ERROR', message, path: targetPath };
}

/**
 * Local JSON-file-backed StorageRepository with atomic writes, revision checks,
 * schema metadata, single-writer lock detection, and snapshot/restore support.
 */
export class LocalLibraryStorage implements StorageRepository {
  // A previously opened project disappearing is not a new project.
  private readonly knownProjects=new Set<ProjectId>();
  private readonly projectsDir: string;
  private readonly snapshotsDir: string;
  private readonly filesDir: string;
  private readonly metaPath: string;
  private readonly lockPath: string;
  private readonly fsAdapter: FsAdapter;
  private readonly now: () => IsoTimestamp;
  private readonly instanceId: string;
  private readOnly: boolean;
  private readOnlyCause?:'locked'|'access'|'initialization';
  public get readOnlyReason(){return this.readOnlyCause}

  constructor(
    public readonly libraryRoot: string,
    options: StorageOptions = {},
    fsAdapter: FsAdapter = defaultFs,
  ) {
    this.fsAdapter = fsAdapter;
    this.now = options.now ?? (() => new Date().toISOString());
    this.instanceId = options.instanceId ?? `inst-${process.pid}-${++nextInstanceSeq}`;
    this.readOnly = Boolean(options.readOnly);
    this.projectsDir = path.join(libraryRoot, 'projects');
    this.snapshotsDir = path.join(libraryRoot, 'snapshots');
    this.filesDir = path.join(libraryRoot, 'files');
    this.metaPath = path.join(libraryRoot, 'library.meta.json');
    this.lockPath = path.join(libraryRoot, '.writer.lock');

    this.initializeLibrary();
  }

  public isReadOnly(): boolean {
    return this.readOnly;
  }

  private initializeLibrary(): void {
    if (!this.readOnly) {
      try {
        this.fsAdapter.mkdirSync(this.projectsDir, { recursive: true });
        this.fsAdapter.mkdirSync(this.snapshotsDir, { recursive: true });
        this.fsAdapter.mkdirSync(this.filesDir, { recursive: true });

        // Single-writer lock: if another active instance holds the lock, degrade to read-only.
        // If the previous lock holder process has exited (stale lock), recover write access.
        const identity=directoryId(this.libraryRoot);
        const resolvedLockPath = path.resolve(this.lockPath);
        if (this.fsAdapter.existsSync(this.lockPath)) {
          const existing = parseLockFile(this.fsAdapter.readFileSync(this.lockPath, 'utf8'));
          const copied=identity&&existing.directoryId&&existing.directoryId!==identity;
          if (!copied && existing.instanceId && existing.instanceId !== this.instanceId) {
            const isAlive =
              existing.pid === process.pid
                ? activeInProcessLocks.get(resolvedLockPath) === existing.instanceId ||
                  (!!identity && existing.directoryId===identity && [...activeInProcessLocks.values()].includes(existing.instanceId))
                : existing.pid !== null
                  ? isPidAlive(existing.pid)
                  : true;
            if (isAlive) {
              this.readOnlyCause='locked';
              this.readOnly = true;
              return;
            }
          }
        }
        const lockInfo: WriterLockInfo = {
          directoryId:identity,
          instanceId: this.instanceId,
          pid: process.pid,
          acquiredAt: this.now(),
        };
        this.atomicWrite(this.lockPath, JSON.stringify(lockInfo));
        activeInProcessLocks.set(resolvedLockPath, this.instanceId);

        if (!this.fsAdapter.existsSync(this.metaPath)) {
          const meta: LibraryMetadata = {
            schemaVersion: LIBRARY_SCHEMA_VERSION,
            createdAt: this.now(),
            updatedAt: this.now(),
            instanceId: this.instanceId,
          };
          this.atomicWrite(this.metaPath, JSON.stringify(meta, null, 2));
        }
      } catch (error) {
        const code=(error as NodeJS.ErrnoException)?.code;
        this.readOnlyCause=code&&['EROFS','EACCES','EPERM'].includes(code)?'access':'initialization';
        this.readOnly = true;
      }
    }
  }

  public releaseLock(): void {
    const resolvedLockPath = path.resolve(this.lockPath);
    if (activeInProcessLocks.get(resolvedLockPath) === this.instanceId) {
      activeInProcessLocks.delete(resolvedLockPath);
    }
    if (!this.readOnly && this.fsAdapter.existsSync(this.lockPath)) {
      try {
        const owner = parseLockFile(this.fsAdapter.readFileSync(this.lockPath, 'utf8'));
        if (owner.instanceId === this.instanceId) {
          this.fsAdapter.unlinkSync(this.lockPath);
        }
      } catch {
        // Ignore cleanup failures on shutdown.
      }
    }
  }

  private projectPath(projectId: ProjectId): string {
    return path.join(this.projectsDir, `${projectId}.json`);
  }

  private snapshotPath(snapshotId: SnapshotId): string {
    return path.join(this.snapshotsDir, `${snapshotId}.json`);
  }

  private atomicWrite(targetPath: string, content: string): void {
    const tmpPath = `${targetPath}.${this.instanceId}.tmp`;
    this.fsAdapter.writeFileSync(tmpPath, content, 'utf8');
    this.fsAdapter.renameSync(tmpPath, targetPath);
  }

  public listProjectIds(): ProjectId[] {
    if (!this.fsAdapter.existsSync(this.projectsDir)) {
      return [];
    }
    return this.fsAdapter
      .readdirSync(this.projectsDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5) as ProjectId);
  }

  // Only list metadata is cached in the local application profile. Normal reads,
  // imports, copies and validation still go through the complete project parser.
  private stamp(file:string){
    const stat=fs.statSync(file,{bigint:true});
    return [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
  }
  private summaryPath(root:string,id:ProjectId){
    const key=createHash('sha256').update(this.projectPath(id)).digest('hex');
    return path.join(root,'project-index-v1',key+'.json');
  }
  private summary(p:Project){
    const {id,name,schemaVersion,revision,createdAt,updatedAt,documentOrder}=p;
    return {id,name,schemaVersion,revision,createdAt,updatedAt,documentOrder};
  }
  public cacheSummary(root:string,p:Project){
    if(this.readOnly)return;
    try{
      const file=this.summaryPath(root,p.id);
      const stamp=this.stamp(this.projectPath(p.id));
      fs.mkdirSync(path.dirname(file),{recursive:true});
      this.atomicWrite(file,JSON.stringify({stamp,header:this.summary(p)}));
    }catch{/* A missing index costs one full validated read next time. */}
  }
  public loadForHome(root:string,id:ProjectId):StorageResult<Project>{
    const file=this.projectPath(id);
    try{
      const stamp=this.stamp(file);
      const entry=JSON.parse(fs.readFileSync(this.summaryPath(root,id),'utf8'));
      const h=entry.header;
      if(entry.stamp===stamp&&h.id===id&&typeof h.name==='string'&&Number.isSafeInteger(h.revision)&&
        typeof h.createdAt==='string'&&typeof h.updatedAt==='string'&&typeof h.schemaVersion==='string'&&
        Array.isArray(h.documentOrder)&&h.documentOrder.every((key:unknown)=>typeof key==='string')){
        const header=this.summary(h);
        let full:Project|undefined;
        const open=()=>{
          if(full)return full;
          const result=this.readProject(id);
          if(!result.ok||this.stamp(file)!==stamp||
            JSON.stringify(this.summary(result.value))!==JSON.stringify(header))
            throw Error('Project changed or is unavailable. Reopen the library.');
          return full=result.value;
        };
        this.knownProjects.add(id);
        return {ok:true,value:{...header,get documents(){return open().documents},
          get files(){return open().files},get deletedDocuments(){return open().deletedDocuments}}};
      }
    }catch{/* Missing, out-of-date or unreadable cache. */}
    const result=this.readProject(id);
    if(result.ok&&result.value.id===id)this.cacheSummary(root,result.value);
    return result;
  }

  public async load(projectId: ProjectId): Promise<StorageResult<Project>> {
    return this.readProject(projectId);
  }

  private readProject(projectId:ProjectId):StorageResult<Project>{
    const filePath = this.projectPath(projectId);
    if (!this.fsAdapter.existsSync(filePath)) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: `项目 ${projectId} 不存在`, path: filePath },
      };
    }

    try {
      const raw = this.fsAdapter.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Project;
      const validation = validateProject(parsed);
      if (!validation.valid) {
        return {
          ok: false,
          error: {
            code: 'VALIDATION_FAILED',
            message: `项目校验失败: ${validation.issues.map((i) => i.message).join('; ')}`,
            path: filePath,
          },
        };
      }
      this.knownProjects.add(projectId);
      return { ok: true, value: parsed };
    } catch (err) {
      return { ok: false, error: mapFsError(err, filePath) };
    }
  }

  public async commit(
    project: Project,
    expectedRevision: Revision,
  ): Promise<StorageResult<CommitResult>> {
    return this.commitSync(project, expectedRevision);
  }

  public commitSync(
    project: Project,
    expectedRevision: Revision,
  ): StorageResult<CommitResult> {
    const filePath = this.projectPath(project.id);
    if (this.readOnly) {
      return {
        ok: false,
        error: {
          code: 'READ_ONLY',
          message: '当前资料库处于只读模式（可能已被另一实例打开或目录只读）',
          path: filePath,
        },
      };
    }

    const validation = validateProject(project);
    if (!validation.valid) {
      return {
        ok: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: `提交前校验失败: ${validation.issues.map((i) => i.message).join('; ')}`,
          path: filePath,
        },
      };
    }

    if (this.fsAdapter.existsSync(filePath)) {
      try {
        const existing = JSON.parse(this.fsAdapter.readFileSync(filePath, 'utf8')) as Project;
        if (existing.revision !== expectedRevision) {
          return {
            ok: false,
            error: {
              code: 'REVISION_CONFLICT',
              message: `修订冲突：期望 ${expectedRevision}，磁盘当前为 ${existing.revision}`,
              expectedRevision,
              actualRevision: existing.revision,
              path: filePath,
            },
          };
        }
      } catch (err) {
        return { ok: false, error: mapFsError(err, filePath) };
      }
    } else if(this.knownProjects.has(project.id)){
      return {ok:false,error:{code:'NOT_FOUND',message:'Project storage is unavailable. Choose a new location.',path:filePath}};
    } else if (expectedRevision !== 0 && expectedRevision !== project.revision) {
      return {
        ok: false,
        error: {
          code: 'REVISION_CONFLICT',
          message: `新建项目期望修订应为 0 或当前修订，实际为 ${expectedRevision}`,
          expectedRevision,
          path: filePath,
        },
      };
    }

    const nextRevision = expectedRevision + 1;
    const savedAt = this.now();
    const toPersist: Project = {
      ...project,
      revision: nextRevision,
      updatedAt: savedAt,
    };

    try {
      const raw=JSON.stringify(toPersist,null,2);
      this.atomicWrite(filePath,raw);
      // The project rename is the commit point. A missing/stale optional digest
      // must be reported by audit, never turn a committed save into a retry.
      try{
        const sha256=createHash('sha256').update(raw).digest('hex');
        this.atomicWrite(filePath+'.sha256',JSON.stringify({revision:nextRevision,sha256}));
      }catch{/* The integrity report marks an unavailable baseline. */}
      this.knownProjects.add(project.id);
      return {
        ok: true,
        value: {
          projectId: project.id,
          committedRevision: nextRevision,
          savedAt,
        },
      };
    } catch (err) {
      return { ok: false, error: mapFsError(err, filePath) };
    }
  }

  public async snapshot(
    projectId: ProjectId,
    label: string,
  ): Promise<StorageResult<SnapshotRecord>> {
    if (this.readOnly) {
      return {
        ok: false,
        error: { code: 'READ_ONLY', message: '只读模式不允许创建快照' },
      };
    }

    const loaded = await this.load(projectId);
    if (!loaded.ok) {
      return loaded;
    }

    const project = loaded.value;
    const unsealedExternalFiles: UnsealedExternalFileRef[] = Object.values(project.files)
      .filter((f) => f.kind === 'reference' || f.kind === 'externalText')
      .map((f) => ({
        fileId: f.id,
        displayName: f.displayName,
        originalPath: f.originalPath,
      }));

    const snapshotId = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` as SnapshotId;
    const record: SnapshotRecord = {
      id: snapshotId,
      projectId,
      label,
      createdAt: this.now(),
      projectRevision: project.revision,
      projectData: project,
      unsealedExternalFiles,
    };

    const snapFile = this.snapshotPath(snapshotId);
    try {
      this.atomicWrite(snapFile, JSON.stringify(record, null, 2));
      return { ok: true, value: record };
    } catch (err) {
      return { ok: false, error: mapFsError(err, snapFile) };
    }
  }

  public async restoreToNewLibrary(
    snapshotId: SnapshotId,
    targetDirectory: string,
  ): Promise<StorageResult<RestoreReport>> {
    const snapFile = this.snapshotPath(snapshotId);
    if (!this.fsAdapter.existsSync(snapFile)) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', message: `快照 ${snapshotId} 不存在`, path: snapFile },
      };
    }

    try {
      const snap = JSON.parse(this.fsAdapter.readFileSync(snapFile, 'utf8')) as SnapshotRecord;
      const targetStorage = new LocalLibraryStorage(
        targetDirectory,
        { instanceId: `${this.instanceId}-restore`, now: this.now },
        this.fsAdapter,
      );
      const restoredProject: Project = {
        ...snap.projectData,
        revision: 0,
      };
      const commitRes = await targetStorage.commit(restoredProject, 0);
      targetStorage.releaseLock();
      if (!commitRes.ok) {
        return commitRes;
      }

      const brokenExternalRefs = snap.unsealedExternalFiles.map((ref) => ({
        fileId: ref.fileId,
        displayName: ref.displayName,
        originalPath: ref.originalPath,
        reason: '外部引用未封存到快照包中，恢复后需确认或重新定位',
      }));

      return {
        ok: true,
        value: {
          restoredLibraryPath: targetDirectory,
          snapshotId,
          brokenExternalRefs,
        },
      };
    } catch (err) {
      return { ok: false, error: mapFsError(err, targetDirectory) };
    }
  }
}
