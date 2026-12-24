import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { BlockId, SectionId } from '../../src/contracts';
import { AdcNotebookApp, createConclusionBlock } from '../../src/app';
import { DesktopSessionController } from '../../src/shell/desktop-session';

test('app: end-to-end M2 flow (presim -> H2 + inline math -> conclusion -> delete & undo -> save & reopen)', async () => {
  const libDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-app-'));
  try {
    const app = new AdcNotebookApp(libDir);
    const pRes = app.createProject('ADC_A');
    assert.equal(pRes.ok, true);
    if (!pRes.ok) return;

    const dRes = app.createDocument('presim');
    assert.equal(dRes.ok, true);
    if (!dRes.ok) return;

    // Insert H1 and H2
    const h1 = app.insertSection({
      sectionId: 'sec-h1' as SectionId,
      parentSectionId: null,
      index: 0,
      level: 1,
      titleText: 'INT1',
    });
    assert.equal(h1.ok, true);

    const h2 = app.insertSection({
      sectionId: 'sec-h2' as SectionId,
      parentSectionId: 'sec-h1' as SectionId,
      index: 0,
      level: 2,
      titleText: '建立时间 ',
    });
    assert.equal(h2.ok, true);

    // Insert inline math $t_s$ into H2 title
    const mathTitle = app.insertInlineMathInTitle('sec-h2' as SectionId, 5, 't_s');
    assert.equal(mathTitle.ok, true);

    // Insert conclusion and update it
    const conc = app.insertBlock('sec-h2' as SectionId, createConclusionBlock('blk-c1' as BlockId, '初稿结论'));
    assert.equal(conc.ok, true);
    const updatedConc = app.updateConclusionText('blk-c1' as BlockId, '建立时间满足 12-bit 要求');
    assert.equal(updatedConc.ok, true);
    const original=app.undo();
    assert.ok(original.ok);
    const draft=original.document.blocks['blk-c1' as BlockId];
    assert.ok(draft?.kind==='conclusion');
    assert.deepEqual(draft.nodes,[{kind:'text',text:'初稿结论'}]);
    const restored=app.redo();
    assert.ok(restored.ok);
    const final=restored.document.blocks['blk-c1' as BlockId];
    assert.ok(final?.kind==='conclusion');
    assert.deepEqual(final.nodes,[{kind:'text',text:'建立时间满足 12-bit 要求'}]);

    // Paste Excel TSV into H2
    const pasted = app.pasteExcelIntoSection(
      'sec-h2' as SectionId,
      'blk-t1' as BlockId,
      'Corner\tPM\ntt\t62.5\n',
    );
    assert.equal(pasted.ok, true);

    // Delete while editing text is blocked; object Delete succeeds and Undo restores
    const blockedDel = app.deleteSection('sec-h2' as SectionId, true);
    assert.equal(blockedDel.ok, false);

    const deleted = app.deleteSection('sec-h2' as SectionId, false);
    assert.equal(deleted.ok, true);
    assert.equal(app.workspace.getActiveDocument()?.sections['sec-h2' as SectionId], undefined);

    const undone = app.undo();
    assert.equal(undone.ok, true);
    assert.ok(app.workspace.getActiveDocument()?.sections['sec-h2' as SectionId]);

    // Save and reopen from storage
    const saveState = await app.saveNow();
    assert.equal(saveState?.status, 'saved');
    app.close();

    const reopened = await AdcNotebookApp.openLibrary(libDir);
    const loadedProj = reopened.workspace.getProjects()[0];
    assert.ok(loadedProj);
    const loadedDoc = loadedProj.documents[dRes.document.id];
    assert.ok(loadedDoc?.sections['sec-h2' as SectionId]);
    assert.equal(loadedDoc?.sections['sec-h2' as SectionId]?.title[1]?.kind, 'math');
    reopened.close();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('app: rapid project switch and close flush all projects without data loss', async () => {
  const libDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-rapid-'));
  try {
    const app = new AdcNotebookApp(libDir);
    app.createProject('ADC_A');
    app.createDocument('presim');
    app.createProject('ADC_B');
    app.createDocument('presim');
    await app.saveNow();
    await app.close();

    const reopened = await AdcNotebookApp.openLibrary(libDir);
    const names = reopened.workspace.getProjects().map((p) => p.name).sort();
    assert.deepEqual(names, ['ADC_A', 'ADC_B']);
    assert.equal(reopened.storage.isReadOnly(), false);
    await reopened.close();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('app: close reports failure and retains in-memory content when library is read-only', async () => {
  const libDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-ro-close-'));
  try {
    const holder = new AdcNotebookApp(libDir);
    const app = new AdcNotebookApp(libDir);
    assert.equal(app.storage.isReadOnly(), true);

    const created = app.createProject('ADC_UNSAVED');
    assert.equal(created.ok, true);
    if (!created.ok) return;
    app.createDocument('presim');

    const closeRes = await app.close();
    assert.equal(closeRes.ok, false);
    assert.equal(closeRes.failedProjects.length, 1);
    assert.equal(closeRes.failedProjects[0]?.error.code, 'READ_ONLY');

    // Content and pendingDirty state are preserved in memory
    assert.equal(app.workspace.getProjects()[0]?.name, 'ADC_UNSAVED');
    assert.equal(app.getAutosaveState(created.project.id)?.pendingDirty, true);
    assert.equal(app.getAutosaveState(created.project.id)?.status, 'error');

    await holder.close();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('app: insertInlineMathInTitle positions by full-title UTF-16 offset with formula=1 and supports explicit nodeIndex', () => {
  const libDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-title-math-'));
  try {
    const app = new AdcNotebookApp(libDir);
    app.createProject('ADC_M');
    app.createDocument('presim');
    app.insertSection({
      sectionId: 'sec-1' as SectionId,
      parentSectionId: null,
      index: 0,
      level: 1,
      titleText: '建立时间分析',
    });

    const first = app.insertInlineMathInTitle('sec-1' as SectionId, 2, 'A_0');
    assert.equal(first.ok, true);
    const second = app.insertInlineMathInTitle('sec-1' as SectionId, 5, 'f_u');
    assert.equal(second.ok, true);
    if (!second.ok) return;

    const titleNodes = second.document.sections['sec-1' as SectionId]!.title.map((n) =>
      n.kind === 'text'
        ? { kind: n.kind, text: n.text }
        : { kind: n.kind, tex: n.tex, display: n.display },
    );
    assert.deepEqual(titleNodes, [
      { kind: 'text', text: '建立' },
      { kind: 'math', tex: 'A_0', display: false },
      { kind: 'text', text: '时间' },
      { kind: 'math', tex: 'f_u', display: false },
      { kind: 'text', text: '分析' },
    ]);

    // Compatibility: explicit nodeIndex still works
    const third = app.insertInlineMathInTitle('sec-1' as SectionId, 1, 'C_L', { nodeIndex: 4 });
    assert.equal(third.ok, true);
    app.close();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('round2: DesktopSessionController reopen -> createDocument -> saveNow avoids false revision conflict', async () => {
  const libDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-r2-rev-'));
  try {
    const s1 = await DesktopSessionController.open(libDir);
    assert.equal((await s1.createProject('A')).ok, true);
    assert.equal(s1.createDocument('presim').ok, true);
    assert.equal(s1.createDocument('postsim').ok, true);
    assert.equal((await s1.saveNow()).ok, true);
    await s1.shutdown();

    const s2 = await DesktopSessionController.open(libDir);
    const added = s2.createDocument('Measurement');
    assert.equal(added.ok, true);
    const saved = await s2.saveNow();
    assert.equal(saved.ok, true, saved.message);
    assert.equal(saved.state.documents.map((d) => d.name).join(','), 'presim,postsim,Measurement');
    await s2.shutdown();

    const s3 = await DesktopSessionController.open(libDir);
    assert.equal(
      s3.getState().documents.map((d) => d.name).join(','),
      'presim,postsim,Measurement',
    );
    await s3.shutdown();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('round2: DesktopSessionController renameDocument + reorderDocuments persist across saveNow and reopen', async () => {
  const libDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-r2-order-'));
  try {
    const s1 = await DesktopSessionController.open(libDir);
    assert.equal((await s1.createProject('A')).ok, true);
    assert.equal(s1.createDocument('presim').ok, true);
    assert.equal(s1.createDocument('postsim').ok, true);
    assert.equal((await s1.saveNow()).ok, true);

    const docs = s1.getState().documents;
    assert.equal(docs.length, 2);
    const [doc1, doc2] = docs;
    assert.equal(s1.renameDocument(doc1!.id, 'presim_v2').ok, true);
    assert.equal(s1.reorderDocuments([doc2!.id, doc1!.id]).ok, true);

    const saved = await s1.saveNow();
    assert.equal(saved.ok, true, saved.message);
    await s1.shutdown();

    const s2 = await DesktopSessionController.open(libDir);
    const reopenedDocs = s2.getState().documents;
    assert.deepEqual(
      reopenedDocs.map((d) => ({ id: d.id, name: d.name })),
      [
        { id: doc2!.id, name: 'postsim' },
        { id: doc1!.id, name: 'presim_v2' },
      ],
    );
    await s2.shutdown();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});

test('round2: saveNow reports error if a non-active project fails even when active project succeeds', async () => {
  const libDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adcn-r2-multierr-'));
  try {
    const app = new AdcNotebookApp(libDir);
    const resA = app.createProject('ADC_A');
    assert.equal(resA.ok, true);
    if (!resA.ok) return;
    app.createDocument('presim');
    await app.saveNow();

    // Simulate external disk revision bump on ADC_A to trigger REVISION_CONFLICT on next save
    const projAPath = path.join(libDir, 'projects', `${resA.project.id}.json`);
    const diskA = JSON.parse(fs.readFileSync(projAPath, 'utf8'));
    diskA.revision = 99;
    fs.writeFileSync(projAPath, JSON.stringify(diskA, null, 2), 'utf8');

    // Mutate ADC_A so it is dirty, then switch to new active project ADC_B (which succeeds)
    app.createDocument('postsim');
    app.createProject('ADC_B');
    app.createDocument('presim');

    const snap = await app.saveNow();
    assert.ok(snap);
    assert.equal(snap.status, 'error');
    assert.equal(snap.lastError?.code, 'REVISION_CONFLICT');
    await app.close();
  } finally {
    fs.rmSync(libDir, { recursive: true, force: true });
  }
});
