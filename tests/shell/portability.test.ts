import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {DesktopSessionController} from '../../src/shell/desktop-session';
import {auditProject} from '../../src/recovery/project-audit';
import {runProjectJob,verifyArchive} from '../../src/recovery/project-archive';

async function fixture(t:TestContext){
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'adc-archive-'));
  const s=await DesktopSessionController.open(path.join(parent,'library'));
  t.after(async()=>{await s.shutdown(true);fs.rmSync(parent,{recursive:true,force:true})});
  const id=(await s.createProject('Design')).state.activeProjectId!;
  const root=s.projectFolder(id)!;
  const doc=s.createDocument('运放 Source').state.activeDocumentId!;
  const section=s.insertSection({level:1,parentSectionId:null,titleText:'Gain'}).state.sections[0]!.id;
  const text=s.insertParagraph(section,'Start $A_0$').state.sections[0]!.blocks[0]!;
  assert.ok((await s.edit({action:'collectTags',ids:[text.id],cut:false})).ok);
  const dest=s.createDocument('Result').state.activeDocumentId!;
  const at=s.insertSection({level:1,parentSectionId:null,titleText:'Report'}).state.sections[0]!.id;
  const pasted=await s.edit({action:'pasteTags',at});
  assert.ok(pasted.ok,pasted.message);
  return {parent,s,id,root,doc,section,text,dest,at};
}
test('cross-document paste is independent after edits, undo and reopen',async t=>{
  const {s,doc,text,dest}=await fixture(t);
  const copy=s.getState().sections[0]!.blocks[0]!;
  assert.notEqual(copy.id,text.id);
  assert.equal(copy.kind,'paragraph');
  assert.ok(s.undo().ok);assert.equal(s.getState().sections[0]!.blocks.length,0);assert.ok(s.redo().ok);
  s.openDocument(doc);
  assert.ok(s.updateBlockInlineText(text.id,'body','Revised').ok);
  assert.ok((await s.saveNow()).ok);
  await s.reopenLibrary();
  assert.equal(s.openDocument(dest).state.sections[0]!.blocks[0]!.text,'Start $A_0$');
  assert.ok((await s.edit({action:'deleteTags',documentId:dest,ids:[copy.id]})).ok);
  assert.equal(s.openDocument(doc).state.sections[0]!.blocks[0]!.id,text.id);
});
test('complete archive, relative media, portable HTML, manifest, verified independent recovery',async t=>{
  const {s,root,id,parent,at}=await fixture(t);
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z5uoAAAAASUVORK5CYII=','base64');
  assert.ok(s.insertImage(at,'image.png',undefined,bytes).ok);
  s.insertMathBlock(at,'x=1');
  s.pasteExcelTable(at,'Spec\tValue\nGain\t80');
  assert.ok((await s.saveNow()).ok);
  const job={id,root,parent};
  const full=runProjectJob({...job,action:'archive'});
  assert.deepEqual(full.audit.errors,[]);
  const folder=full.folder!;
  const blocked=await s.projectAt(path.join(folder,'Native'));
  assert.equal(blocked.ok,false);
  assert.match(blocked.message!,/parent folder/);
  assert.equal(s.getState().activeProjectId,id);
  const {audit}=verifyArchive(folder);
  assert.equal(audit.versions,1);assert.equal(audit.references,0);
  const md=fs.readFileSync(path.join(folder,'Markdown','002-Result.md'),'utf8');
  assert.match(md,/\.\.\/Native\/files\//);assert.ok(!md.includes(root));
  const html=fs.readFileSync(path.join(folder,'HTML','002-Result.html'),'utf8');
  assert.match(html,/data:image\/png;base64/);assert.match(html,/katex/);assert.doesNotMatch(html,/<script\b/i);
  // Legacy backups contain only Native and a manifest. They must remain restorable.
  const backup=path.join(parent,'legacy');
  fs.mkdirSync(backup);
  fs.cpSync(path.join(folder,'Native'),path.join(backup,'Native'),{recursive:true});
  const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
  manifest.files=manifest.files.filter((entry:{path:string})=>entry.path.startsWith('Native/'));
  fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(manifest));
  assert.equal(fs.existsSync(path.join(root,'snapshots','automatic')),false);
  const copy=runProjectJob({id:'',root:backup,parent,action:'recover'}).folder!;
  const reopened=await s.projectAt(copy);
  assert.ok(reopened.ok,reopened.message);
  assert.notEqual(reopened.state.activeProjectId,id);
  const result=reopened.state.documents.find(d=>d.name==='Result')!;
  const blocks=s.openDocument(result.id).state.sections[0]!.blocks;
  assert.equal(blocks[0]!.kind,'paragraph');assert.ok(s.imagePath(result.id,blocks[1]!.id));
  fs.appendFileSync(path.join(folder,'index.html'),'changed');
  assert.throws(()=>runProjectJob({id:'',root:folder,parent,action:'recover'}),/Checksum mismatch/);
  const file=[...auditProject(root,id).files.keys()][0]!;
  fs.writeFileSync(path.join(root,file),'bad');
  assert.match(runProjectJob({...job,action:'audit'}).audit.errors.join(),/mismatch/);
  assert.equal(runProjectJob({...job,action:'archive'}).folder,undefined);
});
test('reject unsupported schemas, archive under source and missing resource entries',async t=>{
  const {s,id,root,parent}=await fixture(t);
  await s.saveNow();
  assert.throws(()=>runProjectJob({id,root,parent:root,action:'archive'}),/outside/);
  const folder=runProjectJob({id,root,parent,action:'archive'}).folder!;
  fs.unlinkSync(path.join(folder,'index.html'));
  assert.throws(()=>verifyArchive(folder),/Missing/);
  const file=path.join(root,'projects',id+'.json');
  const p=JSON.parse(fs.readFileSync(file,'utf8'));p.schemaVersion='1000.0.0';fs.writeFileSync(file,JSON.stringify(p));
  assert.throws(()=>auditProject(root,id),/schemaVersion/);
});

