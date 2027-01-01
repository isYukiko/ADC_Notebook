import {renderDocumentForPrint} from '../../src/print/pdf-export';
import {writeWord} from '../../src/print/word';
import {wordParts} from '../../src/shell/word-package';
import {writeMarkdown} from '../../src/print/markdown';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DesktopSessionController } from '../../src/shell/desktop-session';
import { validateProject,type TemplateId } from '../../src/contracts';
import {extractSectionSubtreeTemplate} from '../../src/templates';

test('Annotation exports preserve names and values without leaking hints',async t=>{
  const {s,dir,section}=await setup(t);
  for(const text of ['1.8 V','Long value '.repeat(45),'separator','TT','27 C'])s.insertParagraph(section,text);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const blocks={...document.blocks};
  const field={name:'Supply & Bias',width:50 as const,color:'#2769de',defaultValue:'HINT_ONLY'};
  const widths=[33,66,0,50,50] as const;
  document.sections[section]!.blockIds.forEach((id,i)=>{
    const b=blocks[id]!,width=widths[i];
    if(width)blocks[id]={...b,tags:{...b.tags,field:{...field,width,name:i?'Field '+i:field.name}}};
  });
  const doc={...document,blocks};
  const md=path.join(dir,'annotation.md'),word=path.join(dir,'annotation.docx');
  writeMarkdown(doc,project,md,()=>null);
  writeWord(doc,project,word,()=>null);
  const xml=(await wordParts(word)).get('word/document.xml')!.toString();
  const html=renderDocumentForPrint(doc,project).html;
  assert.deepEqual([...xml.matchAll(/<w:gridSpan w:val="(\d+)"/g)].map(m=>m[1]),['4','8','6','6']);
  assert.equal(xml.match(/<w:tbl>/g)?.length,2);
  assert.equal(html.match(/class="annotation-row"/g)?.length,2);
  assert.match(html,/<strong>Supply &amp; Bias<\/strong>/);
  for(const raw of [fs.readFileSync(md,'utf8'),xml,html]){
    assert.match(raw.replace(/<[^>]+>/g,'').replaceAll('&amp;','&'),/Supply & Bias(: )?1\.8 V/);
    assert.ok(!raw.includes('HINT_ONLY'));
  }
});

async function setup(t:TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'adc-edit-'));
  const s = await DesktopSessionController.open(dir);
  t.after(async()=>{
    await s.shutdown(true);
    fs.rmSync(dir,{recursive:true,force:true});
  });
  const id = (await s.createProject('ADC')).state.activeProjectId!;
  const doc = s.createDocument('presim').state.activeDocumentId!;
  const section = s.insertSection({parentSectionId:null,level:1,titleText:'Setup'}).state.sections[0]!.id;
  return {dir,s,id,doc,section};
}

test('project bin retains managed images on OS failure and restores a writable project',async t=>{
  const {dir,s,id,doc,section}=await setup(t);
  const original=path.join(dir,'original.png');
  fs.writeFileSync(original,'test image');
  assert.ok(s.insertImage(section,original).ok);
  s.insertParagraph(section,'before');
  assert.ok((await s.edit({action:'rename',id,name:'ADC 2'})).ok);
  assert.ok((await s.edit({action:'archive',id})).ok);
  await s.reopenLibrary();
  assert.equal(s.getState().projects.length,0);
  assert.deepEqual(s.binItems(),[{id,name:'ADC 2'}]);
  assert.equal((await s.edit({action:'empty'},async()=>{throw Error('Unavailable')})).ok,false);
  assert.ok(fs.existsSync(original));
  await s.createProject('ADC 2');
  assert.equal((await s.edit({action:'restore',id})).ok,false);
  assert.ok((await s.edit({action:'restore',id,name:'Reopened'})).ok);
  assert.ok(s.openDocument(doc).ok);
  assert.equal(fs.readFileSync(s.imagePath(doc)!,'utf8'),'test image');
  assert.ok(s.insertParagraph(section,'after').ok);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.getState().sections[0]?.blocks.at(-1)?.text,'after');
  assert.ok((await s.edit({action:'archive',id})).ok);
  let count=0;
  assert.ok((await s.edit({action:'empty'},async folder=>{
    count++;
    assert.equal(path.dirname(folder),path.join(dir,'trash'));
    fs.renameSync(folder,path.join(dir,'system-bin'));
  })).ok);
  assert.equal(count,1);
  assert.deepEqual(s.binItems(),[]);
  assert.ok(fs.existsSync(original));
  assert.equal(s.getState().projects.length,1);
});

test('code, H4, metadata, movement and undo survive saving',async t=>{
  const {s,doc,section}=await setup(t);
  const tags={important:true,labels:['FFT'],stage:'reviewed' as const};
  assert.ok((await s.edit({action:'document',name:'FFT design',id:doc,tags})).ok);
  let parent=section;
  for (const level of [2,3,4] as const){
    const result=s.insertSection({parentSectionId:parent,level,titleText:'Test'});
    assert.ok(result.ok);
    parent=result.state.sections.at(-1)!.id;
  }
  assert.equal(s.getState().sections.at(-1)!.number,'1.1.1.1');
  const code='module adc;\n$display("test");\nendmodule';
  const result=await s.edit({action:'code',section,code,language:'systemverilog'});
  const block=result.state.sections[0]!.blocks[0]!.id;
  const move={action:'move' as const,block,section:parent,index:0};
  assert.ok((await s.edit(move)).ok);
  assert.equal(s.getState().sections.at(-1)!.blocks[0]!.text,code);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.id,block);
  assert.ok((await s.edit({action:'properties',section,tags})).ok);
  assert.ok((await s.edit({action:'properties',section,block,tags:{...tags,locked:true}})).ok);
  assert.ok((await s.edit(move)).ok);
  assert.ok(s.undo().ok);
  assert.ok((await s.reopenLibrary()).ok);
  const state=s.getState();
  assert.deepEqual(state.documents[0]!.tags,tags);
  assert.deepEqual(state.sections[0]!.tags,tags);
  assert.ok(state.sections[0]!.blocks[0]!.tags.locked);
  assert.equal(state.sections[0]!.blocks[0]!.language,'systemverilog');
  assert.equal(state.sections[0]!.blocks[0]!.text,code);
  assert.ok(validateProject(s.getActiveDocumentAndProject()!.project).valid);
  assert.ok(s.search('$display').length);
  s.toggleSidebar('left');s.toggleSidebar('right');
  assert.equal(s.setZoom(125),125,'zoom IPC returns only the applied percentage');
  const layout=(await s.edit({action:'reset'})).state.layout;
  assert.ok(layout.leftOutlineOpen&&layout.rightToolboxOpen);
  assert.equal(layout.zoomPercent,100);
  assert.equal(layout.activeView,'document');
});

test('redo replays a deletion, persists it and clears on a new edit',async t=>{
  const {s,section}=await setup(t);
  assert.equal(s.getState().canRedo,false);
  assert.equal(s.redo().code,'NOTHING_TO_REDO');
  s.insertParagraph(section,'Gain');
  s.deleteSection(section);
  assert.equal(s.undo().state.canRedo,true);
  const again=s.redo();
  assert.equal(again.state.sections.length,0);
  assert.equal(again.state.canRedo,false);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.text,'Gain');
  s.insertParagraph(section,'Noise');
  assert.equal(s.redo().code,'NOTHING_TO_REDO');
  assert.equal(s.undo().state.canRedo,true);
  assert.ok(s.redo().ok);
  assert.ok((await s.reopenLibrary()).ok);
  assert.deepEqual(s.getState().sections[0]!.blocks.map(b=>b.text),['Gain','Noise']);
  assert.equal(s.getState().canRedo,false);
});

test('delete recovery restores the branch and cannot undo a later edit or another document',async t=>{
  const {s,section,doc}=await setup(t);
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Child'}).state.sections[1]!;
  s.insertParagraph(child.id,'Measured gain');
  const removed=s.deleteSection(section);
  const expected={documentId:doc,revision:removed.state.documents[0]!.revision};
  assert.equal(removed.state.sections.length,0);
  assert.equal(s.undo({...expected,documentId:'different'}).ok,false);
  assert.equal(s.undo(expected).state.sections[1]!.blocks[0]!.text,'Measured gain');
  const block=s.getState().sections[1]!.blocks[0]!;
  const deleted=s.deleteBlock(child.id,block.id);
  s.insertParagraph(child.id,'New measurement');
  assert.equal(s.undo({documentId:doc,revision:deleted.state.documents[0]!.revision}).code,'STALE_UNDO');
  assert.equal(s.getState().sections[1]!.blocks[0]!.text,'New measurement');
});

test('heading properties move the whole branch and undo metadata in the same step',async t=>{
  const {s,section}=await setup(t);
  s.insertSection({parentSectionId:section,level:2,titleText:'Input'});
  const next=s.insertSection({parentSectionId:null,level:1,titleText:'Output'}).state.sections[2]!;
  const child=s.insertSection({parentSectionId:next.id,level:2,titleText:'Detail'}).state.sections[3]!;
  s.insertParagraph(child.id,'Preserved');
  const tags={...next.tags,labels:['ADC']};
  const change={action:'properties' as const,section:next.id,tags};
  assert.equal((await s.edit({...change,section,level:2})).ok,false);
  assert.equal((await s.edit({...change,level:4})).ok,false);
  const moved=await s.edit({...change,level:3});
  assert.deepEqual(moved.state.sections.map(row=>row.number),['1','1.1','1.1.1','1.1.1.1']);
  assert.deepEqual(moved.state.sections[2]!.tags,tags);
  const restored=s.undo().state.sections;
  assert.deepEqual(restored.map(row=>row.number),['1','1.1','2','2.1']);
  assert.deepEqual(restored[2]!.tags,next.tags);
  assert.ok((await s.edit({...change,level:2})).ok);
  assert.ok((await s.reopenLibrary()).ok);
  const saved=s.getState().sections;
  assert.deepEqual(saved.map(row=>row.number),['1','1.1','1.2','1.2.1']);
  assert.deepEqual(saved[2]!.tags,tags);
  assert.equal(saved[3]!.blocks[0]!.text,'Preserved');
  const promoted=await s.edit({...change,level:1});
  assert.deepEqual(promoted.state.sections.map(row=>row.number),['1','1.1','2','2.1']);
});

test('heading changes reject overflow even with a valid parent',async t=>{
  const {s,section}=await setup(t);
  const other=s.insertSection({parentSectionId:null,level:1,titleText:'Other'}).state.sections[1]!;
  let parent=other.id;
  for(const level of [2,3,4] as const)
    parent=s.insertSection({parentSectionId:parent,level,titleText:'Depth'}).state.sections.at(-1)!.id;
  const before=s.getState().sections;
  assert.equal(before[0]!.id,section);
  assert.equal((await s.edit({action:'properties',section:other.id,level:2,tags:{...other.tags,labels:['Rejected']}})).ok,false);
  assert.deepEqual(s.getState().sections,before);
});

test('heading move updates the subtree numbering and undo restores its position',async t=>{
  const {s,section}=await setup(t);
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Child'}).state.sections[1]!.id;
  const next=s.insertSection({parentSectionId:null,level:1,titleText:'Next'}).state.sections[2]!.id;
  assert.equal(s.ic({action:'heading',source:section,target:child,position:'inside'}).ok,false);
  const moved=s.ic({action:'heading',source:next,target:section,position:'before'});
  assert.deepEqual(moved.state.sections.map(x=>x.number),['1','2','2.1']);
  assert.equal(moved.state.sections[2]!.id,child);
  assert.equal(s.undo().state.sections[0]!.id,section);
  assert.ok(s.ic({action:'heading',source:section,target:next,position:'inside'}).ok);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.getState().sections[2]!.number,'1.1.1');
});

test('heading drops reorder branches, keep redo on no-ops and persist new numbering',async t=>{
  const {s,section}=await setup(t);
  const add=(titleText:string,parentSectionId:typeof section|null,level:1|2|3|4)=>
    s.insertSection({parentSectionId,level,titleText}).state.sections.find(row=>row.titleText===titleText)!.id;
  const b=add('Beta',null,1),c=add('Gamma',null,1);
  const child=add('Detail',b,2),leaf=add('Leaf',child,3);
  s.insertParagraph(leaf,'Result');
  const move=(source:string,target:string,position:'before'|'after'|'inside')=>
    s.ic({action:'heading',source,target,position});
  const order=()=>s.getState().sections.map(row=>row.number+' '+row.titleText);
  const original=order();
  assert.ok(move(b,section,'before').ok);
  assert.deepEqual(order(),['1 Beta','1.1 Detail','1.1.1 Leaf','2 Setup','3 Gamma']);
  assert.ok(s.undo().ok);
  assert.deepEqual(order(),original);
  assert.ok(move(section,b,'before').ok);
  assert.ok(s.redo().ok);
  assert.ok(move(b,c,'after').ok);
  assert.deepEqual(order(),['1 Setup','2 Gamma','3 Beta','3.1 Detail','3.1.1 Leaf']);
  assert.ok(move(b,c,'inside').ok);
  assert.equal(move(b,child,'before').ok,false);
  assert.equal(move(section,leaf,'inside').ok,false);
  assert.deepEqual(order(),['1 Setup','2 Gamma','2.1 Beta','2.1.1 Detail','2.1.1.1 Leaf']);
  assert.ok(move(child,section,'before').ok);
  assert.ok((await s.reopenLibrary()).ok);
  assert.deepEqual(order(),['1 Detail','1.1 Leaf','2 Setup','3 Gamma','3.1 Beta']);
  assert.equal(s.getState().sections[1]!.blocks[0]!.text,'Result');
  assert.ok(validateProject(s.getActiveDocumentAndProject()!.project).valid);
});

test('individual IC records insert at a gap, preserve raw results and do not share block IDs',async t=>{
  const {s,section}=await setup(t);
  s.insertParagraph(section,'tail');
  const items=[
    {type:'pvt',fields:{Planned:'4',Results:'A\tdB\t60\t\t62\tTT\nA\tdB\t60\t\t56\tSS\nA\tdB\t60\t\tbad\tFF\nA\tdB\t60\t\t\tFS'}},
    {type:'sim',fields:{Module:'INT1',History:'Run-7',Result:'/test/data'}},
    {type:'spec',fields:{Parameter:'A'}},{type:'debug',fields:{Issue:'gain'}},
    {type:'file',fields:{Name:'netlist',Path:'/test/netlist'}},
    {type:'custom',fields:{Owner:'Example'}},
  ] as import('../../src/shell/ic-records').RecordInput[];
  for(const [index,input] of items.entries())assert.ok(s.ic({action:'record',section,index,input}).ok);
  const a=s.getState().sections[0]!.blocks;
  assert.equal(a.length,items.length+1);
  assert.equal(a.at(-1)?.text,'tail');
  assert.deepEqual(a[0]!.metrics?.map(x=>x.status),['PASS','FAIL','ERROR','unchecked']);
  const b=s.ic({action:'record',section,index:0,input:items[0]!}).state.sections[0]!.blocks;
  assert.notEqual(a[0]!.id,b[0]!.id);
  assert.deepEqual(s.undo().state.sections[0]!.blocks.map(x=>x.id),a.map(x=>x.id));
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.search('run-7').length,1);
  assert.equal(s.getState().sections[0]!.blocks[0]!.metrics?.[2]?.rawValue,'bad');
});

test('retired Tag Group commands cannot insert blocks or change undo history',async t=>{
  const {s,section}=await setup(t);
  const before=s.insertParagraph(section,'keep').state;
  // @ts-expect-error A stale renderer can send the removed command over IPC.
  const result=s.ic({action:'group',section,items:[{type:'sim',fields:{Module:'OTA'}}]});
  assert.equal(result.ok,false);
  assert.deepEqual(s.getState().sections,before.sections);
  assert.equal(s.undo().state.sections[0]!.blocks.length,0);
});

