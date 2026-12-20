import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { BlockId, FileId, FileVersionId, SectionId } from '../../src/contracts';
import { createSyntheticProject } from '../../tests/contracts/fixtures';
import { toggleSectionCollapsed } from '../../src/outline';
import { importWaveformImage } from '../../src/media';
import {
  DEFAULT_PRINT_STYLE,
  exportDocumentToPdf,
  renderDocumentForPrint,
} from '../../src/print';

test('unique PDF exports keep existing files even with concurrent exports', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adc-export-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const project = createSyntheticProject();
  const outputPath = path.join(dir, 'presim.pdf');
  fs.writeFileSync(outputPath, 'original');
  const results = await Promise.all(['A', 'B'].map(content =>
    exportDocumentToPdf(project.documents['doc-presim']!, project, {
      outputPath, uniqueName: true, allowPreflightWarnings: true,
      renderPdf: async () => Buffer.from(content),
    })
  ));
  assert.ok(results.every(result => result.ok));
  assert.equal(fs.readFileSync(outputPath, 'utf8'), 'original');
  assert.deepEqual([2, 3].map(n => fs.readFileSync(path.join(dir, 'presim (' + n + ').pdf'), 'utf8')).sort(), ['A', 'B']);
});

test('print: exports full document even when sections collapsed, keeps inline math, and hides internal paths', () => {
  const proj = createSyntheticProject();
  const baseDoc = proj.documents['doc-presim']!;
  // Collapse sec-02 in UI state; print export must still include full content!
  const collapsedDoc = toggleSectionCollapsed(baseDoc, 'sec-02' as SectionId, true);

  const out = renderDocumentForPrint(collapsedDoc, proj, {
    ...DEFAULT_PRINT_STYLE,
    h2Pt: 15,
    bodyFirstLineIndentCh: 3,
  });

  assert.ok(out.html.includes('font-size:15pt'));
  assert.ok(out.html.includes('text-indent:3ch'));
  // Collapsed sec-02 and its inline math are still present in print output
  assert.ok(out.html.includes('katex'));
  assert.ok(out.html.includes('Equation (2.1)'));
  // No D:\ internal paths leaked
  assert.equal(/[A-Za-z]:\\/.test(out.html), false);
});

test('print: preflight detects invalid formula without throwing', async () => {
  const proj = createSyntheticProject();
  const doc = proj.documents['doc-presim']!;
  const badDoc = {
    ...doc,
    blocks: {
      ...doc.blocks,
      'blk-math-01': {
        ...doc.blocks['blk-math-01' as BlockId]!,
        kind: 'math' as const,
        tex: '\\invalidTexCmd{1}',
      },
    },
  };
  const out = renderDocumentForPrint(badDoc, proj);
  assert.ok(out.preflightIssues.some((i) => i.kind === 'INVALID_FORMULA'));
  const result=await exportDocumentToPdf(badDoc,proj,{
    outputPath:'unused.pdf',renderPdf:async()=>{throw Error('Unexpected print invocation')},
  });
  assert.equal(result.ok,false);
  assert.match(result.error!,/Invalid formula in section [0-9]/);
});

