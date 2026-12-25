import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=(name:string)=>readFileSync(require.resolve('../../src/shell/renderer/'+name),'utf8');
const resolver:typeof InsertionResolver=runInNewContext(
  source('editor-commands')+'\n'+source('insertion-resolver')+'\nInsertionResolver');
const transactions:typeof EditorTransaction=runInNewContext(source('editor-transaction')+'\nEditorTransaction');

test('commit records selection before rendering and settles before recording redo',()=>{
  const log:string[]=[];
  const commit=transactions.create<{ok:boolean;state:number},number,string>({
    current:()=>'doc',
    record:(point,state)=>{log.push('record '+point);return state>0},
    render:()=>log.push('render'),
    finish:(_,after)=>log.push('after '+after)
  });
  const result={ok:true,state:1};
  assert.equal(commit(result,'A',{},'other'),false);
  assert.equal(commit({...result,ok:false},'A'),false);
  assert.equal(log.length,0);
  commit(result,'A',{prepare:()=>log.push('prepare'),settle:()=>log.push('settle'),after:'B'},'doc');
  assert.deepEqual(log,['record A','prepare','render','settle','after B']);
  log.length=0;
  commit({...result,state:0},'A',{patch:()=>log.push('patch')});
  assert.deepEqual(log,['record A','patch']);
});

test('content, heading and cut anchors keep the same gap across levels',()=>{
  for(let level=1;level<=4;level++){
    const rows=[{id:'first',number:'1',level,blocks:[{id:'A'},{id:'B'}]},
      {id:'second',number:'2',level,blocks:[]}];
    assert.equal(resolver.at(rows,'first')?.before,'A');
    assert.equal(resolver.at(rows,'A')?.before,'B');
    assert.equal(resolver.at(rows,'B',true)?.after,'A');
    assert.equal(resolver.at(rows,'B')?.before,'second');
    assert.equal(resolver.at(rows,'second')?.index,0);
    assert.equal(resolver.at(rows)?.before,null);
    assert.equal(resolver.at(rows,'stale'),undefined);
  }
  assert.equal(resolver.at([])?.index,0);
});

test('the folded gap ends after the deepest descendant, never inside the next sibling',()=>{
  const rows=[1,2,3,4,2].map((level,i)=>({level,id:'s'+i,number:String(i+1),blocks:[{id:'b'+i}]}));
  const box={top:10,bottom:40};
  const gap=(i:number,y:number)=>resolver.boundary(rows,'D','s'+i,true,y,box);
  assert.equal(gap(0,9.75)?.section,'intro-D');
  assert.equal(gap(1,39.75),undefined);
  assert.equal(gap(1,40)?.section,'s3');
  assert.equal(gap(1,40)?.index,1);
  assert.equal(gap(0,41)?.section,'s4');
  assert.equal(gap(4,41)?.section,'s4');
  rows[0]!.number='';
  assert.equal(gap(0,9.75),undefined);
});

test('heading geometry keeps subpixel drop and page boundaries',()=>{
  const items=[1,2,3].map((page,i)=>({id:String(i),node:{
    dataset:{page:String(page)},classList:{contains:()=>false},
    getBoundingClientRect:()=>({top:10.5,height:20})} as unknown as HTMLElement}));
  assert.equal(resolver.heading(items,2,20.25,true).before,'1');
  assert.equal(resolver.heading(items,2,20.75,true).before,'2');
  assert.equal(resolver.heading(items,3,21,true).before,null);
});

test('history reverses automatic reveal but preserves subsequent reading position',()=>{
  const view:typeof ViewportController=runInNewContext(source('viewport-controller')+'\nViewportController');
  const from={top:1400,left:0},to={top:340,left:0};
  const live={...from,anchor:{block:'A',offset:15}};
  assert.equal(view.historyView(live,from,to).top,340);
  const scrolled={...live,top:550};
  assert.equal(view.historyView(scrolled,from,to),scrolled);
  const reorder=view.historyView(live,from,from);
  assert.equal(reorder.top,live.top);
  assert.ok(!('anchor' in reorder));
  assert.equal(view.historyView(live,undefined,to),live);
});