test('script imports preserve earlier versions and preview changes after reopening',async t=>{
  const {s,section,dir}=await setup(t);
  const source=path.join(dir,'sample.py');
  const command={action:'record' as const,section,browse:true,input:{type:'script',fields:{Language:'python'}}};
  fs.writeFileSync(source,'print(1)');
  const block=s.ic(command,source).state.sections[0]!.blocks[0]!.id;
  fs.writeFileSync(source,'print(2)');
  assert.ok(s.ic({...command,block},source).ok);
  fs.unlinkSync(source);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.previewScript(block,0,false),'print(1)');
  assert.match(s.previewScript(block,1,true),/\+ print\(2\)/);
});

test('clipboard PNG persists at its drop index without a source file',async t=>{
  const {s,doc,section}=await setup(t);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  s.insertParagraph(section,'first');
  s.insertConclusion(section,'last');
  assert.ok(s.insertImage(section,'clipboard.png',1,png).ok);
  assert.ok((await s.reopenLibrary()).ok);
  assert.deepEqual(s.getState().sections[0]!.blocks.map(b=>b.kind),['paragraph','image','conclusion']);
  assert.deepEqual(fs.readFileSync(s.imagePath(doc)!),png);
  assert.equal(Object.values(s.getActiveDocumentAndProject()!.project.files)[0]!.originalPath,'');
});

test('markdown splits body and moves trailing blocks with one undo',async t=>{
  const {s,section}=await setup(t);
  const source='Gain $A$\n## Filter\nTail';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  s.insertParagraph(section,'B');
  s.insertParagraph(section,'C');
  const cmd={action:'body' as const,section,block,source,start:source.indexOf('#'),end:source.lastIndexOf('\n')};
  assert.equal((await s.edit({...cmd,content:{kind:'heading',level:3,title:''}})).ok,false);
  const res=await s.edit({...cmd,content:{kind:'heading',level:2,title:'Filter'}});
  assert.ok(res.ok,res.message);
  assert.equal(res.state.sections[1]!.number,'1.1');
  assert.equal(res.state.sections[0]!.blocks[0]!.text,'Gain $A$');
  assert.deepEqual(res.state.sections[1]!.blocks.map(b=>b.text),['Tail','B','C']);
  const undo=s.undo().state.sections;
  assert.equal(undo.length,1);
  assert.deepEqual(undo[0]!.blocks.map(b=>b.text),[source,'B','C']);
});

test('structured paste replaces only the selected text and protects inline math',async t=>{
  const {s,section}=await setup(t);
  const source='a$A$xxxB';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  const cmd={action:'body' as const,section,block,source,start:4,end:7};
  assert.equal((await s.edit({...cmd,start:2,content:{kind:'math',tex:'x'}})).ok,false);
  for(const content of [{kind:'code',language:'python',code:'x=3'},{kind:'table',tsv:'a\tb\n1\t2'},{kind:'math',tex:'x^2'}] as const){
    const res=await s.edit({...cmd,content});
    assert.ok(res.ok,res.message);
    const blocks=res.state.sections[0]!.blocks;
    assert.deepEqual(blocks.map(b=>b.kind),['paragraph',content.kind,'paragraph']);
    assert.equal(blocks[0]!.text,'a$A$');
    assert.equal(blocks[2]!.text,'B');
    assert.equal(s.undo().state.sections[0]!.blocks[0]!.text,source);
  }
});

test('heading marks follow edits, outline numbering, undo, redo, export and reopen',async t=>{
  const {s,dir,section}=await setup(t);
  const source='Gain $x$ test';
  s.updateSectionTitle(section,source);
  const cmd={action:'format' as const,heading:section,source,start:0,end:4};
  for(const format of ['bold','italic','underline','strike','superscript','subscript','color','background'] as const)
    assert.ok((await s.edit({...cmd,format,color:'#123abc'})).ok);
  const preview=s.getState().sections[0]!.titleHtml;
  assert.match(preview,/color:#123abc;background:#123abc.*<u><sub><s><em><strong>Gain/);
  assert.doesNotMatch(preview,/<sup>/);
  assert.equal(s.getState().outline[0]!.titleHtml,preview);
  assert.equal((await s.edit({...cmd,format:'bold',end:6})).ok,false);
  assert.ok((await s.edit({...cmd,format:'bold'})).ok);
  assert.doesNotMatch(s.getState().sections[0]!.titleHtml,/<strong>/);
  assert.equal(s.undo().state.sections[0]!.titleHtml,preview);
  assert.doesNotMatch(s.redo().state.sections[0]!.titleHtml,/<strong>/);
  s.undo();
  s.updateSectionTitle(section,source+' changed');
  assert.equal((await s.edit({...cmd,format:'bold'})).ok,false);
  assert.ok((await s.reopenLibrary()).ok);
  const row=s.getState().sections[0]!;
  assert.equal(row.number,'1');
  assert.match(row.titleHtml,/<strong>Gain/);
  assert.match(row.titleHtml,/katex/);
  const {document,project}=s.getActiveDocumentAndProject()!;
  assert.match(renderDocumentForPrint(document,project).html,/<strong>Gain/);
  const md=path.join(dir,'heading.md');
  writeMarkdown(document,project,md,()=>null);
  assert.ok(fs.readFileSync(md,'utf8').includes('~~***Gain***~~'));
});

test('selection marks survive typing, inline math, structured paste and reopen',async t=>{
  const {s,section}=await setup(t);
  const source='Gain $x$ output';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  const cmd={action:'format' as const,block,start:0,end:4,source};
  for(const format of ['bold','underline','color','background'] as const)
    assert.ok((await s.edit({...cmd,format,color:'#1256ef'})).ok);
  assert.equal((await s.edit({...cmd,format:'color',color:'red;display:none'})).ok,false);
  assert.equal((await s.edit({...cmd,format:'bold',end:6})).ok,false);
  const text='Gain $xy$ output changed';
  assert.ok(s.updateBlockInlineText(block,'body',text).ok);
  assert.ok((await s.edit({action:'body',section,block,start:5,end:5,source:text,content:{kind:'math',tex:'y'}})).ok);
  assert.ok((await s.reopenLibrary()).ok);
  const blocks=s.getState().sections[0]!.blocks;
  assert.match(blocks[0]!.html,/color:#1256ef;background:#1256ef.*<u><strong>Gain/);
  assert.equal(blocks[2]!.text,'$xy$ output changed');
});

test('replace spans styles and groups title, code and table changes as one undo',async t=>{
  const {s,section}=await setup(t);
  const source='Setup $x$ Setup';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  await s.edit({action:'format',block,start:0,end:2,source,format:'bold'});
  await s.edit({action:'code',section,language:'python',code:'Setup'});
  const blocks=s.pasteExcelTable(section,'Setup\tB\nSetup\tSetup').state.sections[0]!.blocks;
  const table=blocks[2]!.id;
  const hits=[{id:section,start:0},{id:block,start:0},{id:block,start:8},{id:blocks[1]!.id,start:0},
    {id:table,start:0,row:-1,col:0},{id:table,start:0,row:0,col:0},{id:table,start:0,row:0,col:1}]
    .map(h=>({...h,value:'Setup'}));
  const cmd={action:'replace' as const,hits,replacement:'Test'};
  assert.equal((await s.edit({...cmd,hits:[...hits,{id:block,start:33,value:'Setup'}]})).ok,false);
  const res=await s.edit(cmd);
  assert.ok(res.ok,res.message);
  const sec=res.state.sections[0]!;
  assert.equal(sec.titleText,'Test');
  assert.equal(sec.blocks[0]!.text,'Test $x$ Test');
  assert.match(sec.blocks[0]!.html,/<strong>Test/);
  assert.equal(sec.blocks[1]!.text,'Test');
  assert.equal(sec.blocks[2]!.headers?.[0],'Test');
  assert.deepEqual(sec.blocks[2]!.rows?.[0]?.map(c=>c.text),['Test','Test']);
  assert.deepEqual(s.undo().state.sections[0]!.blocks,blocks);
});

test('right aligned Text survives undo, redo, save and export',async t=>{
  const {s,dir,section,doc}=await setup(t);
  const block=s.insertParagraph(section,'Aligned').state.sections[0]!.blocks[0]!.id;
  const align=(alignment:'left'|'center'|'right')=>s.edit({action:'alignText',section,block,alignment});
  assert.ok((await align('center')).ok);
  assert.ok((await align('right')).ok);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.alignment,'center');
  assert.equal(s.redo().state.sections[0]!.blocks[0]!.alignment,'right');
  assert.ok((await s.saveNow()).ok);
  await s.reopenLibrary();
  assert.equal(s.openDocument(doc).state.sections[0]!.blocks[0]!.alignment,'right');
  const {document,project}=s.getActiveDocumentAndProject()!;
  assert.match(renderDocumentForPrint(document,project).html,/text-indent:0;text-align:right/);
  const word=path.join(dir,'right.docx'),md=path.join(dir,'right.md');
  writeWord(document,project,word,()=>null);
  assert.match((await wordParts(word)).get('word/document.xml')!.toString(),/<w:jc w:val="right"/);
  writeMarkdown(document,project,md,()=>null);
  const imported=await s.importMarkdown(md);
  assert.equal(imported.state.sections.flatMap(sec=>sec.blocks)[0]!.alignment,'right');
});

test('centered Text keeps alignment, line breaks and math through undo, redo, save and Markdown round trip',async t=>{
  const {s,dir,section,doc}=await setup(t);
  const source='Gain $x$\nPhase <br> & noise';
  const b=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!;
  const toggle=()=>s.edit({action:'centerText',section,block:b.id});
  assert.ok((await toggle()).ok);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.alignment,undefined);
  assert.equal(s.redo().state.sections[0]!.blocks[0]!.alignment,'center');
  assert.ok((await s.saveNow()).ok);
  await s.reopenLibrary();
  assert.equal(s.openDocument(doc).state.sections[0]!.blocks[0]!.alignment,'center');
  const {document,project}=s.getActiveDocumentAndProject()!;
  assert.match(renderDocumentForPrint(document,project).html,/text-indent:0;text-align:center/);
  const file=path.join(dir,'centered.md');
  writeMarkdown(document,project,file,()=>null);
  const imported=await s.importMarkdown(file);
  assert.ok(imported.ok,imported.message);
  const copy=imported.state.sections.flatMap(sec=>sec.blocks)[0]!;
  assert.equal(copy.text,source);
  assert.equal(copy.alignment,'center');
});

test('Markdown includes heading hierarchy, math, code, tables, and portable images',async t=>{
  const {s,dir,section,doc}=await setup(t);
  s.insertParagraph(section,'Gain $x$');
  s.insertConclusion(section,'Pass');
  s.pasteExcelTable(section,'A\tB\n1|2\t3');
  await s.edit({action:'code',section,language:'python',code:'print(42)'});
  s.insertImage(section,'clipboard.png',undefined,Buffer.from('synthetic'));
  const {document,project}=s.getActiveDocumentAndProject()!;
  const target=path.join(dir,'test.md');
  writeMarkdown(document,project,target,id=>s.imagePath(doc,id));
  const md=fs.readFileSync(target,'utf8');
  for(const text of ['# presim','## Setup','Gain $x$','> Pass','1\\|2','\x60\x60\x60python\nprint(42)'])assert.ok(md.includes(text),text);
  assert.equal(fs.readFileSync(path.join(dir,/!\[Figure\]\(([^)]+)\)/.exec(md)![1]!),'utf8'),'synthetic');
});

