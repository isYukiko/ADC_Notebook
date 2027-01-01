import type {MediaSize} from './contracts.js';
import {clampPx,type MediaSizing} from './media-size.js';
import {isDocReadOnly,t} from './runtime.js';
import {popup} from './ui-dialogs.js';

// Read intrinsic column widths in one layout pass, then measure wrapped
// row heights at the final widths. Browser table layout handles spans.
export function fitMenu(ctx:MediaSizing,trigger:HTMLButtonElement){
  const r=trigger.getBoundingClientRect();
  popup(r.left,r.bottom+4,[[t('AutoFit Contents'),()=>fit(ctx)],[t('Fit Widths'),()=>fit(ctx,'col')],[t('Fit Heights'),()=>fit(ctx,'row')]]);
}
export function fit(ctx:MediaSizing,axis:'both'|'col'|'row'='both',index?:number){
  const {table,locked,viewport,saved,rows,frame,columns,paint,pinSize,mediaPoint,tableWidthBudget,save}=ctx;
  if(!table||locked()||isDocReadOnly()||!viewport.clientWidth)return;
  const heights=saved?.kind==='table'?[...saved.rowHeightsPx]:GridTools.trackSizes(rows,'height',frame.currentCSSZoom||1);
  const next:MediaSize={kind:'table',fitMode:axis,columnWidthsPx:undefined,rowHeightsPx:heights};
  const restoreView=pinSize(),before=mediaPoint();
  frame.classList.add('fit-preview');
  try{
    if(axis!=='row'){
      const widths=saved?.kind==='table'&&saved.columnWidthsPx?[...saved.columnWidthsPx]:GridTools.trackSizes(columns.children,'width',frame.currentCSSZoom||1);
      next.columnWidthsPx=widths;
      const available=Math.floor(tableWidthBudget());
      paint(null);
      frame.classList.add('sized','fit-width');
      const natural=GridTools.trackSizes(columns.children,'width',frame.currentCSSZoom||1,3).map(w=>clampPx(w,32));
      frame.classList.remove('fit-width');
      if(index!==undefined)widths[index]=natural[index]!;
      else if(axis==='col')natural.forEach((w,i)=>widths[i]=w);
      else{
        // Preserve short columns and wrap only those exceeding the budget.
        let budget=Math.max(32*natural.length,available);
        const order=natural.map((_,i)=>i).sort((a,b)=>natural[a]!-natural[b]!);
        order.forEach((i,k)=>{
          widths[i]=Math.min(natural[i]!,Math.floor(budget/(order.length-k)));
          budget-=widths[i]!;
        });
      }
    }
    if(axis!=='col'){
      paint(next,axis==='row');
      const targets=index===undefined?rows:[rows[index]!];
      targets.forEach(tr=>tr.style.height='');
      GridTools.trackSizes(targets,'height',frame.currentCSSZoom||1).forEach((h,i)=>{
        heights[index??i]=clampPx(h,24);
      });
    }
  }finally{
    frame.classList.remove('fit-width','fit-preview');
    paint(saved,axis==='row');
  }
  save(next,restoreView,before);
}
