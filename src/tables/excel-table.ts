import {calculate,validRule,references} from './engineering';
import {editGrid,pastedStyle,rebase,type GridAction} from './grid-ops';
import { randomUUID } from 'node:crypto';
import type { BlockId, TableBlock, TableCell, TagMetadata, CellStyle, CellSpan } from '../contracts';
import { escapeHtml, renderNodes, serialize, tokenize } from '../math';

function normalizeRectangularRows(rows: string[][]): string[][] {
  const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
  return rows.map((row) => {
    if (row.length === maxCols) {
      return row;
    }
    return [...row, ...Array.from({ length: maxCols - row.length }, () => '')];
  });
}

/**
 * Parses Excel clipboard TSV text, supporting quoted multiline fields,
 * escaped quotes (""), trailing empty columns, empty cells, and Chinese text.
 * On malformed quoting (e.g. unclosed quote or stray trailing characters after closing quote),
 * falls back losslessly to raw line/tab splitting so no rows or quote characters are lost.
 * Never evaluates formulas; preserves display text only.
 */
export function parseExcelClipboardTsv(rawTsv: string): string[][] {
  if (!rawTsv) {
    return [];
  }

  // Strip one trailing line ending that Excel appends to copied ranges,
  // while preserving intentional trailing empty lines/columns inside content.
  let input = rawTsv.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (input.endsWith('\n')) {
    input = input.slice(0, -1);
  }
  if (input.length === 0) {
    return [];
  }

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;
  let justClosedQuote = false;
  let malformed = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
        justClosedQuote = true;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (justClosedQuote) {
      if (ch === '\t') {
        currentRow.push(currentCell);
        currentCell = '';
        justClosedQuote = false;
      } else if (ch === '\n') {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        justClosedQuote = false;
      } else {
        malformed = true;
        break;
      }
      continue;
    }

    if (ch === '"' && currentCell.length === 0) {
      inQuotes = true;
    } else if (ch === '\t') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (inQuotes || malformed) {
    const fallbackRows = input.split('\n').map((line) => line.split('\t'));
    return normalizeRectangularRows(fallbackRows);
  }

  currentRow.push(currentCell);
  rows.push(currentRow);

  // Normalize column count across all rows so ragged TSVs stay rectangular.
  return normalizeRectangularRows(rows);
}

export function createTableBlockFromTsv(
  rawTsv: string,
  options: {
    blockId: BlockId;
    firstRowIsHeader?: boolean;
    spans?:TableBlock['spans'];
    styles?:TableBlock['cellStyles'];
    tags?: TagMetadata;
  },
): { ok: true; block: TableBlock } | { ok: false; message: string } {
  const parsed = parseExcelClipboardTsv(rawTsv);
  if (parsed.length === 0 || parsed[0]!.length === 0) {
    return { ok: false, message: '剪贴板不包含有效表格数据' };
  }

  const firstRowIsHeader = options.firstRowIsHeader ?? true;
  const colCount = parsed[0]!.length;
  const headers = firstRowIsHeader
    ? parsed[0]!
    : Array.from({ length: colCount }, (_, idx) => `列 ${idx + 1}`);
  const dataRows = firstRowIsHeader ? parsed.slice(1) : parsed;

  const ts = new Date().toISOString();
  const rows: TableCell[][] = dataRows.map((row, rIdx) =>
    row.map((cellText, cIdx) => ({
      id: `${options.blockId}-r${rIdx}-c${cIdx}`,
      text: cellText,
    })),
  );

  const cellStyles:Record<string,CellStyle>={};
  for(const [key,raw] of Object.entries(options.styles??{})){
    const [r,c]=key.split(':').map(Number) as [number,number];
    if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||r>=parsed.length||c<0||c>=colCount)continue;
    const style=pastedStyle(raw);
    if(style)cellStyles[(r-(firstRowIsHeader?1:0))+':'+c]=style;
  }
  const block: TableBlock = {
    ...(Object.keys(cellStyles).length?{cellStyles}:{}),
    id: options.blockId,
    kind: 'table',
    revision: 1,
    tags: options.tags ?? { labels: [] },
    headers,
    rows,
    createdAt: ts,
    updatedAt: ts,
  };

  if(options.spans){
    const spans:Record<string,CellSpan>={};
    for(const [key,{rows,cols}] of Object.entries(options.spans)){
      const [r,c]=key.split(':').map(Number) as [number,number];
      spans[(r-(firstRowIsHeader?1:0))+':'+c]={rows,cols};
    }
    const merged={...block,spans};
    try{
      for(const key of coveredCells(merged)){
        const [r,c]=key.split(':').map(Number) as [number,number];
        if(parsed[r+(firstRowIsHeader?1:0)]![c])throw Error();
      }
      return {ok:true,block:merged};
    }catch{return {ok:false,message:'Merged cells do not match the copied range.'}}
  }
  return { ok: true, block };
}

