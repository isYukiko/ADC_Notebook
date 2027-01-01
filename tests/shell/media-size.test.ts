import test from 'node:test';
import assert from 'node:assert/strict';
import {dimensions,moveDivider,resize,track} from '../../src/shell/renderer/desktop/media-size';
import {cropAxis} from '../../src/shell/renderer/desktop/image-resize';

test('divider transfers only adjacent pixels at both limits without mutating history',()=>{
  const grid={kind:'table',columnWidthsPx:[70,88,112,55],rowHeightsPx:[30,40]} as const;
  for(const dx of [-300,-5.4,0,3.6,300]){
    const next=moveDivider(grid,1,dx);
    assert.deepEqual(dimensions(next),[325,70]);
    assert.equal(next.columnWidthsPx[0],70);
    assert.equal(next.columnWidthsPx[3],55);
    assert.ok(next.columnWidthsPx.every(w=>w>=32));
    assert.deepEqual(grid.columnWidthsPx,[70,88,112,55]);
  }
  assert.deepEqual(dimensions(track(grid,'row',1,55)),[325,85]);
  assert.deepEqual(dimensions(resize(null,grid,301,300,'width')),[301,70]);
  assert.deepEqual(dimensions(resize(null,grid,500,151,'height')),[325,151]);
});

test('crop preserves the opposite edge and resize respects the crop ratio',()=>{
  assert.deepEqual(cropAxis(320,0,1,80,true),{size:240,start:0.25,span:0.75});
  assert.deepEqual(cropAxis(240,0.25,0.75,-80,false),{size:160,start:0.25,span:0.5});
  const base={kind:'image',widthPx:160,heightPx:180,lockAspect:true,crop:{left:0.25,top:0,width:0.5,height:1}} as const;
  const image={naturalWidth:320,naturalHeight:180} as HTMLImageElement;
  assert.deepEqual(dimensions(resize(image,base,80,180,'width')),[80,90]);
});