test('labels are opt-in per block, persist after reopening and follow PDF and Markdown export',async t=>{
  const {s,dir,section,doc}=await setup(t);
  s.insertImage(section,'label.png',undefined,Buffer.from('synthetic'));
  s.pasteExcelTable(section,'A\tB\n1\t2');
  const blocks=(await s.edit({action:'code',section,language:'python',code:'print(1)'})).state.sections[0]!.blocks;
  for(const b of blocks){
    const tags={...b.tags,labels:['FFT','<test>'],showLabels:b.kind!=='table',numberFigure:b.kind==='image'};
    assert.ok((await s.edit({action:'properties',section,block:b.id,tags})).ok);
  }
  assert.ok((await s.reopenLibrary()).ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  assert.equal(document.blocks[blocks[1]!.id]!.tags.labels[0],'FFT');
  assert.doesNotMatch(renderDocumentForPrint(document,project).html,/<div class="adcn-caption">/);
  const target=path.join(dir,'labels.md');
  writeMarkdown(document,project,target,id=>s.imagePath(doc,id));
  for(const content of [renderDocumentForPrint(document,project).html,fs.readFileSync(target,'utf8')])
  {
    assert.equal(content.split('FFT · &lt;test&gt;').length-1,2);
    assert.equal(content.split('Fig. 1. FFT').length-1,1);
  }
  assert.equal(s.getState().sections[0]!.blocks[0]!.figurePrefix,'Fig. 1. ');
});

test('Roman table captions and range borders survive export and import',async t=>{
  const {s,section,dir}=await setup(t);
  const table=s.pasteExcelTable(section,'A\tB\n1\t2\n3\t4').state.sections[0]!.blocks[0]!;
  const block=table.id;
  assert.ok((await s.edit({action:'properties',section,block,tags:{labels:['Gain'],showLabels:true,numberTable:true}})).ok);
  const edited=await s.edit({action:'cells',section,block,keys:['0:0','0:1','1:0','1:1'],change:{op:'borders',mode:'none'}});
  assert.ok(edited.ok,edited.message);
  const cleared=edited.state.sections[0]!.blocks[0]!.cellStyles!;
  assert.equal(cleared['0:0']?.borders,0);
  assert.equal(cleared['-1:0']?.borders,11);
  assert.ok((await s.edit({action:'cells',section,block,keys:['0:0'],change:{op:'borders',mode:'all'}})).ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const pdf=renderDocumentForPrint(document,project).html;
  assert.match(pdf,/TABLE I\. Gain<\/div><table/);
  assert.match(pdf,/border:1px solid #000;border-style:none none none none/);
  const docx=path.join(dir,'borders.docx');
  writeWord(document,project,docx,()=>null);
  const docXml=(await wordParts(docx)).get('word/document.xml')!.toString();
  const grid=docXml.match(/<w:tblBorders>.*?<\/w:tblBorders>/)![0];
  assert.equal(grid.match(/w:color="000000"/g)?.length,6);
  assert.match(docXml,/<w:tcBorders>(?:<w:\w+ w:val="nil"\/>){4}<\/w:tcBorders>/);
  const file=path.join(dir,'borders.md');
  writeMarkdown(document,project,file,()=>null);
  const restored=(await s.importMarkdown(file)).state.sections.flatMap(sec=>sec.blocks).find(b=>b.kind==='table')!;
  assert.equal(restored.tablePrefix,'TABLE I. ');
  assert.deepEqual(restored.tags.labels,['Gain']);
  assert.equal(restored.cellStyles?.['0:0']?.borders,15);
  assert.equal(restored.cellStyles?.['1:1']?.borders,0);
});

test('empty image labels show just the opted-in figure number and round-trip without duplication',async t=>{
  const {s,section,dir,doc}=await setup(t);
  const image=s.insertImage(section,'empty.png',undefined,Buffer.from('89504e470d0a1a0a','hex')).state.sections[0]!.blocks[0]!;
  const tags={...image.tags,showLabels:true,numberFigure:true,labels:[]};
  assert.ok((await s.edit({action:'properties',section,block:image.id,tags})).ok);
  assert.equal(s.getState().sections[0]!.blocks[0]!.figurePrefix,'Fig. 1.');
  const {document,project}=s.getActiveDocumentAndProject()!;
  assert.ok(renderDocumentForPrint(document,project).html.includes('>Fig. 1.</div>'));
  const target=path.join(dir,'empty.md');
  writeMarkdown(document,project,target,id=>s.imagePath(doc,id));
  assert.ok(fs.readFileSync(target,'utf8').includes('>Fig. 1.</small>'));
  const imported=await s.importMarkdown(target);
  const restored=imported.state.sections.flatMap(x=>x.blocks).find(b=>b.kind==='image')!;
  assert.deepEqual(restored.tags.labels,[]);
  assert.equal(restored.figurePrefix,'Fig. 1.');
});

test('numbering survives Markdown export and reimport across nested headings',async t=>{
  const {s,dir}=await setup(t);
  const file=path.join(dir,'sequence.md');
  fs.writeFileSync(file,['# Sequence','$$x\\tag{1}$$','## A','$$a\\tag{2}$$','### Sub','$$b\\tag{3}$$',
    '## B','$$c\\tag{4}$$'].join('\n\n'));
  const imported=await s.importMarkdown(file);
  const numbers=()=>s.getState().sections.flatMap(sec=>sec.blocks.map(b=>b.equationNumber).filter(Boolean));
  assert.ok(imported.ok);
  assert.deepEqual(numbers(),['0.1','1.1','1.2','2.1']);
  const output=path.join(dir,'renumbered.md');
  const {document,project}=s.getActiveDocumentAndProject()!;
  writeMarkdown(document,project,output,()=>null);
  assert.ok((await s.importMarkdown(output)).ok);
  assert.deepEqual(numbers(),['0.1','1.1','1.2','2.1']);
});

test('equation references follow identity across numbering, edits, reorder, export, delete and undo',async t=>{
  const {s,section,dir}=await setup(t);
  s.insertMathBlock(section,'x');
  const first=s.insertMathBlock(section,'y',undefined,true).state.sections[0]!.blocks[1]!;
  const second=s.insertMathBlock(section,'z',undefined,true).state.sections[0]!.blocks[2]!;
  const token='[[eq:'+first.id+']]';
  s.insertParagraph(section,'See '+token+' and $A$');
  s.insertConclusion(section,token);
  const blocks=()=>s.getState().sections[0]!.blocks;
  assert.deepEqual(blocks().slice(0,3).map(b=>b.equationNumber),[undefined,'1.1','1.2']);
  assert.match(blocks()[3]!.html,/href="#eq-1\.1".*>\(1\.1\)<\/a>/);
  assert.ok(s.editMathBlock(first.id,'Y').ok);
  assert.ok((await s.edit({action:'move',section,block:first.id,index:3})).ok);
  assert.equal(blocks()[1]!.id,second.id);
  assert.equal(blocks()[2]!.equationNumber,'1.2');
  assert.ok((await s.reopenLibrary()).ok);
  assert.match(blocks()[4]!.html,/href="#eq-1.2"/);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const pdf=renderDocumentForPrint(document,project).html;
  assert.ok(pdf.includes('id="eq-1.2"')&&pdf.includes('href="#eq-1.2"')&&!pdf.includes(token));
  const target=path.join(dir,'eq.md');
  writeMarkdown(document,project,target,()=>null);
  const md=fs.readFileSync(target,'utf8');
  assert.ok(md.includes('Y\\tag{1.2}')&&md.includes('[(1.2)](#eq-1.2)')&&!md.includes(token));
  assert.ok(s.editMathBlock(first.id,'Y',false).ok);
  assert.match(blocks()[3]!.html,/Broken reference/);
  s.undo();
  assert.ok(s.deleteBlock(section,first.id).ok);
  assert.match(blocks()[2]!.html,/Broken reference/);
  s.undo();
  assert.match(blocks()[3]!.html,/href="#eq-1.2"/);
});

test('standalone display paragraph can be numbered without treating inline math as an equation',async t=>{
  const {s,section}=await setup(t);
  const display=s.insertParagraph(section,'$$x^2$$').state.sections[0]!.blocks[0]!;
  const inline=s.insertParagraph(section,'$x$').state.sections[0]!.blocks[1]!;
  const cmd={action:'properties' as const,section,tags:{...display.tags,numberEquation:true}};
  assert.equal((await s.edit({...cmd,block:inline.id})).ok,false);
  const converted=await s.edit({...cmd,block:display.id});
  assert.ok(converted.ok);
  assert.equal(converted.state.sections[0]!.blocks[0]!.equationNumber,'1.1');
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.text,'$$x^2$$');
});

test('tag clipboard copies subtrees in order, remaps internal references and preserves managed images',async t=>{
  const {s,section,doc}=await setup(t);
  const eq=s.insertMathBlock(section,'x',undefined,true).state.sections[0]!.blocks[0]!.id;
  const text=s.insertParagraph(section,'See [[eq:'+eq+']]').state.sections[0]!.blocks[1]!.id;
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Details'}).state.sections[1]!.id;
  s.insertImage(child,'test.png',undefined,Buffer.from('synthetic'));
  s.pasteExcelTable(child,'A\tB\n1\t2');
  assert.ok((await s.edit({action:'collectTags',ids:[child,text,section],cut:false})).ok);
  const dest=s.createDocument('copy').state.activeDocumentId!;
  const paste=await s.edit({action:'pasteTags'});
  assert.ok(paste.ok,paste.message);
  const [root,sub]=paste.state.sections;
  assert.deepEqual(paste.state.sections.map(x=>x.number),['1','1.1']);
  assert.notEqual(root!.blocks[0]!.id,eq);
  assert.ok(root!.blocks[1]!.text.includes(root!.blocks[0]!.id));
  assert.equal(sub!.blocks.length,2);
  assert.equal(fs.readFileSync(s.imagePath(dest)!,'utf8'),'synthetic');
  const again=await s.edit({action:'pasteTags',at:root!.id});
  assert.equal(again.state.sections[2]!.blocks[0]!.equationNumber,'2.1');
  assert.notEqual(again.state.sections[3]!.blocks[1]!.rows![0]![0]!.id,sub!.blocks[1]!.rows![0]![0]!.id);
  assert.ok(validateProject(s.getActiveDocumentAndProject()!.project).valid);
  assert.equal(s.undo().state.sections.length,2);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.openDocument(doc).state.sections[0]!.blocks[0]!.id,eq);
  assert.equal(s.openDocument(dest).state.sections.length,2);
});

test('copying an expanded heading omits its body and nested sections',async t=>{
  const {s,section}=await setup(t);
  const body=s.insertParagraph(section,'Body').state.sections[0]!.blocks[0]!.id;
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Nested'}).state.sections[1]!.id;
  const before=s.insertParagraph(child,'Inner').state.sections;
  const collect={action:'collectTags' as const,ids:[section],cut:false};
  assert.equal((await s.edit({...collect,headingOnly:[body]})).ok,false);
  assert.ok((await s.edit({...collect,headingOnly:[section]})).ok);
  const paste=await s.edit({action:'pasteTags',at:section});
  assert.ok(paste.ok,paste.message);
  const rows=paste.state.sections;
  assert.deepEqual(rows.slice(0,2),before);
  assert.equal(rows.length,3);
  assert.notEqual(rows[2]!.id,section);
  assert.equal(rows[2]!.titleText,'Setup');
  assert.deepEqual(rows[2]!.blocks,[]);
  assert.deepEqual(s.undo().state.sections,before);
  assert.deepEqual(s.redo().state.sections,rows);
});

for(const cut of [false,true])test('folded transfer keeps the H4 gap, subtree, level and undo ('+(cut?'cut':'copy')+')',async t=>{
  const {s,section}=await setup(t);
  function add(parentSectionId:string,level:2|3|4,titleText:string){
    const r=s.insertSection({parentSectionId,level,titleText});
    return r.state.sections.find(h=>h.titleText===titleText)!.id;
  }
  const group=add(section,2,'Group'),source=add(group,3,'Source'),leaf=add(source,4,'Leaf');
  s.insertParagraph(leaf,'leaf body');
  const destination=add(group,3,'Destination'),target=add(destination,4,'Target');
  const after=s.insertParagraph(target,'tail').state.sections.at(-1)!.blocks[0]!.id;
  const next=add(destination,4,'Next');
  const original=s.getState().sections;
  assert.ok((await s.edit({action:'collectTags',ids:[source],cut,folded:[source,leaf]})).ok);
  const paste=await s.edit({action:'pasteTags',at:target,after});
  assert.ok(paste.ok,paste.message);
  const rows=paste.state.sections,index=rows.findIndex(h=>h.id===target);
  const branch=rows.slice(index+1,index+3);
  assert.equal(rows[index+3]!.id,next);
  assert.deepEqual(branch.map(h=>[h.titleText,h.level]),[['Source',3],['Leaf',4]]);
  assert.equal(branch[1]!.blocks[0]!.text,'leaf body');
  assert.equal(branch[0]!.id===source,cut);
  assert.deepEqual(paste.insertedFolded,branch.map(h=>h.id));
  assert.ok(validateProject(s.getActiveDocumentAndProject()!.project).valid);
  assert.deepEqual(s.undo().state.sections,original);
  assert.deepEqual(s.redo().state.sections,rows);
});

test('mixed tag paste splits the body at the same boundary as a heading drag',async t=>{
  const {s,section}=await setup(t);
  const first=s.insertParagraph(section,'First').state.sections[0]!.blocks[0]!.id;
  s.insertParagraph(section,'Last');
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Child'}).state.sections[1]!.id;
  const before=s.insertParagraph(child,'Copied').state.sections;
  const body=before[1]!.blocks[0]!.id;
  const heading=s.insertSection({parentSectionId:child,level:3,titleText:'Nested'}).state.sections[2]!.id;
  const original=s.getState().sections;
  assert.ok((await s.edit({action:'collectTags',ids:[body,heading],headingOnly:[heading],cut:false})).ok);
  const paste=await s.edit({action:'pasteTags',at:section,after:first});
  assert.ok(paste.ok,paste.message);
  const rows=paste.state.sections;
  assert.deepEqual(rows.map(h=>[h.level,...h.blocks.map(b=>b.text)]),[[1,'First','Copied'],[3,'Last'],[2,'Copied'],[3]]);
  assert.deepEqual(s.undo().state.sections,original);
  assert.deepEqual(s.redo().state.sections,rows);
});

test('a cut heading can move after its own surviving body block',async t=>{
  const {s,section}=await setup(t);
  const before=s.insertParagraph(section,'Keep here').state.sections;
  const body=before[0]!.blocks[0]!;
  const cut=await s.edit({action:'collectTags',ids:[section],headingOnly:[section],cut:true});
  assert.ok(cut.ok,cut.message);
  assert.deepEqual(cut.state.sections,before);
  const paste=await s.edit({action:'pasteTags',at:section,after:body.id});
  assert.ok(paste.ok,paste.message);
  const rows=paste.state.sections;
  assert.deepEqual(rows.map(row=>row.number),['','1']);
  assert.deepEqual(rows[0]!.blocks,[body]);
  assert.equal(rows[1]!.id,section);
  assert.deepEqual(rows[1]!.blocks,[]);
  assert.deepEqual(s.undo().state.sections,before);
  assert.deepEqual(s.redo().state.sections,rows);
});

test('mixed cut moves an expanded title, selected block and folded branch in one paired undo step',async t=>{
  const {s,doc,section}=await setup(t);
  s.insertParagraph(section,'Keep');
  const move=s.insertParagraph(section,'Move').state.sections[0]!.blocks[1]!.id;
  const folded=s.insertSection({parentSectionId:section,level:2,titleText:'Folded'}).state.sections[1]!.id;
  s.insertParagraph(folded,'Inside');
  const nested=s.insertSection({parentSectionId:folded,level:3,titleText:'Nested'}).state.sections[2]!.id;
  s.insertParagraph(nested,'Deep');
  const keep=s.insertSection({parentSectionId:section,level:2,titleText:'Keep child'}).state.sections[3]!.id;
  const before=s.insertParagraph(keep,'Stay').state.sections;
  const cut=await s.edit({action:'collectTags',ids:[folded,move,section],headingOnly:[section],cut:true});
  assert.ok(cut.ok,cut.message);
  assert.deepEqual(cut.state.sections,before);
  const destination=s.createDocument('other').state.activeDocumentId!;
  const paste=await s.edit({action:'pasteTags'});
  assert.ok(paste.ok,paste.message);
  assert.deepEqual(paste.insertedTags,[section,move,folded]);
  const moved=paste.state.sections;
  assert.deepEqual(moved.map(row=>row.id),[section,folded,nested]);
  assert.deepEqual(moved.map(row=>row.blocks.map(b=>b.text)),[['Move'],['Inside'],['Deep']]);
  const left=s.openDocument(doc).state.sections;
  assert.deepEqual(left.map(row=>row.number),['','0.1']);
  assert.equal(left[1]!.id,keep);
  assert.deepEqual(left.map(row=>row.blocks.map(b=>b.text)),[['Keep'],['Stay']]);
  assert.ok(validateProject(s.getActiveDocumentAndProject()!.project).valid);
  assert.deepEqual(s.undo().state.sections,before);
  assert.deepEqual(s.openDocument(destination).state.sections,[]);
  assert.deepEqual(s.redo().state.sections,moved);
  assert.deepEqual(s.openDocument(doc).state.sections,left);
});

test('multi-cut is deferred, atomic across documents and undoable from either side',async t=>{
  const {s,doc,section}=await setup(t);
  for(const text of ['A','B','C','D'])s.insertParagraph(section,text);
  const ids=s.getState().sections[0]!.blocks.map(b=>b.id);
  const collect={action:'collectTags' as const,ids:[ids[3]!,ids[1]!],cut:true};
  await s.edit(collect);
  assert.equal((await s.edit({action:'pasteTags',at:section,after:ids[1]})).ok,false);
  assert.equal(s.getState().sections[0]!.blocks.length,4);
  const local=await s.edit({action:'pasteTags',at:section,after:ids[0]});
  assert.deepEqual(local.state.sections[0]!.blocks.map(b=>b.text),['A','B','D','C']);
  assert.deepEqual(s.undo().state.sections[0]!.blocks.map(b=>b.id),ids);
  const dest=s.createDocument('other').state.activeDocumentId!;
  for(const undoFrom of [dest,doc]){
    s.openDocument(doc);
    await s.edit(collect);
    s.openDocument(dest);
    const result=await s.edit({action:'pasteTags'});
    assert.ok(result.ok,result.message);
    assert.deepEqual(result.state.sections[0]!.blocks.map(b=>b.text),['B','D']);
    assert.equal(result.state.tagClipboard,undefined);
    assert.deepEqual(s.openDocument(doc).state.sections[0]!.blocks.map(b=>b.text),['A','C']);
    assert.ok(validateProject(s.getActiveDocumentAndProject()!.project).valid);
    s.openDocument(undoFrom);
    assert.ok(s.undo().ok);
    assert.equal(s.openDocument(dest).state.sections.length,0);
    assert.deepEqual(s.openDocument(doc).state.sections[0]!.blocks.map(b=>b.id),ids);
    s.openDocument(undoFrom);
    assert.ok(s.getState().canRedo);
    assert.ok(s.redo().ok);
    assert.deepEqual(s.openDocument(doc).state.sections[0]!.blocks.map(b=>b.text),['A','C']);
    assert.deepEqual(s.openDocument(dest).state.sections[0]!.blocks.map(b=>b.text),['B','D']);
    assert.ok(s.undo().ok);
  }
  s.openDocument(doc);
  s.insertParagraph(section,'New source edit');
  s.openDocument(dest);
  assert.equal(s.getState().canRedo,false);
  assert.equal(s.redo().code,'PAIRED_REDO');
  assert.equal(s.getState().sections.length,0);
});

test('stale cuts fail, legacy locks allow cuts and newer edits guard paired undo',async t=>{
  const {s,doc,section}=await setup(t);
  const block=s.insertParagraph(section,'A').state.sections[0]!.blocks[0]!;
  const cmd={action:'collectTags' as const,ids:[block.id],cut:true};
  await s.edit(cmd);
  s.updateBlockInlineText(block.id,'body','B');
  assert.equal((await s.edit({action:'pasteTags',at:section})).ok,false);
  await s.edit({action:'properties',section,block:block.id,tags:{...block.tags,locked:true}});
  assert.ok((await s.edit(cmd)).ok);
  const dest=s.createDocument('new').state.activeDocumentId!;
  assert.ok((await s.edit({action:'pasteTags'})).ok);
  s.openDocument(doc);
  s.insertParagraph(section,'C');
  s.openDocument(dest);
  assert.equal(s.undo().code,'PAIRED_UNDO');
  assert.equal(s.getState().sections[0]!.blocks[0]!.text,'B');
  s.openDocument(doc);s.undo();
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.text,'B');
});