test('draft delta isolates copied text, stale views resync, wrong-document edits are refused',async t=>{
  const {s,doc,dest,section,text}=await fixture(t);
  const base=s.openDocument(doc).state;
  const delta=s.commitDraft(doc,base.statusBar.revision,section,text.id,'body','A $x$');
  assert.ok('block' in delta);
  assert.equal(delta.block.text,'A $x$');
  assert.equal(delta.revision,s.getState().statusBar.revision);
  assert.deepEqual(delta.block,s.getState().sections[0]!.blocks[0]);
  const stale=s.commitDraft(doc,base.statusBar.revision,section,text.id,'body','B');
  assert.ok('state' in stale&&stale.ok);
  assert.equal(s.openDocument(dest).state.sections[0]!.blocks[0]!.text,'Start $A_0$');
  assert.equal(s.commitDraft(doc,delta.revision,section,text.id,'body','overwritten').ok,false);
  const snapshot=s.getExportSnapshot(true)!.document;
  assert.equal(Object.values(snapshot.blocks)[0]!.kind,'paragraph');
  assert.equal(s.getState().sections[0]!.blocks[0]!.kind,'paragraph');
});
test('legacy project without a checksum stays readable and valid JSON damage is reported',async t=>{
  const {s,root,id}=await fixture(t);
  await s.saveNow();
  const file=path.join(root,'projects',id+'.json');
  const body=fs.readFileSync(file,'utf8');
  assert.deepEqual(auditProject(root,id).audit.errors,[]);
  fs.writeFileSync(file,body.replace('Start','Fault'));
  assert.match(auditProject(root,id).audit.errors.join(),/checksum mismatch/);
  fs.writeFileSync(file,body);
  fs.unlinkSync(file+'.sha256');
  assert.match(auditProject(root,id).audit.warnings.join(),/No stored/);
  assert.ok((await s.reopenLibrary()).ok);
});

test('empty-document paste undo removes only its new heading; offline paths stay metadata',async t=>{
  const {s,id,root,parent}=await fixture(t);
  s.createDocument('Empty');
  const pasted=await s.edit({action:'pasteTags'});
  assert.ok(pasted.ok,pasted.message);
  assert.equal(pasted.state.sections[0]!.blocks[0]!.kind,'paragraph');
  assert.equal(s.undo().state.sections.length,0);
  const section=s.redo().state.sections[0]!.id;
  for(const Path of ['', '/offline/no-access/test.ocn']){
    const record=s.ic({action:'record',section,input:{type:'script',fields:{Path,Language:'ocean'}}});
    assert.ok(record.ok,record.message);
  }
  const script=path.join(parent,'sample.py');
  fs.writeFileSync(script,'# archived, never executed');
  assert.ok(s.ic({action:'record',section,browse:true,input:{type:'script',fields:{Language:'python'}}},script).ok);
  await s.saveNow();
  const archive=runProjectJob({id,root,parent,action:'archive'});
  assert.deepEqual(archive.audit.errors,[]);
  assert.equal(archive.audit.external,1);
  assert.equal(archive.audit.versions,1);
  assert.match(fs.readFileSync(path.join(archive.folder!,'README.md'),'utf8'),/sample.py/);
});
