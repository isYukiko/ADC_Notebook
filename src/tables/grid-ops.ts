import {randomUUID} from 'node:crypto';
import type {CellStyle,CellSpan,TableBlock,TableCell} from '../contracts';
import {references,letters,validRule,reading} from './engineering';

type Point=[number,number];
type MapPoint=(r:number,c:number)=>Point|undefined;
type Rule=NonNullable<CellStyle['rule']>;
export type GridAction=
  | {op:'erase'|'transpose'|'deleteRows'|'deleteCols'}
  | {op:'paste';text:string;origin?:Point;spans?:Record<string,CellSpan>;styles?:TableBlock['cellStyles']}
  | {op:'fill';axis:'row'|'col';end:number;ctrl?:boolean}
  | {op:'rule';rule?:Rule};
function point(key:string):Point{return key.split(':').map(Number) as Point}
const address=(r:number,c:number)=>letters(c)+(r+2);
const blank=(text=''):TableCell=>({id:randomUUID(),text});
const move=(r:number,c:number)=>(y:number,x:number,fy:boolean,fx:boolean):Point=>[y+(fy?0:r),x+(fx?0:c)];
const formula=(s:string,map:Parameters<typeof references>[1],flip=false)=>s.startsWith('=')?references(s,map,flip):s;
// Infer one regular sequence per lane. Unrelated text and ambiguous numbers repeat.
function series(values:string[],ctrl:boolean){
  const parts=values.map(s=>s.startsWith('=')?null:/^([^\d]*?)([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)([^\d]*)$/.exec(s));
  // A dash in a label such as ADC-01 is a separator, not a minus sign.
  for(const part of parts)if(part&&/[a-z]$/i.test(part[1]!)&&part[2]!.startsWith('-')&&!part[3]){
    part[1]+='-';part[2]=part[2]!.slice(1);
  }
  const first=parts[0];
  if(!first||parts.some(p=>!p||p[1]!==first[1]||p[3]!==first[3]))return;
  const prefix=first[1]!,suffix=first[3]!,raw=first[2]!;
  const numbered=!!prefix.trim()&&!suffix.trim()&&/^\d+$/.test(raw);
  const extend=values.length>1||numbered;
  if(ctrl?extend:!extend)return;
  const nums=parts.map(p=>Number(p![2]));
  const base=nums[0]!,step=nums.length>1?nums[1]!-base:1;
  if(!Number.isFinite(step)||!step||nums.some((n,i)=>!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER||
    Math.abs(n-(base+i*step))>1e-12*Math.max(1,Math.abs(n),Math.abs(base))))return;
  const padded=/^0\d+$/.test(raw)?raw.length:0;
  const decimals=/\.(\d+)$/.exec(raw)?.[1]?.length??0;
  return (i:number)=>{
    const value=base+i*step;
    const n=Number.isSafeInteger(value)?value:Number(value.toPrecision(14));
    if(!Number.isFinite(n))return;
    const str=decimals&&decimals<=14&&Number(n.toFixed(decimals))===n?n.toFixed(decimals):String(n);
    return prefix+(n>=0?str.padStart(padded,'0'):str)+suffix;
  };
}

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
// Clipboard coordinates start at 0. Only import supported visual properties.
export function pastedStyle(source:CellStyle|undefined):CellStyle|undefined{
  if(!source)return;
  const style:CellStyle={};
  if(typeof source.bold==='boolean')style.bold=source.bold;
  for(const key of ['color','fill'] as const){
    const value=source[key];
    if(typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))style[key]=value;
  }
  if(source.align==='left'||source.align==='center'||source.align==='right')style.align=source.align;
  return Object.keys(style).length?style:undefined;
}
export function editGrid(b:TableBlock,keys:Set<string>,action:GridAction,covered:Set<string>,paste?:string[][],dirty?:Set<string>):TableBlock{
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
  if(action.op==='fill'){
    const {axis,end}=action,vertical=axis==='row';
    const first=vertical?top:left,last=vertical?bottom:right;
    if(!['row','col'].includes(axis)||!Number.isInteger(end)||end<(vertical?-1:0)||
      end>=(vertical?b.rows.length:b.headers.length)||(end>=first&&end<=last)||
      keys.size!==(right-left+1)*(bottom-top+1))throw Error('Select a rectangular range to fill.');
    const length=last-first+1;
    const headers=b.headers.slice(),rows=b.rows.slice();
    const changed=new Map<number,TableCell[]>();
    for(let lane=vertical?left:top;lane<=(vertical?right:bottom);lane++){
      const at=(i:number):Point=>vertical?[i,lane]:[lane,i];
      const values=Array.from({length},(_,j)=>{
        const [r,c]=at(first+j);
        return r===-1?b.headers[c]!:b.rows[r]![c]!.text;
      });
      const next=series(values,!!action.ctrl);
      for(let i=end<first?end:last+1;i<=(end<first?first-1:end);i++){
        const offset=((i-first)%length+length)%length;
        const [y,x]=at(first+offset),[r,c]=at(i),key=r+':'+c;
        if(covered.has(key)||spans[key])throw Error('Fill cannot overwrite merged cells.');
        const map=move(r-y,c-x);
        const text=next?.(i-first)??formula(values[offset]!,map);
        dirty?.add(key);
        if(r===-1)headers[c]=text;
        else{
          let row=changed.get(r);
          if(!row){row=b.rows[r]!.slice();changed.set(r,row);rows[r]=row}
          row[c]={...row[c]!,text};
        }
        const style=b.cellStyles?.[y+':'+x];
        if(!style)delete styles[key];
        else{
          const copy={...style},rule=copy.rule;
          if(rule)copy.rule={...rule,a:references(rule.a,map),b:references(rule.b,map)};
          styles[key]=copy;
        }
      }
    }
    return {...b,...stamp,headers,rows,cellStyles:Object.keys(styles).length?styles:undefined};
  }
  if(action.op==='rule'){
    const rule=action.rule;
    const extreme=rule&&(rule.op==='max'||rule.op==='min');
    const valid=(x:string)=>!!reading(x,true)||/^\$?[a-z]{1,5}\$?[1-9]\d{0,6}$/i.test(x);
    if(rule&&(!validRule(rule)||!extreme&&(!valid(rule.a)||(['between','outside'].includes(rule.op)&&!valid(rule.b)))))
      throw Error('Enter a number, quantity or cell reference.');
    for(const k of keys){
      dirty?.add(k);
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

      dirty?.add(k);
      if(spans[k]&&text!==cell.text)spans[k]={...spans[k]!,lengths:undefined};
      cells[r+1]![c]={...cell,text};
      if(action.op==='paste'&&action.styles){
        const single=paste?.length===1&&paste[0]?.length===1;
        const key=single?'0:0':(r-top)+':'+(c-left);
        const style=pastedStyle(action.styles[key]);
        if(style)styles[k]={...styles[k],...style};
      }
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
          const span=spans[k]!,endRow=r+span.rows,endCol=c+span.cols;
          if(endRow<=top||endCol<=left||r>=top+paste.length||c>=left+paste[0].length)continue;
          if(r<top||c<left||endRow>top+paste.length||endCol>left+paste[0].length)
            throw Error('Paste over the entire merged cell.');
          delete spans[k];
        }
      }
      if(width*height>250000&&width*height>w*h)throw Error('Paste a smaller range (250,000 cells maximum).');
      while(cells.length<height)cells.push([]);
      for(const row of cells)while(row.length<width)row.push(blank());
      if(paste.length===1&&paste[0].length===1){
        for(const k of keys)write(...point(k),adjust(paste[0][0]!));
      }else{
        paste.forEach((line,i)=>line.forEach((s,j)=>write(top+i,left+j,adjust(s))));
        const occupied=new Set<string>();
        for(const [key,span] of Object.entries(action.op==='paste'?action.spans??{}:{})){
          const [i,j]=point(key),{rows,cols,lengths}=span;
          if(![i,j,rows,cols].every(Number.isInteger)||i<0||j<0||rows<1||cols<1||cols>1000||rows>65534||
             i+rows>paste.length||j+cols>paste[0].length)throw Error('Invalid pasted merge.');
          for(let y=i;y<i+rows;y++)for(let x=j;x<j+cols;x++){
            const pos=y+':'+x;
            if(occupied.has(pos)||((y!==i||x!==j)&&paste[y]![x]))throw Error('Overlapping pasted cells.');
            occupied.add(pos);
          }
          const value=cells[top+i+1]![left+j]!.text;
          spans[(top+i)+':'+(left+j)]={rows,cols,lengths:value===paste[i]![j]&&lengths?.length===rows*cols?lengths:undefined};
        }
      }
    }
    const extend=(tracks:readonly number[]|undefined,n:number)=>tracks&&[...tracks,...Array(n-tracks.length).fill(tracks.at(-1))];
    return {...finish(cells),cellStyles:action.op==='paste'&&action.styles?styles:b.cellStyles,spans:Object.keys(spans).length?spans:undefined,columnWidthsPx:extend(b.columnWidthsPx,width),rowHeightsPx:extend(b.rowHeightsPx,height)};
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
    }else if(rs.size){
      // A vertical merge survives until its last row is removed.
      const kept=Array.from({length:s.rows},(_,i)=>r+i).filter(y=>!rs.has(y));
      if(!kept.length)continue;
      const first=kept[0]!,next=map(first,c)!.join(':');
      if(first!==r){
        cells[first+1]![c]=cells[r+1]![c]!;
        if(styles[k])newStyles[next]=styles[k]!;
        else delete newStyles[next];
      }
      if(kept.length===s.rows)newSpans[next]=s;
      else if(kept.length*s.cols>1){
        const span:CellSpan={rows:kept.length,cols:s.cols};
        // Keep split positions only if no component of the visible text was lost.
        if(s.lengths&&!s.lengths.some((n,i)=>n&&rs.has(r+Math.floor(i/s.cols))))
          span.lengths=s.lengths.filter((_,i)=>!rs.has(r+Math.floor(i/s.cols)));
        newSpans[next]=span;
      }
    }else{
      const remain=s.rows*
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