test('startup index defers inactive project contents and rejects a changed file before switching',async t=>{
  const {s,dir,id:original}=await setup(t);
  const parent=fs.mkdtempSync(path.join(dir,'linked-'));
  const linked=await s.projectAt(parent,'Deferred');
  assert.ok(linked.ok,linked.message);
  const id=linked.state.activeProjectId!;
  const file=path.join(parent,'Deferred','projects',id+'.json');
  s.createDocument('Indexed');
  s.insertSection({level:1,parentSectionId:null,titleText:'Original heading'});
  assert.ok((await s.saveNow()).ok);
  assert.ok((await s.reopenLibrary()).ok);
  assert.ok((await s.switchProject(original)).ok);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.getState().projects.find(p=>p.id===id)?.documentCount,1);
  const originalFile=fs.readFileSync(file,'utf8');
  fs.writeFileSync(file,originalFile+' ');
  assert.equal((await s.switchProject(id)).ok,false);
  assert.equal(s.getState().activeProjectId,original);
  assert.ok((await s.reopenLibrary()).ok);
  const home=await s.switchProject(id,true);
  assert.ok(home.ok,home.message);
  assert.equal(home.state.activeDocumentId,null);
  assert.equal(home.state.documents[0]?.name,'Indexed');
  const loaded=await s.switchProject(id);
  assert.ok(loaded.ok,loaded.message);
  assert.equal(loaded.state.sections[0]?.titleText,'Original heading');
  assert.equal(fs.readFileSync(file,'utf8'),originalFile+' ');
});


test('external folders survive a restart, coexist with legacy storage and can be opened under a fresh profile',async t=>{
  const {s,dir,id:legacy}=await setup(t);
  const parent=fs.realpathSync.native(fs.mkdtempSync(path.join(dir,'projects-home-')));
  const folder=path.join(parent,'ADC 样例');
  assert.equal((await s.projectAt(parent,'../escape')).ok,false);
  assert.equal((await s.projectAt(parent,'ADC')).ok,false);
  const created=await s.projectAt(parent,'ADC 样例');
  assert.ok(created.ok,created.message);
  const id=created.state.activeProjectId!;
  const file=path.join(folder,'projects',id+'.json');
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).name,'ADC 样例');
  assert.ok(!fs.existsSync(path.join(dir,'projects',id+'.json')));
  const doc=s.createDocument('external').state.activeDocumentId!;
  const sec=s.insertSection({parentSectionId:null,level:1,titleText:'Demo'}).state.sections[0]!.id;
  s.insertParagraph(sec,'different data');
  assert.ok(s.insertImage(sec,'test.png',undefined,Buffer.from('managed image')).ok);
  assert.ok(s.imagePath(doc)?.startsWith(path.join(folder,'files')));
  const script=path.join(parent,'test.py');
  fs.writeFileSync(script,'print(123)');
  const block=s.ic({action:'record',section:sec,browse:true,input:{type:'script',fields:{Language:'python'}}},script).state.sections[0]!.blocks[2]!.id;
  assert.ok((await s.switchProject(legacy)).ok);
  assert.equal(s.projectRoot,dir);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.getState().projects.length,2);
  assert.ok((await s.switchProject(id)).ok);
  assert.equal(s.getState().sections[0]!.blocks[0]!.text,'different data');
  assert.equal(s.previewScript(block,0,false),'print(123)');
  assert.equal(fs.readFileSync(s.imagePath(doc)!,'utf8'),'managed image');
  const other=await DesktopSessionController.open(path.join(dir,'fresh'));
  try{
    assert.equal((await other.projectAt(folder)).ok,false);
    assert.ok((await s.shutdown()).ok);
    const opened=await other.projectAt(folder);
    assert.ok(opened.ok,opened.message);
    assert.equal(opened.state.activeProjectId,id);
    assert.equal(other.openDocument(doc).state.sections[0]!.blocks[0]!.text,'different data');
    assert.equal(fs.readFileSync(other.imagePath(doc)!,'utf8'),'managed image');
    assert.equal((await other.reopenLibrary()).state.activeProjectId,id);
  }finally{await other.shutdown(true)}
});

test('unavailable paths are not recreated; reconnect moved folder and restore from its project bin',async t=>{
  const {s,dir,id:legacy}=await setup(t);
  const parent=fs.realpathSync.native(fs.mkdtempSync(path.join(dir,'folder-')));
  const old=path.join(parent,'External'),moved=path.join(parent,'Moved');
  fs.mkdirSync(path.join(parent,'occupied'));
  assert.equal((await s.projectAt(parent,'occupied')).ok,false);
  const id=(await s.projectAt(parent,'External')).state.activeProjectId!;
  assert.ok((await s.shutdown()).ok);
  fs.renameSync(old,moved);
  const again=await DesktopSessionController.open(dir);
  try{
    assert.deepEqual(again.getState().unavailableFolders,[old]);
    assert.ok(!fs.existsSync(old));
    assert.ok((await again.projectAt(moved,undefined,old)).ok);
    assert.equal(again.getState().unavailableFolders.length,0);
    await again.switchProject(legacy);
    assert.ok((await again.edit({action:'archive',id})).ok);
    assert.ok(fs.existsSync(path.join(moved,'trash',id,id+'.json')));
    assert.ok((await again.reopenLibrary()).ok);
    assert.equal(again.binItems()[0]!.id,id);
    assert.ok((await again.edit({action:'restore',id})).ok);
    assert.equal(again.projectRoot,moved);
    assert.ok(fs.existsSync(path.join(moved,'projects',id+'.json')));
    assert.ok(fs.existsSync(path.join(dir,'projects',legacy+'.json')));
  }finally{await again.shutdown(true)}
});

test('ordered lists preserve source, math, Word marks and Markdown text on export',async t=>{
  const {s,dir,section}=await setup(t);
  const source='3. Gain $A$\n4. Noise\n\n2.5 V';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  const cmd={action:'format' as const,source,block,start:3,end:7};
  for(const format of ['italic','strike','superscript','subscript'] as const){
    const result=await s.edit({...cmd,format});
    assert.ok(result.ok,result.message);
    const html=result.state.sections[0]!.blocks[0]!.html;
    if(format==='superscript')assert.match(html,/<sup>/);
    if(format==='subscript')assert.doesNotMatch(html,/<sup>/);
  }
  const {document,project}=s.getActiveDocumentAndProject()!;
  const html=renderDocumentForPrint(document,project).html;
  assert.match(html,/<ol class="ordered" start="3">/);
  assert.match(html,/<sub><s><em>Gain<\/em><\/s><\/sub>/);
  assert.equal(html.split('<li>').length-1,2);
  const pathMd=path.join(dir,'list.md');
  writeMarkdown(document,project,pathMd,()=>null);
  const md=fs.readFileSync(pathMd,'utf8');
  assert.ok(md.includes('3. <sub>~~*Gain*~~</sub> $A$\n4. Noise'));
  assert.equal((await s.reopenLibrary()).state.sections[0]!.blocks[0]!.text,source);
});

test('Save image as uses the requested full source, handles cancel and protects managed files',async t=>{
  const {s,dir,doc,section}=await setup(t);
  const first=Buffer.from('first image');
  const second=Buffer.from('second image');
  s.insertImage(section,'example.png',undefined,first);
  const blocks=s.insertImage(section,'sample.jpeg',undefined,second).state.sections[0]!.blocks;
  const id=blocks[1]!.id;
  const pathA=path.join(dir,'exported');
  const pathB=path.join(dir,'另存.jpg');
  assert.equal((await s.saveImageAs(doc,undefined,async()=>pathA)).outputPath,pathA+'.png');
  assert.deepEqual(fs.readFileSync(pathA+'.png'),first);
  assert.ok((await s.saveImageAs(doc,undefined,async()=>pathA)).error);
  assert.equal((await s.saveImageAs(doc,id,async(name,extensions)=>{
    assert.equal(name,'sample.jpeg');
    assert.deepEqual(extensions,['jpeg','jpg']);
    return pathB;
  })).outputPath,pathB);
  assert.deepEqual(fs.readFileSync(pathB),second);
  assert.equal((await s.saveImageAs(doc,id,async()=>undefined)).canceled,true);
  assert.ok((await s.saveImageAs(doc,id,async()=>pathA+'.png')).error);
  assert.ok((await s.saveImageAs(doc,id,async()=>s.imagePath(doc,id)!)).error);
  assert.deepEqual(fs.readFileSync(s.imagePath(doc,id)!),second);
});

test('media sizes survive history, reopen and export with dimensions checked against the table',async t=>{
  const {s,dir,section,doc}=await setup(t);
  s.insertImage(section,'figure.png',undefined,Buffer.from('synthetic'));
  const blocks=s.pasteExcelTable(section,'A\tB\n1\t2').state.sections[0]!.blocks;
  const image=blocks.find(b=>b.kind==='image')!.id;
  const table=blocks.find(b=>b.kind==='table')!.id;
  const pic={kind:'image',widthPx:340,heightPx:100,lockAspect:false} as const;
  const grid={kind:'table',fitMode:'col',columnWidthsPx:[150,200],rowHeightsPx:[55,40]} as const;
  const resize=(block:string,size:import('../../src/shell/desktop-session').MediaSize|null)=>
    s.edit({action:'resize',section,block,size});
  assert.equal((await resize(image,{...pic,widthPx:0})).ok,false);
  assert.equal((await resize(table,{...grid,columnWidthsPx:[33]})).ok,false);
  assert.equal((await resize(table,{...grid,rowHeightsPx:[24,23]})).ok,false);
  assert.equal((await resize(table,pic)).ok,false);
  assert.ok((await resize(image,pic)).ok);
  assert.ok((await resize(table,grid)).ok);
  assert.equal(s.undo().state.sections[0]!.blocks.find(b=>b.id===table)!.size,undefined);
  assert.deepEqual(s.redo().state.sections[0]!.blocks.find(b=>b.id===table)!.size,grid);
  const reopened=(await s.reopenLibrary()).state.sections[0]!.blocks;
  assert.deepEqual(reopened.find(b=>b.id===image)!.size,pic);
  assert.deepEqual(reopened.find(b=>b.id===table)!.size,grid);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const target=path.join(dir,'sized.md');
  writeMarkdown(document,project,target,id=>s.imagePath(doc,id));
  const md=fs.readFileSync(target,'utf8');
  assert.match(md,/width="340" height="100"/);
  for(const html of [renderDocumentForPrint(document,project).html,md]){
    assert.match(html,/width:350px/);
    assert.match(html,/height:55px/);
  }
  for(const block of [image,table])
    assert.equal((await resize(block,null)).state.sections[0]!.blocks.find(b=>b.id===block)!.size,undefined);
});

test('media alignment is independent of size, reversible and exported',async t=>{
  const {s,dir,section,doc}=await setup(t);
  s.insertImage(section,'figure.png',undefined,Buffer.from('synthetic'));
  const blocks=s.pasteExcelTable(section,'A\tB\n1\t2').state.sections[0]!.blocks;
  const image=blocks.find(b=>b.kind==='image')!.id;
  const table=blocks.find(b=>b.kind==='table')!.id;
  const align=(block:string,alignment:import('../../src/contracts').MediaAlignment)=>
    s.edit({action:'alignMedia',section,block,alignment});
  assert.equal((await align(image,'invalid' as 'left')).ok,false);
  assert.ok((await align(image,'left')).ok);
  assert.ok((await align(image,'right')).ok);
  assert.equal(s.undo().state.sections[0]!.blocks.find(b=>b.id===image)!.alignment,'left');
  assert.equal(s.redo().state.sections[0]!.blocks.find(b=>b.id===image)!.alignment,'right');
  assert.ok((await s.edit({action:'resize',section,block:table,size:{
    kind:'table',columnWidthsPx:[120,100],rowHeightsPx:[24,35]}})).ok);
  assert.equal((await align(table,'right')).ok,false);
  const reopened=(await s.reopenLibrary()).state.sections[0]!.blocks;
  assert.equal(reopened.find(b=>b.id===image)!.alignment,'right');
  assert.equal(reopened.find(b=>b.id===table)!.alignment,'center');
  const {document,project}=s.getActiveDocumentAndProject()!;
  const target=path.join(dir,'aligned.md');
  writeMarkdown(document,project,target,id=>s.imagePath(doc,id));
  const md=fs.readFileSync(target,'utf8'),pdf=renderDocumentForPrint(document,project).html;
  assert.match(md,/<p align="right"><img /);
  assert.match(pdf,/<figure class="adcn-figure" style="text-align:right">/);
  for(const html of [md,pdf])assert.match(html,/width:220px;[^"]*margin-inline:auto"/);
  const reset=await s.edit({action:'resize',section,block:table,size:null});
  assert.equal(reset.state.sections[0]!.blocks.find(b=>b.id===table)!.alignment,'center');
});

test('home actions duplicate content with fresh identities, star, archive and restore after restart',async t=>{
  const {s,doc,section}=await setup(t);
  s.insertParagraph(section,'original');
  s.insertImage(section,'sample.png',undefined,Buffer.from('image data'));
  const act=(id:string,operation:'duplicate'|'star'|'unstar'|'delete'|'restore')=>
    s.edit({action:'documentAction',id,operation});
  assert.ok((await act(doc,'star')).ok);
  const copied=await act(doc,'duplicate');
  assert.ok(copied.ok,copied.message);
  const copy=copied.state.documents[1]!;
  assert.equal(copy.name,'presim - Copy');
  assert.equal(copy.starred,false);
  assert.ok((await act(doc,'duplicate')).ok);
  assert.equal(s.getState().documents[1]!.name,'presim - Copy 2');
  const before=s.getState().sections[0]!;
  const cloned=s.openDocument(copy.id).state.sections[0]!;
  assert.notEqual(before.id,cloned.id);
  assert.notEqual(before.blocks[0]!.id,cloned.blocks[0]!.id);
  assert.equal(cloned.blocks[0]!.text,before.blocks[0]!.text);
  assert.equal(fs.readFileSync(s.imagePath(copy.id)!,'utf8'),'image data');
  assert.ok((await act(doc,'delete')).ok);
  assert.equal((await s.reopenLibrary()).state.deletedDocuments[0]!.id,doc);
  assert.equal(s.getState().documents.length,2);
  assert.ok((await act(doc,'restore')).ok);
  assert.equal(s.getState().documents[0]!.starred,true);
  assert.ok((await act(doc,'unstar')).ok);
  assert.equal((await s.reopenLibrary()).state.documents[0]!.starred,false);
  assert.equal(fs.readFileSync(s.imagePath(doc)!,'utf8'),'image data');
});

function storageParent(t:TestContext){
  const parent=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'adc-destination-')));
  t.after(()=>fs.rmSync(parent,{recursive:true,force:true}));
  return parent;
}

