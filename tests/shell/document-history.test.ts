import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AdcNotebookApp, createParagraphBlock } from '../../src/app';
import { validateProject } from '../../src/contracts';
import { updateInlineFieldWithTx } from '../../src/editor';
import { TransactionUndoStack } from '../../src/outline';
import { DesktopSessionController } from '../../src/shell/desktop-session';
import { collectTags, pasteTags } from '../../src/shell/tag-clipboard';
import { createSyntheticProject } from '../contracts/fixtures';

async function session(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'adc-history-'));
  const s = await DesktopSessionController.open(root);
  t.after(async () => {
    await s.shutdown(true);
    rmSync(root, { recursive: true, force: true });
  });
  await s.manualSaving(async () => false);
  await s.createProject('History');
  const doc = s.createDocument('First').state.activeDocumentId!;
  const section = s.insertSection({ parentSectionId: null, level: 1, titleText: 'Test' }).state.sections[0]!.id;
  const block = s.insertParagraph(section, 'Base').state.sections[0]!.blocks[0]!.id;
  assert.ok((await s.saveNow()).ok);
  const cursor = () => s.getState().historyCursor!;
  const type = (text: string, group: string) => {
    const revision = s.getActiveDocumentAndProject()!.document.revision;
    const result = s.commitDraft(doc, revision, section, block, 'body', text, group);
    assert.ok(result.ok);
    assert.ok('block' in result);
    return result;
  };
  return { s, doc, section, block, cursor, type };
}

test('draft commits share a step across recovery flushes, with a boundary on explicit save', async t => {
  const { s, doc, cursor, type } = await session(t);
  const before = cursor().ids!;
  const first = type('a', 'burst').historyCursor.undo;
  await s.idleSave();
  assert.equal(type('abc', 'burst').historyCursor.undo, first);
  assert.deepEqual(cursor().ids, [...before, first]);
  assert.ok((await s.saveNow()).ok);
  const next = type('abcd', 'burst').historyCursor.undo;
  assert.notEqual(next, first);
  s.returnToHome();
  assert.deepEqual(s.openDocument(doc).state.historyCursor?.ids, [...before, first, next]);
  const undo = s.undo().state;
  assert.equal(undo.sections[0]!.blocks[0]!.text, 'abc');
  assert.equal(undo.statusBar.saveStatus, 'saved');
  assert.equal(undo.historyCursor?.redo, next);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.text, 'Base');
  assert.equal(s.redo().state.statusBar.saveStatus, 'saved');
  assert.equal(s.redo().state.sections[0]!.blocks[0]!.text, 'abcd');
  assert.ok(s.resolveChanges(false, doc).ok);
  assert.deepEqual(cursor().ids, []);
  assert.equal(s.undo().code, 'NOTHING_TO_UNDO');
  assert.equal(s.redo().code, 'NOTHING_TO_REDO');
});

test('a group stays within its field, preserves its first value and drops edits back to that value', async t => {
  const { s, section, cursor, type } = await session(t);
  const initial = cursor();
  type('Temp', 'roundtrip');
  assert.equal(type('Base', 'roundtrip').statusBar.saveStatus, 'saved');
  assert.deepEqual(cursor(), initial);
  s.updateSectionTitle(section, 'New', 'group');
  s.updateSectionTitle(section, 'New heading', 'group');
  type('Different field', 'group');
  type('New burst', 'second');
  assert.equal(cursor().ids!.length, initial.ids!.length + 3);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.text, 'Different field');
  assert.equal(s.undo().state.sections[0]!.titleText, 'New heading');
  assert.equal(s.undo().state.statusBar.saveStatus, 'saved');
  assert.equal(s.redo().state.sections[0]!.titleText, 'New heading');
  s.updateSectionTitle(section, 'Branch', 'group');
  assert.equal(cursor().redo, undefined);
  assert.equal(s.undo().state.sections[0]!.titleText, 'New heading');
});

test('saving between undo and redo keeps the branch and compares each replay against the new checkpoint', async t => {
  const { s, cursor, type } = await session(t);
  type('One', 'one');
  type('Two', 'two');
  const retained = cursor().ids;
  assert.ok(s.undo().ok);
  assert.ok((await s.saveNow()).ok);
  assert.deepEqual(cursor().ids, retained);
  assert.equal(s.redo().state.statusBar.saveStatus, 'dirty');
  assert.equal(s.undo().state.statusBar.saveStatus, 'saved');
  assert.equal(s.undo().state.statusBar.saveStatus, 'dirty');
  assert.equal(s.redo().state.statusBar.saveStatus, 'saved');
  assert.equal(type('Else', 'three').statusBar.saveStatus, 'dirty');
  assert.equal(type('One', 'four').statusBar.saveStatus, 'saved');
  assert.equal(cursor().redo, undefined);
  assert.equal(s.undo().state.statusBar.saveStatus, 'dirty');
  assert.equal(s.redo().state.statusBar.saveStatus, 'saved');
});

