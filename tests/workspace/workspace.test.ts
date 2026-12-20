import test from 'node:test';
import assert from 'node:assert/strict';
import type { SectionId } from '../../src/contracts';
import { WorkspaceController } from '../../src/workspace';

test('workspace: isolates same-named documents across projects and prevents duplicate names', () => {
  const ws = new WorkspaceController();

  const p1 = ws.createProject('ADC_A');
  assert.equal(p1.ok, true);
  const d1 = ws.createDocument('presim');
  assert.equal(d1.ok, true);

  // Duplicate document name in same project is rejected
  const dup = ws.createDocument('presim');
  assert.equal(dup.ok, false);
  if (!dup.ok) {
    assert.equal(dup.code, 'DUPLICATE_DOCUMENT_NAME');
  }

  // Second project can independently have its own 'presim'
  const p2 = ws.createProject('ADC_B');
  assert.equal(p2.ok, true);
  const d2 = ws.createDocument('presim');
  assert.equal(d2.ok, true);

  if (d1.ok && d2.ok) {
    assert.notEqual(d1.document.id, d2.document.id);
    assert.notEqual(d1.document.projectId, d2.document.projectId);
  }
});

test('workspace: preserves document order, restores scroll/selection on switch, and supports 125% zoom', () => {
  const ws = new WorkspaceController();
  const proj = ws.createProject('ADC_A');
  assert.equal(proj.ok, true);

  const presim = ws.createDocument('presim');
  const postsim = ws.createDocument('postsim');
  assert.equal(presim.ok && postsim.ok, true);
  if (!presim.ok || !postsim.ok) return;

  // Reorder documents: [postsim, presim]
  const reordered = ws.reorderDocuments([postsim.document.id, presim.document.id]);
  assert.equal(reordered.ok, true);
  assert.deepEqual(ws.getActiveProject()?.documentOrder, [
    postsim.document.id,
    presim.document.id,
  ]);

  // Open presim, save scrollTop & selection, switch to postsim, then switch back
  ws.openDocument(presim.document.id);
  ws.saveDocumentSession(presim.document.id, {
    scrollTop: 420,
    collapsedSectionIds: ['sec-01' as SectionId],
    selection: {
      kind: 'object',
      targetKind: 'section',
      targetId: 'sec-01',
    },
  });

  ws.openDocument(postsim.document.id);
  const back = ws.openDocument(presim.document.id);
  assert.equal(back.ok, true);
  if (back.ok) {
    assert.equal(back.restoredSession.scrollTop, 420);
    assert.deepEqual(back.restoredSession.collapsedSectionIds, ['sec-01']);
    assert.equal(back.restoredSession.selection?.kind, 'object');
  }

  // Sidebar collapse & 125% zoom & right panel tab
  ws.toggleSidebar('left', false);
  ws.toggleSidebar('right', false);
  ws.setRightPanelTab('properties');
  const layout = ws.setZoomPercent(125);
  assert.equal(layout.leftOutlineOpen, false);
  assert.equal(layout.rightToolboxOpen, false);
  assert.equal(layout.rightPanelTab, 'properties');
  assert.equal(layout.zoomPercent, 125);

  // Rename document duplicate rejection & tag color
  const badRename = ws.renameDocument(presim.document.id, 'postsim');
  assert.equal(badRename.ok, false);
  const okRename = ws.renameDocument(presim.document.id, 'presim_v2');
  assert.equal(okRename.ok, true);
  assert.ok(ws.getDocumentTagColor(presim.document.id).startsWith('#'));

  // Return to project home
  ws.returnToProjectHome();
  assert.equal(ws.getLayoutState().activeView, 'home');
  assert.equal(ws.getActiveDocument(), null);
});

test('workspace: document zoom accepts reduced and enlarged pages and resets safely',()=>{
  const ws=new WorkspaceController();
  for(const [requested,expected] of [[10,20],[40,40],[100,100],[125,125],[250,250],[350,300],[NaN,100]] as const)
    assert.equal(ws.setZoomPercent(requested).zoomPercent,expected);
  ws.setZoomPercent(40);
  ws.resetLayout();
  assert.equal(ws.getLayoutState().zoomPercent,100);
});
