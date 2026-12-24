import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import {DesktopSessionController} from '../../src/shell/desktop-session';

for(const use of [true,false])test('manual saving isolates tabs and '+(use?'recovers':'discards')+' a crash draft',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-recover-'));
  let s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.manualSaving(async()=>false);
  const project=(await s.createProject('Test')).state.activeProjectId!;
  const disk=()=>fs.readFileSync(path.join(root,'projects',project+'.json'),'utf8');
  const first=s.createDocument('First').state.activeDocumentId!;
  const section=s.insertSection({level:1,parentSectionId:null,titleText:'Original'}).state.sections[0]!.id;
  assert.ok((await s.saveNow()).ok);
  const baseline=disk();
  s.insertParagraph(section,'Not yet saved');
  await s.idleSave();
  assert.equal(disk(),baseline);
  const second=s.createDocument('Second').state.activeDocumentId!;
  assert.ok((await s.saveNow()).ok);
  assert.ok(disk().includes('Second'));assert.ok(!disk().includes('Not yet saved'));
  assert.deepEqual(s.pendingDocuments().map(d=>d.id),[first]);
  assert.ok(s.openDocument(first).ok);
  assert.equal(s.getState().statusBar.saveStatus,'dirty');
  assert.ok(s.openDocument(second).ok);
  assert.equal(s.getState().statusBar.saveStatus,'saved');
  await s.idleSave();
  assert.equal((await s.shutdown(false)).ok,false);
  await s.shutdown(true);
  s=await DesktopSessionController.open(root);
  let prompted=false;
  await s.manualSaving(async info=>{prompted=true;assert.equal(info.conflict,false);assert.deepEqual(info.documents,['First']);return use});
  assert.ok(prompted);
  assert.equal(s.openDocument(first).state.sections[0]!.blocks.length,use?1:0);
  assert.ok(!disk().includes('Not yet saved'));
  assert.ok((await s.saveNow()).ok);
  assert.equal(disk().includes('Not yet saved'),use);
  assert.deepEqual(fs.readdirSync(path.join(root,'recovery')),[]);
  const previous=disk();
  s.insertParagraph(section,'discard');
  await s.idleSave();
  assert.ok(s.resolveChanges(false,first).ok);
  assert.equal(previous,disk());
  assert.equal(s.pendingDocuments().length,0);
  assert.equal(s.getState().sections[0]!.blocks.length,use?1:0);
});

test('manual saving keeps a new document recoverable and blocks revision conflicts',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-conflict-'));
  let s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.manualSaving(async()=>false);
  const id=(await s.createProject('Test')).state.activeProjectId!;
  const file=path.join(root,'projects',id+'.json');
  const original=fs.readFileSync(file,'utf8');
  const key=s.createDocument('Never saved').state.activeDocumentId!;
  await s.idleSave();
  assert.equal(fs.readFileSync(file,'utf8'),original);
  await s.shutdown(true);
  s=await DesktopSessionController.open(root);
  await s.manualSaving(async()=>true);
  assert.ok(s.openDocument(key).ok);
  const newer=JSON.parse(original);newer.revision++;
  fs.writeFileSync(file,JSON.stringify(newer));
  assert.equal((await s.saveNow()).ok,false);
  assert.equal(s.pendingDocuments().length,1);
  await s.shutdown(true);
  s=await DesktopSessionController.open(root);
  let conflict='';
  await s.manualSaving(async info=>{assert.ok(info.conflict);conflict=info.file;return true});
  assert.ok(fs.existsSync(conflict));
  assert.equal(s.pendingDocuments().length,0);
  assert.equal(fs.readFileSync(file,'utf8'),JSON.stringify(newer));
});

test('manual saving isolates damaged recovery without blocking the saved project',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-damaged-'));
  let s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.manualSaving(async()=>false);
  await s.createProject('Existing');
  const id=s.createDocument('Original').state.activeDocumentId!;
  assert.ok((await s.saveNow()).ok);
  s.insertSection({level:1,parentSectionId:null,titleText:'Draft'});
  await s.shutdown(true);
  const dir=path.join(root,'recovery');
  fs.writeFileSync(path.join(dir,fs.readdirSync(dir)[0]!),'{');
  s=await DesktopSessionController.open(root);
  let damaged='';
  await s.manualSaving(async info=>{assert.ok(info.damaged);damaged=info.file;return false});
  assert.equal(fs.readFileSync(damaged,'utf8'),'{');
  assert.equal(s.openDocument(id).state.sections.length,0);
});


