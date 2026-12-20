import test from 'node:test';
import assert from 'node:assert/strict';
import {changeCells,createTableBlockFromTsv,renderTableForPrint,updateTableCell} from '../../src/tables';
import {calculate,letters,reading} from '../../src/tables/engineering';
import type {BlockId,TableBlock} from '../../src/contracts';

function table(tsv:string){
  const result=createTableBlockFromTsv(tsv,{blockId:'test-grid' as BlockId});
  assert.ok(result.ok);
  return result.block;
}
const number=(b:TableBlock,k:string)=>calculate(b).numbers[k]?.n;
test('prefixed units are opt-in and retain their source',()=>{
  assert.deepEqual(reading(' 1.2 mV '),{n:1.2,unit:'mV'});
  for(const [text,value,unit] of [['1Meg',1e6,''],['4MHz',4e6,'Hz'],['2mA',.002,'A'],['3μA',.000003,'A'],
    ['1kΩ',1000,'Ω'],['5pF',5e-12,'F'],['2.5e3',2500,''],['4dB',4,'dB']] as const)
    assert.deepEqual(reading(text,true),{n:value,unit});
  assert.equal(reading('abc'),undefined);
  assert.equal(letters(26),'AA');assert.equal(letters(701),'ZZ');
});
test('formulas evaluate references, ranges, constants and isolate invalid inputs',()=>{
  const b=table('A\tB\tC\tD\n2\t4\t=AVERAGE(A2:B2)\t=20*LOG10(100)\n=2+3*4\t=ABS(-5)\t=MEDIAN(A2:B2,5)\t=MAX(A2:B2)-MIN(A2:B2)\n=1/0\t=B4\t=D4\t=C4\n=Z20\t=STDEV(A2:B2)\t=1V+2A\t=constructor(42)');
  assert.deepEqual(Object.values(calculate(b).display).sort(),['3','40','14','5','4','2','#DIV/0!','#CYCLE!','#CYCLE!','#CYCLE!','#REF!','1.41421356237','#UNIT!','#NAME?'].sort());
  assert.equal(number(b,'1:0'),14);
});
test('engineering rules follow values and print results without changing formula source',()=>{
  let b=table('Limit\tTT\tSS\tTotal\n1mA\t500uA\t2mA\t=SUM(B2:C2)\n3mA\t2mA\t4mA\t=$C3/$B3');
  const keys=['0:1','0:2','1:1','1:2'];
  b=changeCells(b,[...keys,'0:0','1:0'],{op:'style',style:{engineering:true}});
  b=changeCells(b,keys,{op:'rule',rule:{op:'<',a:'$A2',b:'',color:'#ffeedd'}});
  assert.deepEqual(Object.keys(calculate(b).fills),['0:1','1:1']);
  assert.equal(calculate(b).display['0:3'],'0.0025 A');
  assert.match(renderTableForPrint(b),/0\.0025 A/);
  assert.match(renderTableForPrint(b),/background-color:#ffeedd/);
  assert.match(renderTableForPrint(b,false),/=SUM\(B2:C2\)/);
  b=updateTableCell(b,0,1,'2mA');
  assert.equal(calculate(b).display['0:3'],'0.004 A');
  assert.equal(calculate(b).fills['0:1'],undefined);
  for(const [op,count] of [['between',3],['outside',1],['min',3],['max',1],['=',3],['!=',1]] as const){
    b=changeCells(b,keys,{op:'rule',rule:{op,a:'2mA',b:'3mA',color:'#ff0000'}});
    assert.equal(Object.keys(calculate(b).fills).length,count);
  }
});
test('paste expands sized tables with quoted TSV, translates relative refs and keeps formatting on erase',()=>{
  const b={...table('A\tB\n1\t2'),columnWidthsPx:[120,60],rowHeightsPx:[28,30]};
  let a=changeCells(b,['0:1'],{op:'paste',text:'"x\ny"\t3\r\n4\t=A2+$A2+A$2+$A$2\r\n',origin:[0,0]});
  assert.equal(a.rows[0]![1]!.text,'x\ny');
  assert.equal(a.rows[1]![2]!.text,'=B2+$A2+B$2+$A$2');
  assert.deepEqual(a.columnWidthsPx,[120,60,60]);
  assert.deepEqual(a.rowHeightsPx,[28,30,30]);
  a=changeCells(a,['0:1'],{op:'style',style:{bold:true}});
  a=changeCells(a,['0:1','1:2'],{op:'erase'});
  assert.equal(a.cellStyles!['0:1']?.bold,true);
  assert.equal(a.rows[1]![2]!.text,'');
  assert.equal(b.rows[0]![1]!.text,'2');
});
test('structural edits update addresses and preserve transposed merge contents',()=>{
  let b=table('A\tB\tC\n1\t2\t=A2+B2\n3\t4\t=A3+B3');
  b=changeCells(b,['0:0'],{op:'insert',side:'left'});
  assert.equal(b.rows[0]![3]!.text,'=B2+C2');
  b=changeCells(b,['0:0'],{op:'deleteCols'});
  b=changeCells(b,['0:0'],{op:'deleteRows'});
  assert.equal(b.rows[0]![2]!.text,'=A2+B2');
  b=changeCells(b,['0:1'],{op:'deleteCols'});
  assert.equal(calculate(b).display['0:1'],'#REF!');
  assert.throws(()=>changeCells(b,['0:0','0:1'],{op:'deleteCols'}));
  const merged=changeCells(table('A\tB\tC\n1\t2\t3'),['-1:0','-1:1','0:0','0:1'],{op:'merge'});
  assert.throws(()=>changeCells(merged,['-1:0'],{op:'deleteCols'}));
  assert.throws(()=>changeCells(merged,['0:2'],{op:'deleteRows'}));
  assert.throws(()=>changeCells(merged,['-1:0'],{op:'paste',text:'X\tY'}));
  const flipped=changeCells(merged,['-1:0'],{op:'transpose'});
  const split=changeCells(flipped,['-1:0'],{op:'split'});
  assert.deepEqual(split.headers,['A','1']);
  assert.deepEqual(split.rows.map(row=>row.map(c=>c.text)),[['B','2'],['C','3']]);
});
