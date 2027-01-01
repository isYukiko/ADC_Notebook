import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const source=(name:string)=>readFileSync(require.resolve('../../src/shell/renderer/'+name),'utf8');

// Load the real selection machine and viewport controller with a document that
// can reflow between the prepare and settle phases of an acknowledged edit.
function fixture(){
  const interaction:EditorCommands.Interaction=runInNewContext(source('editor-commands')+'\nnew EditorCommands.Interaction()');
  const state={activeDocumentId:'doc',layout:{activeView:'document'}};
  const pane={
    scrollTop:400,scrollLeft:12,scrollHeight:4000,clientHeight:600,clientWidth:800,
    getBoundingClientRect:()=>({top:0,left:0,bottom:600,right:800}),contains:()=>true,querySelector:()=>row
  };
  const row={dataset:{block:'reading'},isConnected:true,position:395,closest:()=>null,
    getBoundingClientRect:()=>({top:row.position-pane.scrollTop})};
  const cells={id:'grid',keys:['2:3'],anchor:'2:3',focus:'2:3'};
  const viewport={getBoundingClientRect:pane.getBoundingClientRect,scrollLeft:28};
  const table={
    isConnected:true,rows:{length:30},closest:(selector:string)=>selector==='[hidden]'?null:viewport,
    querySelector:()=>({dataset:{address:cells.focus},getBoundingClientRect:()=>({top:90,bottom:120,left:60,right:150})})
  };
  const field={
    removeAttribute(){},dataset:{draftKey:'cell:grid:2:3'},selectionStart:2,selectionEnd:6,selectionDirection:'backward',
    closest:()=>null,focus:({preventScroll}:{preventScroll:boolean})=>assert.ok(preventScroll),
    setSelectionRange(start:number,end:number,direction:string){
      this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;
    }
  };
  const document={activeElement:null,querySelector:()=>null,createElement:()=>({offsetHeight:0}),
    elementFromPoint:()=>({closest:()=>row})};
  const docView={querySelector:(s:string)=>s.includes('draft-key')?field:table};
  const TableEditing={
    selection:()=>interaction.target?.kind==='cell'?{...cells}:undefined,
    clear:()=>interaction.clear(),
    restore:(_:unknown,keys:string[],point:TableEditing.CellSelection)=>Object.assign(cells,point,{keys})
  };
  const tags=['a','b','c'].map(block=>({dataset:{block},
    closest:(s:string)=>s==='[hidden]'?null:{dataset:{section:'chapter'}}}));
  const modules:Record<string,unknown>={
    './runtime.js':{interaction,docView,pagePane:pane,el:()=>({scrollTop:0}),
      isBrowseMode:()=>false,sessionState:{currentState:state}},
    './interaction-focus.js':{resetEnter:()=>{}},
    './interaction-selection.js':{
      tagNodes:()=>tags,tagId:(n:typeof tags[number])=>n.dataset.block,clearSelection:()=>interaction.clear(),
      syncTagSelection:(_:string,id:string)=>{interaction.block=id}
    },
    './ui-format-selection.js':{rememberSelection:()=>{}},
    './render-zoom.js':{spread:false}
  };
  const context={document,performance,TableEditing,EditorFocus:{textEditor:()=>true},
    window:{devicePixelRatio:2,getSelection:()=>null},CSS:{escape:String},HTMLElement:class {},
    requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{},require:(name:string)=>modules[name]};
  const ViewportController=runInNewContext(source('viewport-controller')+'\nViewportController',context);
  const load=(name:string)=>runInNewContext(source('desktop/'+name)+'\nexports',{...context,ViewportController,exports:{}});
  modules['./render-layout.js']=load('render-layout');
  const {editorPoint}:typeof import('../../src/shell/renderer/desktop/interaction-point')=load('interaction-point');
  const {prepareHistoryView}:typeof import('../../src/shell/renderer/desktop/interaction-restore')=load('interaction-restore');
  return {interaction,pane,row,field,cells,state,editorPoint,prepareHistoryView};
}

test('undo restores the tag set, anchor and primary even when a grid now has focus',()=>{
  const {interaction,pane,editorPoint,prepareHistoryView}=fixture();
  interaction.replace(['b','a']);interaction.block='a';
  const before=editorPoint();
  interaction.replace(['c']);interaction.block='c';
  pane.scrollTop=190;pane.scrollLeft=0;
  const after=editorPoint();
  interaction.cells({} as HTMLElement);
  const undo=prepareHistoryView(after,before);
  pane.scrollTop=0;
  undo!();
  assert.deepEqual([...interaction.ids],['b','a']);
  assert.equal(interaction.anchor,'b');assert.equal(interaction.block,'a');
  assert.deepEqual([pane.scrollTop,pane.scrollLeft],[400,12]);
  prepareHistoryView(before,after)!();
  assert.equal(interaction.single,'c');
  assert.deepEqual([pane.scrollTop,pane.scrollLeft],[190,0]);
});

test('a row edit restores the saved grid range and both scroll offsets',()=>{
  const {interaction,pane,cells,editorPoint,prepareHistoryView}=fixture();
  interaction.cells({} as HTMLElement);
  const saved=editorPoint();
  cells.focus='3:3';cells.keys=['3:3','4:3'];
  pane.scrollTop=720;pane.scrollLeft=62;
  const after=editorPoint();
  prepareHistoryView(after,saved)!();
  assert.deepEqual(cells.keys,['2:3']);
  assert.deepEqual([pane.scrollTop,pane.scrollLeft],[400,12]);
  prepareHistoryView(saved,after)!();
  assert.deepEqual(cells.keys,['3:3','4:3']);
  assert.deepEqual([pane.scrollTop,pane.scrollLeft],[720,62]);
});

test('restoring an offscreen range after a manual scroll keeps the visible row fixed',()=>{
  const {interaction,pane,row,cells,editorPoint,prepareHistoryView}=fixture();
  interaction.cells({} as HTMLElement);
  const saved=editorPoint();
  cells.focus='4:5';
  pane.scrollTop=900;pane.scrollLeft=73;row.position=875;
  const undo=prepareHistoryView(saved,saved);
  row.position+=82;
  undo!();
  assert.equal(row.getBoundingClientRect().top,-25);
  assert.equal(pane.scrollLeft,73);
  assert.equal(cells.focus,'2:3');
});

test('a live cell draft keeps its backward text range and cannot move a different document',()=>{
  const {interaction,field,pane,state,editorPoint,prepareHistoryView}=fixture();
  interaction.cells({} as HTMLElement,field as unknown as HTMLTextAreaElement);
  const editing=editorPoint();
  assert.equal(editing?.mode,'Editing');
  field.setSelectionRange(0,0,'none');
  prepareHistoryView(editing,editing)!();
  assert.deepEqual([field.selectionStart,field.selectionEnd,field.selectionDirection],[2,6,'backward']);
  const stale=prepareHistoryView(editing,editing);
  state.activeDocumentId='other';pane.scrollTop=0;
  stale!();
  assert.equal(pane.scrollTop,0);
});