test('copied project folders open independently with managed attachments, history isolation and stable IDs',async t=>{
  const parent=storageParent(t);
  const {s}=await setup(t);
  const original=path.join(parent,'Chip'),copy=path.join(parent,'副本 A');
  const source=(await s.projectAt(parent,'Chip')).state.activeProjectId!;
  const doc=s.createDocument('Design').state.activeDocumentId!;
  const section=s.insertSection({parentSectionId:null,level:1,titleText:'Amp'}).state.sections[0]!.id;
  s.insertParagraph(section,'original');
  assert.ok(s.insertImage(section,'test.png',undefined,Buffer.from('wave')).ok);
  const script=path.join(parent,'run.py');
  fs.writeFileSync(script,'print(7)');
  const code=s.ic({action:'record',section,browse:true,input:{type:'script',fields:{Language:'python'}}},script).state.sections[0]!.blocks[2]!.id;
  assert.ok((await s.saveNow()).ok);
  fs.cpSync(original,copy,{recursive:true});
  const originalFile=path.join(original,'projects',source+'.json');
  const before=fs.readFileSync(originalFile);
  const result=await s.projectAt(copy);
  assert.ok(result.ok,result.message);
  const second=result.state.activeProjectId!;
  assert.notEqual(source,second);
  const other=result.state.documents[0]!.id;
  assert.notEqual(other,doc);
  assert.equal((await s.projectAt(copy)).state.activeProjectId,second);
  assert.ok(s.openDocument(other).ok);
  assert.equal(s.undo().code,'NOTHING_TO_UNDO');
  assert.equal(s.previewScript(code,0,false),'print(7)');
  assert.ok(s.imagePath(other)?.startsWith(path.join(copy,'files')));
  assert.equal(fs.readFileSync(s.imagePath(other)!,'utf8'),'wave');
  assert.ok(s.insertParagraph(section,'only in copy').ok);
  assert.ok((await s.saveNow()).ok);
  assert.deepEqual(fs.readFileSync(originalFile),before);
  assert.ok((await s.reopenLibrary()).ok);
  assert.ok((await s.switchProject(second)).ok);
  assert.equal(s.openDocument(other).state.sections[0]!.blocks.at(-1)!.text,'only in copy');
  assert.ok((await s.switchProject(source)).ok);
  assert.equal(s.openDocument(doc).state.sections[0]!.blocks.length,3);
  assert.deepEqual(s.getState().unavailableFolders,[]);
});

test('copied project in a clean library ignores a copied lock but respects the real writer',async t=>{
  const parent=storageParent(t);
  const {s}=await setup(t);
  const folder=path.join(parent,'Live'),copy=path.join(parent,'Moved');
  const id=(await s.projectAt(parent,'Live')).state.activeProjectId!;
  const doc=s.createDocument('Timing').state.activeDocumentId!;
  assert.ok((await s.saveNow()).ok);
  fs.cpSync(folder,copy,{recursive:true});
  const lock=path.join(copy,'.writer.lock');
  const data=JSON.parse(fs.readFileSync(lock,'utf8'));
  if(data.directoryId)fs.writeFileSync(lock,JSON.stringify({...data,pid:process.ppid}));
  const other=await DesktopSessionController.open(path.join(parent,'fresh'));
  try{
    assert.equal((await other.projectAt(folder)).ok,false);
    const opened=await other.projectAt(copy);
    assert.ok(opened.ok,opened.message);
    assert.equal(opened.state.activeProjectId,id);
    assert.ok(other.openDocument(doc).ok);
    assert.ok(other.insertSection({parentSectionId:null,level:1,titleText:'Test'}).ok);
    assert.ok((await other.saveNow()).ok);
    assert.equal(s.getState().sections.length,0);
  }finally{await other.shutdown(true)}
});

test('project location change preserves images and routes subsequent edits only to the new folder',async t=>{
  const {s,dir}=await setup(t);
  const id=(await s.projectAt(dir,'Portable')).state.activeProjectId!;
  const doc=s.createDocument('design').state.activeDocumentId!;
  const section=s.insertSection({parentSectionId:null,level:1,titleText:'Design'}).state.sections[0]!.id;
  s.insertImage(section,'sample.png',undefined,Buffer.from('managed bytes'));
  const old=s.projectFolder(id)!;
  const parent=storageParent(t);
  assert.equal((await s.changeLocation(id,old)).ok,false);
  assert.equal(s.projectFolder(id),old);
  const moved=await s.changeLocation(id,parent);
  assert.ok(moved.ok,moved.message);
  assert.equal(s.projectFolder(id),path.join(parent,'Portable'));
  const original=path.join(old,'projects',id+'.json');
  assert.ok(fs.existsSync(original));
  assert.equal(fs.readFileSync(s.imagePath(doc)!,'utf8'),'managed bytes');
  s.insertParagraph(section,'new location only');
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.getState().activeProjectId,id);
  assert.equal(s.getState().sections[0]!.blocks.at(-1)!.text,'new location only');
  assert.ok(!fs.readFileSync(original,'utf8').includes('new location only'));
  assert.ok(s.imagePath(doc)!.startsWith(parent));
});

test('recover open changes after storage disappears, then forget a stale link without modifying its files',async t=>{
  const {s,dir}=await setup(t);
  const id=(await s.projectAt(dir,'Lost')).state.activeProjectId!;
  s.createDocument('design');
  const section=s.insertSection({parentSectionId:null,level:1,titleText:'Recovery'}).state.sections[0]!.id;
  await s.saveNow();
  const old=s.projectFolder(id)!;
  fs.renameSync(old,old+'-offline');
  s.insertParagraph(section,'in memory');
  assert.equal((await s.saveNow()).ok,false);
  assert.equal(s.getState().projects.find(p=>p.id===id)!.missing,true);
  const dest=storageParent(t);
  assert.equal((await s.changeLocation(id,dest)).ok,false);
  assert.ok((await s.changeLocation(id,dest,true)).ok);
  assert.ok(!fs.existsSync(old));
  assert.ok((await s.saveNow()).ok);
  assert.equal((await s.reopenLibrary()).state.sections[0]!.blocks[0]!.text,'in memory');
  const current=s.projectFolder(id)!;
  assert.ok((await s.shutdown()).ok);
  fs.renameSync(current,current+'-offline');
  const opened=await DesktopSessionController.open(dir);
  try{
    assert.deepEqual(opened.getState().unavailableFolders,[current]);
    assert.ok((await opened.edit({action:'forgetLocation',folder:current})).ok);
    assert.deepEqual((await opened.reopenLibrary()).state.unavailableFolders,[]);
    assert.ok(fs.existsSync(current+'-offline'));
  }finally{await opened.shutdown(true)}
});

test('legacy project location changes without loading duplicate copies',async t=>{
  const {s,id}=await setup(t);
  const result=await s.changeLocation(id,storageParent(t));
  assert.ok(result.ok,result.message);
  const state=(await s.reopenLibrary()).state;
  assert.deepEqual(state.projects.map(p=>p.id),[id]);
  assert.equal(state.documents.length,1);
});

test('a lost project JSON is not silently recreated and recovery keeps remaining managed files',async t=>{
  const {s,dir}=await setup(t);
  const id=(await s.projectAt(dir,'Partial')).state.activeProjectId!;
  const doc=s.createDocument('report').state.activeDocumentId!;
  const section=s.insertSection({parentSectionId:null,level:1,titleText:'Report'}).state.sections[0]!.id;
  s.insertImage(section,'figure.png',undefined,Buffer.from('figure'));
  assert.ok((await s.saveNow()).ok);
  const json=path.join(s.projectFolder(id)!,'projects',id+'.json');
  fs.renameSync(json,json+'.offline');
  s.insertParagraph(section,'unsaved');
  assert.equal((await s.saveNow()).ok,false);
  assert.ok(!fs.existsSync(json));
  const recovered=await s.changeLocation(id,storageParent(t),true);
  assert.ok(recovered.ok,recovered.message);
  assert.equal(fs.readFileSync(s.imagePath(doc)!,'utf8'),'figure');
  assert.equal((await s.reopenLibrary()).state.sections[0]!.blocks.at(-1)!.text,'unsaved');
});

test('tag clipboard carries mixed tags and independent managed files into a blank document in another project',async t=>{
  const {s,section,doc}=await setup(t);
  s.insertParagraph(section,'Alpha');
  s.insertConclusion(section,'Pass');
  s.insertMathBlock(section,'x^2');
  s.pasteExcelTable(section,'A\tB\n1\t2');
  await s.edit({action:'code',section,language:'python',code:'print(1)'});
  for(const extensionName of ['Simulation','Layout','Custom']){
    const result=s.ic({action:'record',section,input:{type:'sim',extensionName,fields:{Module:'ADC'}}});
    assert.ok(result.ok,result.message);
  }
  const blocks=s.insertImage(section,'plot.png',undefined,Buffer.from('plot')).state.sections[0]!.blocks;
  const original=s.imagePath(doc)!;
  const ids=blocks.map(b=>b.id);
  assert.ok((await s.edit({action:'collectTags',ids,cut:false})).ok);
  const target=(await s.projectAt(storageParent(t),'Destination')).state.activeProjectId!;
  const dest=s.createDocument('Blank').state.activeDocumentId!;
  const result=await s.edit({action:'pasteTags'});
  assert.ok(result.ok,result.message);
  const row=result.state.sections[0]!;
  assert.equal(row.number,'');
  assert.deepEqual(row.blocks.map(b=>b.kind),blocks.map(b=>b.kind));
  assert.ok(row.blocks.every(b=>!ids.includes(b.id)));
  const copy=s.imagePath(dest)!;
  assert.notEqual(copy,original);
  assert.ok(copy.startsWith(s.projectFolder(target)!));
  assert.equal(fs.readFileSync(copy,'utf8'),'plot');
  assert.equal(s.undo().state.sections.length,0);
  assert.equal(s.redo().state.sections[0]!.blocks.length,blocks.length);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(fs.readFileSync(s.imagePath(dest)!,'utf8'),'plot');
});

test('cross-project copy remaps references, copies image and script history and leaves source untouched',async t=>{
  const {s,dir,id:source,doc,section}=await setup(t);
  const eq=s.insertMathBlock(section,'x',undefined,true).state.sections[0]!.blocks[0]!;
  s.insertParagraph(section,'See [[eq:'+eq.id+']]');
  s.insertImage(section,'figure.png',undefined,Buffer.from('source image'));
  const script=path.join(dir,'example.py');
  const cmd={action:'record' as const,section,browse:true,input:{type:'script',fields:{Language:'python'}}};
  fs.writeFileSync(script,'print(1)');
  const block=s.ic(cmd,script).state.sections[0]!.blocks.at(-1)!;
  fs.writeFileSync(script,'print(2)');
  s.ic({...cmd,block:block.id},script);
  fs.unlinkSync(script);
  s.ic({action:'record',section,input:{type:'file',fields:{Path:'/temp/results.dat'}}});
  const target=(await s.projectAt(storageParent(t),'Target')).state.activeProjectId!;
  await s.switchProject(source);
  const original=s.imagePath(doc)!;
  const action={action:'copyDocument' as const,source,target,id:doc};
  const res=await s.edit(action);
  assert.ok(res.ok,res.message);
  assert.equal(res.state.activeProjectId,source);
  assert.deepEqual(res.state.documents.map(d=>d.id),[doc]);
  assert.equal((await s.edit({...action,target:source})).ok,false);
  assert.ok((await s.edit(action)).ok);
  assert.ok((await s.edit(action)).ok);
  assert.equal(s.imagePath(doc),original);
  fs.renameSync(original,original+'.offline');
  await s.switchProject(target);
  const reopened=(await s.reopenLibrary()).state;
  assert.deepEqual(reopened.documents.map(d=>d.name),['presim','presim - Copy','presim - Copy 2']);
  const copy=reopened.documents[0]!.id;
  assert.notEqual(copy,doc);
  const cloned=s.openDocument(copy).state.sections[0]!;
  assert.notEqual(cloned.id,section);
  assert.notEqual(cloned.blocks[0]!.id,eq.id);
  assert.equal(cloned.blocks[1]!.text,'See [[eq:'+cloned.blocks[0]!.id+']]');
  assert.ok(s.imagePath(copy)!.startsWith(s.projectFolder(target)!));
  assert.equal(fs.readFileSync(s.imagePath(copy)!,'utf8'),'source image');
  const newScript=cloned.blocks.find(b=>b.kind==='script')!;
  assert.equal(s.previewScript(newScript.id,0,false),'print(1)');
  assert.equal(s.previewScript(newScript.id,1,false),'print(2)');
  const {project}=s.getActiveDocumentAndProject()!;
  assert.ok(validateProject(project).valid);
  assert.ok(Object.values(project.files).some(f=>f.originalPath==='/temp/results.dat'));
});

test('cross-project copy leaves no destination files or document after a damaged attachment',async t=>{
  const {s,dir,id:source,doc,section}=await setup(t);
  // Batch imports can create several files in the same millisecond.
  const now=Date.now();
  const clock=t.mock.method(Date,'now',()=>now);
  s.insertImage(section,'first.png',undefined,Buffer.from('good'));
  const last=s.insertImage(section,'last.png',undefined,Buffer.from('test')).state.sections[0]!.blocks.at(-1)!;
  clock.mock.restore();
  assert.ok(validateProject(s.getActiveDocumentAndProject()!.project).valid);
  fs.writeFileSync(s.imagePath(doc,last.id)!,'oops');
  const created=await s.projectAt(dir,'Target');
  assert.ok(created.ok,created.message);
  const target=created.state.activeProjectId!;
  await s.switchProject(source);
  const res=await s.edit({action:'copyDocument',id:doc,source,target});
  assert.equal(res.ok,false);
  assert.equal(res.state.projects.find(p=>p.id===target)!.documentCount,0);
  assert.deepEqual(fs.readdirSync(path.join(s.projectFolder(target)!,'files')),[]);
});

test('free drag splits blocks, rebuilds parents, moves folded branches and supports undo and redo',async t=>{
  const {s,section}=await setup(t);
  s.insertParagraph(section,'Intro');
  const next=s.insertSection({parentSectionId:null,level:1,titleText:'Next'}).state.sections[1]!.id;
  s.insertParagraph(next,'First');
  const tail=s.insertParagraph(next,'Last').state.sections[1]!.blocks[1]!.id;
  const child=s.insertSection({parentSectionId:next,level:2,titleText:'Child'}).state.sections[2]!.id;
  s.insertParagraph(child,'Child text');
  const move=(source:string,before:string|null,folded=false)=>s.ic({action:'dragHeading',source,before,folded}).state;
  const split=move(section,tail);
  assert.deepEqual(split.sections.map(x=>x.blocks.map(b=>b.text)),[['Intro'],['First'],['Last'],['Child text']]);
  assert.deepEqual(split.outline.map(x=>x.number),['1','2','2.1']);
  assert.equal(s.undo().state.sections[0]!.id,section);
  assert.equal(s.redo().state.sections[2]!.id,section);
  const branch=move(section,next,true);
  assert.deepEqual(branch.outline.map(x=>x.sectionId),[section,child,next]);
  assert.equal(branch.sections[2]!.blocks[0]!.text,'Child text');
  assert.equal(move(child,section).outline[0]!.level,2);
  assert.ok((await s.reopenLibrary()).ok);
  assert.equal(s.getState().outline[0]!.level,2);
  assert.equal(s.getState().outline[0]!.number,'0.1');
  assert.equal(s.getState().outline[1]!.number,'1');
  assert.equal(s.getState().statusBar.sectionCount,3);
  assert.equal(s.getState().sections[0]!.blocks[0]!.text,'Intro');
});

