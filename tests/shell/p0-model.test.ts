import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const js=readFileSync(require.resolve('../../src/shell/renderer/editor-commands'),'utf8');
const core:typeof EditorCommands=runInNewContext(js+'\nEditorCommands',{performance});
const tags=['a','b','c'];
type State={ids:string; target:'none'|'draft'|'crop'|'cell'|'typing'};
const idle:State={ids:'',target:'none'};
const mode=(s:State)=>['draft','crop','typing'].includes(s.target)?'Editing':
  s.ids||s.target==='cell'?'Selected':'Idle';
type Machine=EditorCommands.SelectionMachine<string,string>;
type Edge={name:string;run:(m:Machine)=>void;expect:(s:State)=>State};

// The oracle describes user-visible outcomes. Never derive expected transitions
// from the implementation under test. Replay the shortest path to every node.
for(const locked of [false,true])test('P0 selection graph '+(locked?'browse':'editable'),t=>{
  const edges:Edge[]=[
    {name:'cancel',run:m=>m.escape(),expect:()=>idle},
    {name:'all',run:m=>m.selectAll(tags),expect:s=>s.target==='none'&&s.ids?{...s,ids:'abc'}:s},
    {name:'cell',run:m=>m.cells('table'),expect:()=>({ids:'',target:'cell'})},
    {name:'cell input',run:m=>m.cells('table','input'),expect:()=>({ids:'',target:locked?'cell':'typing'})},
    {name:'release',run:m=>m.releaseCells('table'),expect:s=>s.target==='cell'||s.target==='typing'?idle:s},
    {name:'unrelated release',run:m=>m.releaseCells('other'),expect:s=>s},
    {name:'blur',run:m=>m.blur('input'),expect:s=>({...s,target:s.target==='typing'||s.target==='cell'?'cell':'none'})},
    {name:'stale blur',run:m=>m.blur('removed'),expect:s=>s},
    {name:'prune',run:m=>m.restore(m.snapshot(),new Set(['a','c'])),expect:s=>({ids:s.ids.replace('b',''),target:'none'})},
  ];
  for(const id of tags){
    edges.push({name:'pick '+id,run:m=>m.replace([id]),expect:()=>({...idle,ids:id})},
      {name:'toggle '+id,run:m=>m.select(id,false,true,()=>[]),
       expect:s=>({...idle,ids:tags.filter(x=>s.ids.includes(x)!==(x===id)).join('')})});
  }
  for(const kind of ['draft','crop'] as const)edges.push({
    name:kind,run:m=>{m.replace(['b']);m.edit(kind,'input')},
    expect:()=>({ids:'b',target:locked?'none':kind})});
  const queue:{state:State;path:Edge[]}[]=[{state:idle,path:[]}];
  const known=new Set([JSON.stringify(idle)]);
  let checked=0;
  for(const {state,path} of queue)for(const edge of edges){
    const seq=[...path,edge],trace=seq.map(e=>e.name).join(' > ');
    const m=new core.SelectionMachine<string,string>(()=>locked);
    for(const step of seq)step.run(m);
    const next=edge.expect(state);
    assert.equal(m.mode,mode(next),trace);
    assert.equal([...m.ids].sort().join(''),next.ids,trace);
    assert.equal(m.target?.kind??'none',next.target==='typing'?'cell':next.target,trace);
    assert.equal(m.single,next.ids.length===1?next.ids:undefined,trace);
    assert.equal(m.target?.field,mode(next)==='Editing'?'input':undefined,trace);
    checked++;
    const key=JSON.stringify(next);
    if(!known.has(key)){known.add(key);queue.push({state:next,path:seq})}
  }
  assert.equal(known.size,locked?9:12);
  t.diagnostic(known.size+' states, '+checked+' edges');
});
// Exercise the gesture layer with different anchor positions, including
// reversed ranges, additive selection, a disappearing Tag and focus changes.
test('P0 range graph: forward, reverse, additive and pruned selection',t=>{
  const order=['a','b','c','d'];
  let checked=0;
  for(const owner of order)for(const end of order)for(const extra of [false,true]){
    for(const nested of [false,true]){
      const m=nested?new core.SelectionMachine<string>():new core.Interaction();
      m.replace([owner]);
      if(extra)m.select('d',false,true,()=>[]);
      // A fresh pointer-down on the owner fixes the anchor before the blur.
      m.pressed=owner;
      const kept=new Set(extra&&owner!=='d'?[owner,'d']:[]);
      m.select(end,true,extra,start=>{
        assert.equal(start,owner);
        const x=order.indexOf(start),y=order.indexOf(end);
        return order.slice(Math.min(x,y),Math.max(x,y)+1);
      });
      const expected=order.filter(k=>kept.has(k)||(k>=owner&&k<=end)||(k>=end&&k<=owner));
      assert.deepEqual([...m.ids].sort(),expected);
      assert.equal(m.anchor,owner);
      assert.equal(m.pressed,null);
      const live=order.filter(k=>k!==owner);
      m.restore(m.snapshot(),new Set(live));
      assert.deepEqual([...m.ids].sort(),expected.filter(k=>k!==owner));
      assert.ok(m.anchor===null||m.ids.has(m.anchor));
      assert.equal(m.mode,m.ids.size?'Selected':'Idle');
      checked++;
    }
  }
  t.diagnostic(checked+' range paths');
});
