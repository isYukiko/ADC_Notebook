import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {trackExtensionText} from '../../src/shell/renderer/desktop/extensions-history';

const scripts=['editor-commands','extension-draft'].map(file=>
  readFileSync(require.resolve('../../src/shell/renderer/'+file),'utf8')).join('\n');
const {commands,draft}=runInNewContext(scripts+'\n({commands:EditorCommands,draft:ExtensionDraft})',
  {performance}) as {commands:typeof EditorCommands;draft:typeof ExtensionDraft};

function field(value=''){
  return Object.assign(new EventTarget(),{
    value,selectionStart:0,selectionEnd:0,selectionDirection:'none',
    setSelectionRange(start:number,end:number,direction='none'){
      Object.assign(this,{selectionStart:start,selectionEnd:end,selectionDirection:direction});
    }
  }) as unknown as HTMLTextAreaElement;
}

function edit(el:HTMLTextAreaElement,value:string,type='insertText',end=value.length){
  el.dispatchEvent(Object.assign(new Event('beforeinput'),{inputType:type}));
  el.value=value;
  el.setSelectionRange(end,end);
  el.dispatchEvent(Object.assign(new Event('input'),{inputType:type}));
}

test('Extension splits typing after a one-second pause and keeps pasted text separate',async t=>{
  let time=0;
  t.mock.method(performance,'now',()=>time);
  const h=commands.history(()=>{}),el=field(),node={} as HTMLElement;
  trackExtensionText(el,h,()=>node,h.replay,()=>{});
  edit(el,'a');
  time+=999;edit(el,'ab');
  time+=1000;edit(el,'abc');
  el.dispatchEvent(new Event('paste'));
  edit(el,'abcPaste');
  await Promise.resolve();
  edit(el,'abcPaste1');edit(el,'abcPaste12');
  for(const value of ['abcPaste','abc','ab','']){
    assert.ok(h.replay('undo'));assert.equal(el.value,value);
  }
  assert.equal(h.replay('undo'),false);
});

test('Extension groups contiguous edits, isolates paste and IME, and restores both caret endpoints',()=>{
  const h=commands.history(()=>{}),el=field('abc');
  const owner={} as HTMLElement;
  let current=owner;
  trackExtensionText(el,h,()=>current,h.replay,node=>{current=node});
  el.setSelectionRange(1,3,'backward');
  edit(el,'ad');edit(el,'ade');
  edit(el,'ade-copy','insertFromPaste');
  el.dispatchEvent(new Event('compositionstart'));
  edit(el,'ade-copyn','insertCompositionText');
  edit(el,'ade-copyni','insertCompositionText');
  edit(el,'ade-copy你','insertCompositionText');
  el.dispatchEvent(new Event('compositionend'));
  edit(el,'ade-copy','deleteContentBackward');
  edit(el,'ade-cop','deleteContentBackward');
  current={} as HTMLElement;
  for(const value of ['ade-copy你','ade-copy','ade','abc']){
    assert.ok(h.replay('undo'));assert.equal(el.value,value);
  }
  assert.equal(current,owner);
  assert.deepEqual([el.selectionStart,el.selectionEnd,el.selectionDirection],[1,3,'backward']);
  const event=Object.assign(new Event('beforeinput',{cancelable:true}),{inputType:'historyUndo'});
  assert.equal(el.dispatchEvent(event),false);
  assert.ok(h.replay('redo'));
  assert.deepEqual([el.value,el.selectionStart,el.selectionEnd],['ade',3,3]);
  edit(el,'aZde','insertText',2);
  assert.equal(h.replay('redo'),false);
});

test('Properties restores the right name after switching tags, saving or moving the caret',()=>{
  const h=commands.history(()=>{}),el=field('Test');
  const a={} as HTMLElement,b={} as HTMLElement;
  const labels=new Map([[a,'Test'],[b,'Config']]);
  let selected=a;
  const reset=trackExtensionText(el,h,()=>selected,h.replay,node=>{selected=node},
    (node,value)=>labels.set(node,value));
  el.setSelectionRange(4,4);
  edit(el,'Test1');edit(el,'Test12');
  h.separate();
  edit(el,'Test123');
  el.setSelectionRange(0,0);
  edit(el,'XTest123','insertText',1);
  selected=b;reset(labels.get(b)!);
  edit(el,'Config2');
  assert.ok(h.replay('undo'));assert.equal(labels.get(b),'Config');
  assert.ok(h.replay('undo'));assert.equal(selected,a);assert.equal(el.selectionStart,0);
  assert.equal(labels.get(a),'Test123');
  assert.ok(h.replay('undo'));assert.equal(labels.get(a),'Test12');
  assert.ok(h.replay('undo'));assert.equal(labels.get(a),'Test');
  assert.equal(h.replay('undo'),false);
});

test('Extension retains 100 actions per dialog and accounts for retained payloads across branches',()=>{
  const h=commands.history(()=>{}),other=commands.history(()=>{});
  for(let i=0;i<101;i++)h.remember(()=>{});
  assert.equal(other.replay('undo'),false);
  let count=0;
  while(h.replay('undo'))count++;
  assert.equal(count,100);
  const large=()=>h.remember(()=>{},undefined,undefined,{beforeBytes:9*1024*1024});
  large();large();
  assert.ok(h.replay('undo'));
  assert.equal(h.replay('undo'),false);
  h.remember(()=>{});large();
  assert.equal(h.replay('redo'),false);
  assert.ok(h.replay('undo'));assert.ok(h.replay('undo'));
});

test('Save Tag commits one field and retains local edits as undoable unsaved changes',async()=>{
  const h=commands.history(()=>{}),bindings=new WeakMap<HTMLElement,ExtensionDraft.FieldBinding>();
  function tag(name:string){
    const text=field(name);
    const node={
      dataset:{field:name,label:name,original:name,width:'3'},parentElement:{dataset:{owner:'Module'}},
      style:{getPropertyValue:()=>''},classList:{contains:()=>false},querySelector:()=>text
    } as unknown as HTMLElement;
    bindings.set(node,{name,items:[]});
    return {node,text};
  }
  const a=tag('Module'),b=tag('Library'),nodes=[a.node,b.node];
  const host={querySelectorAll:()=>nodes,contains:(node:HTMLElement)=>nodes.includes(node)} as unknown as HTMLElement;
  const session=draft.create(host,host,{type:'sim',fields:{Module:'Module',Library:'Library'}},true,bindings,new Set());
  h.remember(commands.swap(()=>a.node.dataset.width,width=>{a.node.dataset.width=width}));
  a.node.dataset.width='6';
  assert.equal(await session.saveSelected(a.node,async()=>undefined),false);
  assert.ok(session.hasChanges());
  b.text.value='pending';
  const commits:string[]=[];
  assert.ok(await session.saveSelected(a.node,async input=>{
    assert.equal(input.fields.Library,'Library');
    commits.push(input.fieldLayout!.find(item=>item.key==='Module')!.width!);
    return input;
  }));
  assert.ok(session.hasChanges());
  b.text.value='Library';
  assert.equal(session.hasChanges(),false);
  assert.ok(h.replay('undo'));
  assert.ok(session.hasChanges());
  assert.equal(a.node.dataset.width,'3');
  assert.ok(h.replay('redo'));
  assert.equal(session.hasChanges(),false);
  assert.deepEqual(commits,['6']);
});