test('Markdown imports editable notebook tags, manages local images and survives reopening and re-export',async t=>{
  const {s,dir}=await setup(t);
  const file=path.join(dir,'demo.md'),pic=path.join(dir,'波 形.png');
  const png=Buffer.from('89504e470d0a1a0a','hex');
  fs.writeFileSync(pic,png);
  fs.writeFileSync(file,'\ufeff'+['# ADC 设计','## Test $x$','**Gain** *phase* ~~old~~ <u>target</u> <span style="color:#ff0000">red</span> $x_1$',
    '','1. A','2. B','','$$','x^2','$$','```py','# comment','print(1)','```','| Name | Value |','| --- | ---: |','| A\\|B | 42 |',
    '![Wave](波%20形.png)','### Next','> **Conclusion**  ','> OK'].join('\r\n'));
  const result=await s.importMarkdown(file);
  assert.ok(result.ok,result.message);
  const {document,project}=s.getActiveDocumentAndProject()!;
  assert.equal(document.name,'ADC 设计');
  assert.ok(validateProject(project).valid);
  assert.deepEqual(result.state.outline.map(o=>o.number),['1','1.1']);
  const blocks=result.state.sections[0]!.blocks;
  assert.deepEqual(blocks.map(b=>b.kind),['paragraph','paragraph','math','code','table','image']);
  assert.match(blocks[0]!.html,/<strong>Gain/);
  assert.match(blocks[0]!.html,/color:#ff0000/);
  assert.match(blocks[0]!.html,/katex/);
  assert.equal(result.state.sections[1]!.blocks[0]!.kind,'conclusion');
  const code=document.blocks[blocks[3]!.id]!,table=document.blocks[blocks[4]!.id]!;
  assert.ok(code.kind==='code'&&code.language==='python'&&code.code.startsWith('# comment'));
  assert.ok(table.kind==='table'&&table.rows[0]![0]!.text==='A|B');
  fs.unlinkSync(pic);
  assert.deepEqual(fs.readFileSync(s.imagePath(document.id)!),png);
  assert.ok((await s.reopenLibrary()).ok);
  const out=path.join(dir,'roundtrip.md');
  writeMarkdown(document,project,out,id=>s.imagePath(document.id,id));
  assert.ok(fs.readFileSync(out,'utf8').includes('> **Annotation**'));
  const again=await s.importMarkdown(out);
  assert.ok(again.ok,again.message);
  assert.equal(s.getActiveDocumentAndProject()!.document.name,'ADC 设计 (2)');
  assert.equal(again.state.sections[1]!.blocks[0]!.kind,'conclusion');
  assert.equal(again.state.sections[1]!.blocks[0]!.text,'OK');
  assert.deepEqual(again.state.sections[0]!.blocks.map(b=>b.kind),blocks.map(b=>b.kind));
});

test('Markdown failures leave the project intact, unavailable image paths stay text and raw HTML is inert',async t=>{
  const {s,dir,doc}=await setup(t);
  const file=path.join(dir,'notes.md');
  for(const data of ['',Buffer.from([0xff,0x00])]){
    fs.writeFileSync(file,data);
    assert.equal((await s.importMarkdown(file)).ok,false);
    assert.equal(s.getState().activeDocumentId,doc);
    assert.equal(s.getState().documents.length,1);
  }
  fs.writeFileSync(file,'Text before\n# A\n![missing](missing.png)\n![remote](https://example.invalid/photo.png)\n# B\n<script>alert(1)</script>');
  const imported=await s.importMarkdown(file);
  assert.ok(imported.ok);
  assert.match(imported.message!,/text: 2/);
  assert.equal(imported.state.sections[0]!.blocks[0]!.text,'Text before');
  assert.deepEqual(imported.state.outline.map(o=>o.number),['1','2']);
  assert.doesNotMatch(imported.state.sections[2]!.blocks[0]!.html,/<script>/);
  assert.equal(imported.state.sections[1]!.blocks[1]!.kind,'paragraph');
});

test('large documents omit display markup from UI state without losing math, edits or exports',async t=>{
  const {s,dir}=await setup(t);
  const pathIn=path.join(dir,'bulk.md');
  const equations=Array.from({length:81},(_,i)=>'$$\\frac{x_{'+i+'}}{y}$$');
  fs.writeFileSync(pathIn,['# Bulk','## Start','Text $x_1$',...equations].join('\n\n'));
  const {state}=await s.importMarkdown(pathIn);
  assert.equal(state.windowed,true);
  const blocks=state.sections[0]!.blocks;
  assert.equal(blocks.length,82);
  assert.ok(blocks.slice(1).every(b=>b.kind==='math'&&b.html===''&&b.tex));
  assert.match(blocks[0]!.html,/katex/);
  const edited=s.updateBlockInlineText(blocks[0]!.id,'body','Revised $x_2$');
  assert.match(edited.state.sections[0]!.blocks[0]!.html,/Revised/);
  assert.doesNotMatch(s.undo().state.sections[0]!.blocks[0]!.html,/Revised/);
  assert.ok(s.redo().ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const out=path.join(dir,'bulk-out.md');
  writeMarkdown(document,project,out,()=>null);
  assert.equal(fs.readFileSync(out,'utf8').split('\\frac').length-1,81);
  assert.equal(renderDocumentForPrint(document,project).html.split('class="katex-display"').length-1,81);
  const reopened=(await s.reopenLibrary()).state;
  assert.equal(reopened.sections[0]!.blocks.at(-1)!.tex,blocks.at(-1)!.tex);
});

test('table math preserves editable TeX in headers and cells across save, PDF and sized Markdown',async t=>{
  const {s,dir,section}=await setup(t);
  const original=s.pasteExcelTable(section,'$A_0$\tNote\nGain $x$\t<test>\n$$x^2$$\t$5').state.sections[0]!.blocks[0]!;
  assert.match(original.cellMath!['-1:0']!,/katex/);
  assert.match(original.cellMath!['0:0']!,/Gain .*katex/);
  assert.match(original.cellMath!['1:0']!,/katex-display/);
  assert.equal(original.cellMath!['1:1'],undefined);
  assert.ok(s.updateTableCellText(original.id,-1,0,'$V_{ref}$').ok);
  assert.ok(s.updateTableCellText(original.id,0,0,'$\\sqrt{kT/C}$').ok);
  assert.ok((await s.edit({action:'resize',section,block:original.id,size:{kind:'table',columnWidthsPx:[140,120],rowHeightsPx:[32,48,48]}})).ok);
  assert.ok((await s.reopenLibrary()).ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const pdf=renderDocumentForPrint(document,project).html;
  assert.match(pdf,/<th><span class="katex"/);
  assert.match(pdf,/<td><span data-display-tex="x\^2"><span class="katex-display"/);
  assert.match(pdf,/&lt;test&gt;/);
  assert.ok(pdf.includes('KaTeX_Main'));
  assert.match(pdf,/<path d="[^"]+"/);
  assert.doesNotMatch(pdf,/<path d="[^"]*<br/);
  assert.match(pdf,/\.adcn-table td\{border:1px solid #000/);
  assert.doesNotMatch(pdf,/url\(fonts\//);
  const out=path.join(dir,'cell-math.md');
  writeMarkdown(document,project,out,()=>null);
  const md=fs.readFileSync(out,'utf8');
  assert.ok(md.includes('$V_{ref}$')&&md.includes('$\\sqrt{kT/C}$'));
  assert.doesNotMatch(md,/class="katex/);
  const again=await s.importMarkdown(out);
  assert.match(again.state.sections[0]!.blocks[0]!.cellMath!['0:0']!,/katex/);
});

test('invalid or unchanged table edits preserve redo and document identity',async t=>{
  const {s,section}=await setup(t);
  const {id}=s.pasteExcelTable(section,'A\tB\nx\ty').state.sections[0]!.blocks[0]!;
  assert.ok(s.updateTableCellText(id,0,0,'changed').ok);
  assert.ok(s.undo().ok);
  const before=s.getActiveDocumentAndProject()!.document;
  for(const [row,col] of [[-2,0],[1,0],[0,2],[-1,-1],[0.5,0],[0,0.5],[NaN,0],[0,Infinity]] as const)
    assert.equal(s.updateTableCellText(id,row,col,'bad').code,'INVALID');
  assert.ok(s.updateTableCellText(id,-1,0,'A').ok);
  assert.ok(s.updateTableCellText(id,0,0,'x').ok);
  assert.ok((await s.edit({action:'replace',hits:[{id,row:0,col:0,start:0,value:'x'}],replacement:'x'})).ok);
  assert.equal(s.getActiveDocumentAndProject()!.document,before);
  assert.equal(s.redo().state.sections[0]!.blocks[0]!.rows![0]![0]!.text,'changed');
});

test('replace rejects malformed, overlapping and stale hits atomically',async t=>{
  const {s,section}=await setup(t);
  const {id}=s.pasteExcelTable(section,'A\tB\nxxx\ty').state.sections[0]!.blocks[0]!;
  const before=s.getActiveDocumentAndProject()!.document;
  const first={id,row:-1,col:0,start:0,value:'A'};
  const cell={id,row:0,col:0,start:0,value:'xx'};
  for(const tail of [[{...cell,start:0.5}],[{...cell,start:NaN}],[cell,{...cell,start:1}],
    [{...cell,value:'old'}],[{...first,id:section,value:'Setup'}]]){
    const result=await s.edit({action:'replace',hits:[first,...tail],replacement:'new'});
    assert.equal(result.code,'INVALID');
    assert.equal(s.getActiveDocumentAndProject()!.document,before);
  }
});

test('table search protects TeX and keeps raw offsets for following text',async t=>{
  const {s,section}=await setup(t);
  const text='Gain $Gain$ Gain';
  const block=s.pasteExcelTable(section,'A\tB\n'+text+'\ty').state.sections[0]!.blocks[0]!;
  assert.match(block.cellMath!['0:0']!,/data-math-length="6"/);
  const replace=(start:number)=>s.edit({action:'replace',replacement:'DC',
    hits:[{id:block.id,row:0,col:0,value:'Gain',start}]});
  assert.equal((await replace(6)).code,'INVALID');
  assert.equal((await replace(12)).state.sections[0]!.blocks[0]!.rows![0]![0]!.text,'Gain $Gain$ DC');
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.rows![0]![0]!.text,text);
});

test('drag disjoint blocks in reading order across sections, copy at index zero and preserve clipboard',async t=>{
  const {s,section}=await setup(t);
  for(const text of ['A','B','C','D'])s.insertParagraph(section,text);
  const next=s.insertSection({parentSectionId:null,level:1,titleText:'Next'}).state.sections[1]!.id;
  s.insertParagraph(next,'E');
  const [a,b,c]=s.getState().sections[0]!.blocks.map(b=>b.id);
  const ids=[c!,a!];
  const drag=(section:string,index:number,copy=false)=>s.edit({action:'dragBlocks',ids,section,index,copy});
  const text=()=>s.getState().sections.map(sec=>sec.blocks.map(b=>b.text).join(''));
  await s.edit({action:'collectTags',cut:false,ids:[b!]});
  assert.ok((await drag(section,4)).ok);
  assert.deepEqual(text(),['BDAC','E']);
  s.undo();assert.deepEqual(text(),['ABCD','E']);
  s.redo();assert.deepEqual(text(),['BDAC','E']);
  const copied=await drag(next,0,true);
  assert.ok(copied.ok,copied.message);
  assert.deepEqual(text(),['BDAC','ACE']);
  assert.equal(copied.insertedTags!.some(id=>ids.includes(id as typeof ids[number])),false);
  s.undo();assert.deepEqual(text(),['BDAC','E']);
  s.redo();assert.deepEqual(text(),['BDAC','ACE']);
  assert.ok((await drag(next,1)).ok);
  assert.deepEqual(text(),['BD','AACCE']);
  await s.edit({action:'pasteTags',at:next});
  assert.deepEqual(text(),['BD','AACCEB']);
});

test('legacy movement locks allow group drag and a no-op drop keeps redo',async t=>{
  const {s,section}=await setup(t);
  s.insertParagraph(section,'A');s.insertParagraph(section,'B');
  const [a,b]=s.getState().sections[0]!.blocks;
  const drag=(index:number)=>s.edit({action:'dragBlocks',ids:[a!.id,b!.id],section,index,copy:false});
  await s.edit({action:'properties',section,block:b!.id,tags:{...b!.tags,locked:true}});
  s.insertParagraph(section,'C');
  const moved=await drag(3);
  assert.ok(moved.ok);
  assert.deepEqual(moved.state.sections[0]!.blocks.map(b=>b.text),['C','A','B']);
  assert.ok(s.undo().ok);
  assert.ok((await drag(1)).ok);
  assert.equal((await drag(-1)).ok,false);
  assert.ok(s.redo().ok);
});

test('Ctrl drag copies a heading alone or a folded branch with independently identified blocks',async t=>{
  const {s,section}=await setup(t);
  s.insertParagraph(section,'Parent');
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Child'}).state.sections[1]!.id;
  s.insertParagraph(child,'Nested');
  assert.ok(s.insertImage(child,'image.png',undefined,Buffer.from('synthetic')).ok);
  const refs=()=>Object.values(s.getActiveDocumentAndProject()!.project.files)[0]!.referencedByBlockIds.length;
  const copy=(folded:boolean)=>s.ic({action:'dragHeading',source:section,before:null,folded,copy:true});
  assert.equal(copy(false).state.sections[2]!.blocks.length,0);
  assert.equal(s.undo().state.sections.length,2);
  const result=copy(true);
  assert.ok(result.ok,result.message);
  const rows=result.state.sections;
  assert.deepEqual(rows.map(sec=>sec.number),['1','1.1','2','2.1']);
  assert.equal(rows[3]!.blocks[0]!.text,'Nested');
  assert.notEqual(rows[3]!.blocks[0]!.id,rows[1]!.blocks[0]!.id);
  assert.equal(refs(),2);
  assert.equal(s.undo().state.sections.length,2);
  assert.equal(refs(),1);
  assert.equal(s.redo().state.sections[3]!.blocks[0]!.text,'Nested');
  assert.equal((await s.reopenLibrary()).state.sections.length,4);
  assert.equal(refs(),2);
});

test('turn into keeps rich text identity and refuses lossy conversion to code',async t=>{
  const {s,section}=await setup(t);
  const block=s.insertParagraph(section,'Gain $x$').state.sections[0]!.blocks[0]!;
  const convert=(kind:'paragraph'|'code'|'conclusion')=>s.edit({action:'convert',section,block:block.id,kind});
  assert.ok((await convert('conclusion')).ok);
  assert.equal((await convert('code')).ok,false);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.kind,'paragraph');
  const again=s.redo().state.sections[0]!.blocks[0]!;
  assert.equal(again.id,block.id);
  assert.equal(again.text,block.text);
  assert.equal(again.kind,'conclusion');
});

test('promoting a text tag retains inline formatting, following content and undo',async t=>{
  const {s,section}=await setup(t);
  const source='Gain $A$';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  s.insertParagraph(section,'Tail');
  await s.edit({action:'format',block,start:0,end:4,source,format:'bold'});
  const result=await s.edit({action:'body',section,block,source,start:0,end:source.length,
    content:{kind:'heading',level:2,title:source}});
  assert.ok(result.ok,result.message);
  assert.match(result.state.sections[1]!.titleHtml,/<strong>Gain/);
  assert.equal(result.state.sections[1]!.blocks[0]!.text,'Tail');
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.id,block);
  assert.equal(s.redo().state.sections[1]!.titleText,source);
});

test('delete disjoint tags across sections as one undo, preserve copied data and reject stale selections',async t=>{
  const {s,section,doc}=await setup(t);
  for(const text of ['a','b','c','d'])s.insertParagraph(section,text);
  const second=s.insertSection({parentSectionId:null,level:1,titleText:'Next'}).state.sections[1]!.id;
  for(const text of ['x','y'])s.insertParagraph(second,text);
  const initial=s.getState().sections;
  const [a,,c]=initial[0]!.blocks;
  const y=initial[1]!.blocks[1]!;
  const ids=[y.id,a!.id,c!.id];
  const remove={action:'deleteTags' as const,documentId:doc,ids};
  assert.ok((await s.edit({action:'collectTags',ids,cut:false})).ok);
  for(const bad of [{ids:[]},{ids:[...ids,'missing']},{documentId:'another'}]){
    assert.equal((await s.edit({...remove,...bad})).ok,false);
    assert.deepEqual(s.getState().sections,initial);
  }
  const result=await s.edit(remove);
  assert.ok(result.ok,result.message);
  assert.equal(result.state.tagClipboard?.count,3);
  assert.deepEqual(result.state.sections.map(s=>s.blocks.map(b=>b.text)),[['b','d'],['x']]);
  assert.deepEqual(s.undo().state.sections,initial);
  assert.deepEqual(s.redo().state.sections,result.state.sections);
  assert.deepEqual((await s.reopenLibrary()).state.sections,result.state.sections);
});

test('expanded H1 deletion preserves body, nested headings and undo history',async t=>{
  const {s,section,doc}=await setup(t);
  s.insertParagraph(section,'Body');
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Nested'}).state.sections[1]!.id;
  s.insertParagraph(child,'Inner');
  const before=s.insertSection({parentSectionId:null,level:1,titleText:'Keep'}).state.sections;
  const deleted=await s.edit({action:'deleteTags',documentId:doc,ids:[section],headingOnly:[section]});
  assert.ok(deleted.ok,deleted.message);
  const rows=deleted.state.sections;
  assert.deepEqual(rows.map(r=>r.number),['','0.1','1']);
  assert.equal(rows[1]!.id,child);
  assert.deepEqual(rows.flatMap(r=>r.blocks),before.flatMap(r=>r.blocks));
  assert.deepEqual(s.undo().state.sections,before);
  assert.deepEqual(s.redo().state.sections,rows);
});

for(const level of [2,3,4] as const)test('delete H'+level+' alone or with its folded subtree, keeping the next sibling',async t=>{
  const {s,doc,section}=await setup(t);
  const ids=[section];
  for(const depth of [2,3,4] as const){
    const row=s.insertSection({parentSectionId:ids.at(-1)!,level:depth,titleText:'H'+depth}).state.sections.at(-1)!;
    ids.push(row.id);
    s.insertParagraph(row.id,'Body '+depth);
  }
  const before=s.insertSection({parentSectionId:ids[level-2]!,level,titleText:'Sibling'}).state.sections;
  const target=ids[level-1]!;
  const cmd={action:'deleteTags' as const,documentId:doc};
  const single=await s.edit({...cmd,ids:[target],headingOnly:[target]});
  assert.ok(single.ok,single.message);
  const rows=single.state.sections;
  assert.deepEqual(rows.map(r=>[r.id,r.level]),before.filter(r=>r.id!==target).map(r=>[r.id,r.level]));
  assert.deepEqual(rows.flatMap(r=>r.blocks),before.flatMap(r=>r.blocks));
  assert.deepEqual(s.undo().state.sections,before);
  const branch=before.slice(level-1,-1).flatMap(r=>[r.id,...r.blocks.map(b=>b.id)]);
  const folded=await s.edit({...cmd,ids:branch});
  assert.ok(folded.ok,folded.message);
  assert.deepEqual(folded.state.sections.map(r=>r.id),[...ids.slice(0,level-1),before.at(-1)!.id]);
  assert.deepEqual(s.undo().state.sections,before);
  assert.deepEqual(s.redo().state.sections,folded.state.sections);
});

test('delete a branch and another block once, restore nesting, order and file references',async t=>{
  const {s,section,doc}=await setup(t);
  const child=s.insertSection({parentSectionId:section,level:2,titleText:'Nested'}).state.sections[1]!.id;
  s.insertImage(child,'test.png',undefined,Buffer.from('synthetic'));
  const next=s.insertSection({parentSectionId:null,level:1,titleText:'Keep'}).state.sections[2]!.id;
  s.insertParagraph(next,'remove');
  const before=s.insertParagraph(next,'keep').state.sections;
  const image=before[1]!.blocks[0]!.id;
  const ids=[section,child,image,image,before[2]!.blocks[0]!.id];
  const refs=()=>Object.values(s.getActiveDocumentAndProject()!.project.files)[0]!.referencedByBlockIds;
  const remove={action:'deleteTags' as const,documentId:doc,ids};
  assert.equal((await s.edit({...remove,ids:[section,child]})).ok,false);
  assert.deepEqual(s.getState().sections,before);
  const deleted=await s.edit(remove);
  assert.ok(deleted.ok,deleted.message);
  assert.deepEqual(deleted.state.sections.map(s=>s.number),['1']);
  assert.equal(deleted.state.sections[0]!.blocks[0]!.text,'keep');
  assert.deepEqual(refs(),[]);
  assert.deepEqual(s.undo({documentId:doc,revision:deleted.state.documents[0]!.revision}).state.sections,before);
  assert.deepEqual(refs(),[image]);
  assert.deepEqual(s.redo().state.sections,deleted.state.sections);
});

test('table formatting, cross-header merges, templates, PDF and Markdown preserve logical cells',async t=>{
  const {s,section,dir}=await setup(t);
  const grid=s.pasteExcelTable(section,'A\tB\tC\n"two\nlines"\t$x$\tTail\nD\tE\tF').state.sections[0]!.blocks[0]!;
  const keys=['0:1','-1:0','0:0','-1:1'];
  const {cleanCellStyle}=await import('../../src/tables');
  for(let pt=6;pt<=24;pt+=2){
    const size=pt*4/3;
    assert.equal(cleanCellStyle({size}).size,size);
  }
  assert.equal(cleanCellStyle({size:12.1}).size,undefined);
  for(const align of ['left','center','right'] as const){
    const legacy={align,vertical:'bottom'};
    assert.deepEqual(cleanCellStyle(legacy),{align});
  }
  const edit=(change:import('../../src/tables').CellAction)=>s.edit({action:'cells',section,block:grid.id,keys,change});
  assert.ok((await edit({op:'style',style:{bold:true,color:'#ff0000',fill:'#dbeafe',align:'center',size:16}})).ok);
  const merged=await edit({op:'merge'});
  assert.ok(merged.ok,merged.message);
  assert.equal(merged.state.sections[0]!.blocks[0]!.headers![0],'A\nB\ntwo\nlines\n$x$');
  assert.equal(s.updateTableCellText(grid.id,0,1,'hidden').ok,false);
  assert.ok((await s.reopenLibrary()).ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const html=renderDocumentForPrint(document,project).html;
  assert.match(html,/rowspan="2" colspan="2" style="[^"]*background-color:#dbeafe;text-align:center;font-size:16px/);
  assert.match(html,/two<br \/>lines/);
  const template=extractSectionSubtreeTemplate(document,[section],'section',{templateId:'t' as TemplateId,name:'Test'});
  const clean=template.blocks[grid.id]!;
  assert.ok(clean.kind==='table');
  assert.equal(clean.headers[0],'A\nB');
  assert.doesNotMatch(JSON.stringify(clean),/two|Tail/);
  const pathMd=path.join(dir,'spans.md');
  writeMarkdown(document,project,pathMd,()=>null);
  const again=await s.importMarkdown(pathMd);
  const imported=again.state.sections[0]!,table=imported.blocks[0]!;
  assert.equal(table.cellStyles!['-1:0']!.align,'center');
  assert.equal(table.cellStyles!['-1:0']!.fill,'#dbeafe');
  assert.equal(table.spans!['-1:0']!.rows,2);
  assert.equal(table.rows![0]![2]!.text,'Tail');
  const split=await s.edit({action:'cells',section:imported.id,block:table.id,keys:['-1:0'],change:{op:'split'}});
  const result=split.state.sections[0]!.blocks[0]!;
  assert.deepEqual(result.headers,grid.headers);
  assert.deepEqual(result.rows![0]!.map(c=>c.text),['two\nlines','$x$','Tail']);
});

test('table operations reject partial rectangles, invalid colors and stale addresses without changing history',async t=>{
  const {s,section}=await setup(t);
  const grid=s.pasteExcelTable(section,'A\tB\nC\tD').state.sections[0]!.blocks[0]!;
  const edit=(keys:string[],change:import('../../src/tables').CellAction)=>s.edit({action:'cells',section,block:grid.id,keys,change});
  const initial=s.getActiveDocumentAndProject()!.document;
  assert.equal((await edit(['-1:0','0:1'],{op:'merge'})).ok,false);
  assert.equal((await edit(['0:0','0:4'],{op:'style',style:{bold:true}})).ok,false);
  assert.equal((await edit(['0:0'],{op:'style',style:{color:'red;display:none'}})).ok,false);
  assert.equal(s.getActiveDocumentAndProject()!.document,initial);
  assert.ok((await edit(['0:0','0:1'],{op:'merge'})).ok);
  assert.ok(s.updateTableCellText(grid.id,0,0,'edited\nresult').ok);
  const split=await edit(['0:0'],{op:'split'});
  assert.deepEqual(split.state.sections[0]!.blocks[0]!.rows![0]!.map(c=>c.text),['edited\nresult','']);
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.spans!['0:0']!.cols,2);
  assert.equal(s.redo().state.sections[0]!.blocks[0]!.spans,undefined);
});

test('inserting tracks preserves addresses, sizes and split text through crossing spans',async t=>{
  const {s,section}=await setup(t);
  const grid=s.pasteExcelTable(section,'A\tB\tC\n1\t2\t3\n4\t5\t6').state.sections[0]!.blocks[0]!;
  const block=grid.id;
  const edit=async(keys:string[],change:import('../../src/tables').CellAction)=>{
    const result=await s.edit({action:'cells',section,block,keys,change});
    assert.ok(result.ok,result.message);
    return result.state.sections[0]!.blocks[0]!;
  };
  await s.edit({action:'resize',section,block,size:{kind:'table',columnWidthsPx:[50,60,70],rowHeightsPx:[25,30,35]}});
  await edit(['1:2'],{op:'style',style:{align:'right'}});
  await edit(['-1:0','-1:1','0:0','0:1'],{op:'merge'});
  await edit(['0:2'],{op:'insert',side:'above'});
  const expanded=await edit(['2:0'],{op:'insert',side:'right'});
  assert.deepEqual(expanded.size,{kind:'table',columnWidthsPx:[50,50,60,70],rowHeightsPx:[25,30,30,35]});
  assert.equal(expanded.spans!['-1:0']!.cols,3);
  assert.equal(expanded.spans!['-1:0']!.rows,3);
  assert.equal(expanded.cellStyles!['2:3']!.align,'right');
  assert.equal(s.undo().state.sections[0]!.blocks[0]!.headers!.length,3);
  assert.ok(s.redo().ok);
  assert.ok((await s.reopenLibrary()).ok);
  const split=await edit(['-1:0'],{op:'split'});
  assert.deepEqual(split.headers,['A','','B','C']);
  assert.deepEqual(split.rows!.map(row=>row.map(c=>c.text)),[['','','',''],['1','','2','3'],['4','','5','6']]);
  const top=await edit(['-1:0'],{op:'insert',side:'above'});
  assert.deepEqual(top.headers,['','','','']);
  assert.deepEqual(top.rows![0]!.map(c=>c.text),split.headers);
  assert.equal(new Set(top.rows!.flat().map(c=>c.id)).size,16);
});

test('engineering grid persists formulas, coordinate preference and conditional rules across save and export',async t=>{
  const {s,section,dir}=await setup(t);
  const original=s.pasteExcelTable(section,'A\tB\tTotal\n1mV\t2mV\t=SUM(A2:B2)').state.sections[0]!.blocks[0]!;
  const block=original.id;
  assert.ok((await s.edit({action:'properties',section,block,tags:{labels:[],showCoordinates:true}})).ok);
  const act=(change:import('../../src/tables').CellAction)=>s.edit({action:'cells',section,block,keys:['0:0','0:1','0:2'],change});
  assert.ok((await act({op:'style',style:{engineering:true}})).ok);
  assert.ok((await act({op:'rule',rule:{a:'2mV',b:'',op:'>',color:'#ffeeaa'}})).ok);
  const view=(await s.reopenLibrary()).state.sections[0]!.blocks[0]!;
  assert.equal(view.tags.showCoordinates,true);
  assert.equal(view.computed!.display['0:2'],'0.003 V');
  const {document,project}=s.getActiveDocumentAndProject()!;
  const html=renderDocumentForPrint(document,project).html;
  assert.match(html,/0\.003 V/);
  assert.doesNotMatch(html,/grid-axes|data-rule/);
  const md=path.join(dir,'calc.md');
  writeMarkdown(document,project,md,()=>null);
  const imported=(await s.importMarkdown(md)).state.sections[0]!.blocks[0]!;
  assert.equal(imported.computed!.display['0:2'],'0.003 V');
  assert.deepEqual(imported.computed!.fills,{'0:2':'#ffeeaa'});
});

test('text size keeps mixed formatting and TeX through history, PDF and Markdown',async t=>{
  const {s,section,dir}=await setup(t);
  const source='A $x$ Gain and offset';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  const cmd={action:'format' as const,source,block,start:6,end:10};
  const size=(n?:number)=>s.edit({...cmd,format:'font-size',size:n});
  assert.ok((await s.edit({...cmd,format:'color',color:'#ff0000'})).ok);
  assert.ok((await s.edit({...cmd,format:'background',color:'#ffff00'})).ok);
  assert.ok((await size(22)).ok);
  assert.equal((await size(100)).ok,false);
  assert.equal((await size(12.5)).ok,false);
  const view=(await s.reopenLibrary()).state.sections[0]!.blocks[0]!;
  assert.match(view.html,/font-size:22px.*Gain/);
  assert.ok(view.formatRuns?.some(([a,b,n])=>a===6&&b===10&&n.includes('font-size:22px')));
  assert.ok((await size()).ok);
  assert.doesNotMatch(s.getState().sections[0]!.blocks[0]!.html,/font-size:22px/);
  assert.match(s.undo().state.sections[0]!.blocks[0]!.html,/font-size:22px/);
  assert.ok(s.redo().ok);assert.ok(s.undo().ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  assert.match(renderDocumentForPrint(document,project).html,/font-size:22px.*Gain/);
  const target=path.join(dir,'size.md');
  writeMarkdown(document,project,target,()=>null);
  const imported=await s.importMarkdown(target);
  assert.match(imported.state.sections[0]!.blocks[0]!.html,/color:#ff0000;background:#ffff00;font-size:22px.*Gain/);
});

test('resave all equation tags validates, normalizes and persists once without changing prose',async t=>{
  const {dir,s,id,doc,section}=await setup(t);
  s.insertParagraph(section,'Text $x$');
  s.insertMathBlock(section,'x',undefined,true);
  s.insertMathBlock(section,'y');
  s.insertMathBlock(section,'z');
  await s.saveNow();
  const file=path.join(dir,'projects',id+'.json');
  const disk=()=>JSON.parse(fs.readFileSync(file,'utf8'));
  const data=disk(),before=data.documents[doc],ids=before.sections[section].blockIds;
  before.blocks[ids[1]].tex=' （x，y） ';
  before.blocks[ids[3]].tex='\\frac{';
  fs.writeFileSync(file,JSON.stringify(data));
  await s.reopenLibrary();
  assert.ok(s.openDocument(doc).ok);
  const result=await s.resaveEquations(doc);
  assert.ok(result.ok,result.message);
  assert.equal(result.saved,2);
  assert.equal(result.skipped,1);
  const after=disk().documents[doc];
  assert.equal(after.revision,before.revision+1);
  assert.equal(after.blocks[ids[1]].tex,'(x,y)');
  assert.equal(after.blocks[ids[1]].tags.numberEquation,true);
  assert.equal(after.blocks[ids[2]].revision,before.blocks[ids[2]].revision+1);
  for(const i of [0,3])assert.deepEqual(after.blocks[ids[i]],before.blocks[ids[i]]);
  assert.ok(s.undo().ok);
  assert.equal(s.getState().sections[0]?.blocks[1]?.tex,' （x，y） ');
});

test('inline equations in Text tags normalize Chinese punctuation on edit and resave',async t=>{
  const {dir,s,id,doc,section}=await setup(t);
  s.insertParagraph(section,'说明（中文），$f（x，y）·z$');
  const blkId=s.getState().sections[0]!.blocks[0]!.id;
  assert.equal(s.getState().sections[0]!.blocks[0]!.text,'说明（中文），$f(x,y).z$');
  assert.ok(s.updateBlockInlineText(blkId,'body','更新（中文）：$a；b，【c】$').ok);
  assert.equal(s.getState().sections[0]!.blocks[0]!.text,'更新（中文）：$a;b,[c]$');
  await s.saveNow();
  // Simulate legacy saved Text block containing Chinese punctuation inside a math node.
  const file=path.join(dir,'projects',id+'.json');
  const disk=()=>JSON.parse(fs.readFileSync(file,'utf8'));
  const data=disk();
  data.documents[doc].blocks[blkId].nodes=[
    {kind:'text',text:'旧文档（保留）：'},
    {kind:'math',tex:'V_{ref}（1，2）',display:false},
  ];
  fs.writeFileSync(file,JSON.stringify(data));
  await s.reopenLibrary();
  assert.ok(s.openDocument(doc).ok);
  // Even before resave, rendered HTML must not contain Chinese punctuation inside the math node.
  assert.doesNotMatch(s.getState().sections[0]!.blocks[0]!.html,/（1，2）/);
  const resaved=await s.resaveEquations(doc);
  assert.ok(resaved.ok,resaved.message);
  assert.equal(resaved.saved,1);
  assert.equal(disk().documents[doc].blocks[blkId].nodes[1].tex,'V_{ref}(1,2)');
  assert.equal(disk().documents[doc].blocks[blkId].nodes[0].text,'旧文档（保留）：');
});

test('global equation wrap overrides legacy flags in export without changing saved tags',async t=>{
  const {s,section}=await setup(t);
  s.insertMathBlock(section,'a=b',undefined,false,false);
  s.insertMathBlock(section,'b=c',undefined,false,true);
  const original=s.getActiveDocumentAndProject()!.document;
  for(const enabled of [true,false]){
    const blocks=Object.values(s.getExportSnapshot(enabled)!.document.blocks);
    assert.equal(blocks.length,2);
    assert.ok(blocks.every(block=>block.tags.wrapEquation===enabled));
  }
  assert.deepEqual(Object.values(original.blocks).map(b=>b.tags.wrapEquation),[false,true]);
});

test('math tag wrapEquation defaults to enabled for long equations and toggles cleanly across reopen',async t=>{
  const {s,section,doc}=await setup(t);
  const raw='{\\omega}_{p1}=\\frac{1}{{\\alpha}_{1}}=\\frac{1}{{R}_{o1}{C}_{1}+{R}_{o2}{C}_{Ltot}+{R}_{z}{C}_{c}+{C}_{c}\\left({R}_{o1}+{R}_{o2}+{g}_{m2}{R}_{o1}{R}_{o2}\\right)}\\approx\\frac{1}{{g}_{m2}{R}_{o2}\\cdot{R}_{o1}{C}_{c}}';
  s.insertMathBlock(section,raw);
  const blk=s.getState().sections[0]!.blocks[0]!;
  assert.equal(blk.tags.wrapEquation,true);
  assert.doesNotMatch(blk.html,/mtable/,'projection preserves natural width until the display is mounted');
  const naturalHtml=blk.html;
  const unwrapped=await s.edit({action:'properties',section,block:blk.id,tags:{...blk.tags,wrapEquation:false}});
  assert.ok(unwrapped.ok,unwrapped.message);
  const afterBlk=unwrapped.state.sections[0]!.blocks[0]!;
  assert.equal(afterBlk.tags.wrapEquation,false);
  assert.equal(afterBlk.tex,raw,'original TeX source stays untouched');
  assert.equal(afterBlk.html,naturalHtml);
  assert.doesNotMatch(afterBlk.html,/mtable/,'disabling wrapEquation restores single-line layout');
  await s.saveNow();
  await s.reopenLibrary();
  assert.ok(s.openDocument(doc).ok);
  assert.equal(s.getState().sections[0]!.blocks[0]!.tags.wrapEquation,false);
  assert.doesNotMatch(s.getState().sections[0]!.blocks[0]!.html,/mtable/);
});

test('merge and split Text tags preserve marks, math, order and single-step history',async t=>{
  const {s,doc,section}=await setup(t);
  const blocks=()=>s.getState().sections[0]!.blocks;
  const values=()=>blocks().map(b=>b.text);
  const edit=(action:'mergeText'|'splitText',...ids:string[])=>s.edit({action,documentId:doc,ids});
  s.insertParagraph(section,'Gain $x$');
  s.insertParagraph(section,'Middle');
  s.insertParagraph(section,'Noise');
  const [a,b,c]=blocks().map(x=>x.id) as [string,string,string];
  assert.ok((await s.edit({action:'format',block:a,format:'bold',source:'Gain $x$',start:0,end:4})).ok);
  assert.ok((await edit('mergeText',c,a)).ok);
  assert.deepEqual(values(),['Gain $x$\nNoise','Middle']);
  assert.match(blocks()[0]!.html!,/<strong>Gain/);
  assert.ok(s.undo().ok);assert.deepEqual(blocks().map(x=>x.id),[a,b,c]);
  assert.ok(s.redo().ok);
  assert.ok((await edit('splitText',a)).ok);
  assert.deepEqual(values(),['Gain $x$','Noise','Middle']);
  assert.match(blocks()[0]!.html!,/<strong>Gain/);
  assert.ok(s.undo().ok);assert.deepEqual(values(),['Gain $x$\nNoise','Middle']);
  assert.ok(s.redo().ok);
  assert.equal((await edit('splitText',b)).ok,false);
  assert.equal((await edit('mergeText',a,section)).ok,false);
  assert.ok(s.updateBlockInlineText(b,'body','First\n\nSecond\nThird').ok);
  assert.ok((await edit('splitText',b)).ok);
  assert.ok((await s.saveNow()).ok);await s.reopenLibrary();s.openDocument(doc);
  assert.deepEqual(values(),['Gain $x$','Noise','First','Second','Third']);
});


for(const level of [2,3,4] as const)test('H'+level+' tool drop keeps exact block boundary and level',async t=>{
  const {s,doc,section}=await setup(t);
  s.insertParagraph(section,'Above');
  const below=s.insertParagraph(section,'Below').state.sections[0]!.blocks[1]!.id;
  const original=s.insertSection({parentSectionId:null,level:1,titleText:'Last'}).state.sections;
  const drop=(before:string|null)=>s.ic({action:'insertHeading',level,documentId:doc,before});
  const result=drop(below);
  assert.ok(result.ok,result.message);
  const rows=result.state.sections;
  assert.deepEqual(rows.map(r=>[r.level,r.titleText,...r.blocks.map(b=>b.text)]),
    [[1,'Setup','Above'],[level,'New section','Below'],[1,'Last']]);
  assert.deepEqual(s.undo().state.sections,original);
  assert.deepEqual(s.redo().state.sections,rows);
  assert.deepEqual(drop(section).state.sections[0]!.level,level);
  assert.deepEqual(drop(null).state.sections.at(-1)!.level,level);
});

test('H1 tool drop splits at the indicated block, renumbers descendants and undoes as one step',async t=>{
  const {s,doc,section}=await setup(t);
  s.insertParagraph(section,'Above');
  const below=s.insertParagraph(section,'Below').state.sections[0]!.blocks[1]!.id;
  s.insertSection({parentSectionId:section,level:2,titleText:'Nested'});
  s.insertSection({parentSectionId:null,level:1,titleText:'Last'});
  const drop=(before:string|null)=>s.ic({action:'insertHeading',level:1,documentId:doc,before});
  const read=()=>s.getState().sections.map(x=>[x.number,x.titleText,...x.blocks.map(b=>b.text)]);
  const original=read();
  assert.ok(drop(below).ok);
  const expected=[['1','Setup','Above'],['2','New section','Below'],['2.1','Nested'],['3','Last']];
  assert.deepEqual(read(),expected);
  assert.ok(s.undo().ok);assert.deepEqual(read(),original);
  assert.ok(s.redo().ok);assert.deepEqual(read(),expected);
  assert.equal(drop('missing').ok,false);assert.deepEqual(read(),expected);
  assert.ok(drop(section).ok);assert.deepEqual(read()[0],['1','New section']);
  assert.ok(s.undo().ok);
  assert.ok(drop(null).ok);assert.deepEqual(read().at(-1),['4','New section']);
  assert.ok(s.undo().ok);assert.ok((await s.saveNow()).ok);
  await s.reopenLibrary();s.openDocument(doc);assert.deepEqual(read(),expected);
});


test('Conditional fills in Word match PDF and fall back to manual fill',async t=>{
  const {s,section,dir}=await setup(t);
  const table=s.pasteExcelTable(section,'A\tB\n7\t1').state.sections[0]!.blocks.find(b=>b.kind==='table')!;
  const cells={action:'cells' as const,section,block:table.id,keys:['0:0','0:1']};
  assert.ok((await s.edit({...cells,change:{op:'style',style:{fill:'#abc123'}}})).ok);
  assert.ok((await s.edit({...cells,change:{op:'rule',rule:{op:'>',a:'5',b:'',color:'#00897b'}}})).ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const file=path.join(dir,'fills.docx');
  writeWord(document,project,file,()=>null);
  const xml=(await wordParts(file)).get('word/document.xml')!.toString();
  const html=renderDocumentForPrint(document,project).html;
  for(const color of ['00897B','ABC123']){
    assert.equal(xml.split('w:fill="'+color+'"').length,2);
    assert.ok(html.toUpperCase().includes('#'+color));
  }
});

test('Word and PDF export black default text and retain explicit paragraph and cell colors',async t=>{
  const {s,section,dir}=await setup(t);
  const source='BlueBodyBlackBody';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  assert.ok((await s.edit({action:'format',block,source,start:0,end:8,format:'color',color:'#0070c0'})).ok);
  const table=s.pasteExcelTable(section,'ColumnA\tColumnB\nBlackCell\tRedCell').state.sections[0]!.blocks.find(b=>b.kind==='table')!;
  assert.ok((await s.edit({action:'cells',section,block:table.id,keys:['0:1'],change:{op:'style',style:{color:'#ff0000'}}})).ok);
  const {document,project}=s.getActiveDocumentAndProject()!;
  const file=path.join(dir,'colors.docx');
  writeWord(document,project,file,()=>null);
  const text=(await wordParts(file)).get('word/document.xml')!.toString();
  const runs=text.match(/<w:r>.*?<\/w:r>/gs)!;
  for(const [value,color] of Object.entries({BlackBody:'000000',ColumnA:'000000',BlackCell:'000000',BlueBody:'0070C0',RedCell:'FF0000'})){
    assert.ok(runs.find(run=>run.includes(value))?.includes('<w:color w:val="'+color+'"/>'),value);
  }
  const html=renderDocumentForPrint(document,project).html;
  assert.ok(html.includes('.adcn-body:not(.adcn-conclusion),.adcn-table{color:#000000;}'));
  assert.match(html,/color:#0070c0/i);
  assert.match(html,/color:#ff0000/i);
});

test('Extension screenshot undo preserves file identity after deletion and index reuse',async t=>{
  const {s,section}=await setup(t);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  const input={type:'sim',fields:{Module:'ADC'},screenshots:[0,1].map(()=>({key:'Variables',source:png}))};
  const first=s.ic({action:'record',section,input});
  assert.ok(first.ok);
  const block=first.state.sections[0]!.blocks[0]!;
  const initial=block.record!.screenshots!;
  const ids=initial.map(x=>x.fileId);
  assert.ok(ids[0]&&ids[1]&&ids[0]!==ids[1]);
  const update=(screenshots:typeof initial)=>s.ic({action:'record',section,block:block.id,input:{...input,screenshots}});
  const reduced=update([initial[1]!]).state.sections[0]!.blocks[0]!.record!.screenshots!;
  assert.equal(reduced[0]!.source,0);
  const restored=update([initial[0]!,reduced[0]!]);
  assert.ok(restored.ok);
  assert.deepEqual(restored.state.sections[0]!.blocks[0]!.record!.screenshots!.map(x=>x.fileId),ids);
  assert.equal(update([{...initial[0]!,fileId:'missing'}]).ok,false);
  assert.ok(update([]).ok);
  assert.ok(update([initial[0]!]).ok);
  assert.ok(update([{key:'Variables',source:0}]).ok);
});

test('start Text in a blank document without a numbered heading, undo and redo atomically',async t=>{
  const {s}=await setup(t);
  const documentId=s.createDocument('Plain text').state.activeDocumentId!;
  const start=()=>s.ic({action:'startText',documentId});
  const first=start();
  assert.ok(first.ok);
  assert.equal(first.state.sections[0]!.number,'');
  assert.equal(first.state.sections[0]!.blocks[0]!.kind,'paragraph');
  assert.equal(start().ok,false);
  assert.equal(s.undo().state.sections.length,0);
  assert.equal(s.redo().state.sections[0]!.blocks.length,1);
  const result=s.insertSection({parentSectionId:null,level:1,titleText:'First'});
  assert.deepEqual(result.state.sections.map(x=>x.number),['','1']);
});

test('blank document accepts a first content drop or IC record in one undo step',async t=>{
  const {s,section:original}=await setup(t);
  const id=s.createDocument('Blank').state.activeDocumentId!;
  const section=('intro-'+id) as typeof original;
  assert.equal(s.insertMathBlock(section,'x').state.sections[0]!.blocks[0]!.kind,'math');
  assert.equal(s.undo().state.sections.length,0);
  assert.equal(s.pasteExcelTable(section,'A\tB').state.sections[0]!.blocks[0]!.kind,'table');
  assert.equal(s.undo().state.sections.length,0);
  const result=s.ic({action:'record',section,index:0,input:{type:'sim',fields:{Module:'A'}}});
  assert.ok(result.ok);
  assert.equal(result.state.sections[0]!.number,'');
  assert.equal(result.state.sections[0]!.blocks.length,1);
  assert.equal(result.state.sections[0]!.blocks[0]!.record?.fields.Module,'A');
  assert.equal(s.undo().state.sections.length,0);
  assert.equal(s.redo().state.sections[0]!.blocks.length,1);
  s.createDocument('Other');
  assert.equal(s.insertMathBlock(section,'y').ok,false);
});

test('ordered lists resume in a draft after math and plain text',async t=>{
  const {s,section}=await setup(t);
  s.insertParagraph(section,'1. Rate\n2. BER');
  s.insertMathBlock(section,'BER=x/y');
  s.insertParagraph(section,'Threshold');
  const base=s.insertParagraph(section,'').state;
  const last=base.sections[0]!.blocks.at(-1)!;
  const delta=s.commitDraft(base.activeDocumentId!,base.statusBar.revision,section,last.id,'body','3. 眼图');
  assert.ok('block' in delta);
  assert.match(delta.block.html,/<ol class="ordered" start="3">/);
  const blocks=s.getState().sections[0]!.blocks;
  assert.equal(blocks.at(-1)!.html,delta.block.html);
  assert.doesNotMatch(blocks[2]!.html,/<ol/);
});

test('display math shares wrap fallback across browser and offline rendering',async()=>{
  const {mathWrap}=await import('../../src/math');
  const raw='A='+Array(45).fill('B').join('+');
  const seen:string[]=[];
  const result=mathWrap.layout(raw,true,value=>{
    seen.push(value);
    if(value!==raw)throw new Error('wrapped layout rejected');
    return value;
  });
  assert.equal(result,raw);
  assert.equal(seen.length,2);
  assert.equal(mathWrap.layout(raw,true,t=>t,t=>t===raw),raw);
  assert.equal(mathWrap.layout(raw,false,t=>t),raw);
});

test('global equation wrap handles display math inside body tags without changing inline math or source',async t=>{
  const {s,section}=await setup(t);
  const formula='A[7:0]='+Array(20).fill('x_{1}').join('+')+'=B=C';
  const source='$'+formula+'$ and $$'+formula+'$$';
  s.insertParagraph(section,source);
  s.insertConclusion(section,source);
  for(const enabled of [true,false]){
    const {document,project}=s.getExportSnapshot(enabled)!;
    for(const block of Object.values(document.blocks)){
      assert.ok(block.kind==='paragraph'||block.kind==='conclusion');
      const [inline,display]=block.nodes.filter(n=>n.kind==='math');
      assert.equal(inline!.tex,formula);
      assert.equal(display!.tex,formula);
      assert.equal(block.tags.wrapEquation!==false,enabled);
    }
    const print=renderDocumentForPrint(document,project).html;
    assert.equal(print.includes('class="mtable"'),false);
    assert.equal(print.split('data-display-tex=').length,3);
    assert.equal(print.includes('data-wrap-off'),!enabled);
  }
  for(const b of s.getState().sections[0]!.blocks){
    assert.equal(b.text,source);
    assert.equal(b.html.split('data-display-tex=').length,2);
  }
});
