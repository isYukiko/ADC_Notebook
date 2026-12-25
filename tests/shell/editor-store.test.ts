import assert from 'node:assert/strict';
import test from 'node:test';
import type {DesktopViewStateLike} from '../../src/shell/renderer/desktop/contracts.js';
import {EditorStore} from '../../src/shell/renderer/desktop/editor-store.js';

function snapshot(revision:number,doc='A',project='p',view:'home'|'document'='document'){
  return {
    activeProjectId:project,activeDocumentId:doc,documents:[{id:doc,revision}],
    layout:{activeView:view,zoomPercent:100},statusBar:{saveStatus:'dirty'},sections:[]
  } as unknown as DesktopViewStateLike;
}

function opened(){
  const store=new EditorStore();
  store.attach((_,publish)=>publish());
  store.present(snapshot(4));
  return store;
}

test('a full render captures the previous tab first and publishes exactly once',()=>{
  const store=new EditorStore(),a=snapshot(4),b=snapshot(2,'B');
  const delta={block:'table',keys:['1:1'],checkResults:true};
  const focus={draftKey:'blk:text',caret:3};
  assert.throws(()=>store.present(a),/not attached/);
  store.attach((next,publish,dirty,insertion)=>{
    assert.equal(store.currentState,next===a?null:a);
    if(next===b){assert.equal(dirty,delta);assert.equal(insertion,focus)}
    publish();
    assert.equal(store.currentState,next);
    assert.throws(publish,/Duplicate/);
  });
  store.present(a);
  store.present(b,delta,focus);
  assert.throws(()=>store.attach(()=>{}),/already attached/);
  const disconnected=new EditorStore();
  disconnected.attach(()=>{});
  assert.throws(()=>disconnected.present(a),/Missing/);
});

test('out-of-order acknowledgements and stale revisions cannot revert newer edits',()=>{
  const store=opened(),slow=store.begin(),fast=store.begin();
  const next=snapshot(5);
  assert.ok(store.accept(fast,next));
  store.patch(next);
  assert.ok(!store.accept(slow,snapshot(4)));
  assert.ok(!store.accept(fast,next));
  assert.ok(!store.accept(store.begin(),snapshot(3)));
  assert.equal(store.currentState,next);
  const first=store.begin(),second=store.begin();
  assert.ok(store.accept(first,next),'issuing another request must not cancel an in-order edit');
  assert.ok(store.accept(second,next));
});

test('local acknowledgements cannot cross document, project or home boundaries, even after returning',()=>{
  for(const other of [snapshot(4,'B'),snapshot(4,'A','q'),snapshot(4,'A','p','home')]){
    const store=opened(),late=store.begin();
    assert.ok(!store.accept(store.begin(),other));
    assert.throws(()=>store.patch(other),/switch/);
    store.present(other);
    store.present(snapshot(4));
    assert.ok(!store.accept(late,snapshot(5)));
  }
});

test('save and sidebar patches at equal revision preserve nodes and skip full rendering',()=>{
  const store=new EditorStore(),original=snapshot(4);
  let renders=0;
  store.attach((_,publish)=>{renders++;publish()});
  store.present(original);
  const saved={...original,statusBar:{...original.statusBar,saveStatus:'saved'},
    layout:{...original.layout,rightToolboxOpen:false}};
  assert.ok(store.accept(store.begin(),saved));
  store.patch(saved);
  assert.equal(store.currentState,saved);
  assert.equal(store.setSaveStatus('q','error'),undefined);
  store.setSaveStatus('p','saving');
  store.setZoom(120);
  store.setBrowseMode(false);
  store.setStatusNote('export');
  assert.equal(store.extraStatusNote,'export');
  assert.equal(store.browseMode,false);
  assert.equal(store.currentState!.sections,original.sections);
  assert.equal(store.currentState!.layout.zoomPercent,120);
  assert.equal(store.currentState!.statusBar.saveStatus,'saving');
  assert.equal(saved.layout.zoomPercent,100);
  assert.equal(saved.statusBar.saveStatus,'saved');
  assert.equal(renders,1);
});

test('an authoritative discard may restore a lower revision but a late refresh cannot',()=>{
  const store=opened(),old=store.begin(),discard=store.begin(),restored=snapshot(1);
  assert.ok(store.accept(discard,restored,'transition'));
  store.present(restored);
  assert.ok(!store.accept(old,snapshot(4),'transition'));
  assert.equal(store.currentState,restored);
});

// Type-check the public boundary, including the two metadata writes that bypassed
// top-level assignment checks. These statements never run.
function readOnlyView(store:typeof import('../../src/shell/renderer/desktop/runtime.js').sessionState){
  // @ts-expect-error feature code cannot publish unvalidated local edits
  store.patch(snapshot(6));
  // @ts-expect-error feature code cannot publish unvalidated full renders
  store.present(snapshot(6));
  // @ts-expect-error tickets must be owned by a single commit
  store.begin();
  // @ts-expect-error only the store can publish a snapshot
  store.currentState=snapshot(6);
  // @ts-expect-error use setZoom
  store.currentState!.layout.zoomPercent=90;
  // @ts-expect-error use setSaveStatus
  store.currentState!.statusBar.saveStatus='saved';
}