test('code commits group and an unchanged grouped heading preserves redo', async t => {
  const { s, section, cursor } = await session(t);
  const input = { action: 'code' as const, section, language: 'text' as const, code: 'before' };
  const block = (await s.edit(input)).state.sections[0]!.blocks.at(-1)!.id;
  const edit = (code: string) => s.edit({ ...input, block, code, group: 'code' });
  assert.ok((await edit('first')).ok);
  const before = cursor();
  assert.ok((await edit('final')).ok);
  assert.deepEqual(cursor(), before);
  assert.ok(s.undo().ok);
  const code = () => {
    const current = s.getActiveDocumentAndProject()!.document.blocks[block]!;
    assert.equal(current.kind, 'code');
    return current.code;
  };
  assert.equal(code(), 'before');
  assert.ok(s.updateSectionTitle(section, 'Test', 'identical').ok);
  assert.equal(cursor().redo, before.undo);
  assert.ok(s.redo().ok);
  assert.equal(code(), 'final');
});

test('one table cell session restores merged text metadata and cannot absorb the next cell', async t => {
  const { s, section, cursor } = await session(t);
  const block = s.pasteExcelTable(section, 'A\tB\n1\t2').state.sections[0]!.blocks.at(-1)!.id;
  const edit = (op: 'merge' | 'split', keys: string[]) =>
    s.edit({ action: 'cells', section, block, keys, change: { op } });
  assert.ok((await edit('merge', ['0:0', '0:1'])).ok);
  assert.ok((await s.saveNow()).ok);
  const before = cursor();
  s.updateTableCellText(block, 0, 0, 'Changed', 'cell');
  s.updateTableCellText(block, 0, 0, '1\n2', 'cell');
  assert.deepEqual(cursor(), before);
  assert.equal(s.getState().statusBar.saveStatus, 'saved');
  const split = await edit('split', ['0:0']);
  assert.deepEqual(split.state.sections[0]!.blocks.at(-1)!.rows![0]!.map(cell => cell.text), ['1', '2']);
  s.updateTableCellText(block, 0, 0, 'first edit', 'cell');
  s.updateTableCellText(block, 0, 0, 'final', 'cell');
  s.updateTableCellText(block, 0, 1, 'next cell', 'cell');
  const row = () => s.getState().sections[0]!.blocks.at(-1)!.rows![0]!.map(cell => cell.text);
  assert.ok(s.undo().ok);
  assert.deepEqual(row(), ['final', '2']);
  assert.ok(s.undo().ok);
  assert.deepEqual(row(), ['1', '2']);
  assert.ok(s.redo().ok);
  assert.deepEqual(row(), ['final', '2']);
});

test('history is bounded across both directions and prunes an expired paired cut without losing newer edits', async t => {
  const { s, doc, block, section, cursor } = await session(t);
  assert.ok((await s.edit({ action: 'collectTags', ids: [block], cut: true })).ok);
  const dest = s.createDocument('Second').state.activeDocumentId!;
  const target = s.insertSection({ parentSectionId: null, level: 1, titleText: 'Destination' }).state.sections[0]!.id;
  assert.ok((await s.edit({ action: 'pasteTags', at: target })).ok);
  const cut = cursor().undo!;
  s.updateSectionTitle(target, 'After cut');
  const after = cursor().undo!;
  s.openDocument(doc);
  assert.equal(s.undo().code, 'PAIRED_UNDO');
  for (let i = 0; i < 200; ++i) assert.ok(s.updateSectionTitle(section, String(i)).ok);
  const retained = cursor().ids!;
  assert.equal(retained.length, 200);
  assert.ok(!retained.includes(cut));
  assert.ok(s.undo().ok);
  assert.deepEqual(cursor().ids, retained);
  s.updateSectionTitle(section, 'Branch');
  assert.deepEqual(cursor().ids, [...retained.slice(0, -1), cursor().undo]);
  s.openDocument(dest);
  assert.deepEqual(cursor().ids, [after]);
  assert.equal(s.undo().state.sections[0]!.titleText, 'Destination');
  assert.equal(s.undo().code, 'NOTHING_TO_UNDO');
  assert.equal(s.getState().sections[0]!.blocks[0]!.id, block);
});

test('a branch invalidates the paired redo and dependent steps on the other side of the cut', async t => {
  const { s, doc, block, cursor, type } = await session(t);
  assert.ok((await s.edit({ action: 'collectTags', ids: [block], cut: true })).ok);
  const dest = s.createDocument('Destination').state.activeDocumentId!;
  assert.ok((await s.edit({ action: 'pasteTags' })).ok);
  assert.ok(s.updateBlockInlineText(block, 'body', 'After cut').ok);
  assert.ok(s.undo().ok);
  assert.ok(s.undo().ok);
  assert.equal(cursor().ids!.length, 2);
  s.openDocument(doc);
  type('Different branch', 'different');
  s.openDocument(dest);
  assert.deepEqual(cursor().ids, []);
  assert.equal(cursor().redo, undefined);
  assert.equal(s.redo().code, 'PAIRED_REDO');
  assert.equal(s.getState().sections.length, 0);
});

