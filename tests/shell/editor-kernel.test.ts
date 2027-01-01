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
  const begin=transactions.create<number,string,number,string>({
    begin:()=>1,accept:()=>true,
    record:(point,state)=>{log.push('record '+point);return state>0},
    render:(_,hint)=>log.push('render '+hint),
    patch:()=>log.push('publish'),
    finish:(_,after)=>log.push('after '+after)
  });
  const result={ok:true,state:1};
  const commit=begin();
  assert.equal(commit(result,{before:'A',after:'B',render:'B',
    prepare:()=>log.push('prepare'),settle:()=>log.push('settle')}),true);
  assert.deepEqual(log,['record A','prepare','render B','settle','after B']);
  log.length=0;
  assert.equal(commit(result,{before:'A'}),false);
  begin()({...result,state:0},{before:'A',patch:()=>log.push('patch'),settle:()=>log.push('focus')});
  assert.deepEqual(log,['record A','publish','patch','focus']);
});

test('late replies never prepare history, restore focus or move the viewport',()=>{
  const log:string[]=[];
  let generation=1;
  const begin=transactions.create<number,string,number,undefined>({
    begin:()=>generation,
    accept:(owner,_,mode)=>owner===generation||mode==='transition',
    record:()=>{log.push('history');return true},
    render:()=>log.push('render'),patch:()=>log.push('patch'),finish:()=>log.push('redo')
  });
  const edit=begin(),transition=begin('transition');
  const result={ok:true,state:1};
  generation++;
  const plan=()=>{
    log.push('resolve');
    return {before:'caret',prepare:()=>log.push('prepare'),settle:()=>log.push('focus')};
  };
  assert.equal(edit(result,plan,{stale:()=>log.push('retire')}),false);
  assert.equal(begin()({...result,ok:false},plan,{error:()=>{log.push('error')}}),false);
  assert.equal(begin()(result,()=>false),false);
  assert.deepEqual(log,['retire','error']);
  assert.equal(transition(result),true);
  assert.deepEqual(log,['retire','error','render']);
});

test('failed commits allow explicit rollback without consuming undo or redo',()=>{
  const log:string[]=[];
  const begin=transactions.create<number,string,number,undefined>({
    begin:()=>1,accept:()=>true,
    record:()=>assert.fail('recorded a failed edit'),finish:()=>assert.fail('recorded redo'),
    render:()=>log.push('render'),patch:()=>log.push('patch')
  });
  for(const refresh of ['patch','render'] as const){
    assert.equal(begin()({ok:false,state:0},{before:'A',prepare:()=>assert.fail(),settle:()=>assert.fail()},
      {error:()=>({refresh,settle:()=>log.push('rollback')})}),false);
  }
  assert.deepEqual(log,['patch','rollback','render','rollback']);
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

test('collapsed headings append after their final descendant for click, keyboard and paste',()=>{
  const rows=[1,2,3,4,2,1].map((level,i)=>({level,id:'s'+i,number:String(i+1),blocks:[{id:'b'+i}]}));
  const closed=new Set(rows.map(s=>s.id));
  for(const [i,end] of [4,3,3,3,4,5].entries()){
    const gap=resolver.at(rows,'s'+i,false,closed)!;
    assert.equal(gap.unfold,'s'+i);
    assert.equal(gap.section?.id,'s'+end);
    assert.equal(gap.index,1);
    assert.equal(gap.after,'b'+end);
    assert.equal(gap.before,rows[end+1]?.id??null);
  }
  rows[3]!.blocks=[];
  const tail=resolver.at(rows,'s1',false,closed)!;
  assert.equal(tail.index,0);
  assert.equal(tail.after,null);
  assert.equal(tail.before,'s4');
  assert.equal(resolver.at(rows,'s1',false,new Set())?.before,'b1');
  assert.equal(resolver.at(rows,'b1',false,closed)?.before,'s2');
});

test('the folded gap ends after the deepest descendant, never inside the next sibling',()=>{
  const rows=[1,2,3,4,2].map((level,i)=>({level,id:'s'+i,number:String(i+1),blocks:[{id:'b'+i}]}));
  const box={top:10,bottom:40};
  const gap=(i:number,y:number)=>resolver.boundary(rows,'D','s'+i,true,y,box);
  assert.equal(gap(0,9.75)?.section,'intro-D');
  assert.equal(gap(1,39.75)?.section,'s3');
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

