import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { FileId } from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import { LocalLibraryStorage } from '../../src/storage';
import {
  exportVerifiedBackup,
  restoreBackupToEmptyDirectory,
  TrashBin,
} from '../../src/recovery';

test('recovery: exports verified backup, restores to empty dir, lists broken external refs, and rejects corrupt backup', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-rec-'));
  const libDir = path.join(tmp, 'lib');
  const backupDir = path.join(tmp, 'backup');
  const restoreDir = path.join(tmp, 'restored');
  try {
    const storage = new LocalLibraryStorage(libDir);
    const base = createSyntheticProject();
    const proj = {
      ...base,
      files: {
        ...base.files,
        'file-missing': {
          id: 'file-missing' as FileId,
          kind: 'reference' as const,
          displayName: 'missing_tran.csv',
          originalPath: path.join(tmp, 'nonexistent_tran.csv'),
          accessStatus: 'accessible' as const,
          versions: [],
          referencedByBlockIds: [],
          registeredAt: '2026-12-15T00:00:00.000Z',
        },
      },
    };
    await storage.commit(proj, 0);
    storage.releaseLock();

    const exported = exportVerifiedBackup(libDir, backupDir);
    assert.equal(exported.ok, true);

    const restored = await restoreBackupToEmptyDirectory(backupDir, restoreDir);
    assert.equal(restored.ok, true);
    if (restored.ok) {
      assert.ok(restored.brokenExternalRefs.some((r) => r.includes('missing_tran.csv')));
    }

    // Corrupt a file in backup and verify restore refuses
    const projBackupFile = path.join(backupDir, 'projects', `${proj.id}.json`);
    fs.appendFileSync(projBackupFile, 'CORRUPTED', 'utf8');
    const restoreDir2 = path.join(tmp, 'restored2');
    const badRestore = await restoreBackupToEmptyDirectory(backupDir, restoreDir2);
    assert.equal(badRestore.ok, false);
    if (!badRestore.ok) {
      assert.equal(badRestore.code, 'CORRUPT_BACKUP');
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('recovery: TrashBin restores deleted document/section/block cleanly', () => {
  const trash = new TrashBin();
  const proj = createSyntheticProject();
  const doc = proj.documents['doc-presim']!;
  trash.moveToTrash({
    id: doc.id,
    kind: 'document',
    deletedAt: new Date().toISOString(),
    payload: doc,
  });
  assert.equal(trash.list().length, 1);
  const restored = trash.restore(doc.id);
  assert.equal(restored?.id, doc.id);
  assert.equal(trash.list().length, 0);
});
