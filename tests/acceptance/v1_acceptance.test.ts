import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { BlockId, FileId, SectionId, TemplateId } from '../../src/contracts';
import { AdcNotebookApp, createConclusionBlock } from '../../src/app';
import { detectHeadingShortcut, insertInlineMathAtPoint } from '../../src/editor';
import { registerExternalLinuxText, saveManagedFileVersion } from '../../src/files';
import { computeDocumentCaptions } from '../../src/media';
import { moveSectionWithTx } from '../../src/outline';
import { DEFAULT_PRINT_STYLE, renderDocumentForPrint } from '../../src/print';
import { exportVerifiedBackup, restoreBackupToEmptyDirectory } from '../../src/recovery';
import { runReleaseAudit } from '../../src/release';
import { buildProjectSearchIndex, querySearchIndex } from '../../src/search';
import { evaluatePvtMetric, summarizeVerificationItems } from '../../src/simulation';
import { extractSectionSubtreeTemplate, instantiateDocumentFromTemplate } from '../../src/templates';

test('acceptance V1: end-to-end ADC_A workflow across modules 001-019', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-v1-'));
  const libDir = path.join(tmp, 'lib');
  const libFilesDir = path.join(libDir, 'files');
  const backupDir = path.join(tmp, 'backup');
  const restoreDir = path.join(tmp, 'restored');
  const scriptPath = path.join(tmp, 'calc_settling.py');

  try {
    fs.writeFileSync(scriptPath, 'def settling():\n    return 58.0\n', 'utf8');

    // 1. Create ADC_A + presim (PRD 10, 11)
    const app = new AdcNotebookApp(libDir);
    const pRes = app.createProject('ADC_A');
    assert.equal(pRes.ok, true);
    const dRes = app.createDocument('presim');
    assert.equal(dRes.ok, true);

    assert.deepEqual(detectHeadingShortcut('## 建立误差', false, 'body'), {
      level: 2,
      titleText: '建立误差',
    });

    app.insertSection({
      sectionId: 'sec-1' as SectionId,
      parentSectionId: null,
      index: 0,
      level: 1,
      titleText: '仿真条件',
    });
    app.insertSection({
      sectionId: 'sec-2' as SectionId,
      parentSectionId: null,
      index: 1,
      level: 1,
      titleText: 'INT1 增益 与带宽',
    });

    // 2. Inline math in title + conclusion + Excel paste (PRD 02, 26, 27)
    const titleMath = app.insertInlineMathInTitle('sec-2' as SectionId, 7, 'A_0');
    assert.equal(titleMath.ok, true);

    const concRes = app.insertBlock(
      'sec-2' as SectionId,
      createConclusionBlock('blk-conc' as BlockId, '建立时间 满足要求'),
    );
    assert.equal(concRes.ok, true);

    const concDoc = app.workspace.getActiveDocument()!;
    const concBlk = concDoc.blocks['blk-conc' as BlockId]!;
    if (concBlk.kind === 'conclusion') {
      const concMath = insertInlineMathAtPoint(
        concBlk.nodes,
        { hostId: concBlk.id, field: 'conclusion', nodeIndex: 0, utf16Offset: 5 },
        't_s',
      );
      assert.equal(concMath.ok, true);
    }

    const excelRes = app.pasteExcelIntoSection(
      'sec-2' as SectionId,
      'blk-tbl' as BlockId,
      'Corner\tPM\ntt\t62.5\n',
    );
    assert.equal(excelRes.ok, true);

    // 3. PVT evaluation (PRD 20)
    const failMetric = evaluatePvtMetric({
      parameter: 'PM',
      lowerLimit: '60',
      unit: 'deg',
      expectedUnit: 'deg',
      rawValue: '58',
      corner: 'ff',
    });
    assert.equal(failMetric.status, 'FAIL');
    const summary = summarizeVerificationItems([
      { id: 'm1', status: failMetric.status, stage: 'draft' },
    ]);
    assert.equal(summary.badge, 'FAIL');

    // 4. Move chapter 2 before chapter 1 & verify captions + PDF print (PRD 06, 12, 13, 28)
    const moved = moveSectionWithTx(
      app.workspace.getActiveDocument()!,
      app.workspace.getActiveProject()!.id,
      'sec-2' as SectionId,
      null,
      0,
    );
    assert.equal(moved.ok, true);
    if (moved.ok) {
      const caps = computeDocumentCaptions(moved.document);
      assert.equal(caps.get('blk-tbl' as BlockId)?.label, 'Table 1');
      const printed = renderDocumentForPrint(
        moved.document,
        app.workspace.getActiveProject()!,
        DEFAULT_PRINT_STYLE,
      );
      assert.ok(printed.html.includes('katex'));
      assert.equal(/[A-Za-z]:\\/.test(printed.html), false);

      // 5. Template extraction & cross-project reuse (PRD 14)
      const tpl = extractSectionSubtreeTemplate(
        moved.document,
        moved.document.rootSectionIds,
        'document',
        { templateId: 'tpl-v1' as TemplateId, name: '前仿标准模板', preserveFormulas: true },
      );
      const docB = instantiateDocumentFromTemplate(
        tpl,
        app.workspace.getActiveProject()!.id,
        'doc-b' as any,
        'presim_copy',
      );
      assert.equal(docB.rootSectionIds.length, 2);
    }

    // 6. Save, snapshot, backup, restore, search, and release audit (PRD 03, 05, 07, 08, 16)
    await app.saveNow();
    let proj = app.workspace.getActiveProject()!;
    const savedVer = saveManagedFileVersion(proj, libFilesDir, {
      fileId: 'file-py' as FileId,
      sourcePath: scriptPath,
      displayName: 'calc_settling.py',
      language: 'python',
      versionLabel: 'R05/v1',
    });
    proj = registerExternalLinuxText(savedVer.project, {
      fileId: 'file-linux' as FileId,
      displayName: 'run.ocn',
      linuxPath: '/sim/adc_a/run.ocn',
    });

    const entries = buildProjectSearchIndex(proj);
    const hits = querySearchIndex(entries, { keyword: 'A_0' });
    assert.ok(hits.length >= 1);

    app.close();

    const backup = exportVerifiedBackup(libDir, backupDir);
    assert.equal(backup.ok, true);
    const restored = await restoreBackupToEmptyDirectory(backupDir, restoreDir);
    assert.equal(restored.ok, true);

    const projectRoot = path.resolve(__dirname, '..', '..', '..');
    const release = runReleaseAudit(projectRoot);
    assert.equal(release.ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