export interface CellEdit {
  row: number;
  col: number;
  text: string;
}

export function cellText(block: TableBlock, row: number, col: number): string | undefined {
  if (!Number.isInteger(row) || !Number.isInteger(col) || col < 0) return;
  return row === -1 ? block.headers[col] : block.rows[row]?.[col]?.text;
}

/** Apply one edit per address atomically. Copy only touched rows, once each. */
export function editTableCells(block: TableBlock, edits: readonly CellEdit[]): TableBlock | undefined {
  let spans:Record<string,CellSpan>|undefined;
  const covered=block.spans?coveredCells(block):undefined;
  let headers: string[] | undefined;
  const modified = new Map<number, TableCell[]>();
  for (const {row, col, text} of edits) {
    const previous = cellText(block, row, col);
    if (previous === undefined || typeof text !== 'string') return;
    const key=row+':'+col;
    if(covered?.has(key))return;
    const span=block.spans?.[key];
    if(span?.lengths && previous!==text){
      spans??={...block.spans};
      spans[key]={rows:span.rows,cols:span.cols};
    }
    if (row === -1) {
      if (previous !== text || headers) (headers ??= block.headers.slice())[col] = text;
      continue;
    }
    let cells = modified.get(row);
    if (!cells) {
      if (previous === text) continue;
      cells = block.rows[row]!.slice();
      modified.set(row, cells);
    }
    cells[col] = {...cells[col]!, text};
  }
  if (!headers && !modified.size) return block;
  const rows = modified.size ? block.rows.slice() : undefined;
  if (rows) for (const [index, cells] of modified) rows[index] = cells;
  return {
    ...block, spans:spans??block.spans, headers: headers ?? block.headers, rows: rows ?? block.rows,
    revision: block.revision + 1, updatedAt: new Date().toISOString(),
  };
}

export function updateTableCell(
  block: TableBlock, row: number, col: number, text: string,
): TableBlock {
  return editTableCells(block, [{row, col, text}]) ?? block;
}


type InsertSide='above'|'below'|'left'|'right';
export type CellAction = GridAction
  | {op:'insert';side:InsertSide;count?:number}
  | {op:'merge'|'split'}
  | {op:'borders';mode:'all'|'none'}
  | {op:'style';style:CellStyle}
  | {op:'resetColor';key:'fill'|'color'};

export function coveredCells(block:TableBlock){
  const covered=new Set<string>();
  for(const [key,{rows,cols}] of Object.entries(block.spans??{})){
    const [r,c]=key.split(':').map(Number) as [number,number];
    if(!Number.isInteger(r)||!Number.isInteger(c)||!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||cols<1||r< -1||c<0||
       r+rows>block.rows.length||c+cols>block.headers.length||rows>65534||cols>1000)
      throw Error('Invalid merged cell dimensions.');
    for(let i=r;i<r+rows;i++)for(let j=c;j<c+cols;j++){
      const k=i+':'+j;
      if(k===key)continue;
      if(covered.has(k)||block.spans?.[k])throw Error('Overlapping merged cells.');
      covered.add(k);
    }
  }
  return covered;
}

