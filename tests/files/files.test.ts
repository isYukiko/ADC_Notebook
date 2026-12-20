import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { BlockId, FileId } from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import {
  diffManagedScriptVersions,
  MAX_PREVIEW_LINES,
  previewManagedVersion,
  previewTextFile,
  registerExternalLinuxText,
  registerFileReference,
  relocateFileReference,
  saveManagedFileVersion,
  unlinkFileFromBlock,
} from '../../src/files';

test('files: saves two script versions, diffs them, and never modifies/deletes original', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-files-'));
  const libFilesDir = path.join(tmpDir, 'lib-files');
  const scriptPath = path.join(tmpDir, 'calc_settling.py');
  try {
    fs.writeFileSync(scriptPath, 'def calc(x):\n    return x * 1.0\n', 'utf8');
    let project = createSyntheticProject();

    const v1 = saveManagedFileVersion(project, libFilesDir, {
      fileId: 'file-calc' as FileId,
      sourcePath: scriptPath,
      displayName: 'calc_settling.py',
      language: 'python',
      versionLabel: 'R05/v1',
      blockId: 'blk-script-01' as BlockId,
    });
    project = v1.project;

    // Modify source script and save v2
    fs.writeFileSync(scriptPath, 'def calc(x):\n    return x * 1.25\n', 'utf8');
    const v2 = saveManagedFileVersion(project, libFilesDir, {
      fileId: 'file-calc' as FileId,
      sourcePath: scriptPath,
      displayName: 'calc_settling.py',
      language: 'python',
      versionLabel: 'R06/v2',
      blockId: 'blk-script-02' as BlockId,
    });
    project = v2.project;

    const record = project.files['file-calc' as FileId]!;
    const p1 = previewManagedVersion(libFilesDir, record, v1.version.versionId);
    const p2 = previewManagedVersion(libFilesDir, record, v2.version.versionId);
    assert.equal(p1.ok && p2.ok, true);
    if (p1.ok && p2.ok) {
      assert.match(p1.content, /return x \* 1\.0/);
      assert.match(p2.content, /return x \* 1\.25/);
    }

    const diff = diffManagedScriptVersions(
      libFilesDir,
      record,
      v1.version.versionId,
      v2.version.versionId,
    );
    assert.equal(diff.ok, true);
    if (diff.ok) {
      assert.ok(diff.lines.some((l) => l.type === 'removed' && l.line.includes('1.0')));
      assert.ok(diff.lines.some((l) => l.type === 'added' && l.line.includes('1.25')));
    }

    // Unlink does not delete external original
    project = unlinkFileFromBlock(project, 'file-calc' as FileId, 'blk-script-01' as BlockId);
    assert.equal(fs.existsSync(scriptPath), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('files: enforces 200-line preview cap, rejects binary, and keeps Linux text unchecked', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-preview-'));
  try {
    const bigTxt = path.join(tmpDir, 'sim.log');
    const lines = Array.from({ length: 260 }, (_, i) => `line ${i + 1}`);
    fs.writeFileSync(bigTxt, lines.join('\n'), 'utf8');

    const preview = previewTextFile(bigTxt);
    assert.equal(preview.ok, true);
    if (preview.ok) {
      assert.equal(preview.truncated, true);
      assert.equal(preview.totalLinesShown, MAX_PREVIEW_LINES);
    }

    const binPath = path.join(tmpDir, 'wave.psf');
    fs.writeFileSync(binPath, Buffer.from([0x00, 0x01, 0x02, 0x03]));
    const binRes = previewTextFile(binPath);
    assert.equal(binRes.ok, false);
    if (!binRes.ok) {
      assert.equal(binRes.code, 'BINARY_FILE');
    }

    let proj = createSyntheticProject();
    proj = registerFileReference(proj, {
      fileId: 'file-dir-01' as FileId,
      displayName: 'psf_dir',
      originalPath: 'D:\\synth\\ADC_A\\psf',
    });
    proj = registerExternalLinuxText(proj, {
      fileId: 'file-linux-01' as FileId,
      displayName: 'run_mc.ocn',
      linuxPath: '/sim/adc_a/H017/run_mc.ocn',
    });
    assert.equal(proj.files['file-linux-01' as FileId]?.accessStatus, 'externalUnchecked');

    const unconfirmed = relocateFileReference(proj, 'file-dir-01' as FileId, 'D:\\new\\psf', false);
    assert.equal(unconfirmed.ok, false);
    const confirmed = relocateFileReference(proj, 'file-dir-01' as FileId, 'D:\\new\\psf', true);
    assert.equal(confirmed.ok, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