async function checkpointSession(t:import('node:test').TestContext){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-checkpoint-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.manualSaving(async()=>false);
  const project=(await s.createProject('Test')).state.activeProjectId!;
  const doc=s.createDocument('First').state.activeDocumentId!;
  const section=s.insertSection({level:1,parentSectionId:null,titleText:'A'}).state.sections[0]!.id;
  const block=s.insertParagraph(section,'Original').state.sections[0]!.blocks[0]!.id;
  assert.ok((await s.saveNow()).ok);
  const file=path.join(root,'projects',project+'.json');
  const dir=path.join(root,'recovery');
  const status=()=>s.getState().statusBar.saveStatus;
  return {s,doc,section,block,file,dir,status};
}

test('checkpoint survives undo, redo, a new branch and a failed save',async t=>{
  const {s,section,block,dir,file,status}=await checkpointSession(t);
  const saved=fs.readFileSync(file,'utf8');
  s.updateBlockInlineText(block,'body','Branch');
  await s.idleSave();
  assert.equal(status(),'dirty');
  assert.ok(s.undo().ok);assert.equal(status(),'saved');
  assert.deepEqual(fs.readdirSync(dir),[]);
  assert.ok(s.redo().ok);assert.equal(status(),'dirty');
  assert.ok(s.undo().ok);
  assert.ok(s.updateSectionTitle(section,'Different').ok);
  assert.equal(status(),'dirty');assert.equal(s.getState().canRedo,false);
  assert.equal(fs.readFileSync(file,'utf8'),saved);
  assert.ok((await s.saveNow()).ok);
  assert.ok(s.undo().ok);assert.equal(status(),'dirty');
  assert.ok(s.redo().ok);assert.equal(status(),'saved');
  s.updateSectionTitle(section,'Conflict');
  const newer=JSON.parse(fs.readFileSync(file,'utf8'));newer.revision++;
  fs.writeFileSync(file,JSON.stringify(newer));
  assert.equal((await s.saveNow()).ok,false);
  assert.equal(s.pendingDocuments().length,1);
  assert.ok(s.undo().ok);assert.equal(status(),'saved');
  assert.ok((await s.shutdown(false)).ok);
});

test('checkpoint matches native text undo and keeps other tabs recoverable',async t=>{
  const {s,section,block,doc,status,dir}=await checkpointSession(t);
  const other=s.createDocument('Other').state.activeDocumentId!;
  s.openDocument(doc);
  const type=(text:string)=>s.commitDraft(doc,s.getActiveDocumentAndProject()!.document.revision,section,block,'body',text);
  type('Edit');await s.idleSave();
  const clean=type('Original');
  assert.ok('statusBar' in clean && clean.statusBar.saveStatus==='saved');
  assert.equal(status(),'saved');
  assert.deepEqual(s.pendingDocuments().map(d=>d.id),[other]);
  const records=fs.readdirSync(dir);
  assert.equal(records.length,1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,records[0]!), 'utf8')).ids,[other]);
  const revision=s.getActiveDocumentAndProject()!.document.revision;
  assert.ok(s.resolveChanges(true,other).ok);
  assert.equal(s.getActiveDocumentAndProject()!.document.revision,revision);
  assert.deepEqual(fs.readdirSync(dir),[]);
  assert.equal(s.pendingDocuments().length,0);
});

test('checkpoint compares table borders, heading structure and multiple edits',async t=>{
  const {s,section,status}=await checkpointSession(t);
  const table=s.pasteExcelTable(section,'A\tB\n1\t2').state.sections[0]!.blocks.at(-1)!;
  assert.ok((await s.saveNow()).ok);
  const result=await s.edit({action:'cells',section,block:table.id,keys:['0:0'],change:{op:'borders',mode:'none'}});
  assert.ok(result.ok,result.message);assert.equal(status(),'dirty');
  assert.ok(s.insertSection({level:2,parentSectionId:section,titleText:'Nested'}).ok);
  assert.ok(s.undo().ok);assert.equal(status(),'dirty');
  assert.ok(s.undo().ok);assert.equal(status(),'saved');
  assert.ok(s.redo().ok);assert.equal(status(),'dirty');
  assert.ok((await s.saveNow()).ok);
  assert.ok(s.redo().ok);assert.equal(status(),'dirty');
  assert.ok(s.undo().ok);assert.equal(status(),'saved');
});

