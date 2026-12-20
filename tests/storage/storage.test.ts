import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { CommitResult, Project, Revision, StorageRepository, StorageResult } from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import { AutosaveCoordinator, LocalLibraryStorage } from '../../src/storage';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('storage: commits, reloads, snapshots, and restores to new library', async () => {
  const libDir = makeTempDir('adcn-lib-');
  const restoreDir = makeTempDir('adcn-restore-');
  try {
    const storage = new LocalLibraryStorage(libDir);
    const baseProject = createSyntheticProject();
    const project = {
      ...baseProject,
      files: {
        ...baseProject.files,
        'file-ext-csv': {
          id: 'file-ext-csv',
          kind: 'reference' as const,
          displayName: 'adc_a_r05_tran.csv',
          originalPath: 'D:\\synth\\ADC_A\\adc_a_r05_tran.csv',
          accessStatus: 'accessible' as const,
          versions: [],
          referencedByBlockIds: [],
          registeredAt: '2026-12-15T00:00:00.000Z',
        },
      },
    };

    const commitRes = await storage.commit(project, 0);
    assert.equal(commitRes.ok, true);
    if (commitRes.ok) {
      assert.equal(commitRes.value.committedRevision, 1);
    }

    const loaded = await storage.load(project.id);
    assert.equal(loaded.ok, true);
    if (loaded.ok) {
      assert.equal(loaded.value.revision, 1);
      assert.equal(loaded.value.name, project.name);
    }

    const snapRes = await storage.snapshot(project.id, 'M1-checkpoint');
    assert.equal(snapRes.ok, true);
    if (snapRes.ok) {
      const restoreRes = await storage.restoreToNewLibrary(snapRes.value.id, restoreDir);
      assert.equal(restoreRes.ok, true);
      if (restoreRes.ok) {
        assert.ok(restoreRes.value.brokenExternalRefs.length >= 1);
      }
      const restoredStorage = new LocalLibraryStorage(restoreDir);
      const reloaded = await restoredStorage.load(project.id);
      assert.equal(reloaded.ok, true);
      restoredStorage.releaseLock();
    }

    storage.releaseLock();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
    fs.rmSync(restoreDir, { recursive: true, force: true });
  }
});

test('storage: detects revision conflict, read-only lock, and disk full errors', async () => {
  const libDir = makeTempDir('adcn-lock-');
  try {
    const writer1 = new LocalLibraryStorage(libDir, { instanceId: 'writer-1' });
    const writer2 = new LocalLibraryStorage(libDir, { instanceId: 'writer-2' });
    assert.equal(writer1.isReadOnly(), false);
    assert.equal(writer2.isReadOnly(), true);

    const baseProject = createSyntheticProject();
    const project = {
      ...baseProject,
      files: {
        ...baseProject.files,
        'file-ext-csv': {
          id: 'file-ext-csv',
          kind: 'reference' as const,
          displayName: 'adc_a_r05_tran.csv',
          originalPath: 'D:\\synth\\ADC_A\\adc_a_r05_tran.csv',
          accessStatus: 'accessible' as const,
          versions: [],
          referencedByBlockIds: [],
          registeredAt: '2026-12-15T00:00:00.000Z',
        },
      },
    };
    const res2 = await writer2.commit(project, 0);
    assert.equal(res2.ok, false);
    if (!res2.ok) {
      assert.equal(res2.error.code, 'READ_ONLY');
    }

    const res1 = await writer1.commit(project, 0);
    assert.equal(res1.ok, true);

    // Stale expectedRevision => REVISION_CONFLICT
    const stale = await writer1.commit(project, 0);
    assert.equal(stale.ok, false);
    if (!stale.ok) {
      assert.equal(stale.error.code, 'REVISION_CONFLICT');
    }

    writer1.releaseLock();

    // Simulate ENOSPC via custom FsAdapter
    const enospcStorage = new LocalLibraryStorage(
      libDir,
      { instanceId: 'writer-enospc' },
      {
        existsSync: (p) => fs.existsSync(p),
        mkdirSync: (p, o) => fs.mkdirSync(p, o),
        readFileSync: (p, e) => fs.readFileSync(p, e),
        writeFileSync: (p, d, e) => {
          if (p.includes('proj-adc-a')) {
            const err = Object.assign(new Error('No space left on device'), { code: 'ENOSPC' });
            throw err;
          }
          fs.writeFileSync(p, d, e);
        },
        renameSync: (o, n) => fs.renameSync(o, n),
        readdirSync: (p) => fs.readdirSync(p),
        unlinkSync: (p) => fs.unlinkSync(p),
      },
    );
    const fullRes = await enospcStorage.commit(project, 1);
    assert.equal(fullRes.ok, false);
    if (!fullRes.ok) {
      assert.equal(fullRes.error.code, 'DISK_FULL');
    }
    enospcStorage.releaseLock();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('autosave: debounces within 3s and ignores stale late-returning requests', async () => {
  const project = createSyntheticProject();
  let resolveFirst!: (val: StorageResult<CommitResult>) => void;
  let callCount = 0;

  const mockRepo: StorageRepository = {
    load: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'n/a' } }),
    snapshot: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'n/a' } }),
    restoreToNewLibrary: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'n/a' } }),
    commit: async (_p: Project, expectedRevision: Revision) => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise<StorageResult<CommitResult>>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return {
        ok: true,
        value: {
          projectId: project.id,
          committedRevision: expectedRevision + 1,
          savedAt: new Date().toISOString(),
        },
      };
    },
  };

  const coordinator = new AutosaveCoordinator(mockRepo, 0, { debounceMs: 20 });
  coordinator.markDirty(project);
  const firstFlush = coordinator.flush();

  // While firstFlush is in-flight, user edits again => newer queued seq
  coordinator.markDirty({ ...project, name: 'ADC_A_edited' });

  // First request resolves late: must NOT mark status as 'saved' because newer edit is pending!
  resolveFirst({
    ok: true,
    value: {
      projectId: project.id,
      committedRevision: 1,
      savedAt: new Date().toISOString(),
    },
  });
  await firstFlush;
  assert.notEqual(coordinator.getState().status, 'saved');
  assert.equal(coordinator.getState().pendingDirty, true);

  // Second flush completes cleanly and marks 'saved'
  const finalState = await coordinator.flush();
  assert.equal(finalState.status, 'saved');
  assert.equal(finalState.pendingDirty, false);
  assert.equal(finalState.lastSavedRevision, 2);
  coordinator.dispose();
});

