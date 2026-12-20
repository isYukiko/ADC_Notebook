import {randomUUID} from 'node:crypto';
import type {CellStyle,CellSpan,TableBlock,TableCell} from '../contracts';
import {references,letters,validRule,reading} from './engineering';

type Point=[number,number];
type MapPoint=(r:number,c:number)=>Point|undefined;
type Rule=NonNullable<CellStyle['rule']>;
export type GridAction=
  | {op:'erase'|'transpose'|'deleteRows'|'deleteCols'}
  | {op:'paste';text:string;origin?:Point}
  | {op:'rule';rule?:Rule};
function point(key:string):Point{return key.split(':').map(Number) as Point}
const address=(r:number,c:number)=>letters(c)+(r+2);
const blank=(text=''):TableCell=>({id:randomUUID(),text});
const move=(r:number,c:number)=>(y:number,x:number,fy:boolean,fx:boolean):Point=>[y+(fy?0:r),x+(fx?0:c)];
const formula=(s:string,map:Parameters<typeof references>[1],flip=false)=>s.startsWith('=')?references(s,map,flip):s;
export function rebase(b:TableBlock,map:MapPoint,flip=false):TableBlock{
  const styles={...b.cellStyles};
  for(const [k,s] of Object.entries(styles)){
    const rule=s.rule;if(!rule)continue;
    styles[k]={...s,rule:{...rule,a:references(rule.a,map,flip),b:references(rule.b,map,flip)}};
  }
  return {...b,cellStyles:b.cellStyles&&styles,headers:b.headers.map(t=>formula(t,map,flip)),
    rows:b.rows.map(row=>row.map(cell=>{
      const text=formula(cell.text,map,flip);return text===cell.text?cell:{...cell,text};
    }))};
}
export function editGrid(b:TableBlock,keys:Set<string>,action:GridAction,covered:Set<string>,paste?:string[][]):TableBlock{
  let top=Infinity,left=Infinity,bottom=-1,right=-1;
  const rs=new Set<number>(),cs=new Set<number>();
  const styles={...b.cellStyles},spans={...b.spans};
  for(const k of keys){
    const [r,c]=point(k);
    if(!Number.isInteger(r)||!Number.isInteger(c)||k!==r+':'+c||r< -1||c<0||r>=b.rows.length||c>=b.headers.length||covered.has(k))
      throw Error('Select visible cells.');
    const s=spans[k],y=r+(s?.rows??1),x=c+(s?.cols??1);
    top=Math.min(top,r);left=Math.min(left,c);bottom=Math.max(bottom,y-1);right=Math.max(right,x-1);
    // Deletion follows selected anchors. A merged cell alone must never
    // silently include a neighbouring row or column containing other data.
    rs.add(r);cs.add(c);
  }
  const stamp={revision:b.revision+1,updatedAt:new Date().toISOString()};
  if(action.op==='rule'){
    const rule=action.rule;
    const extreme=rule&&(rule.op==='max'||rule.op==='min');
    const valid=(x:string)=>!!reading(x,true)||/^\$?[a-z]{1,5}\$?[1-9]\d{0,6}$/i.test(x);
    if(rule&&(!validRule(rule)||!extreme&&(!valid(rule.a)||(['between','outside'].includes(rule.op)&&!valid(rule.b)))))
      throw Error('Enter a number, quantity or cell reference.');
    for(const k of keys){
      const [r,c]=point(k),s={...styles[k]};
      if(rule){
        const map=move(r-top,c-left);
        s.rule={...rule,a:extreme?address(top,left):references(rule.a,map),b:extreme?address(bottom,right):references(rule.b,map)};
      }else delete s.rule;
      if(Object.keys(s).length)styles[k]=s;else delete styles[k];
    }
    return {...b,...stamp,cellStyles:styles};
  }
  const h=b.rows.length+1,w=b.headers.length;
  const cells=[b.headers.map(blank),...b.rows.map(r=>r.slice())];
  const finish=(grid:TableCell[][]):TableBlock=>({...b,...stamp,headers:grid[0]!.map(c=>c.text),rows:grid.slice(1)});
  if(action.op==='paste'||action.op==='erase'){
    let width=w,height=h;
    const write=(r:number,c:number,text:string)=>{
      const k=r+':'+c,cell=cells[r+1]![c]!;
      if(covered.has(k))throw Error('Split merged cells before pasting across them.');
      if(spans[k]&&text!==cell.text)spans[k]={...spans[k]!,lengths:undefined};
      cells[r+1]![c]={...cell,text};
    };
    if(action.op==='erase'){
      for(const key of keys)write(...point(key),'');
    }else{
      if(!paste?.length||!paste[0]?.length)throw Error('Clipboard is empty.');
      const origin='origin' in action?action.origin:undefined;
      const map=origin?move(top-origin[0],left-origin[1]):undefined;
      const adjust=(s:string)=>map?formula(s,map):s;
      width=Math.max(w,left+paste[0].length);height=Math.max(h,top+1+paste.length);
      if(paste.length*paste[0].length>1){
        for(const k of Object.keys(spans)){
          const [r,c]=point(k);
          if(r>=top&&r<top+paste.length&&c>=left&&c<left+paste[0].length)
            throw Error('Split merged cells before pasting a range.');
        }
      }
      if(width*height>250000&&width*height>w*h)throw Error('Paste a smaller range (250,000 cells maximum).');
      while(cells.length<height)cells.push([]);
      for(const row of cells)while(row.length<width)row.push(blank());
      if(paste.length===1&&paste[0].length===1){
        for(const k of keys)write(...point(k),adjust(paste[0][0]!));
      }else paste.forEach((line,i)=>line.forEach((s,j)=>write(top+i,left+j,adjust(s))));
    }
    const extend=(tracks:readonly number[]|undefined,n:number)=>tracks&&[...tracks,...Array(n-tracks.length).fill(tracks.at(-1))];
    return {...finish(cells),spans:b.spans&&spans,columnWidthsPx:extend(b.columnWidthsPx,width),rowHeightsPx:extend(b.rowHeightsPx,height)};
  }
  const flip=action.op==='transpose';
  if(action.op!=='deleteRows')rs.clear();
  if(action.op!=='deleteCols')cs.clear();
  if(rs.size>=h||cs.size>=w)throw Error('Keep at least one row and column.');
  const rows=cells.map((_,i)=>i).filter(i=>!rs.has(i-1));
  const cols=b.headers.map((_,i)=>i).filter(i=>!cs.has(i));
  const index=(indices:number[])=>new Map(indices.map((x,i)=>[x,i]));
  const yi=index(rows),xi=index(cols);
  const map:MapPoint=(r,c)=>{
    if(flip)return [c-1,r+1];
    const y=yi.get(r+1),x=xi.get(c);
    return y===undefined||x===undefined?undefined:[y-1,x];
  };
  const newStyles:Record<string,CellStyle>={},newSpans:Record<string,CellSpan>={};
  for(const [k,s] of Object.entries(styles)){
    const p=map(...point(k));if(p)newStyles[p.join(':')]=s;
  }
  for(const [k,s] of Object.entries(spans)){
    const [r,c]=point(k),p=map(r,c);
    if(flip){
      if(s.rows>1000)throw Error('Split tall merged cells before transposing.');
      const lengths=s.lengths;
      if(lengths){
        const cell=cells[r+1]![c]!,parts:string[]=[];let offset=0;
        for(const n of lengths){parts.push(cell.text.slice(offset,offset+n));if(n)offset+=n+1}
        const transposed=parts.map((_,i)=>parts[(i%s.rows)*s.cols+Math.floor(i/s.rows)]!);
        cells[r+1]![c]={...cell,text:transposed.filter(Boolean).join('\n')};
        newSpans[p!.join(':')]={rows:s.cols,cols:s.rows,lengths:transposed.map(v=>v.length)};
      }else newSpans[p!.join(':')]={rows:s.cols,cols:s.rows};
    }else{
      const remain=Array.from({length:s.rows},(_,i)=>r+i).filter(i=>!rs.has(i)).length*
        Array.from({length:s.cols},(_,i)=>c+i).filter(i=>!cs.has(i)).length;
      if(remain&&remain!==s.rows*s.cols)throw Error('Split the merged cells before deleting part of them.');
      if(p)newSpans[p.join(':')]=s;
    }
  }
  const grid=flip?cols.map(c=>rows.map(y=>cells[y]![c]!)):rows.map(y=>cols.map(c=>cells[y]![c]!));
  return rebase({...finish(grid),cellStyles:b.cellStyles&&newStyles,spans:b.spans&&newSpans,
    columnWidthsPx:flip?undefined:b.columnWidthsPx?.filter((_,i)=>!cs.has(i)),
    rowHeightsPx:flip?undefined:b.rowHeightsPx?.filter((_,i)=>!rs.has(i-1))},map,flip);
}
