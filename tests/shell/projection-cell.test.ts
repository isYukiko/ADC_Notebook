import assert from 'node:assert/strict';
import test from 'node:test';
import type {BlockId,TableBlock} from '../../src/contracts';
import {EditorProjection} from '../../src/shell/editor-projection';
import {changeCells,createTableBlockFromTsv,updateTableCell} from '../../src/tables';
import {calculate} from '../../src/tables/engineering';
import {createSyntheticProject} from '../contracts/fixtures';

const project=createSyntheticProject(),doc=project.documents[project.documentOrder[0]!]!;
function table(tsv:string){
  const built=createTableBlockFromTsv(tsv,{blockId:'grid' as BlockId});
  assert.ok(built.ok);
  return built.block;
}

test('a cell edit reuses unrelated cells, readings and previews without reading their sources',()=>{
  const p=new EditorProjection();
  const source=table('Value\tUnit\n1mV\t$x$\n2\tother');
  let reads=0;
  const untouched={id:'untouched',get text(){reads++;return '2'}};
  const first={...source,rows:[source.rows[0]!,[untouched,source.rows[1]![1]!]],
    cellStyles:{'0:0':{engineering:true}}};
  const prior=p.draft(doc,project,first);
  const snapshot=structuredClone(prior);
  const next=updateTableCell(first,0,0,'2mV');
  reads=0;
  p.primeCell(first,next,0,0);
  const view=p.draft(doc,project,next);
  assert.equal(reads,0);
  assert.equal(view.rows![1],prior.rows![1]);
  assert.equal(view.rows![0]![1],prior.rows![0]![1]);
  assert.equal(view.cellMath,prior.cellMath);
  assert.equal(view.computed,calculate(next));
  assert.equal(view.computed!.numbers['1:0'],prior.computed!.numbers['1:0']);
  assert.deepEqual(view.computed!.numbers['0:0'],{n:.002,unit:'V'});
  assert.equal(view.rows![0]![0]!.text,'2mV');
  assert.deepEqual(prior,snapshot);
  assert.equal(p.draft(doc,project,first),prior);
  const cleared=updateTableCell(next,0,0,'label');
  p.primeCell(next,cleared,0,0);
  assert.equal(calculate(cleared).numbers['0:0'],undefined);
  assert.equal(view.computed!.numbers['0:0']!.n,.002);
});

test('edited merged headers discard split lengths and retain numbering until reordered',()=>{
  const p=new EditorProjection(),tokens:Record<string,number>={};
  const first=changeCells({...table('Gain\t$A$\n1\t2'),tags:{labels:[],numberTable:true,showLabels:true}},
    ['-1:0','-1:1'],{op:'merge'});
  const section=doc.sections[doc.rootSectionIds[0]!]!;
  const documentWith=(...tables:TableBlock[])=>({...doc,rootSectionIds:[section.id],
    sections:{[section.id]:{...section,blockIds:tables.map(t=>t.id)}},
    blocks:Object.fromEntries(tables.map(t=>[t.id,t]))});
  const before=documentWith(first);
  const old=p.sections(before,project,false,tokens)[0]!.blocks[0]!;
  const token=tokens[first.id];
  assert.ok(old.cellMath!['-1:0']);
  assert.ok(old.spans!['-1:0']!.lengths);
  const next=updateTableCell(first,-1,0,'Header'),current=documentWith(next);
  p.primeCell(first,next,-1,0);
  const view=p.projectChangedBlock(before,current,project,next,false,tokens);
  assert.notEqual(tokens[next.id],token);
  assert.equal(view.tablePrefix,'TABLE I.');
  assert.equal(view.rows,old.rows);
  assert.equal(view.computed,old.computed);
  assert.equal(view.cellMath!['-1:0'],undefined);
  assert.equal(view.spans!['-1:0']!.lengths,undefined);
  assert.equal(p.sections(current,project,false)[0]!.blocks[0],view);
  const reordered=documentWith({...first,id:'other' as BlockId},next);
  assert.equal(p.sections(reordered,project,false)[0]!.blocks[1]!.tablePrefix,'TABLE II.');
});

test('cell projections match fresh calculations across formulas, ranges, rules and math edits',()=>{
  const p=new EditorProjection();
  let block=table('2\tLimit\tTotal\n1\t3\t=SUM(A1:A2)\n4\t5\t=C2*2');
  block=changeCells(block,['0:1'],{op:'rule',rule:{op:'>',a:'A1',b:'',color:'#ff0000'}});
  p.draft(doc,project,block);
  for(const [row,col,text] of [[-1,0,'7'],[0,0,'$x$'],[0,0,'=C3'],[0,0,'2'],[0,2,'plain'],
    [1,2,'1'],[0,1,'8'],[0,1,'unknown'],[0,1,'9']] as const){
    const next=updateTableCell(block,row,col,text);
    p.primeCell(block,next,row,col);
    const actual=p.draft(doc,project,next);
    // A distinct block identity also bypasses the calculation cache.
    assert.deepEqual(actual,new EditorProjection().draft(doc,project,{...next}));
    block=next;
  }
});