test('storage: recovers stale lock from dead pid without hijacking live lock', async () => {
  const libDir = makeTempDir('adcn-stale-lock-');
  try {
    // Write a stale lock belonging to a non-existent PID
    const staleLock = {
      instanceId: 'inst-dead-99999999',
      pid: 99999999,
      acquiredAt: '2026-12-15T00:00:00.000Z',
    };
    fs.writeFileSync(path.join(libDir, '.writer.lock'), JSON.stringify(staleLock), 'utf8');

    const recovered = new LocalLibraryStorage(libDir, { instanceId: 'writer-recovered' });
    assert.equal(recovered.isReadOnly(), false);

    // While recovered is active in-process, another instance must NOT hijack its live lock
    const concurrent = new LocalLibraryStorage(libDir, { instanceId: 'writer-concurrent' });
    assert.equal(concurrent.isReadOnly(), true);

    recovered.releaseLock();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('autosave: serializes concurrent flushes and never falsely reports saved on failure', async () => {
  const project = createSyntheticProject();
  let committedRev = 0;
  let shouldFail = false;

  const mockRepo: StorageRepository = {
    load: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'n/a' } }),
    snapshot: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'n/a' } }),
    restoreToNewLibrary: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: 'n/a' } }),
    commit: async (_p: Project, expectedRevision: Revision) => {
      await new Promise((r) => setTimeout(r, 15));
      if (shouldFail) {
        return { ok: false, error: { code: 'DISK_FULL', message: 'disk full' } };
      }
      if (expectedRevision !== committedRev) {
        return {
          ok: false,
          error: {
            code: 'REVISION_CONFLICT',
            message: 'conflict',
            expectedRevision,
            actualRevision: committedRev,
          },
        };
      }
      committedRev += 1;
      return {
        ok: true,
        value: {
          projectId: project.id,
          committedRevision: committedRev,
          savedAt: new Date().toISOString(),
        },
      };
    },
  };

  const coordinator = new AutosaveCoordinator(mockRepo, 0, { debounceMs: 50 });
  coordinator.markDirty(project);
  const p1 = coordinator.flush();
  coordinator.markDirty({ ...project, name: 'ADC_A_v2' });
  const p2 = coordinator.flush();
  await Promise.all([p1, p2]);

  assert.equal(coordinator.getState().status, 'saved');
  assert.equal(coordinator.getState().lastSavedRevision, 2);

  // Subsequent write failure must report error and keep pendingDirty true
  shouldFail = true;
  coordinator.markDirty({ ...project, name: 'ADC_A_v3' });
  const failState = await coordinator.flush();
  assert.equal(failState.status, 'error');
  assert.equal(failState.pendingDirty, true);
  assert.equal(failState.lastError?.code, 'DISK_FULL');
  coordinator.dispose();
});
