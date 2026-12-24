import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const js = readFileSync(require.resolve('../../src/shell/renderer/editor-commands'), 'utf8');
const commands: typeof EditorCommands = runInNewContext(js + '\nEditorCommands', {performance});

test('editor history merges typing, preserves final redo and invalidates a diverging branch', () => {
  const h = commands.history(() => {});
  const field = {} as HTMLElement;
  let value = '';
  function edit(next: string) {
    const old = value;
    h.remember(() => {value = old}, () => {value = next}, field);
    value = next;
  }
  edit('a'); edit('ab');
  h.replay('undo'); assert.equal(value, '');
  h.replay('redo'); assert.equal(value, 'ab');
  h.separate(); edit('abc'); h.replay('undo'); assert.equal(value, 'ab');
  edit('other'); assert.equal(h.replay('redo'), false);
});

test('editor history swaps drag endpoints and retains failed operations for retry', () => {
  const h = commands.history(() => {});
  let width = 3, blocked = true;
  h.remember(commands.swap(() => width, w => {width = w}));
  width = 5; width = 6;
  h.replay('undo'); assert.equal(width, 3);
  h.replay('redo'); assert.equal(width, 6);
  h.remember(() => !blocked, () => {});
  assert.equal(h.replay('undo'), false);
  blocked = false;
  assert.equal(h.replay('undo'), true);
  assert.equal(h.replay('undo'), true);
  assert.equal(width, 3);
});

test('save gate blocks overlapping writes, releases on failure and isolates editors', async () => {
  const g = commands.saveGate();
  let reject!: (e: Error) => void;
  const pending = g.run(() => new Promise((_, fail) => {reject = fail}));
  assert.ok(g.busy);
  await g.run(async () => assert.fail('duplicate write'));
  assert.equal(await commands.saveGate().run(async () => 1), 1);
  reject(new Error('write failed'));
  await assert.rejects(pending, /write failed/);
  assert.equal(await g.run(async () => 2), 2);
});

test('editor command resolution honors reassigned keys and both redo bindings', () => {
  const bind = (id: string) => id === 'Ctrl+S' ? 'F8' : id;
  assert.equal(commands.resolve('Ctrl+S', bind), undefined);
  assert.equal(commands.resolve('F8', bind), 'save');
  assert.equal(commands.resolve('Ctrl+Z', bind), 'undo');
  for (const key of ['Ctrl+Y','Ctrl+Shift+Z']) assert.equal(commands.resolve(key, bind), 'redo');
});

test('editing, shift range, refresh, ctrl toggle and document switch use live IDs',()=>{
  const state=new commands.Interaction();
  const order=['a','b','c'];
  state.pressed='c';
  state.select('a',true,false,start=>{
    assert.equal(start,'c');return order;
  });
  assert.deepEqual([...state.ids],order);
  state.retain(new Set(order));
  state.select('b',true,false,start=>{
    assert.equal(start,'c');return ['b','c'];
  });
  state.select('a',false,true,()=>[]);
  state.retain(new Set(['a','b']));
  assert.deepEqual([...state.ids],['b','a']);
  state.reset();
  assert.equal(state.anchor,null);
  assert.equal(state.ids.size,0);
});

test('drop at a row midpoint, across pages, on an empty page and after a stale target',()=>{
  const rows=[{id:'a',page:0,middle:10},{id:'b',page:1,middle:10}];
  assert.equal(commands.dropSlot(rows,0,9,x=>x).before?.id,'a');
  const target=commands.dropSlot(rows,0,10,x=>x).before!.id;
  assert.equal(target,'b');
  assert.equal(commands.insertionIndex([{id:'hidden'},...rows],target),2);
  assert.equal(commands.insertionIndex([],target),-1);
  assert.equal(commands.insertionIndex([],null),0);
  assert.equal(commands.dropSlot(rows,1,11,x=>x).after?.id,'b');
});

test('document commands serialize, recover after errors and skip stale requests',async()=>{
  let doc='a';
  const run=commands.documentQueue(()=>doc);
  const seen:string[]=[];
  const first=run(async()=>{await Promise.resolve();seen.push('undo')});
  const second=run(async()=>{seen.push('save');throw Error('disk')});
  await first;
  await assert.rejects(second,/disk/);
  const third=run(async()=>{seen.push('redo');doc='b'});
  await run(async()=>{seen.push('stale')});
  await third;
  assert.deepEqual(seen,['undo','save','redo']);
});
