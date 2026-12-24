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
  const shortened=changeCells(merged,['0:2'],{op:'deleteRows'});
  assert.equal(shortened.spans!['-1:0']!.rows,1);
  assert.equal(shortened.headers[0],merged.headers[0]);
  assert.throws(()=>changeCells(merged,['-1:0'],{op:'paste',text:'X\tY'}));
  const flipped=changeCells(merged,['-1:0'],{op:'transpose'});
  const split=changeCells(flipped,['-1:0'],{op:'split'});
  assert.deepEqual(split.headers,['A','1']);
  assert.deepEqual(split.rows.map(row=>row.map(c=>c.text)),[['B','2'],['C','3']]);
});

test('paste preserves copied merges and allows complete but not partial replacement',()=>{
  const b=table('A\tB\tC\n1\t2\t3\n4\t5\t6');
  const source=changeCells(b,['0:0','0:1'],{op:'merge'});
  const copy={op:'paste' as const,text:'"1\n2"\t\t3',spans:source.spans};
  const out=changeCells(source,['1:0'],copy);
  assert.deepEqual(out.spans?.['1:0'],source.spans?.['0:0']);
  assert.deepEqual(changeCells(out,['1:0'],{op:'split'}).rows[1]!.map(c=>c.text),['1','2','3']);
  assert.deepEqual(changeCells(out,['1:0'],copy).spans,out.spans);
  const plain=changeCells(out,['1:0'],{op:'paste',text:'x\ty'});
  assert.equal(plain.spans?.['1:0'],undefined);
  assert.equal(plain.rows[1]![1]!.text,'y');
  assert.throws(()=>changeCells(out,['0:0'],{op:'paste',text:'a\nb'}),/entire merged/);
  assert.throws(()=>changeCells(b,['0:0'],{...copy,text:'a\tb\tc'}),/Overlapping/);
});

test('Excel paste offsets horizontal and vertical merges for the header without hiding values',()=>{
  const options={blockId:'excel' as BlockId,spans:{'0:0':{rows:1,cols:2},'1:0':{rows:2,cols:1},'1:2':{rows:2,cols:1}}};
  const text='Gain\t\tUnit\r\nOTA\t77\tdB\r\n\t66\t\r\n';
  const result=createTableBlockFromTsv(text,options);
  assert.ok(result.ok);
  assert.deepEqual(result.block.spans,{'-1:0':{rows:1,cols:2},'0:0':{rows:2,cols:1},'0:2':{rows:2,cols:1}});
  assert.equal(result.block.rows[1]![1]!.text,'66');
  assert.equal(createTableBlockFromTsv(text.replace('Gain\t','Gain\tHidden'),options).ok,false);
});

test('inserted tracks inherit individual cell formats in all four directions without copying values',()=>{
  const style={size:16*4/3,color:'#0070c0',fill:'#ffeecc',align:'right' as const,borders:15,bold:true,italic:true};
  const other={size:8,align:'center' as const,borders:0,underline:true};
  let b=changeCells(table('A\tB\tC\n1\t=B3\t3\n4\t5\t6'),['0:1'],{op:'style',style});
  b=changeCells(b,['0:0','-1:1'],{op:'style',style:other});
  for(const side of ['left','right','above','below'] as const){
    const out=changeCells(b,['0:1'],{op:'insert',side});
    const horizontal=side==='left'||side==='right';
    const y=Number(side==='below'),x=1+Number(side==='right');
    assert.deepEqual(out.cellStyles![y+':'+x],style);
    assert.deepEqual(out.cellStyles![horizontal?'-1:'+x:y+':0'],other);
    assert.equal(out.cellStyles![horizontal?'1:'+x:y+':2'],undefined);
    assert.equal(out.rows[y]![x]!.text,'');
    assert.notEqual(out.cellStyles![y+':'+x],b.cellStyles!['0:1']);
  }
  const merged=changeCells(b,['0:1','0:2'],{op:'merge'});
  const right=changeCells(merged,['0:1'],{op:'insert',side:'right'});
  assert.deepEqual(right.cellStyles!['0:3'],style);
  assert.equal(right.spans!['0:1']!.cols,2);
});

test('bulk insertion shifts formulas once, inherits styles and preserves reversible merges',()=>{
  let b=table('A\tB\tC\n1\t2\t=B3\n3\t4\t5');
  const style={size:16,color:'#0070c0',align:'center' as const,borders:0};
  b=changeCells(b,['0:2'],{op:'style',style});
  b=changeCells(b,['0:0','0:1','1:0','1:1'],{op:'merge'});
  const rows=changeCells(b,['0:2'],{op:'insert',side:'below',count:3});
  assert.equal(rows.revision,b.revision+1);
  for(const i of [1,2,3])assert.deepEqual(rows.cellStyles![i+':2'],style);
  const cols=changeCells(rows,['-1:0'],{op:'insert',side:'right',count:2});
  assert.equal(cols.rows[0]![4]!.text,'=D6');
  const split=changeCells(cols,['0:0'],{op:'split'});
  assert.deepEqual(split.rows[4]!.map(c=>c.text),['3','','','4','5']);
  assert.deepEqual(split.rows[0]!.map(c=>c.text),['1','','','2','=D6']);
  const top=changeCells(b,['-1:0'],{op:'insert',side:'above',count:2});
  assert.deepEqual(top.headers,['','','']);
  assert.deepEqual(top.rows[1]!.map(c=>c.text),['A','B','C']);
  for(const count of [0,-1,1.5,250001])assert.throws(()=>changeCells(b,['0:0'],{op:'insert',side:'left',count}));
});