export function cleanCellStyle(style:CellStyle):CellStyle {
  const out:CellStyle={};
  for(const k of ['bold','italic','underline','strike','engineering'] as const)
    if(typeof style[k]==='boolean')out[k]=style[k];
  for(const k of ['color','fill'] as const)
    if(typeof style[k]==='string'&&/^#[0-9a-f]{6}$/i.test(style[k]!))out[k]=style[k];
  if(Number.isInteger(style.borders)&&style.borders!>=0&&style.borders!<=15)out.borders=style.borders;
  if(style.rule&&validRule(style.rule))out.rule=style.rule;
  if(style.align==='left'||style.align==='center'||style.align==='right')out.align=style.align;
  const px=style.size;
  if(typeof px==='number'&&px>=8&&px<=72){
    const pt=px*3/4;
    if(Number.isInteger(px)||(pt<=24&&pt%2===0))out.size=px;
  }
  return out;
}

// Coordinates include header row -1. A cut through another merged region
// extends that span and adds empty entries to its reversible split map.
function insertTracks(block:TableBlock,key:string,side:InsertSide,count=1):TableBlock{
  const [r,c]=key.split(':').map(Number) as [number,number];
  if(!['above','below','left','right'].includes(side)||r+':'+c!==key||cellText(block,r,c)===undefined)
    throw Error('Invalid insertion point.');
  const anchor=block.spans?.[key];
  const horizontal=side==='left'||side==='right';
  const height=block.rows.length+1,width=block.headers.length;
  if(!Number.isSafeInteger(count)||count<1||(horizontal?height*(width+count):width*(height+count))>250000)
    throw Error('Enter a positive whole number that keeps the table within 250,000 cells.');
  const at=horizontal?c+(side==='right'?(anchor?.cols??1):0):r+(side==='below'?(anchor?.rows??1):0);
  const shift=(k:string)=>{
    const [y,x]=k.split(':').map(Number) as [number,number];
    return (y+(!horizontal&&y>=at?count:0))+':'+(x+(horizontal&&x>=at?count:0));
  };
  const insert=<T>(values:readonly T[],index:number,make:(i:number)=>T)=>
    [...values.slice(0,index),...Array.from({length:count},(_,i)=>make(i)),...values.slice(index)];
  const cell=(text=''):TableCell=>({text,id:randomUUID()});
  const headers=horizontal?insert(block.headers,at,()=>''):at===-1?block.headers.map(()=>''):block.headers;
  const rows=horizontal?block.rows.map(row=>insert(row,at,()=>cell())):
    insert(block.rows,Math.max(0,at),i=>block.headers.map(value=>cell(at===-1&&i===count-1?value:'')));
  const widths=block.columnWidthsPx,heights=block.rowHeightsPx;
  // For a merged selection, sample the edge immediately next to the insertion.
  const after=side==='right'||side==='below';
  const source=at-Number(after);
  const owners=new Map<number,string>();
  const spans:Record<string,CellSpan>={};
  for(const [k,s] of Object.entries(block.spans??{})){
    const [y,x]=k.split(':').map(Number) as [number,number];
    const start=horizontal?x:y;
    if(source>=start&&source<start+(horizontal?s.cols:s.rows)){
      const first=horizontal?y:x;
      for(let i=first;i<first+(horizontal?s.rows:s.cols);i++)owners.set(i,k);
    }
    const offset=at-start;
    if(offset<=0||offset>=(horizontal?s.cols:s.rows)){spans[shift(k)]=s;continue}
    const cols=s.cols+(horizontal?count:0),rows=s.rows+(horizontal?0:count);
    if(cols>1000||rows>65534)throw Error('Split the merged cells before inserting.');
    const old=s.lengths;
    const lengths=old&&Array.from({length:rows*cols},(_,i)=>{
      const y=Math.floor(i/cols),x=i%cols,track=horizontal?x:y;
      if(track>=offset&&track<offset+count)return 0;
      return old[y*s.cols+x-(track>=offset?count*(horizontal?1:cols):0)]!;
    });
    spans[k]={rows,cols,lengths};
  }
  const next=rebase({...block,headers,rows,spans:block.spans?spans:undefined,
    cellStyles:block.cellStyles&&Object.fromEntries(Object.entries(block.cellStyles).map(([k,v])=>[shift(k),v])),
    columnWidthsPx:horizontal&&widths?insert(widths,at,()=>widths[source]!):widths,
    rowHeightsPx:!horizontal&&heights?insert(heights,at+1,()=>heights[source+1]!):heights,
    revision:block.revision+1,updatedAt:new Date().toISOString()},
    (y,x)=>[y+(!horizontal&&y>=at?count:0),x+(horizontal&&x>=at?count:0)]);
  if(!next.cellStyles)return next;
  const styles:Record<string,CellStyle>={...next.cellStyles};
  const keyAt=(track:number,i:number)=>horizontal?i+':'+track:track+':'+i;
  const translate=(value:string,delta:number)=>references(value,(y,x,fixY,fixX)=>[
    y+(!horizontal&&!fixY?delta:0),x+(horizontal&&!fixX?delta:0)
  ]);
  for(let i=horizontal?-1:0;i<(horizontal?block.rows.length:block.headers.length);i++){
    const style=styles[shift(owners.get(i)??keyAt(source,i))];
    if(!style)continue;
    for(let j=0;j<count;j++){
      const copy={...style};
      if(copy.rule){
        const rule=copy.rule,delta=after?j+1:j-count;
        copy.rule={...rule,a:translate(rule.a,delta),b:translate(rule.b,delta)};
      }
      styles[keyAt(at+j,i)]=copy;
    }
  }
  return {...next,cellStyles:styles};
}

export function changeCells(block:TableBlock,keys:string[],action:CellAction,dirty?:Set<string>):TableBlock{
  const selected=new Set(keys);
  if(!selected.size)throw Error('Select cells first.');
  const covered=coveredCells(block);
  if(action.op==='fill'||action.op==='erase'||action.op==='deleteRows'||action.op==='deleteCols'||action.op==='transpose'||action.op==='rule'||action.op==='paste')
    return editGrid(block,selected,action,covered,action.op==='paste'?parseExcelClipboardTsv(action.text):undefined,dirty);
  if(action.op==='insert'){
    if(selected.size!==1||covered.has(keys[0]!))throw Error('Choose one visible insertion point.');
    return insertTracks(block,keys[0]!,action.side,action.count);
  }
  const spans={...block.spans};
  const styles={...block.cellStyles};
  const edits:CellEdit[]=[];
  let top=Infinity,left=Infinity,bottom=-1,right=-1,split=false,area=0;
  let originals:Map<string,string>|undefined,mergedSpan:CellSpan|undefined;
  // A shared edge must be removed from both cells, including merged neighbors.
  const owners=new Map<string,string>();
  if(action.op==='borders'&&action.mode==='none'&&covered.size){
    for(const [key,span] of Object.entries(spans)){
      const [r,c]=key.split(':').map(Number) as [number,number];
      for(let y=r;y<r+span.rows;y++)for(let x=c;x<c+span.cols;x++)owners.set(y+':'+x,key);
    }
  }
  function clearEdge(r:number,c:number,bit:number){
    if(r< -1||r>=block.rows.length||c<0||c>=block.headers.length)return;
    const position=r+':'+c,key=owners.get(position)??position;
    if(selected.has(key))return;
    dirty?.add(key);
    styles[key]={...styles[key],borders:(styles[key]?.borders??15)&~bit};
  }
  const patch=action.op==='style'?cleanCellStyle(action.style):{};
  if(action.op==='style'&&Object.keys(patch).length!==Object.keys(action.style).length)
    throw Error('Invalid cell formatting.');
  for(const key of selected){
    const [r,c]=key.split(':').map(Number) as [number,number];
    const text=cellText(block,r,c);
    if(text===undefined||r+':'+c!==key||covered.has(key))throw Error('Select visible cells again.');
    const span=spans[key];
    if(action.op==='merge'){
      const h=span?.rows??1,w=span?.cols??1;
      top=Math.min(top,r);left=Math.min(left,c);
      bottom=Math.max(bottom,r+h-1);right=Math.max(right,c+w-1);
      area+=h*w;
    }
    if(action.op==='split'||action.op==='merge'){
      if(!span)continue;
      split=true;
      let offset=0;
      if(span.lengths&&(span.lengths.length!==span.rows*span.cols||
        span.lengths.some(n=>!Number.isSafeInteger(n)||n<0)))throw Error('Invalid merge metadata.');
      span.lengths?.forEach((length,i)=>{
        if(length&&offset&&text[offset-1]!=='\n')throw Error('Merged text changed.');
        const row=r+Math.floor(i/span.cols),col=c+i%span.cols,value=text.slice(offset,offset+length);
        // Reuse split offsets in memory. Publish only the final rectangle.
        if(action.op==='merge')(originals??=new Map()).set(row+':'+col,value);
        else edits.push({row,col,text:value});
        if(length)offset+=length+1;
      });
      if(span.lengths&&Math.max(0,offset-1)!==text.length)throw Error('Merged text changed.');
      delete spans[key];
    }else if(action.op==='borders'){
      if(action.mode!=='none'&&action.mode!=='all')throw Error('Unknown border option.');
      const h=span?.rows??1,w=span?.cols??1;
      for(let y=r;y<r+h;y++)for(let x=c;x<c+w;x++){
        const address=y+':'+x;
        dirty?.add(address);
        styles[address]={...styles[address],borders:action.mode==='all'?15:0};
      }
      if(action.mode==='none'){
        for(let x=c;x<c+w;x++){clearEdge(r-1,x,4);clearEdge(r+h,x,1)}
        for(let y=r;y<r+h;y++){clearEdge(y,c-1,2);clearEdge(y,c+w,8)}
      }
    }else if(action.op==='style'||action.op==='resetColor'){
      for(let row=r;row<r+(span?.rows??1);row++)for(let col=c;col<c+(span?.cols??1);col++){
        const address=row+':'+col;
        dirty?.add(address);
        if(action.op==='resetColor'){
          const style={...styles[address]};
          delete style[action.key];
          if(Object.keys(style).length)styles[address]=style;
          else delete styles[address];
        }else styles[address]={...styles[address],...patch};
      }
    }else throw Error('Unknown table action.');
  }
  if(action.op==='merge'){
    const rows=bottom-top+1,cols=right-left+1;
    if(rows*cols!==area||selected.size<2||rows>65534||cols>1000)
      throw Error('Select a continuous rectangle of at least two cells.');
    const parts:string[]=[];
    for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
      parts.push(originals?.get(row+':'+col)??cellText(block,row,col)!);
      if(row!==top||col!==left)edits.push({row,col,text:''});
    }
    edits.push({row:top,col:left,text:parts.filter(Boolean).join('\n')});
    mergedSpan={rows,cols,lengths:parts.map(s=>s.length)};
  }
  if(action.op==='split'&&!split)throw Error('Select a merged cell to split.');
  const next=editTableCells(action.op==='split'||action.op==='merge'?{...block,spans}:block,edits);
  if(!next)throw Error('Invalid cell selection.');
  if(mergedSpan)spans[top+':'+left]=mergedSpan;
  return {...next,spans:Object.keys(spans).length?spans:undefined,
    cellStyles:Object.keys(styles).length?styles:undefined,
    revision:block.revision+1,updatedAt:new Date().toISOString()};
}

