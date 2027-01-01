const assert = require('node:assert/strict');
const test = require('node:test');
const {captureExtension, defaultExtension, insertExtension} = require('../../dist/src/shell/extension-structure');
const {validateProject} = require('../../dist/src/contracts');
const {TransactionUndoStack} = require('../../dist/src/outline/transaction-undo');

const {DesktopSessionController}=require('../../dist/src/shell/desktop-session');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const ok=result=>{assert.ok(result.ok,result.message??result.code);return result.state};

async function session(t,structure){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-template-history-'));
  const s=structure?await DesktopSessionController.openExtension(root,
    {key:'Example',name:'Example',creating:false,preferencesRoot:root},structure):
    await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  if(!structure){
    await s.manualSaving(async()=>false);
    ok(await s.createProject('Example'));
  }
  return s;
}

const stamp = '2026-12-01T00:00:00.000Z';
const base = {tags:{labels:[]},revision:1,createdAt:stamp,updatedAt:stamp};
const empty = {...base,id:'doc',name:'Sample',projectId:'project',order:0,rootSectionIds:[],sections:{},blocks:{}};
const heading = (title,level=1)=>({kind:'heading',title,level});
const text = {kind:'paragraph'};
const project = doc=>({...base,id:'project',name:'Project',schemaVersion:'1.0.0',
  documents:{doc},documentOrder:['doc'],files:{}});
const insert = (doc,structure,before=null)=>insertExtension(project(doc),doc,structure,before);
function order(doc){
  function visit(id){
    const s=doc.sections[id];
    return [...(s.preamble?[]:[id]),...s.blockIds,...s.childSectionIds.flatMap(visit)];
  }
  return doc.rootSectionIds.flatMap(visit);
}
function checkHistory(doc,{document,transaction}){
  assert.equal(document.revision,doc.revision+1);
  assert.deepEqual(validateProject(project(document)).issues,[]);
  const stack=new TransactionUndoStack();
  stack.push(transaction);
  const undo=stack.undo(document).document;
  assert.deepEqual({...undo,revision:doc.revision,updatedAt:doc.updatedAt},doc);
  assert.equal(stack.canUndo(),false);
  const redo=stack.redo(undo).document;
  assert.deepEqual({...redo,revision:document.revision},document);
  assert.equal(stack.canRedo(),false);
}

test('extensions use H2–H4 and shift legacy H1 templates without changing existing documents',()=>{
  const old=[heading('One'),text,heading('Two',2),heading('Three',3),heading('Four',4)];
  const image=structuredClone(old);
  const first=insert(empty,old);
  assert.deepEqual(Object.values(first.document.sections).map(s=>s.level),[2,3,4,4]);
  assert.deepEqual(old,image);
  const saved=captureExtension(first.document);
  assert.deepEqual(captureExtension(insert(empty,saved).document),saved);
  checkHistory(empty,first);
});

test('editor rejects H1, keeps H2 on paste, promotion and history replay',async t=>{
  const s=await session(t,[heading('A',2),heading('B',3)]);
  const [a,b]=s.getState().sections;
  const levels=()=>s.getState().sections.filter(q=>q.number).map(q=>q.level);
  assert.equal(s.ic({action:'insertHeading',documentId:s.getState().activeDocumentId,level:1,before:null}).ok,false);
  assert.equal(s.insertSection({parentSectionId:null,level:1,titleText:'H1'}).ok,false);
  const set=level=>s.edit({action:'properties',section:b.id,tags:b.tags,level});
  assert.equal((await set(1)).ok,false);
  ok(await set(2));assert.deepEqual(levels(),[2,2]);
  ok(s.undo());assert.deepEqual(levels(),[2,3]);
  ok(s.redo());assert.deepEqual(levels(),[2,2]);
  ok(await set(3));ok(s.undo());assert.deepEqual(levels(),[2,2]);
  ok(s.redo());assert.deepEqual(levels(),[2,3]);
  ok(await s.edit({action:'collectTags',ids:[a.id],cut:false}));
  ok(await s.edit({action:'pasteTags'}));assert.deepEqual(levels(),[2,3,2,3]);
  ok(s.undo());assert.deepEqual(levels(),[2,3]);
  ok(s.redo());assert.deepEqual(levels(),[2,3,2,3]);
});