test('fill handle extends units, numbers and labels, shifts references and copies styles',()=>{
  let b=table('A\tB\tC\tD\n1.0 V\t3\tADC-01\t=A2+$B$2\n1.1 V\t5\tADC-02\t=A3+$B$2\nx\tx\tx\tx\nx\tx\tx\tx');
  b=changeCells(b,['0:1'],{op:'style',style:{bold:true,color:'#0070c0'}});
  const keys=['0:0','0:1','0:2','0:3','1:0','1:1','1:2','1:3'];
  const out=changeCells(b,keys,{op:'fill',axis:'row',end:3});
  assert.deepEqual(out.rows[2]!.map(c=>c.text),['1.2 V','7','ADC-03','=A4+$B$2']);
  assert.deepEqual(out.rows[3]!.map(c=>c.text),['1.3 V','9','ADC-04','=A5+$B$2']);
  assert.deepEqual(out.cellStyles!['2:1'],b.cellStyles!['0:1']);
  assert.equal(b.rows[2]![1]!.text,'x');
  assert.equal(changeCells(b,keys,{op:'fill',axis:'row',end:3,ctrl:true}).rows[3]![0]!.text,'1.1 V');
});
test('fill handle reverses direction and rejects invalid or merged ranges',()=>{
  const b=table('A\tB\tC\tD\nx\tx\t10\t15\nx\tx\t8\t4\nx\tx\t6\t3');
  const left=changeCells(b,['0:2','0:3'],{op:'fill',axis:'col',end:0});
  assert.deepEqual(left.rows[0]!.map(c=>c.text),['0','5','10','15']);
  assert.equal(changeCells(b,['1:3','2:3'],{op:'fill',axis:'row',end:0}).rows[0]![3]!.text,'5');
  const merged=changeCells(b,['0:0','0:1'],{op:'merge'});
  assert.throws(()=>changeCells(merged,['0:2'],{op:'fill',axis:'col',end:0}));
  assert.throws(()=>changeCells(merged,['0:0'],{op:'fill',axis:'col',end:3}));
  assert.throws(()=>changeCells(b,['0:1','1:2'],{op:'fill',axis:'col',end:3}));
  assert.throws(()=>changeCells(b,['0:0'],{op:'fill',axis:'row',end:4}));
});

test('delete rows shortens vertical merges and moves the next group intact',()=>{
  let b=table('tag\tA\tB\n\t\t\nnext\tC\tD\n\t\t');
  b=changeCells(b,['-1:0','0:0'],{op:'merge'});
  b=changeCells(b,['1:0','2:0'],{op:'merge'});
  b=changeCells(b,['-1:0'],{op:'style',style:{bold:true}});
  for(const r of [-1,0]){
    const out=changeCells(b,[r+':1',r+':2'],{op:'deleteRows'});
    assert.equal(out.headers[0],'tag');
    assert.equal(out.cellStyles!['-1:0']!.bold,true);
    assert.equal(out.spans!['-1:0'],undefined);
    assert.equal(out.rows[0]![0]!.text,'next');
    assert.equal(out.spans!['0:0']!.rows,2);
  }
});

test('merge existing spans with adjacent cells and preserve row-major split positions',()=>{
  const source=table('A\tB\tC\n1\t2\t3\n4\t5\t6');
  const left=changeCells(source,['0:0','1:0'],{op:'merge'});
  const right=changeCells(left,['0:1','1:1'],{op:'merge'});
  const both=changeCells(right,['0:1','0:0'],{op:'merge'});
  assert.equal(both.rows[0]![0]!.text,'1\n2\n4\n5');
  const wider=changeCells(both,['0:0','0:2','1:2'],{op:'merge'});
  assert.deepEqual(wider.spans,{'0:0':{rows:2,cols:3,lengths:[1,1,1,1,1,1]}});
  assert.deepEqual(changeCells(wider,['0:0'],{op:'split'}).rows,source.rows);
  assert.throws(()=>changeCells(left,['0:0','0:1'],{op:'merge'}),/rectangle/);
  const edited=updateTableCell(left,0,0,'new');
  const expanded=changeCells(edited,['0:0','0:1','1:1'],{op:'merge'});
  assert.deepEqual(changeCells(expanded,['0:0'],{op:'split'}).rows,edited.rows);
});