test('a new session recovers moved content and its save boundary without replaying old history', async t => {
  const { s, doc, block, cursor } = await session(t);
  assert.ok((await s.edit({ action: 'collectTags', ids: [block], cut: true })).ok);
  const dest = s.createDocument('Destination').state.activeDocumentId!;
  assert.ok((await s.edit({ action: 'pasteTags' })).ok);
  assert.deepEqual(s.linkedDraftIds(doc), [doc, dest]);
  assert.ok(cursor().ids!.length);
  assert.ok((await s.shutdown(true)).ok);
  const recovered = await DesktopSessionController.open(s.libraryRoot);
  try {
    await recovered.manualSaving(async () => true);
    assert.deepEqual(recovered.openDocument(dest).state.historyCursor?.ids, []);
    assert.equal(recovered.getState().sections[0]!.blocks[0]!.id, block);
    assert.deepEqual(recovered.linkedDraftIds(dest), [doc, dest]);
    assert.ok(recovered.resolveChanges(true, [doc, dest]).ok);
    assert.ok(validateProject(recovered.getActiveDocumentAndProject()!.project).valid);
    assert.deepEqual(recovered.pendingDocuments(), []);
    assert.deepEqual(recovered.openDocument(doc).state.historyCursor?.ids, []);
  } finally {
    await recovered.shutdown(true);
  }
});

test('the memory budget evicts old steps, preserves one oversized edit and releases discarded redos', () => {
  const project = createSyntheticProject();
  let doc = project.documents['doc-presim']!;
  const history = new TransactionUndoStack(8192);
  const edit = (text: string) => {
    const next = updateInlineFieldWithTx(doc, project.id, 'sec-01', 'title', [{ kind: 'text', text }]);
    assert.ok(next.ok);
    doc = next.document;
    history.push(next.transaction);
  };
  edit('small');
  edit('x'.repeat(8192));
  assert.equal(history.ids().length, 1);
  doc = history.undo(doc).document;
  assert.deepEqual(doc.sections['sec-01']!.title, [{ kind: 'text', text: 'small' }]);
  edit('new branch');
  edit('tiny');
  assert.equal(history.ids().length, 2);
  assert.equal(history.canRedo(), false);
});

test('partial save and discard resolve a multi-document move atomically, leaving unrelated drafts alone', async t => {
  const root = mkdtempSync(join(tmpdir(), 'adc-linked-'));
  const app = new AdcNotebookApp(root);
  const recovery = app.enableManualSave();
  t.after(async () => {
    recovery.flush();
    await app.close();
    rmSync(root, { recursive: true, force: true });
  });
  assert.ok(app.createProject('Linked').ok);
  const project = () => app.workspace.getActiveProject()!;
  const id = project().id;
  const create = (name: string) => {
    const result = app.createDocument(name);
    assert.ok(result.ok);
    assert.ok(app.insertSection({ sectionId: name, parentSectionId: null, index: 0, level: 1, titleText: name }).ok);
    assert.ok(app.insertBlock(name, createParagraphBlock('block-' + name, name)).ok);
    return result.document.id;
  };
  const a = create('a'), b = create('b'), c = create('c');
  app.resolveDraft(id, true);
  const other = create('other');
  const move = (from: string, into: string, block: string) => {
    const clip = collectTags(project().documents[from]!, [block], true);
    const { result, pair } = pasteTags(project(), project().documents[into]!, clip);
    app.commitTagTransfer(result, pair);
  };
  move(a, b, 'block-a');
  move(b, c, 'block-b');
  const linked = app.linkedDraftIds(id, a);
  assert.deepEqual(linked, [a, b, c]);
  assert.deepEqual(app.linkedDraftIds(id, other), [other]);
  assert.throws(() => app.resolveDraft(id, false, a), /together/);
  assert.throws(() => app.resolveDraft(id, true, [a, b]), /together/);
  assert.ok(validateProject(project()).valid);
  app.resolveDraft(id, true, linked);
  assert.deepEqual(recovery.get(id)?.ids, [other]);
  assert.equal(recovery.baseline(id)!.documents[other], undefined);
  assert.ok(app.workspace.openDocument(c).ok);
  assert.ok(app.undo().ok);
  assert.deepEqual(app.linkedDraftIds(id, c), [b, c]);
  app.resolveDraft(id, false, [b, c]);
  assert.deepEqual(recovery.get(id)?.ids, [other]);
  assert.ok(project().documents[c]!.blocks['block-b']);
  assert.ok(validateProject(project()).valid);
  assert.deepEqual(app.historyCursor().ids, []);
  assert.ok(app.workspace.openDocument(a).ok);
  assert.deepEqual(app.historyCursor().ids, []);
  assert.ok(app.workspace.openDocument(other).ok);
  assert.equal(app.historyCursor().ids.length, 2);
});
