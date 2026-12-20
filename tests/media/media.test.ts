import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { BlockId, FileId, SectionId } from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import { moveSectionWithTx } from '../../src/outline';
import {
  computeDocumentCaptions,
  importWaveformImage,
  readManagedImageDataUri,
  resolveCrossReference,
  sanitizeExportPathText,
  sanitizeInlineNodesForExport,
  verifyManagedImageExists,
} from '../../src/media';

test('media: imported waveform remains viewable after deleting temp original', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-media-'));
  const libFiles = path.join(tmp, 'lib-files');
  const tempPng = path.join(tmp, 'temp_wave.png');
  try {
    fs.writeFileSync(tempPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const proj = createSyntheticProject();
    const imported = importWaveformImage(proj, libFiles, {
      fileId: 'file-wave-1' as FileId,
      blockId: 'blk-img-1' as BlockId,
      sourcePath: tempPng,
      displayName: 'temp_wave.png',
      captionText: 'INT1 阶跃响应',
    });

    // Delete original temp PNG
    fs.unlinkSync(tempPng);
    assert.equal(fs.existsSync(tempPng), false);
    assert.equal(verifyManagedImageExists(libFiles, imported.project, 'file-wave-1' as FileId), true);
    const dataUri = readManagedImageDataUri(libFiles, imported.project, 'file-wave-1' as FileId);
    assert.ok(dataUri?.startsWith('data:image/png;base64,'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('media: numbers standalone equations/figures/tables, excludes inline math, and detects broken refs', () => {
  const proj = createSyntheticProject();
  const doc = proj.documents['doc-presim']!;

  // blk-math-01 is in sec-02; inline $A_0$, $f_u$, $V_{DD}$ must NOT be numbered
  const capsBefore = computeDocumentCaptions(doc);
  assert.equal(capsBefore.get('blk-math-01' as BlockId)?.label, 'Equation (2.1)');
  assert.equal(capsBefore.size, 1);

  // Move sec-02 before sec-01: cross-reference still resolves cleanly
  const moved = moveSectionWithTx(doc, proj.id, 'sec-02' as SectionId, null, 0);
  assert.equal(moved.ok, true);
  if (moved.ok) {
    const capsAfter = computeDocumentCaptions(moved.document);
    const refOk = resolveCrossReference(capsAfter, 'blk-math-01' as BlockId);
    assert.equal(refOk.valid, true);
    assert.equal(refOk.displayText, 'Equation (1.1)');
  }

  // Deleted target shows broken reference notice
  const broken = resolveCrossReference(capsBefore, 'blk-deleted' as BlockId);
  assert.equal(broken.valid, false);
  assert.equal(broken.displayText, '[Broken reference]');

  // Sanitize export paths
  const sanitized = sanitizeExportPathText('来源: D:\\secret\\pdk\\wave.png');
  assert.equal(sanitized, '来源: wave.png');

  const sanitizedNodes = sanitizeInlineNodesForExport([
    { kind: 'text', text: '路径 /sim/user/run/out.csv 与 ' },
    { kind: 'math', tex: 'A_0', display: false },
  ]);
  assert.equal(sanitizedNodes[0]?.kind === 'text' ? sanitizedNodes[0].text : '', '路径 out.csv 与 ');
});
