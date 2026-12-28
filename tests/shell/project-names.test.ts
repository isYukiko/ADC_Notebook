import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {DesktopSessionController, type DesktopCommandResult} from '../../src/shell/desktop-session';
import {LocalLibraryStorage} from '../../src/storage';
import {WorkspaceController} from '../../src/workspace';

async function fixture(t:TestContext){
  const parent=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'adc-project-names-')));
  const s=await DesktopSessionController.open(path.join(parent,'profile'));
  t.after(async()=>{await s.shutdown(true);fs.rmSync(parent,{recursive:true,force:true})});
  return {s,parent};
}

// An independently created project, including names saved by older versions.
function seed(folder:string,name:string){
  const created=new WorkspaceController().createProject(name);
  assert.ok(created.ok);
  const store=new LocalLibraryStorage(folder);
  try{
    assert.ok(store.commitSync({...created.project,name},0).ok);
    return {id:created.project.id,file:store.projectPath(created.project.id)};
  }finally{store.releaseLock()}
}

function duplicate(result:DesktopCommandResult){
  assert.equal(result.ok,false);
  assert.equal(result.code,'DUPLICATE_PROJECT_NAME');
  assert.equal(result.message,'A project with this name already exists.');
}

test('create, rename and restore use the same trimmed case-insensitive project names',async t=>{
  const {s,parent}=await fixture(t);
  const first=(await s.createProject('  ADC  ')).state.activeProjectId!;
  duplicate(await s.createProject(' adc '));
  duplicate(await s.projectAt(parent,' aDc '));
  assert.ok(!fs.existsSync(path.join(parent,'aDc')));
  const second=(await s.projectAt(parent,'PLL')).state.activeProjectId!;
  duplicate(await s.edit({action:'rename',id:second,name:' ADC '}));
  assert.ok((await s.edit({action:'rename',id:first,name:' Adc '})).ok);
  assert.ok((await s.edit({action:'archive',id:second})).ok);
  duplicate(await s.edit({action:'restore',id:second,name:' adc '}));
  assert.deepEqual(s.binItems(),[{id:second,name:'PLL'}]);
  assert.ok((await s.edit({action:'restore',id:second,name:' PLL 2 '})).ok);
  assert.deepEqual((await s.reopenLibrary()).state.projects.map(p=>p.name),['Adc','PLL 2']);
});

test('opening a namesake keeps its identity and file, reserves the alias and survives reload',async t=>{
  const {s,parent}=await fixture(t);
  const first=(await s.createProject('ADC')).state.activeProjectId!;
  await s.createProject('ADC (2)');
  const folder=path.join(parent,'independent');
  const {id,file}=seed(folder,'  adc  ');
  const before=fs.readFileSync(file);
  const opened=await s.projectAt(folder);
  assert.ok(opened.ok,opened.message);
  assert.equal(opened.state.activeProjectId,id);
  assert.equal(opened.state.statusBar.projectName,'adc (3)');
  assert.equal(opened.state.projects.find(p=>p.id===id)?.name,'adc (3)');
  duplicate(await s.createProject(' Adc (3) '));
  duplicate(await s.edit({action:'rename',id:first,name:'ADC (3)'}));
  duplicate(await s.edit({action:'rename',id,name:'ADC'}));
  const again=await s.projectAt(folder);
  assert.equal(again.state.activeProjectId,id);
  assert.equal(again.state.projects.length,3);
  assert.equal((await s.reopenLibrary()).state.statusBar.projectName,'adc (3)');
  assert.deepEqual(fs.readFileSync(file),before);
  await s.manualSaving(async()=>false);
  assert.ok(s.createDocument('Test').ok);
  assert.ok((await s.saveNow()).ok);
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).name,'  adc  ');
  assert.ok((await s.edit({action:'rename',id,name:'Independent'})).ok);
  assert.equal((await s.reopenLibrary()).state.statusBar.projectName,'Independent');
  assert.ok((await s.createProject('ADC (3)')).ok);
});

test('reconnecting an unavailable project disambiguates it without modifying its stored name',async t=>{
  const {s,parent}=await fixture(t);
  await s.createProject('ADC');
  const old=path.join(parent,'offline'),moved=path.join(parent,'moved');
  const {id,file}=seed(moved,'Adc');
  const before=fs.readFileSync(file);
  fs.writeFileSync(path.join(s.libraryRoot,'project-folders.json'),JSON.stringify([{id,folder:old}]));
  assert.deepEqual((await s.reopenLibrary()).state.unavailableFolders,[old]);
  const opened=await s.projectAt(moved,undefined,old);
  assert.ok(opened.ok,opened.message);
  assert.equal(opened.state.activeProjectId,id);
  assert.equal(opened.state.statusBar.projectName,'Adc (2)');
  assert.deepEqual((await s.reopenLibrary()).state.unavailableFolders,[]);
  assert.deepEqual(fs.readFileSync(file),before);
});

test('copied project folders skip occupied copy names and leave the source untouched',async t=>{
  const {s,parent}=await fixture(t);
  const original=path.join(parent,'Chip'),copy=path.join(parent,'other');
  const {id,file}=seed(original,' Chip ');
  const before=fs.readFileSync(file);
  fs.cpSync(original,copy,{recursive:true});
  assert.ok((await s.projectAt(original)).ok);
  await s.createProject('CHIP - copy');
  const result=await s.projectAt(copy);
  assert.ok(result.ok,result.message);
  assert.notEqual(result.state.activeProjectId,id);
  assert.equal(result.state.statusBar.projectName,'Chip - Copy 2');
  assert.equal((await s.projectAt(copy)).state.activeProjectId,result.state.activeProjectId);
  assert.deepEqual(fs.readFileSync(file),before);
});