for(const sibling of [false,true])test('redo restores template image after saving '+(sibling?'another tab':'the same tab'),async t=>{
  const s=await session(t);
  const doc=ok(s.createDocument('A')).activeDocumentId;
  const root=ok(s.insertSection({level:1,parentSectionId:null,titleText:'Root'})).sections[0].id;
  ok(await s.saveNow());
  if(!sibling)ok(s.insertParagraph(root,'retain this change'));
  const result=await s.insertStructure(doc,null,[heading('Plots',2),{kind:'image'}]);
  ok(result);
  const [section,imageId]=result.insertedTags;
  let second;
  if(sibling){
    ok(await s.saveNow());
    second=ok(s.createDocument('B')).activeDocumentId;
    ok(s.insertSection({level:1,parentSectionId:null,titleText:'Other'}));
    ok(s.openDocument(doc));
  }
  const data=Buffer.from('synthetic image data');
  ok(s.insertImage(section,'figure.png',0,data,imageId));
  ok(s.undo());
  if(sibling)ok(s.openDocument(second));else ok(s.undo());
  ok(await s.saveNow());
  assert.equal(s.getState().dirtyDocuments.length,0);
  if(sibling)ok(s.openDocument(doc));else ok(s.redo());
  assert.ok(s.getState().canRedo);
  ok(s.redo());
  const check=()=>{
    const {project,document}=s.getActiveDocumentAndProject();
    const file=project.files[document.blocks[imageId].fileId];
    assert.deepEqual(file?.referencedByBlockIds,[imageId]);
    assert.deepEqual(fs.readFileSync(s.imagePath(doc,imageId)),data);
    assert.deepEqual(validateProject(project).issues,[]);
  };
  check();
  ok(await s.saveNow());
  ok(await s.reopenLibrary());
  check();
});

test('mixed templates preserve exact reading order at every gap with one undo and redo',()=>{
  const original=insert(empty,[heading('A'),text,text,heading('B',3),text,heading('C')]).document;
  const ids=order(original),snapshot=structuredClone(original);
  const parts=[text,heading('Added',2),{kind:'image'},heading('Detail',4),{kind:'math'}];
  for(let i=0;i<=ids.length;i++){
    const result=insert(original,parts,ids[i]??null);
    const expected=ids.slice();
    expected.splice(i,0,...result.inserted);
    assert.deepEqual(order(result.document),expected);
    assert.equal(result.inserted.length,parts.length);
    assert.equal(result.document.sections[result.inserted[3]].parentSectionId,result.inserted[1]);
    if(i===2)assert.deepEqual(result.document.sections[result.inserted[3]].blockIds,[result.inserted[4],ids[2]]);
    checkHistory(original,result);
  }
  assert.deepEqual(original,snapshot);
});

test('no visible wrapper, even when the template starts with blocks in a blank document',()=>{
  const first=insert(empty,[text,{kind:'conclusion'}]);
  assert.deepEqual(order(first.document),first.inserted);
  assert.equal(first.document.sections[first.document.rootSectionIds[0]].preamble,true);
  checkHistory(empty,first);
  const second=insert(first.document,[heading('Intro',4)],first.inserted[0]);
  assert.equal(second.document.rootSectionIds.length,1);
  assert.deepEqual(second.document.sections[second.inserted[0]].blockIds,first.inserted);
  checkHistory(first.document,second);
});

test('capture retains layout and code language without results, files or old cell IDs',()=>{
  const table={kind:'table',rows:2,columns:2,fitMode:'row',columnWidthsPx:[64,90],rowHeightsPx:[30,31,32],
    spans:{'-1:0':{rows:2,cols:2}},cellStyles:{'1:0':{bold:true,fill:'#cdefdd'}},display:{showCoordinates:true}};
  const parts=[heading('Timing',3),text,{kind:'math'},{kind:'image',alignment:'right'},
    {kind:'code',language:'python'},table,{kind:'conclusion'}];
  const {document:source,inserted:ids}=insert(empty,parts);
  const secret='private-value';
  const content=[{kind:'text',text:secret}];
  source.sections[ids[0]].title.push({kind:'math',tex:secret,display:false});
  const blocks=ids.slice(1).map(id=>source.blocks[id]);
  blocks[0].nodes=content;
  blocks[1].tex=secret;
  blocks[2].fileId=secret;
  blocks[2].caption=content;
  blocks[3].code=secret;
  blocks[4].headers[0]=secret;
  blocks[4].rows[1][0]={id:secret,text:secret,nodes:content};
  blocks[4].spans['-1:0'].lengths=[13,0,0,0];
  blocks[5].nodes=content;
  blocks[5].status='PASS';
  for(const block of blocks)block.tags.labels=[secret];
  const frozen=JSON.parse(JSON.stringify(captureExtension(source)));
  assert.deepEqual(frozen,parts);
  const first=insert(empty,frozen);
  const second=insert(first.document,frozen);
  const all=new Set(ids);
  for(const result of [first,second]){
    const {inserted,document}=result;
    const values=inserted.slice(1).map(id=>document.blocks[id]);
    assert.deepEqual(values[0].nodes,[]);
    assert.equal(values[1].tex,'');
    assert.equal(values[2].fileId,'');
    assert.equal(values[3].code,'');
    assert.deepEqual(values[4].headers,['','']);
    assert.deepEqual(values[4].spans,table.spans);
    assert.deepEqual(values[4].cellStyles,table.cellStyles);
    assert.deepEqual(values[5].nodes,[]);
    const cells=values[4].rows.flat();
    assert.ok(cells.every(c=>c.text===''));
    for(const id of [...inserted,...cells.map(c=>c.id)]){
      assert.ok(id&&!all.has(id));
      all.add(id);
    }
    assert.ok(!JSON.stringify(result).includes(secret));
  }
  checkHistory(first.document,second);
});

