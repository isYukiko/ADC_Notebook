import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test, {type TestContext} from 'node:test';
import {DesktopSessionController} from '../../src/shell/desktop-session';
import {createSyntheticProject} from '../contracts/fixtures';

async function session(t:TestContext){
  const root=mkdtempSync(join(tmpdir(),'adc-home-save-'));
  const file=(id:string)=>join(root,'projects',id+'.json');
  const disk=(id:string)=>readFileSync(file(id),'utf8');
  mkdirSync(join(root,'projects'));
  // A copied project can have the same document and section IDs as its source.
  const source=createSyntheticProject(),doc=source.documents['doc-presim']!;
  for(const id of ['alpha','beta']){
    writeFileSync(file(id),JSON.stringify({...source,id,name:id,documents:{[doc.id]:{...doc,projectId:id}}}));
  }
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);rmSync(root,{recursive:true,force:true})});
  await s.manualSaving(async()=>false);
  return {s,file,disk,shared:doc.id};
}

test('save and history reject stale project, document and round-trip sessions without moving either checkpoint',async t=>{
  const {s,disk,shared}=await session(t);
  const open=async (id:string)=>(await s.switchProject(id,false,shared)).state.commandScope;
  const first=await open('alpha');
  assert.ok(s.updateSectionTitle('sec-01','Alpha edit').ok);
  const beta=await open('beta');
  assert.ok(s.updateSectionTitle('sec-01','Beta edit').ok);
  const before=s.getState().historyCursor;
  const saved=disk('beta');
  for(const owner of [first,{...beta,projectId:'alpha'},{...beta,documentId:'other'}]){
    assert.equal((await s.saveNow(owner)).code,'STALE_COMMAND');
    assert.equal(s.undo(undefined,owner).code,'STALE_COMMAND');
    assert.equal(s.redo(owner).code,'STALE_COMMAND');
  }
  assert.equal(disk('beta'),saved);
  assert.deepEqual(s.getState().historyCursor,before);
  assert.ok(s.undo(undefined,beta).ok);
  const again=await open('alpha');
  assert.notEqual(again.session,first.session);
  assert.equal(s.undo(undefined,first).code,'STALE_COMMAND');
  assert.equal((await s.saveNow(first)).code,'STALE_COMMAND');
  assert.ok((await s.saveNow(again)).ok);
  assert.ok(disk('alpha').includes('Alpha edit'));
  const second=await open('beta');
  assert.equal(s.redo(beta).code,'STALE_COMMAND');
  assert.equal(s.redo(second).state.sections[0]!.titleText,'Beta edit');
  const home=s.returnToHome().state.commandScope;
  assert.equal(s.saveProject('beta',second).code,'STALE_COMMAND');
  assert.equal(disk('beta'),saved);
  assert.ok(s.saveProject('beta',home).ok);
  assert.ok(disk('beta').includes('Beta edit'));
});

test('Project resume is scoped to the target project and never substitutes an unrelated document',async t=>{
  const {s,shared}=await session(t);
  await s.switchProject('alpha');
  assert.ok(s.updateSectionTitle('sec-01','Alpha draft').ok);
  const second=s.createDocument('Alpha only').state.activeDocumentId!;
  s.returnToHome();
  const missing=await s.switchProject('beta',false,second);
  assert.ok(missing.ok);
  assert.equal(missing.state.layout.activeView,'home');
  assert.equal(missing.state.activeDocumentId,null);
  const resumed=await s.switchProject('alpha',false,second);
  assert.equal(resumed.state.activeDocumentId,second);
  assert.deepEqual(resumed.state.dirtyDocuments,[shared,second]);
  const stale=await s.switchProject('beta',false,second);
  assert.equal(stale.code,'STALE_TAB');
  assert.equal(stale.state.activeProjectId,'alpha');
  assert.equal(stale.state.activeDocumentId,second);
  assert.equal(stale.state.layout.activeView,'document');
  assert.deepEqual(stale.state.dirtyDocuments,[shared,second]);
  s.returnToHome();
  const beta=await s.switchProject('beta',false,shared);
  assert.equal(beta.state.activeDocumentId,shared);
  assert.notEqual(beta.state.sections[0]!.titleText,'Alpha draft');
  const late=s.commitDraft(shared,0,'sec-01','blk-para-01','body','late from Alpha',undefined,'alpha');
  assert.ok(!late.ok&&late.code==='STALE_DRAFT');
  assert.deepEqual(s.getState().dirtyDocuments,[]);
  s.returnToHome();
  assert.equal((await s.switchProject('alpha',false,shared)).state.sections[0]!.titleText,'Alpha draft');
  assert.equal((await s.switchProject('beta',true,shared)).state.activeDocumentId,null);
});

test('Home saves all local drafts together and leaves the other project untouched',async t=>{
  const {s,disk,shared}=await session(t);
  const other=disk('beta');
  assert.ok((await s.switchProject('beta')).ok);
  assert.ok(s.updateSectionTitle('sec-01','Beta draft').ok);
  assert.ok((await s.switchProject('alpha')).ok);
  assert.ok(s.updateSectionTitle('sec-01','Alpha draft').ok);
  const second=s.createDocument('Another draft').state.activeDocumentId!;
  assert.equal(s.saveProject('alpha').code,'STALE_SAVE');
  assert.deepEqual(s.returnToHome().state.dirtyDocuments,[shared,second]);
  assert.equal(s.saveProject('beta').code,'STALE_SAVE');
  await s.idleSave();
  assert.ok(!disk('alpha').includes('Alpha draft'));
  const saved=s.saveProject('alpha');
  assert.ok(saved.ok,saved.message);
  assert.equal(saved.state.layout.activeView,'home');
  assert.equal(saved.state.statusBar.saveStatus,'saved');
  assert.deepEqual(saved.state.dirtyDocuments,[]);
  assert.ok(disk('alpha').includes('Alpha draft'));
  assert.ok(disk('alpha').includes('Another draft'));
  assert.equal(disk('beta'),other);
  assert.deepEqual(s.pendingDocuments().map(d=>[d.project,d.id]),[['beta',shared]]);
  assert.ok(s.openDocument(shared).ok);
  assert.deepEqual(s.undo().state.dirtyDocuments,[shared]);
  assert.deepEqual(s.redo().state.dirtyDocuments,[]);
  assert.equal((await s.shutdown()).ok,false);
  assert.equal((await s.switchProject('beta')).state.sections[0]!.titleText,'Beta draft');
});

test('a failed Home save retains the unsaved documents and respects the disk revision',async t=>{
  const {s,file,disk,shared}=await session(t);
  assert.ok((await s.switchProject('alpha')).ok);
  assert.ok(s.updateSectionTitle('sec-01','Pending').ok);
  const second=s.createDocument('Another').state.activeDocumentId!;
  s.returnToHome();
  const external=JSON.parse(disk('alpha'));
  external.revision++;
  writeFileSync(file('alpha'),JSON.stringify(external));
  const result=s.saveProject('alpha');
  assert.equal(result.ok,false);
  assert.deepEqual(result.state.dirtyDocuments,[shared,second]);
  assert.equal(result.state.statusBar.saveStatus,'dirty');
  assert.equal(disk('alpha'),JSON.stringify(external));
});
