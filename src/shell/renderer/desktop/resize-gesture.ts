import {isDocReadOnly,pagePane} from './runtime.js';
import {pinTable} from './render-layout.js';
import {dimensions,moveDivider,resize,track,type MeasuredSize,type MediaSizing} from './media-size.js';
import {cropAxis,imageResizePreview} from './image-resize.js';

export function beginResize(ctx:MediaSizing,e:PointerEvent,grip:HTMLElement,axis:'corner'|'col'|'row',index=0){
  const {node,frame,viewport,table,image,clip,locked,measure,mediaPoint,tableWidthBudget,rows,paint,save,saveRows}=ctx;
  if(e.button!==0||!e.isPrimary||isDocReadOnly()||(locked()&&!frame.hasAttribute('data-cropping')))return;
  e.preventDefault();e.stopPropagation();
  // Pointer capture suppresses the normal blur. Finish typing before the
  // resize so Undo targets the layout change, not the previous text edit.
  const active=document.activeElement;
  if(table&&active instanceof HTMLElement&&active.matches('textarea:not([data-cell-ready]),input,[contenteditable]')){
    const cell=table.contains(active)?active.closest<HTMLElement>('[data-address]'):null;
    if(cell){
      if(!TableEditing.refocusCell(cell))active.blur();
    }else active.blur();
  }
  if(axis==='col')ctx.col=index;
  if(axis==='row')ctx.row=index;
  const zoom=frame.currentCSSZoom||1;
  const before=mediaPoint(),base=measure(),[width,height]=dimensions(base);
  const cropping=!!image&&frame.hasAttribute('data-cropping');
  const crop=base.kind==='image'?base.crop:undefined;
  const fromLeft=grip.dataset.corner?.endsWith('left')??false;
  const fromTop=grip.dataset.corner?.startsWith('top')??false;
  // Pin the preview independently of the image's paragraph alignment.
  if(cropping){
    viewport.style.minHeight=viewport.offsetHeight+'px';
    if(viewport.scrollWidth<=viewport.clientWidth)viewport.style.overflow='visible';
    frame.style.marginLeft=(frame.getBoundingClientRect().left-viewport.getBoundingClientRect().left)/zoom+viewport.scrollLeft+'px';
    frame.style.marginRight='0';
  }
  const available=table&&axis==='corner'?tableWidthBudget():viewport.getBoundingClientRect().width/zoom;
  const centered=frame.dataset.align==='center'&&available>0;
  const preview=clip&&!cropping?imageResizePreview(clip,grip,viewport,zoom,available,centered):null;
  // Measure the real height (wrapped rows can exceed the stored minimum).
  // On first sizing, snap the moving bottom edge against the same rounded
  // start as trackSizes, rather than rounding this row independently.
  let rowHeight=0;
  if(axis==='row'){
    const rect=rows[index]!.getBoundingClientRect();
    const start=ctx.saved?0:(rect.top-rows[0]!.getBoundingClientRect().top)/zoom;
    rowHeight=rect.height/zoom+(start-Math.round(start));
  }

  function centeredWidth(initial:number,dx:number){
    // Only half the width change moves the edge until the margins disappear.
    const right=Math.max(initial,(initial+available)/2)+dx;
    return right<available?2*right-available:right;
  }
  let next:MeasuredSize|null=null;
  // Keep the scroll range stable while shrinking a table at the end of the page.
  const page=table&&axis!=='corner'?node.closest<HTMLElement>('#doc-view:not(.spread)'):null;
  // A shared divider has two hit targets. Anchor the actual row, never the
  // moving left edge of the right-hand cell or the row below the pointer.
  const anchor=axis==='row'?rows[index]:axis==='col'?grip.closest('tr'):null;
  const anchorTop=anchor?.getBoundingClientRect().top,scrollX=viewport.scrollLeft;
  const pinDivider=()=>{
    if(!anchor||anchorTop===undefined)return;
    const dy=anchor.getBoundingClientRect().top-anchorTop;
    if(Math.abs(dy)>.5)pagePane.scrollTop+=dy;
    if(viewport.scrollLeft!==scrollX)viewport.scrollLeft=scrollX;
  };
  const oldMinHeight=page?.style.minHeight;
  if(page)page.style.minHeight=Math.ceil(page.getBoundingClientRect().height/zoom)+'px';
  const badge=document.createElement('span');badge.className='size-badge';node.append(badge);
  grip.setPointerCapture(e.pointerId);
  const move=(event:PointerEvent)=>{
    if(event.pointerId!==e.pointerId)return;
    const dx=(event.clientX-e.clientX)/zoom,dy=(event.clientY-e.clientY)/zoom;
    if(cropping&&base.kind==='image'){
      const x=cropAxis(width,crop?.left??0,crop?.width??1,dx,fromLeft);
      const y=cropAxis(height,crop?.top??0,crop?.height??1,dy,fromTop);
      frame.style.transform=`translate(${fromLeft?width-x.size:0}px,${fromTop?height-y.size:0}px)`;
      next=x.size===width&&y.size===height?base:{...base,widthPx:x.size,heightPx:y.size,
        crop:x.span>=1-1e-10&&y.span>=1-1e-10?undefined:{
          left:x.start,top:y.start,width:x.span,height:y.span}};
    }else if(axis==='corner'){
      // Centered frames grow on both sides. Images always use the right corner.
      const target=frame.dataset.align==='right'&&!image?width-dx:
        centered?centeredWidth(width,dx):width+dx;
      if(base.kind==='image'&&base.lockAspect){
        // Blend the two constrained sizes continuously. Pure horizontal and
        // vertical drags still follow their respective edges exactly.
        const x=dx*dx*(centered&&width<available?width/2:width),y=dy*dy*height;
        const dw=x+y?((target-width)*x+dy*width/height*y)/(x+y):0;
        next=dw?resize(image,base,width+dw,height,'width'):base;
      }else next=resize(image,base,target,height+dy,'both');
    }else if(base.kind==='table'){
      if(axis==='col'){
        next=moveDivider(base,index,dx);
      }else next=track(base,'row',index,rowHeight+dy);
    }
    if(!next)return;
    if(preview&&next.kind==='image'){
      if(next.widthPx===width&&next.heightPx===height)next=base;
      preview.show(...dimensions(next));
    }else{paint(next,axis==='row');pinDivider()}
    ctx.refresh(next);
    badge.textContent=dimensions(next).join(' × ')+' px';
  };
  const finish=(apply:boolean)=>{
    grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
    window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',cancel);
    if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);
    const restoreView=table?pinTable(table):undefined;
    if(page)page.style.minHeight=oldMinHeight??'';
    badge.remove();
    preview?.restore();
    if(cropping){
      frame.style.transform='';viewport.style.minHeight='';viewport.style.overflow='';
      frame.style.marginLeft='';frame.style.marginRight='';
    }
    if(apply&&next&&next!==base){
      if(axis==='row')saveRows(next,restoreView,before);
      else save(next,restoreView,before);
    }else{paint(ctx.saved,axis==='row');ctx.refresh(base);pinDivider()}
  };
  const cancel=()=>finish(false);
  const escape=(key:KeyboardEvent)=>{if(key.key==='Escape'){key.stopImmediatePropagation();key.preventDefault();cancel()}};
  grip.onpointermove=move;grip.onpointerup=event=>{
    if(event.pointerId!==e.pointerId)return;
    if(preview)move(event);
    finish(true);
  };
  grip.onpointercancel=grip.onlostpointercapture=cancel;
  window.addEventListener('keydown',escape,true);window.addEventListener('blur',cancel);
}
