import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function editor(){
  const files=['editor-commands','editor-focus','editor-input'];
  const scripts=files.map(file=>readFileSync(require.resolve('../../src/shell/renderer/'+file),'utf8'));
  return runInNewContext(scripts.join('\n')+'\n({EditorCommands,EditorInput})',{performance}) as {
    EditorCommands:typeof EditorCommands;EditorInput:typeof EditorInput;
  };
}

test('double Enter requires two distinct presses in one document and consumes the pair',()=>{
  const {EditorInput}=editor();
  const keys=new EditorInput.EnterSequence();
  assert.equal(keys.accept('A',0),false);
  assert.equal(keys.accept('B',50),false);
  assert.equal(keys.accept('B',551),false);
  assert.equal(keys.accept('B',1051),true);
  assert.equal(keys.accept('B',1052),false);
  keys.reset();
  assert.equal(keys.accept('B',1053),false);
});

test('a nested selection never modifies the document selection, including after restore',()=>{
  const {EditorCommands}=editor();
  const main=new EditorCommands.Interaction();
  const inner=new EditorCommands.SelectionMachine<object>();
  const first={},second={},last={};
  main.replace(['section','block']);
  main.setAnchor('block');
  assert.equal(inner.selectAll([first,second]),false);
  inner.escape(second);
  const field={} as HTMLElement;
  inner.edit('draft',field);
  assert.equal(inner.mode,'Editing');
  assert.equal(inner.selectAll([first,second]),false);
  inner.blur(field);
  assert.equal(inner.mode,'Selected');
  assert.ok(inner.selectAll([first,second,last]));
  const saved=inner.snapshot();
  inner.escape();
  assert.equal(inner.mode,'Idle');
  inner.restore(saved,new Set([first,last]));
  assert.deepEqual([...inner.ids],[first,last]);
  assert.equal(inner.adjacent([first,last],true),last);
  assert.equal(main.anchor,'block');
  assert.deepEqual([...main.ids],['section','block']);
});

test('command resolution uses physical key codes and ignores modified or repeated Delete',()=>{
  const {EditorInput}=editor();
  const key=(opts:Partial<KeyboardEvent>)=>({key:'Delete',code:'Delete',...opts} as KeyboardEvent);
  assert.ok(EditorInput.plainDelete(key({})));
  for(const flag of ['ctrlKey','metaKey','altKey','shiftKey','isComposing','repeat','defaultPrevented'])
    assert.equal(EditorInput.plainDelete(key({[flag]:true})),false);
  assert.equal(EditorInput.documentCommand(key({ctrlKey:true,key:'z',code:'KeyZ'})),'undo');
  assert.equal(EditorInput.documentCommand(key({ctrlKey:true,shiftKey:true,key:'Z',code:'KeyZ'})),'redo');
  assert.equal(EditorInput.chord(key({ctrlKey:true,key:'+',code:'NumpadAdd'})),'Ctrl+=');
});


test('cell ranges survive blur without becoming whole-Tag selections',()=>{
  const {EditorCommands}=editor();
  const state=new EditorCommands.SelectionMachine<string,object>();
  const table={},next={},field={};
  state.replace(['table']);
  state.cells(table,field);
  assert.equal(state.mode,'Editing');
  assert.equal(state.ids.size,0);
  state.blur(field);
  assert.equal(state.mode,'Selected');
  assert.equal(state.selectAll(['table','text']),false);
  state.cells(next);
  state.releaseCells(table);
  assert.equal(state.mode,'Selected');
  state.releaseCells(next);
  assert.equal(state.mode,'Idle');
});

test('focus events cannot overwrite a newer target or bypass browse mode',()=>{
  const {EditorCommands}=editor();
  let locked=false;
  const state=new EditorCommands.SelectionMachine<string,object>(()=>locked);
  const first={},second={};
  state.edit('draft',first);
  state.edit('draft',second);
  state.blur(first);
  assert.equal(state.target?.field,second);
  state.replace(['photo']);
  state.edit('crop',first);
  assert.equal(state.mode,'Editing');
  state.blur(first);
  assert.equal(state.mode,'Selected');
  locked=true;
  state.edit('crop',first);
  assert.equal(state.mode,'Selected');
  state.cells(first,second);
  assert.equal(state.mode,'Selected');
  state.clear();
  assert.equal(state.mode,'Idle');
});
