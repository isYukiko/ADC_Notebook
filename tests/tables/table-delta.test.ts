import test from 'node:test';
import assert from 'node:assert/strict';
import type { BlockId } from '../../src/contracts';
import { changeCells, createTableBlockFromTsv, type CellAction } from '../../src/tables';

function grid(rows:number,cols:number) {
  const tsv=Array(rows).fill(Array(cols).fill('1').join('\t')).join('\n');
  const result=createTableBlockFromTsv(tsv,{blockId:'write-set' as BlockId});
  assert.ok(result.ok);
  return result.block;
}

test('table delta scales with the edited range and includes shared edges',()=>{
  const block=grid(1000,20);
  function check(keys:string[],action:CellAction,expected:string[]){
    const dirty=new Set<string>();
    changeCells(block,keys,action,dirty);
    assert.deepEqual(dirty,new Set(expected));
  }
  const key=['500:5'];
  check(key,{op:'style',style:{bold:true}},key);
  const range=Array.from({length:10},(_,i)=>'500:'+i);
  check(range,{op:'style',style:{fill:'#ff0000'}},range);
  check(key,{op:'borders',mode:'none'},['500:5','500:4','500:6','499:5','501:5']);
  check(key,{op:'fill',axis:'row',end:503},['501:5','502:5','503:5']);
  check(key,{op:'fill',axis:'col',end:2},['500:2','500:3','500:4']);
  check(key,{op:'paste',text:'"a\nb"\t2\n3\t4'},['500:5','500:6','501:5','501:6']);
  check(range,{op:'erase'},range);
});

test('shared border reports merged owner instead of the covered coordinate',()=>{
  const block=changeCells(grid(4,4),['0:0','1:0'],{op:'merge'});
  const dirty=new Set<string>();
  changeCells(block,['1:1'],{op:'borders',mode:'none'},dirty);
  assert.ok(dirty.has('0:0'));
  assert.ok(!dirty.has('1:0'));
});

