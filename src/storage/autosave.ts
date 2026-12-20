import type { Project, Revision, StorageError, StorageRepository, StorageResult, CommitResult } from '../contracts';

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export interface SaveStateSnapshot {
  status: SaveStatus;
  lastSavedRevision: Revision;
  lastSavedAt?: string;
  lastError?: StorageError;
  pendingDirty: boolean;
}

export interface AutosaveOptions {
  /** Debounce delay after input stops (PRD 7: <= 3000ms). */
  debounceMs?: number;
  onStatusChange?: (state: SaveStateSnapshot) => void;
}

/**
 * Debounced autosave coordinator that serializes flushes and tracks monotonic
 * request sequence numbers so stale late-returning commit responses never
 * falsely mark newer edits as saved.
 */
export class AutosaveCoordinator {
  private readonly debounceMs: number;
  private readonly onStatusChange?: (state: SaveStateSnapshot) => void;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private latestQueuedSeq = 0;
  private activeRequestSeq = 0;
  private latestProject: Project | null = null;
  private inFlightFlush: Promise<SaveStateSnapshot> | null = null;
  private state: SaveStateSnapshot;

  constructor(
    private readonly repository: StorageRepository,
    initialRevision: Revision = 0,
    options: AutosaveOptions = {},
  ) {
    this.debounceMs = Math.min(options.debounceMs ?? 1500, 3000);
    this.onStatusChange = options.onStatusChange;
    this.state = {
      status: 'idle',
      lastSavedRevision: initialRevision,
      pendingDirty: false,
    };
  }

  public getState(): SaveStateSnapshot {
    return { ...this.state };
  }

  public isInFlight(): boolean {
    return this.inFlightFlush !== null;
  }

  public getLatestProject(): Project | null {
    return this.latestProject;
  }

  public markDirty(project: Project): void {
    this.latestProject = project;
    this.latestQueuedSeq += 1;
    this.updateState({
      ...this.state,
      status: 'dirty',
      pendingDirty: true,
    });

    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.debounceMs);
  }

  public async flush(): Promise<SaveStateSnapshot> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    if (this.inFlightFlush) {
      await this.inFlightFlush;
      if (!this.state.pendingDirty) {
        return this.getState();
      }
    }

    if (!this.latestProject || !this.state.pendingDirty) {
      return this.getState();
    }

    const run = this.executeFlush();
    this.inFlightFlush = run;
    try {
      return await run;
    } finally {
      if (this.inFlightFlush === run) {
        this.inFlightFlush = null;
      }
    }
  }

  private async executeFlush(): Promise<SaveStateSnapshot> {
    const projectToSave = this.latestProject;
    if (!projectToSave) {
      return this.getState();
    }

    const requestSeq = this.latestQueuedSeq;
    this.activeRequestSeq = requestSeq;
    const expectedRevision = this.state.lastSavedRevision;

    this.updateState({
      ...this.state,
      status: 'saving',
      pendingDirty: true,
    });

    let result: StorageResult<CommitResult>;
    try {
      result = await this.repository.commit(projectToSave, expectedRevision);
    } catch (err) {
      result = {
        ok: false,
        error: {
          code: 'IO_ERROR',
          message: err instanceof Error ? err.message : String(err),
        },
      };
    }

    return this.applyCommitResult(requestSeq, result);
  }

  /**
   * Synchronous flush helper used during synchronous app close when no async commit is in-flight.
   */
  public flushSync(
    commitSyncFn: (project: Project, expectedRevision: Revision) => StorageResult<CommitResult>,
  ): SaveStateSnapshot {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    if (!this.latestProject || !this.state.pendingDirty) {
      return this.getState();
    }

    const requestSeq = this.latestQueuedSeq;
    this.activeRequestSeq = requestSeq;
    const projectToSave = this.latestProject;
    const expectedRevision = this.state.lastSavedRevision;

    let result: StorageResult<CommitResult>;
    try {
      result = commitSyncFn(projectToSave, expectedRevision);
    } catch (err) {
      result = {
        ok: false,
        error: {
          code: 'IO_ERROR',
          message: err instanceof Error ? err.message : String(err),
        },
      };
    }

    return this.applyCommitResult(requestSeq, result);
  }

  private applyCommitResult(
    requestSeq: number,
    result: StorageResult<CommitResult>,
  ): SaveStateSnapshot {
    // Ignore stale success if a newer edit or newer flush was queued after this request started.
    if (requestSeq !== this.latestQueuedSeq || requestSeq < this.activeRequestSeq) {
      if (result.ok) {
        this.updateState({
          ...this.state,
          status: 'dirty',
          lastSavedRevision: result.value.committedRevision,
          pendingDirty: true,
        });
      } else {
        this.updateState({
          ...this.state,
          status: 'error',
          lastError: result.error,
          pendingDirty: true,
        });
      }
      return this.getState();
    }

    if (result.ok) {
      this.updateState({
        status: 'saved',
        lastSavedRevision: result.value.committedRevision,
        lastSavedAt: result.value.savedAt,
        pendingDirty: false,
      });
    } else {
      this.updateState({
        status: 'error',
        lastSavedRevision: this.state.lastSavedRevision,
        lastError: result.error,
        pendingDirty: true,
      });
    }

    return this.getState();
  }

  public dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private updateState(next: SaveStateSnapshot): void {
    this.state = next;
    this.onStatusChange?.(this.getState());
  }
}
