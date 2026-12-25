import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DesktopSessionController, type DesktopCommandResult} from '../../src/shell/desktop-session';
import type {DesktopViewStateLike as State} from '../../src/shell/renderer/desktop/contracts';
import {materialize, revision} from '../../src/shell/renderer/desktop/view-materialize';

async function fixture(t:TestContext) {
  const root=mkdtempSync(join(tmpdir(),'adc-view-change-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{
    await s.shutdown(true);
    rmSync(root,{recursive:true,force:true});
  });
  await s.manualSaving(async()=>false);
  await s.createProject('Projection');
  s.createDocument('Changes');
  const section=s.insertSection({parentSectionId:null,level:1,titleText:'Heading'}).state.sections[0]!.id;
  const text=s.insertParagraph(section,'Base').state.sections[0]!.blocks[0]!.id;
  const table=s.pasteExcelTable(section,'A\tB\tTotal\n1\t2\t=A2+B2\n3\t4\t$A$').state.sections[0]!.blocks[1]!.id;
  let current=structuredClone(s.getState()) as unknown as State;
  async function step(run:()=>DesktopCommandResult|Promise<DesktopCommandResult>,cell?:string) {
    const prior=current,original=structuredClone(prior);
    const pack=s.captureChange(revision(prior)!,cell);
    const full=await run();
    assert.ok(full.ok);
    const wire=structuredClone(pack(full));
    assert.ok('patch' in wire);
    assert.equal(materialize(prior,{...wire,base:{...wire.base,revision:wire.base.revision+1}}),undefined);
    assert.equal(materialize(prior,{...wire,base:{...wire.base,document:'stale'}}),undefined);
    const restored=materialize(prior,wire);
    assert.ok(restored);
    current=restored.state;
    assert.deepEqual(current,structuredClone(full.state));
    assert.deepEqual(prior,original);
    return {before:prior.sections[0]!.blocks,after:current.sections[0]!.blocks,patch:wire.patch};
  }
  return {s,section,text,table,step,current:()=>current};
}

test('text history retains unrelated grids and structural edits retain block order', async t=>{
  const {step,s,text,section}=await fixture(t);
  const format=()=>s.edit({action:'format',block:text,source:'Base',start:0,end:4,format:'bold'});
  for(const run of [format,()=>s.undo(),()=>s.redo()]){
    const {before,after,patch}=await step(run);
    assert.ok('block' in patch);
    assert.equal(before[1],after[1]);
    assert.notEqual(before[0],after[0]);
  }
  const {before,after,patch}=await step(()=>s.insertParagraph(section,'New',0));
  assert.ok('sections' in patch);
  assert.equal(after[2],before[1]);
  await step(()=>s.undo());
});

test('individual grid changes preserve untouched rows and match full math and formula output',async t=>{
  const {step,s,table,section}=await fixture(t);
  const change=(r:number,c:number,text:string)=>step(()=>s.updateTableCellText(table,r,c,text),r+':'+c);
  const {before,after,patch}=await change(0,0,'9');
  assert.ok('table' in patch&&patch.table);
  assert.equal(patch.table.rows.length,1);
  assert.equal(before[1]!.rows![1],after[1]!.rows![1]);
  assert.equal(before[0],after[0]);
  await change(1,2,'plain');
  await change(-1,1,'$B$');
  await change(0,2,'12');
  await step(()=>s.edit({action:'cells',block:table,section,keys:['0:0'],change:{op:'style',style:{bold:true}}}));
  await step(()=>s.undo());
  await step(()=>s.redo());
});

test('a stale command base or a skipped revision returns a complete snapshot',async t=>{
  const {s,section,current}=await fixture(t);
  const base=revision(current())!;
  const delayed=s.captureChange(base);
  const stale=s.captureChange({...base,revision:base.revision-1});
  const first=s.insertParagraph(section,'One');
  assert.equal(stale(first),first);
  const second=s.insertParagraph(section,'Two');
  assert.equal(delayed(second),second);
  assert.equal(delayed(first),first);
});