test('print: sanitizes paragraph/script paths, renders script/sim/pvt/real waveform, and exports PDF via driver', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-print-'));
  const libFiles = path.join(tmp, 'lib-files');
  const tempPng = path.join(tmp, 'wave.png');
  const outPdf = path.join(tmp, 'out', 'presim.pdf');
  try {
    fs.writeFileSync(tempPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const baseProj = createSyntheticProject();
    const imported = importWaveformImage(baseProj, libFiles, {
      fileId: 'file-wave-print' as FileId,
      blockId: 'blk-img-print' as BlockId,
      sourcePath: tempPng,
      displayName: 'wave.png',
      captionText: '建立波形',
    });

    const proj = imported.project;
    const baseDoc = proj.documents['doc-presim']!;
    const ts = new Date().toISOString();
    const sec = baseDoc.sections['sec-01' as SectionId]!;

    const docWithAll = {
      ...baseDoc,
      sections: {
        ...baseDoc.sections,
        'sec-01': {
          ...sec,
          blockIds: [
            ...sec.blockIds,
            'blk-path-para' as BlockId,
            'blk-script-print' as BlockId,
            'blk-sim-print' as BlockId,
            'blk-pvt-print' as BlockId,
            'blk-img-print' as BlockId,
          ],
        },
      },
      blocks: {
        ...baseDoc.blocks,
        'blk-path-para': {
          id: 'blk-path-para' as BlockId,
          kind: 'paragraph' as const,
          revision: 1,
          tags: { labels: [], important: false, stage: 'draft' as const },
          nodes: [{ kind: 'text' as const, text: '示例 D:\\Synthetic\\case\\wave.png' }],
          createdAt: ts,
          updatedAt: ts,
        },
        'blk-script-print': {
          id: 'blk-script-print' as BlockId,
          kind: 'script' as const,
          revision: 1,
          tags: { labels: [], important: false, stage: 'draft' as const },
          fileId: 'file-wave-print' as FileId,
          versionId: 'ver-1' as FileVersionId,
          language: 'python' as const,
          purpose: 'PM_MARKER 计算相位裕度',
          parameters: 'D:\\Synthetic\\old.py',
          createdAt: ts,
          updatedAt: ts,
        },
        'blk-sim-print': {
          id: 'blk-sim-print' as BlockId,
          kind: 'simulation' as const,
          revision: 1,
          tags: { labels: [], important: false, stage: 'draft' as const },
          name: 'AC_SIM_01',
          circuitRevision: 'R05',
          history: 'H017',
          fileRefs: [],
          conclusion: [{ kind: 'text' as const, text: '满足 60 度余量' }],
          createdAt: ts,
          updatedAt: ts,
        },
        'blk-pvt-print': {
          id: 'blk-pvt-print' as BlockId,
          kind: 'pvt' as const,
          revision: 1,
          tags: { labels: [], important: false, stage: 'draft' as const },
          plannedPoints: 2,
          validPoints: 1,
          records: [
            {
              parameter: 'PM',
              unit: 'deg',
              lowerLimit: '60',
              rawValue: '62',
              corner: 'tt',
              margin: 2,
              status: 'PASS' as const,
            },
          ],
          createdAt: ts,
          updatedAt: ts,
        },
        'blk-img-print': imported.block,
      },
    };

    const rendered = renderDocumentForPrint(docWithAll, proj, DEFAULT_PRINT_STYLE, libFiles);
    assert.equal(rendered.preflightIssues.length, 0);
    assert.equal(rendered.html.includes('D:\\Synthetic'), false);
    assert.ok(rendered.html.includes('PM_MARKER 计算相位裕度'));
    assert.ok(rendered.html.includes('AC_SIM_01'));
    assert.ok(rendered.html.includes('62'));
    assert.ok(rendered.html.includes('<img src="data:image/png;base64,'));
    assert.doesNotMatch(rendered.html,/<figcaption>|建立波形/);
    assert.ok(rendered.html.includes('.katex'));

    const exported = await exportDocumentToPdf(docWithAll, proj, {
      outputPath: outPdf,
      libraryFilesDir: libFiles,
      renderPdf: async () => Buffer.from('%PDF-1.4\n%synthetic\n'),
    });
    assert.equal(exported.ok, true);
    assert.equal(fs.existsSync(outPdf), true);
    assert.ok((exported.byteLength ?? 0) > 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('print: plain links remain text and math uses bundled fonts without network requests',()=>{
  const project=createSyntheticProject();
  const doc={...project.documents['doc-presim']!,name:'Reference https://example.org/notes'};
  const {html}=renderDocumentForPrint(doc,project);
  assert.ok(html.includes(doc.name));
  assert.ok(html.includes('data:font/woff2;base64,'));
  assert.doesNotMatch(html,/url\(fonts\/|(?:src|href)="https?:/i);
});

test('PDF text keeps 19.5pt leading across font sizes and preserves hard line breaks',()=>{
  const project=createSyntheticProject();
  const doc=project.documents['doc-presim']!;
  for(const bodyPt of [10,11,13]){
    const {html}=renderDocumentForPrint(doc,project,{...DEFAULT_PRINT_STYLE,bodyPt});
    assert.match(html,/body\{font-family:[^}]+;line-height:19\.5pt;/);
    assert.match(html,/\.adcn-body\{white-space:pre-wrap;/);
    assert.ok(html.includes('class="adcn-body" style="font-size:'+bodyPt+'pt;text-indent:'));
    assert.ok(html.includes('class="adcn-body adcn-conclusion" style="font-size:'+bodyPt+'pt;text-indent:'));
    assert.match(html,/\.adcn-math-block\{line-height:normal;/);
  }
});