/** Only explicitly delimited table formulas are interpreted. */
export function renderCellMath(source:string, forEditor=false):string|undefined{
  if(!source.includes('$'))return;
  const {nodes}=tokenize(source,'body');
  if(!nodes.some(n=>n.kind==='math'))return;
  // SVG paths inside KaTeX contain line breaks. Convert only user-authored text.
  if (!forEditor) return nodes.map(node=>node.kind==='text'
    ? escapeHtml(node.text).replace(/\r?\n/g,'<br />') : renderNodes([node]).html).join('');
  // Search offsets in a table refer to raw TeX, including its delimiters.
  return nodes.map(node => node.kind === 'text' ? escapeHtml(node.text) :
    '<span data-math-length="' + serialize([node]).length + '">' +
      renderNodes([node]).html + '</span>').join('');
}

export function renderTableForPrint(block: TableBlock,math=true): string {
  const computed=math?calculate(block):undefined;
  const cellHtml=(source:string)=>(math?renderCellMath(source):undefined)??escapeHtml(source).replace(/\r?\n/g,'<br />');
  const widths=block.columnWidthsPx,heights=block.rowHeightsPx;
  const valid=(arr:readonly number[]|undefined,count:number):arr is readonly number[]=>
    Array.isArray(arr)&&arr.length===count&&arr.every(n=>Number.isSafeInteger(n)&&n>0);
  const width=valid(widths,block.headers.length)?widths.reduce((a,b)=>a+b,0):0;
  const sizing=width?'width:'+width+'px;max-width:100%;table-layout:fixed;overflow-wrap:anywhere;':'';
  const style=' style="'+sizing+'margin-inline:auto"';
  const columns=width?'<colgroup>'+widths!.map(w=>'<col style="width:'+(100*w/width)+'%">').join('')+'</colgroup>':'';
  const rowHeight=valid(heights,block.rows.length+1)?(i:number)=>' style="height:'+heights[i]+'px"':()=>'';
  const covered=coveredCells(block);
  function cell(value:string,row:number,col:number){
    const key=row+':'+col;
    if(covered.has(key))return '';
    const tag=row===-1?'th':'td',span=block.spans?.[key];
    const s=cleanCellStyle(block.cellStyles?.[key]??{});
    if(computed?.fills[key])s.fill=computed.fills[key];
    if(computed?.display[key])value=computed.display[key]!;
    const lines=[s.underline?'underline':'',s.strike?'line-through':''].filter(Boolean).join(' ');
    const css=[
      s.bold!==undefined?'font-weight:'+(s.bold?700:400):'',
      s.italic?'font-style:italic':'',lines?'text-decoration:'+lines:'',
      s.color?'color:'+s.color:'',s.fill?'background-color:'+s.fill:'',
      s.borders!==undefined?'border:1px solid '+(math?'#000':'#78a9e9')+';border-style:'+ [1,2,4,8].map(bit=>s.borders!&bit?'solid':'none').join(' '):'',
      s.align?'text-align:'+s.align:'',s.size?'font-size:'+s.size+'px':''
    ].filter(Boolean).join(';');
    let attrs=span?' rowspan="'+span.rows+'" colspan="'+span.cols+'"':'';
    if(css)attrs+=' style="'+css+'"';
    if(!math&&s.borders!==undefined)attrs+=' data-borders="'+s.borders+'"';
    if(!math&&s.engineering)attrs+=' data-engineering="1"';
    if(!math&&s.rule)attrs+=' data-rule="'+encodeURIComponent(JSON.stringify(s.rule))+'"';
    if(!math&&span?.lengths)attrs+=' data-lengths="'+span.lengths.join(',')+'"';
    return '<'+tag+attrs+'>'+cellHtml(value)+'</'+tag+'>';
  }
  const header='<tr'+rowHeight(0)+'>'+block.headers.map((v,i)=>cell(v,-1,i)).join('')+'</tr>';
  const body=block.rows.map((r,i)=>'<tr'+rowHeight(i+1)+'>'+r.map((v,j)=>cell(v.text,i,j)).join('')+'</tr>').join('');
  const crosses=Object.entries(block.spans??{}).some(([k,s])=>k.startsWith('-1:')&&s.rows>1);
  return '<table class="adcn-table"'+style+'>'+columns+(crosses?'<tbody>'+header:'<thead>'+header+'</thead><tbody>')+body+'</tbody></table>';
}
