import type {MediaSize,ViewBlock} from './contracts.js';
import type {EditorPoint} from './interaction-point.js';

export const clampPx=(value:number,min=1)=>Math.max(min,Math.min(32768,Math.round(value)));

// Live references belong to one mounted tag. Reconciliation may replace rows
// and the saved size without remounting the pointer and property handlers.
export interface MediaSizing {
  readonly node:HTMLElement;
  readonly frame:HTMLElement;
  readonly viewport:HTMLElement;
  readonly table:HTMLTableElement|null;
  readonly image:HTMLImageElement|null;
  readonly clip:HTMLElement|null;
  readonly columns:HTMLTableColElement;
  readonly rows:HTMLTableRowElement[];
  readonly block:ViewBlock;
  readonly saved:MediaSize|null;
  col:number;
  row:number;
  fitProperty?:HTMLButtonElement;
  alignButton?:HTMLButtonElement;
  refresh:(size:MeasuredSize)=>void;
  locked:()=>boolean;
  setLocked:(value:boolean)=>void;
  measure:()=>MeasuredSize;
  paint:(size:MediaSize|null,rowsOnly?:boolean)=>void;
  pinSize:()=>void|(()=>void);
  mediaPoint:()=>EditorPoint;
  tableWidthBudget:()=>number;
  save:(size:MediaSize|null,restore?:(()=>void)|void,before?:EditorPoint)=>void;
  saveRows:(size:MeasuredSize,restore?:(()=>void)|void,before?:EditorPoint)=>void;
}

export const sumPixels=(values:readonly number[])=>values.reduce((a,b)=>a+b,0);
export type MeasuredSize=Extract<MediaSize,{kind:'image'}>|(Extract<MediaSize,{kind:'table'}>&{columnWidthsPx:readonly number[]});

// Distribute rounding error across tracks so their sum matches the entered total.
function scaleTracks(values:readonly number[],total:number,min:number){
  let remaining=Math.min(values.length*32768,Math.max(values.length*min,Math.round(total)));
  let weight=sumPixels(values);
  const order=values.map((_,i)=>i);
  const direction=remaining<weight?1:-1;
  order.sort((i,j)=>direction*(values[i]!-values[j]!));
  const result=[...values];
  for(const i of order){
    const value=values[i]!;
    result[i]=clampPx(remaining*value/weight,min);
    weight-=value;remaining-=result[i]!;
  }
  return result;
}

export function dimensions(s:MeasuredSize){
  return s.kind==='image'?[s.widthPx,s.heightPx] as const:
    [sumPixels(s.columnWidthsPx),sumPixels(s.rowHeightsPx)] as const;
}

export function resize(image:HTMLImageElement|null,base:MeasuredSize,w:number,h:number,axis:'width'|'height'|'both'):MeasuredSize{
  if(base.kind==='table')return {...base,fitMode:undefined,
    columnWidthsPx:axis==='height'?base.columnWidthsPx:scaleTracks(base.columnWidthsPx,w,32),
    rowHeightsPx:axis==='width'?base.rowHeightsPx:scaleTracks(base.rowHeightsPx,h,24)};
  if(base.lockAspect){
    const ratio=image?.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight*(base.crop?.width??1)/(base.crop?.height??1):base.widthPx/base.heightPx;
    if(axis==='height'){h=Math.max(1,h);w=h*ratio}
    else{w=Math.max(1,w);h=w/ratio}
    const scale=Math.min(1,32768/Math.max(w,h));
    w*=scale;h*=scale;
  }
  return {...base,widthPx:clampPx(w),heightPx:clampPx(h)};
}
export function track(base:MeasuredSize,axis:'col'|'row',index:number,value:number):MeasuredSize{
  if(base.kind!=='table')return base;
  const prop=axis==='col'?'columnWidthsPx':'rowHeightsPx';
  const values=[...base[prop]];
  values[index]=clampPx(value,axis==='col'?32:24);
  return {...base,fitMode:undefined,[prop]:values};
}

export function moveDivider(base:Extract<MeasuredSize,{kind:'table'}>,index:number,dx:number){
  // Transfer pixels across this divider only. Clamp once for both columns.
  const widths=base.columnWidthsPx,left=widths[index]!,right=widths[index+1]!;
  const delta=Math.max(32-left,right-32768,Math.min(Math.round(dx),right-32,32768-left));
  const pair=[...widths];
  pair[index]=left+delta;
  pair[index+1]=right-delta;
  return delta?{...base,fitMode:undefined,columnWidthsPx:pair}:base;
}