test('built-in templates produce ordinary document tags and custom templates start blank',()=>{
  for(const key of ['Simulation','Spec','Debug','Layout','Meeting']){
    const template=defaultExtension(key);
    const result=insert(empty,template);
    const levels=template.filter(item=>item.kind==='heading').map(item=>item.level);
    assert.deepEqual(levels,key==='Meeting'?[2,3,3]:[2,2,3]);
    const fields=template.filter(item=>item.kind!=='heading').map(item=>item.field);
    assert.equal(fields.length,{Simulation:13,Spec:16,Debug:15,Layout:7,Meeting:9}[key]);
    assert.ok(fields.every(f=>f.name&&[33,50,66,100].includes(f.width)&&/^#[0-9a-f]{6}$/i.test(f.color)));
    assert.ok(fields.every(f=>f.defaultValue.trim()));
    assert.ok(Object.values(result.document.blocks).every(b=>b.nodes.length===0));
    assert.deepEqual(JSON.parse(JSON.stringify(captureExtension(result.document))),template);
    checkHistory(empty,result);
  }
  assert.deepEqual(defaultExtension('My extension'),[]);
});

test('stale insertion points and unsupported data fail without mutating the document',()=>{
  const snapshot=structuredClone(empty);
  assert.throws(()=>insert(empty,[text],'missing'));
  assert.throws(()=>insert(empty,[]));
  assert.throws(()=>insert(empty,[heading('Invalid',5)]));
  assert.throws(()=>insert(empty,[{kind:'table',rows:500000,columns:1}]));
  assert.throws(()=>insert(empty,[{kind:'table',rows:1,columns:1,spans:{'0:0':{rows:2,cols:1}}}]));
  assert.throws(()=>insert(empty,[{kind:'simulation'}]));
  const legacy=insert(empty,[text]);
  legacy.document.blocks[legacy.inserted[0]].kind='simulation';
  assert.throws(()=>captureExtension(legacy.document));
  assert.deepEqual(empty,snapshot);
});

test('Field blocks merging in any position but still supports splitting',()=>{
  const {reshapeText}=require('../../dist/src/shell/tag-clipboard');
  const field={...text,field:{name:'Process',width:33,color:'#0070c0',defaultValue:'TT'}};
  const doc=insert(empty,[heading('Test',2),text,text,field,field]).document;
  const [a,b,c,d]=Object.keys(doc.blocks);
  for(const ids of [[c,d],[a,c],[c,a],[a,b,c]])
    assert.throws(()=>reshapeText(doc,ids,'mergeText'),/Annotation tags cannot be merged/);
  assert.equal(Object.keys(reshapeText(doc,[a,b],'mergeText').document.blocks).length,3);
  const edited={...doc,blocks:{...doc.blocks,[c]:{...doc.blocks[c],nodes:[{kind:'text',text:'TT\nSS'}]}}};
  assert.equal(Object.keys(reshapeText(edited,[c],'splitText').document.blocks).length,5);
});

test('Field keeps configuration and defaults but never saves trial values',()=>{
  const field={name:'Process',width:33,color:'#0070c0',defaultValue:'TT'};
  const result=insert(empty,[heading('Testbench',2),{...text,field:{...field,placeholder:'Legacy hint'}},text]);
  checkHistory(empty,result);
  const doc=result.document,b=Object.values(doc.blocks)[0];
  assert.deepEqual(b.nodes,[]);
  const edited={...doc,blocks:{...doc.blocks,[b.id]:{...b,nodes:[{kind:'text',text:'private'}]}}};
  const saved=captureExtension(edited);
  assert.deepEqual(saved[1].field,field);
  assert.ok(!JSON.stringify(saved).includes('private'));
  const again=insert(empty,saved);
  assert.deepEqual(Object.values(again.document.blocks)[0].nodes,b.nodes);
  assert.notEqual(Object.values(again.document.blocks)[0].id,b.id);
  assert.throws(()=>insert(empty,[{...text,field:{...field,width:17}}]),/Annotation/);
});
