import {Command, MediaSize, ViewBlock} from './contracts.js';
import {commitAction} from './core-commands.js';
import {draftsReady} from './core-drafts.js';
import {textRedos} from './core-history.js';
import {folded, tagFilter} from './core-view-state.js';
import {scrollContent} from './extensions-groups.js';
import {editorPoint, requestModeUpdate} from './interaction-focus.js';
import {selectCanvasTag} from './interaction-navigation.js';
import {clearSelection, paintSelection, tagId} from './interaction-selection.js';
import {pagePane, pinTable} from './render-layout.js';
import {equationHtml, formulaBlocks, mathSizes} from './render-math.js';
import {documentBlocks, renderedBlocks} from './render-reuse.js';
import {layoutPages, spread, viewZoom} from './render-zoom.js';
import {
  api,
  docView,
  interaction,
  isBrowseMode,
  isDocReadOnly,
  pendingDraftFlushes,
  pick,
  plainDelete,
  sessionState,
  t
} from './runtime.js';
import {editEquation} from './tags-equation.js';
import {button, popup, tip} from './ui-dialogs.js';
import {applyFold} from './ui-folding.js';
import {esc, icon} from './ui-icons.js';
import {selectCard} from './ui-properties.js';
import {binding} from './ui-shortcuts.js';
import {updateChromeFromState} from './ui-status.js';

export async function copyImage(doc:string,block:ViewBlock){
  try{
    const crop=block.size?.kind==='image'?block.size.crop:undefined;
    const img=documentBlocks.get(block.id)?.querySelector('img');
    let preview:Uint8Array|undefined;
    if(crop||img?.src.startsWith('data:image/svg+xml')){
      if(!img)return false;
      await img.decode();
      const w=img.naturalWidth,h=img.naturalHeight;
      const width=w*(crop?.width??1),height=h*(crop?.height??1);
      const scale=Math.min(img.src.startsWith('data:image/svg+xml')?3:1,6144/Math.max(width,height),Math.sqrt(16000000/(width*height)));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
      canvas.getContext('2d')!.drawImage(img,w*(crop?.left??0),h*(crop?.top??0),width,height,0,0,canvas.width,canvas.height);
      const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
      if(!png)return false;
      preview=new Uint8Array(await png.arrayBuffer());
    }
    return await api.copyImage(doc,block.id,preview,!!crop);
  }catch{return false}
}

export async function saveImageAs(doc:string,block?:string){
  const result=await api.saveImageAs(doc,block);
  if(!result.canceled)tip(result.error??pick('Image saved: ','图片已保存：')+result.outputPath);
}

export async function loadImage(container: HTMLElement, doc: string, block?: string,ready?:(img:HTMLImageElement)=>void) {
  const src = await api.readImage(doc, block).catch(() => null);
  if(!container.isConnected)return;
  if(!src){
    if(ready)container.querySelector('.image-loading')?.replaceWith(t('Image unavailable'));
    else if(container.classList.contains('reference-preview'))container.textContent=t('Image unavailable');
    return;
  }
  const image = new Image();
  image.alt = block ? 'Document image' : '';
  image.draggable = false;
  image.onload = () => {
    image.onload=image.onerror=null;
    if(!container.isConnected)return;
    if(ready)ready(image);else container.replaceChildren(image);
  };
  image.onerror=()=>{if(ready&&container.isConnected)container.querySelector('.image-loading')?.replaceWith(t('Image unavailable'))};
  image.src = src;
}

// Size protection is local to this app session, never a document edit.
const unlockedMedia=new Set<string>();

export const mediaControls=new WeakMap<HTMLElement,{locked:()=>boolean;properties:(pane:HTMLElement)=>void;reset:()=>void;fit?:()=>void;cycleAlignment?:()=>void}>();

const sumPixels=(values:readonly number[])=>values.reduce((a,b)=>a+b,0);

export const clampPx=(value:number,min=1)=>Math.max(min,Math.min(32768,Math.round(value)));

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

// Move one edge in display pixels. Keep the opposite edge in source coordinates.
function cropAxis(px:number,start:number,span:number,delta:number,leading:boolean){
  const limit=leading?start+span:1-start;
  const full=px/span;
  const max=Math.max(px,Math.round(limit*full));
  const size=Math.min(max,clampPx(px+(leading?-delta:delta),Math.min(px,12)));
  if(size===px)return {size,start,span};
  const length=size===max?limit:size/full;
  return {size,start:leading?Math.max(0,limit-length):start,span:length};
}

export function startImageCrop(node:HTMLElement){
  if(isDocReadOnly())return;
  const frame=node.querySelector<HTMLElement>('.size-frame');
  if(!frame)return;
  if(interaction.single!==tagId(node))selectCanvasTag(node);
  window.getSelection()?.removeAllRanges();
  frame.focus({preventScroll:true});
}

export function wireMedia(node:HTMLElement,owner:()=>string,block:ViewBlock,content:HTMLImageElement|HTMLTableElement,
  documentId:string,onTableSize?:(size:ViewBlock['size'])=>void){
  const projectId=sessionState.currentState?.activeProjectId;
  const lockKey=JSON.stringify([projectId,documentId,block.id]);
  const locked=()=>!unlockedMedia.has(lockKey);
  const table=content instanceof HTMLTableElement?content:null;
  const image=content instanceof HTMLImageElement?content:null;
  const frame=document.createElement('div');frame.className='size-frame';
  const viewport=scrollContent(frame);viewport.classList.add('size-viewport');
  const clip=image?document.createElement('div'):null;
  if(clip){clip.className='image-clip';clip.append(content)}
  frame.append(clip??content);node.prepend(viewport);
  const columns=document.createElement('colgroup');
  let rows=table?Array.from(table.rows):[];
  if(table){
    for(const _ of block.headers??[])columns.append(document.createElement('col'));
    table.prepend(columns);
  }
  let saved=block.size??null;
  let fitProperty:HTMLButtonElement|undefined;
  function updateFitLabel(){
    if(!fitProperty)return;
    const mode=saved?.kind==='table'?saved.fitMode:undefined;
    const label=t(mode==='col'?'Fit Widths':mode==='row'?'Fit Heights':mode==='both'?'AutoFit Contents':'AutoFit');
    fitProperty.title=label;
    fitProperty.setAttribute('aria-label',label);
    fitProperty.innerHTML=esc(label)+' '+icon('ChevronDown');
  }
  const fallback='center';
  let alignment=table?fallback:block.alignment;
  let alignButton:HTMLButtonElement|undefined;
  function paintAlignment(){
    const active=alignment??fallback;
    frame.dataset.align=active;
    if(alignButton)TableEditing.showAlignment(alignButton,active,true);
  }
  function cycleAlignment(){
    if(isDocReadOnly())return;
    alignment=TableEditing.nextAlignment(alignment??fallback);
    paintAlignment();
    persist({action:'alignMedia',section:owner(),block:block.id,alignment});
  }
  paintAlignment();
  let col=0,row=0;
  let refresh:(size:MediaSize)=>void=()=>{};
  function measure():MediaSize{
    if(saved)return saved;
    if(image)return {kind:'image',widthPx:image.offsetWidth||image.naturalWidth,heightPx:image.offsetHeight||image.naturalHeight,lockAspect:true};
    // Round boundaries, not individual widths, to avoid cumulative drift.
    let boundary=0;
    const columnWidthsPx=Array.from(columns.children,c=>{
      const previous=Math.round(boundary);
      boundary+=c.getBoundingClientRect().width/(viewZoom/100);
      return Math.max(32,Math.round(boundary)-previous);
    });
    return {kind:'table',columnWidthsPx,
      rowHeightsPx:rows.map(tr=>Math.max(24,tr.offsetHeight))};
  }
  function dimensions(s:MediaSize){
    return s.kind==='image'?[s.widthPx,s.heightPx] as const:
      [sumPixels(s.columnWidthsPx),sumPixels(s.rowHeightsPx)] as const;
  }
  function paint(size:MediaSize|null){
    frame.classList.toggle('sized',!!size);
    if(image&&clip){
      const dims=size?.kind==='image'?size:null;
      clip.style.width=dims?dims.widthPx+'px':'';
      clip.style.height=dims?dims.heightPx+'px':'';
      image.style.transform=dims?.crop?`translate(${-100*(dims.crop.left??0)}%,${-100*(dims.crop.top??0)}%)`:'';
      image.style.width=dims?dims.widthPx/(dims.crop?.width??1)+'px':'';
      image.style.height=dims?dims.heightPx/(dims.crop?.height??1)+'px':'';
    }else if(table){
      const tracks=size?.kind==='table'?size:null;
      table.style.width=tracks?sumPixels(tracks.columnWidthsPx)+'px':'';
      table.style.tableLayout=tracks?'fixed':'';
      Array.from(columns.children).forEach((c,i)=>(c as HTMLElement).style.width=tracks?tracks.columnWidthsPx[i]+'px':'');
      rows.forEach((tr,i)=>tr.style.height=tracks?tracks.rowHeightsPx[i]+'px':'');
    }
  }
  paint(saved);
  const key='size:'+block.id;
  let queue=Promise.resolve();
  function pinSize(){
    if(!table)return;
    // Resizing a fully visible block changes its midpoint, not its reading position.
    // For a clipped table or an active cell, keep the usual viewport anchor.
    const top=table.getBoundingClientRect().top,pane=pagePane.getBoundingClientRect();
    const useHeader=top>=pane.top&&top<pane.bottom&&!table.querySelector('.cell-picked');
    return pinTable(table,useHeader?'-1:0':undefined);
  }
  function save(size:MediaSize|null,restoreView=pinSize()){
    if(isDocReadOnly())return;
    paint(size);
    restoreView?.();
    if(JSON.stringify(saved)===JSON.stringify(size))return;
    saved=size;
    if(table)updateFitLabel();
    refresh(measure());
    persist({action:'resize',section:owner(),block:block.id,size});
  }
  function persist(command:Extract<Command,{action:'resize'|'alignMedia'}>){
    // The grid remains valid while its optimistic size is being committed.
    if(!table)renderedBlocks.delete(node);
    textRedos.length=0;
    const current=()=>node.isConnected&&sessionState.currentState?.activeDocumentId===documentId&&
      sessionState.currentState.activeProjectId===projectId&&documentBlocks.get(block.id)===node;
    const latest=()=>pendingDraftFlushes.get(key)===flush;
    const commit=async()=>{
      if(table&&!current())return;
      const result=await api.edit(command);
      if(table||!result.ok){
        const next=result.state.sections.find(s=>s.id===command.section)?.blocks.find(b=>b.id===block.id);
        if(table){
          if(!current()||result.state.activeDocumentId!==documentId||
             result.state.activeProjectId!==projectId||next?.kind!=='table')return;
          // Keep intermediate acknowledgements for rollback, never paint them over a newer drag.
          block=next;
          if(!latest())return;
          onTableSize?.(next.size);
        }
        if(!result.ok){
          if(command.action==='resize')restoreSize(next?.size);
          else{alignment=next?.alignment;paintAlignment()}
          tip(result.message??'Could not update layout.');
        }
      }
      if(node.isConnected){sessionState.currentState=result.state;updateChromeFromState(result.state)}
    };
    queue=queue.catch(()=>{}).then(commit);
    const flush=()=>queue;
    pendingDraftFlushes.set(key,flush);
    void queue.then(()=>{
      if(latest())pendingDraftFlushes.delete(key);
      if(sessionState.currentState)updateChromeFromState(sessionState.currentState);
    }).catch(()=>{
      if(latest()){
        pendingDraftFlushes.delete(key);
        if(table&&current()){onTableSize?.(block.size);restoreSize(block.size)}
      }
      tip('Could not save layout.');
    });
  }
  function resize(base:MediaSize,w:number,h:number,axis:'width'|'height'|'both'):MediaSize{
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
  function track(base:MediaSize,axis:'col'|'row',index:number,value:number):MediaSize{
    if(base.kind!=='table')return base;
    const prop=axis==='col'?'columnWidthsPx':'rowHeightsPx';
    const values=[...base[prop]];
    values[index]=clampPx(value,axis==='col'?32:24);
    return {...base,fitMode:undefined,[prop]:values};
  }
  // Read intrinsic column widths in one layout pass, then measure wrapped
  // row heights at the final widths. Browser table layout handles spans.
  function fitMenu(trigger:HTMLButtonElement){
    const r=trigger.getBoundingClientRect();
    popup(r.left,r.bottom+4,[[t('AutoFit Contents'),()=>fit()],[t('Fit Widths'),()=>fit('col')],[t('Fit Heights'),()=>fit('row')]]);
  }
  function fit(axis:'both'|'col'|'row'='both',index?:number){
    if(!table||locked()||isDocReadOnly()||!viewport.clientWidth)return;
    const base=measure();
    if(base.kind!=='table')return;
    const widths=[...base.columnWidthsPx],heights=[...base.rowHeightsPx];
    const next={...base,fitMode:axis,columnWidthsPx:widths,rowHeightsPx:heights};
    const available=viewport.clientWidth-(block.tags.showCoordinates?39:1);
    const restoreView=pinSize();
    frame.classList.add('fit-preview');
    try{
      if(axis!=='row'){
        paint(null);
        frame.classList.add('sized','fit-width');
        const natural=Array.from(columns.children,c=>clampPx((c as HTMLElement).offsetWidth+3,32));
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
        paint(next);
        rows.forEach(tr=>tr.style.height='');
        rows.forEach((tr,i)=>{
          if(index===undefined||index===i)heights[i]=clampPx(tr.offsetHeight,24);
        });
      }
    }finally{
      frame.classList.remove('fit-width','fit-preview');
      paint(saved);
    }
    save(next,restoreView);
  }
  function beginResize(e:PointerEvent,grip:HTMLElement,axis:'corner'|'col'|'row',index=0){
    if(e.button!==0||!e.isPrimary||isDocReadOnly()||(locked()&&!frame.hasAttribute('data-cropping')))return;
    e.preventDefault();e.stopPropagation();
    // Pointer capture suppresses the normal blur. Finish typing before the
    // resize so Undo targets the layout change, not the previous text edit.
    const active=document.activeElement;
    if(table&&active instanceof HTMLElement&&active.matches('textarea,input,[contenteditable]')){
      const cell=table.contains(active)?active.closest<HTMLElement>('[data-address]'):null;
      if(cell){
        cell.tabIndex=-1;
        cell.focus({preventScroll:true});
      }else active.blur();
    }
    if(axis==='col')col=index;
    if(axis==='row')row=index;
    const zoom=viewZoom/100;
    const base=measure(),[width,height]=dimensions(base);
    const cropping=!!image&&frame.hasAttribute('data-cropping');
    const crop=base.kind==='image'?base.crop:undefined;
    const fromLeft=grip.dataset.corner?.endsWith('left')??false;
    const fromTop=grip.dataset.corner?.startsWith('top')??false;
    // Pin the preview independently of the image's paragraph alignment.
    if(cropping){
      viewport.style.minHeight=viewport.offsetHeight+'px';
      if(viewport.scrollWidth<=viewport.clientWidth)viewport.style.overflow='visible';
    }
    const pinLeft=cropping||!!image&&frame.dataset.align==='right';
    if(pinLeft){
      frame.style.marginLeft=(frame.getBoundingClientRect().left-viewport.getBoundingClientRect().left)/zoom+viewport.scrollLeft+'px';
      frame.style.marginRight='0';
    }
    const available=viewport.clientWidth;
    // A wrapped cell can make a row taller than its saved minimum height.
    const rowHeight=axis==='row'?rows[index]!.getBoundingClientRect().height/zoom:0;

    function centeredWidth(initial:number,dx:number){
      // Only half the width change moves the edge until the margins disappear.
      const right=Math.max(initial,(initial+available)/2)+dx;
      return right<available?2*right-available:right;
    }
    let next:MediaSize|null=null;
    // Keep the scroll range stable while shrinking a table at the end of the page.
    const page=table&&axis!=='corner'?node.closest<HTMLElement>('#doc-view:not(.spread)'):null;
    const pinColumn=table&&axis==='col'?pinTable(table,grip.dataset.address):undefined;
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
          frame.dataset.align==='center'&&available>0?centeredWidth(width,dx):width+dx;
        const byHeight=image&&Math.abs(dy/height)>Math.abs((target-width)/width);
        next=resize(base,target,height+dy,byHeight?'height':'both');
      }else if(base.kind==='table'){
        if(axis==='col'){
          // Transfer pixels across this divider only. Clamp once for both columns.
          const widths=base.columnWidthsPx,left=widths[index]!,right=widths[index+1]!;
          const delta=Math.max(32-left,right-32768,Math.min(Math.round(dx),right-32,32768-left));
          const pair=[...widths];
          pair[index]=left+delta;
          pair[index+1]=right-delta;
          next=delta?{...base,fitMode:undefined,columnWidthsPx:pair}:base;
        }else next=track(base,'row',index,rowHeight+dy);
      }
      if(!next)return;
      paint(next);refresh(next);pinColumn?.();
      badge.textContent=dimensions(next).join(' × ')+' px';
    };
    const finish=(apply:boolean)=>{
      grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
      window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',cancel);
      if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);
      const restoreView=table?pinTable(table):undefined;
      if(page)page.style.minHeight=oldMinHeight??'';
      badge.remove();
      if(cropping){frame.style.transform='';viewport.style.minHeight='';viewport.style.overflow=''}
      if(pinLeft){frame.style.marginLeft='';frame.style.marginRight=''}
      if(apply&&next&&next!==base)save(next,restoreView);else{paint(saved);refresh(base);pinColumn?.()}
    };
    const cancel=()=>finish(false);
    const escape=(key:KeyboardEvent)=>{if(key.key==='Escape'){key.stopImmediatePropagation();key.preventDefault();cancel()}};
    grip.onpointermove=move;grip.onpointerup=()=>finish(true);
    grip.onpointercancel=grip.onlostpointercapture=cancel;
    window.addEventListener('keydown',escape,true);window.addEventListener('blur',cancel);
  }
  function resetSize(){
    if(image&&saved?.kind==='image'&&saved.crop){
      save({...saved,widthPx:clampPx(image.naturalWidth*saved.crop.width),
        heightPx:clampPx(image.naturalHeight*saved.crop.height),lockAspect:true});
    }else save(null);
  }
  const corner=button(frame,'',()=>{},'size-handle size-corner',t('Resize '+block.kind));
  corner.hidden=locked();
  corner.tabIndex=-1;corner.setAttribute('aria-label',corner.title);
  corner.onclick=e=>e.stopPropagation();
  corner.onpointerdown=e=>beginResize(e,corner,'corner');
  if(image){
    frame.tabIndex=-1;
    corner.dataset.corner='bottom-right';
    const mode=(editing:boolean)=>{
      for(const extra of frame.querySelectorAll('.crop-extra'))extra.remove();
      if(editing){
        for(const side of ['top-left','top-right','bottom-left']){
          const handle=button(frame,'',()=>{},'size-handle size-corner crop-extra','Crop '+side);
          handle.tabIndex=-1;handle.dataset.corner=side;
          handle.setAttribute('aria-label',handle.title);
          handle.onclick=e=>e.stopPropagation();
          handle.onpointerdown=e=>beginResize(e,handle,'corner');
        }
      }
      frame.toggleAttribute('data-cropping',editing);
      corner.hidden=locked()&&!editing;
      corner.title=t(editing?'Crop image':'Resize image');
      corner.setAttribute('aria-label',corner.title);
      requestModeUpdate();
    };
    frame.onfocus=()=>{interaction.edit('crop',frame);mode(true)};
    frame.onblur=()=>mode(false);
    frame.onkeydown=e=>{
      if(e.target!==frame||e.isComposing)return;
      if(plainDelete(e)||((e.ctrlKey||e.metaKey)&&['x','v'].includes(e.key.toLowerCase()))){
        e.preventDefault();e.stopPropagation();return;
      }
      if(e.repeat||!['Escape','Enter'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      frame.blur();
    };
    node.addEventListener('dblclick',e=>{
      if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
         (e.target as Element).closest('button,a,input,textarea'))return;
      e.preventDefault();e.stopPropagation();startImageCrop(node);
    });
    // A programmatically focusable frame must not activate cropping on a single click.
    frame.onmousedown=e=>{if(e.button===0)e.preventDefault()};
  }
  if(table){
    corner.ondblclick=e=>{e.preventDefault();e.stopPropagation();if(!isDocReadOnly())fit()};
    const edgeRadius=3;
    // Resolve a shared border from either side without adding controls to every cell.
    function edge(e:MouseEvent){
      if(locked()||isDocReadOnly()||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey||(e.target as Element).closest('.cell-fill'))return;
      const target=e.target as Element;
      let cell=target.closest<HTMLTableCellElement>('td[data-address],th[data-address]');
      // A collapsed outer border can hit the table itself or the adjacent tag gutter.
      if(!cell&&target.matches('table,tbody,thead,tr,.size-frame,.size-viewport,.tag-gutter')){
        const bounds=content.getBoundingClientRect();
        const dx=bounds.right-e.clientX,dy=bounds.bottom-e.clientY;
        if(dx < -edgeRadius||dy < -edgeRadius||e.clientX<bounds.left||e.clientY<bounds.top||Math.min(dx,dy)>edgeRadius)return;
        const inner=document.elementFromPoint(Math.min(e.clientX,bounds.right-3),Math.min(e.clientY,bounds.bottom-3));
        if(!inner||!content.contains(inner)||inner.closest('.cell-fill'))return;
        cell=inner.closest<HTMLTableCellElement>('td[data-address],th[data-address]');
      }
      if(!cell)return;
      const rect=cell.getBoundingClientRect();
      const x=Number(cell.dataset.col),y=Number(cell.dataset.row)+1;
      const internal=x+cell.colSpan<columns.children.length;
      const dx=Math.min(internal||e.type==='dblclick'?rect.right-e.clientX:Infinity,x?e.clientX-rect.left:Infinity);
      const dy=Math.min(rect.bottom-e.clientY,y?e.clientY-rect.top:Infinity);
      const radius=Math.min(edgeRadius,rect.width/4,rect.height/4);
      if(dx<=radius&&dx<=dy)return {cell,axis:'col' as const,index:e.clientX-rect.left<=radius&&x?x-1:x+cell.colSpan-1};
      if(dy<=radius)return {cell,axis:'row' as const,index:e.clientY-rect.top<=radius&&y?y-1:y+cell.rowSpan-1};
    }
    const cursor=(axis?:string)=>{
      if(node.dataset.resize===axis)return;
      if(axis)node.dataset.resize=axis;else delete node.dataset.resize;
    };
    node.addEventListener('pointermove',e=>{if(!e.buttons)cursor(edge(e)?.axis)},true);
    node.addEventListener('pointerleave',()=>cursor());
    node.addEventListener('pointerdown',e=>{
      const hit=edge(e);
      if(!hit||e.button!==0||!e.isPrimary)return;
      cursor(hit.axis);
      beginResize(e,hit.cell,hit.axis,hit.index);
    },true);
    node.addEventListener('dblclick',e=>{
      const hit=edge(e);
      if(!hit)return;
      e.preventDefault();e.stopImmediatePropagation();
      fit(hit.axis,hit.index);
    },true);
    // Keyboard navigation and selection restoration focus the cell without a pointer event.
    const syncTrack=(e:Event)=>{
      const cell=(e.target as Element).closest<HTMLElement>('[data-address]');
      if(!cell)return;
      const x=Number(cell.dataset.col),y=Number(cell.dataset.row)+1;
      if(col===x&&row===y)return;
      col=x;row=y;
      if(interaction.block===block.id&&node.isConnected)refresh(measure());
    };
    table.addEventListener('pointerdown',syncTrack);
    table.addEventListener('focusin',syncTrack);
  }
  function properties(pane:HTMLElement){
    const box=document.createElement('div');box.className='size-controls';
    pane.querySelector('.sep')!.after(box);
    box.innerHTML='<div class="label">'+t('Size (px)')+'</div>';
    const protect=document.createElement('input');
    protect.type='checkbox';protect.id='size-protect';protect.checked=locked();
    const lockLabel=document.createElement('label');
    lockLabel.append(protect,' '+pick('Lock Stretch','锁定尺寸'));
    if(!table)box.addEventListener('focusin',()=>{interaction.replace([tagId(node)]);paintSelection()});
    const grid=document.createElement('div');grid.className='size-grid';box.append(grid);
    const number=(id:string,title:string,min:number,change:(v:number)=>void)=>{
      const label=document.createElement('label');label.textContent=title;
      const input=document.createElement('input');input.type='number';input.min=String(min);
      input.id='size-'+id;input.step='1';input.max=String(table&&id==='width'?columns.children.length*32768:table&&id==='height'?rows.length*32768:32768);
      label.append(input);grid.append(label);
      input.onchange=()=>{
        if(!input.checkValidity()||!input.value){tip(pick('Enter a whole number from '+min+' to '+input.max+'.','请输入 '+min+' 到 '+input.max+' 之间的整数。'));refresh(measure());return}
        change(input.valueAsNumber);
      };
      input.onkeydown=e=>{
        if(e.key==='Escape'){refresh(measure());input.blur()}
        if(e.key==='Enter'||(e.ctrlKey&&e.key.toLowerCase()==='s')){e.preventDefault();input.blur()}
      };
      return input;
    };
    const total=(axis:'width'|'height',value:number)=>{
      const base=measure(),[w,h]=dimensions(base);
      save(resize(base,axis==='width'?value:w,axis==='height'?value:h,axis));
    };
    const width=number('width',t('Width'),table?columns.children.length*32:1,v=>total('width',v));
    const height=number('height',t('Height'),table?rows.length*24:1,v=>total('height',v));
    if(image){
      const lock=document.createElement('input');lock.type='checkbox';lock.id='size-lock';
      const label=document.createElement('label');label.append(lock,' '+t('Lock aspect ratio'));box.append(label);
      lock.onchange=()=>{
        const base=measure();
        if(base.kind==='image')save(resize({...base,lockAspect:lock.checked},base.widthPx,base.heightPx,'width'));
      };
      refresh=size=>{if(size.kind==='image'){
        width.value=String(size.widthPx);height.value=String(size.heightPx);lock.checked=size.lockAspect;
      }};
    }else{
      const select=(axis:string,title:string,count:number,change:(i:number)=>void)=>{
        const label=document.createElement('label');label.textContent=title;
        const list=document.createElement('select');list.id='size-'+axis;
        for(let i=0;i<count;i++)list.add(new Option(block.tags.showCoordinates?(axis==='row'?String(i+1):GridTools.letters(i)):axis==='row'&&!i?t('Header'):String(axis==='row'?i:i+1),String(i)));
        list.onchange=()=>{change(list.selectedIndex);refresh(measure())};
        label.append(list);grid.append(label);return list;
      };
      const column=select('column',t('Column'),columns.children.length,i=>col=i);
      const cw=number('column-width',t('Column width'),32,v=>save(track(measure(),'col',col,v)));
      const line=select('row',t('Row'),rows.length,i=>row=i);
      const rh=number('row-height',t('Row height'),24,v=>save(track(measure(),'row',row,v)));
      refresh=size=>{if(size.kind==='table'){
        const [w,h]=dimensions(size);width.value=String(w);height.value=String(h);
        column.selectedIndex=col;line.selectedIndex=row;
        cw.value=String(size.columnWidthsPx[col]);rh.value=String(size.rowHeightsPx[row]);
      }};
    }
    box.append(lockLabel);
    if(table){
      const axes=document.createElement('div');axes.className='size-grid size-actions';box.append(axes);
      const auto=button(axes,t('AutoFit')+' '+icon('ChevronDown'),()=>{},'outline',t('AutoFit'));
      auto.setAttribute('aria-haspopup','menu');
      fitProperty=auto;updateFitLabel();
      auto.onclick=e=>{e.stopPropagation();fitMenu(auto)};
      button(axes,t('Reset Size'),()=>save(null),'outline');
    }else{
      const actions=document.createElement('div');actions.className='media-align';box.append(actions);
      button(actions,t('Reset Size'),resetSize,'outline');
      const restore=button(actions,t('Reset Crop'),()=>{
        if(saved?.kind!=='image'||!saved.crop)return;
        const {crop,...size}=saved;
        save({...size,widthPx:clampPx(size.widthPx/crop.width),heightPx:clampPx(size.heightPx/crop.height)});
      },'outline');
      const update=refresh;
      restore.dataset.resetCrop='';
      refresh=size=>{update(size);restore.hidden=size.kind!=='image'||!size.crop};
    }
    const sizes=box.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input:not(#size-protect),select,button:not([data-reset-crop])');
    const syncLock=()=>{
      corner.hidden=locked()&&!frame.hasAttribute('data-cropping');
      if(locked())delete node.dataset.resize;
      sizes.forEach(control=>control.disabled=locked()||isDocReadOnly());
    };
    protect.onchange=()=>{
      if(protect.checked)unlockedMedia.delete(lockKey);else unlockedMedia.add(lockKey);
      syncLock();
    };
    syncLock();
    const title=document.createElement('div');title.className='label';title.textContent=t('Alignment');
    if(image){
      const bar=document.createElement('div');bar.className='media-align';
      box.append(title,bar);
      alignButton=button(bar,'',cycleAlignment);
      alignButton.disabled=isDocReadOnly();
      alignButton.onmousedown=e=>e.preventDefault();
      paintAlignment();
    }
    refresh(measure());
    if(isDocReadOnly()){
      box.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>{control.disabled=true});
    }
  }
  mediaControls.set(node,{locked,properties,reset:resetSize,...(table?{fit:()=>fit()}:{cycleAlignment})});
  function restoreSize(size:ViewBlock['size']){
    saved=size??null;
    paint(saved);updateFitLabel();
    if(image||fitProperty?.isConnected)refresh(measure());
  }
  return (next:ViewBlock)=>{
    if(!table||!next.headers)return;
    block=next;
    rows=Array.from(table.rows);
    const count=next.headers.length;
    while(columns.childElementCount<count)columns.append(document.createElement('col'));
    while(columns.childElementCount>count)columns.lastElementChild!.remove();
    row=Math.max(0,Math.min(row,rows.length-1));
    col=Math.max(0,Math.min(col,count-1));
    restoreSize(next.size);
  };
}

export function showImageSlot(section:string,index:number){
  const card=Array.from(document.querySelectorAll<HTMLElement>('.adcn-section-card'))
    .find(node=>node.dataset.section===section);
  const blank=!sessionState.currentState?.sections.length?docView?.querySelector<HTMLElement>('.empty-sheet'):null;
  if((!card&&!blank)||isDocReadOnly())return;
  const origin=editorPoint();
  document.querySelector('.image-slot')?.remove();
  clearSelection();
  interaction.block=null;interaction.host=null;selectCard(section);
  folded.delete(section);tagFilter.clear();applyFold();
  const slot=document.createElement('div');
  slot.className='image-slot row';slot.tabIndex=0;
  slot.setAttribute('role','group');slot.setAttribute('aria-label',t('Paste an image'));
  slot.innerHTML=icon('Image')+'<span>'+t('Paste an image')+' <kbd>'+binding('Ctrl+V')+'</kbd></span><span class="space"></span>';
  let busy=false;
  const insert=async(browse:boolean,file?:File)=>{
    if(busy)return;
    busy=true;
    try{
      const data=file?new Uint8Array(await file.arrayBuffer()):undefined;
      if(!await draftsReady()||!slot.isConnected)return;
      const result=browse?await api.insertImage(section,index):await api.pasteImage(section,index,data);
      if(!slot.isConnected)return;
      if(!result.ok){tip(result.message??'Unable to insert image.');return}
      if(result.code==='CANCELED')return;
      interaction.block=result.state.sections.find(s=>s.id===section)?.blocks[index]?.id??null;
      commitAction(result,section,origin);
    }catch{tip('Could not insert the image. Try again.')}
    finally{busy=false;if(slot.isConnected)slot.focus({preventScroll:true})}
  };
  button(slot,t('Choose file…'),()=>void insert(true),'outline');
  button(slot,'×',()=>slot.remove(),'',t('Cancel'));
  slot.onclick=e=>{e.stopPropagation();if(!(e.target as Element).closest('button'))slot.focus()};
  slot.onkeydown=e=>{
    if(!e.metaKey&&EditorInput.chord(e)==='Ctrl+V'){
      e.preventDefault();e.stopPropagation();if(!e.repeat)void insert(false);
    }else if(['Escape','Delete','Backspace'].includes(e.key)){
      e.preventDefault();e.stopPropagation();if(!busy)slot.remove();
    }
  };
  slot.onpaste=e=>{
    e.preventDefault();e.stopPropagation();
    const file=Array.from(e.clipboardData?.files??[]).find(f=>f.type.startsWith('image/'));
    void insert(false,file);
  };
  if(card)card.insertBefore(slot,card.querySelectorAll('.adcn-block-item').item(index));
  else blank!.after(slot);
  if(spread)layoutPages();
  slot.focus({preventScroll:true});slot.scrollIntoView({block:'nearest'});
}

export function mountMedia(blkEl:HTMLElement,blk:ViewBlock,owner:()=>string,documentId:string,loadedImages:Map<string,HTMLImageElement>,deferMath:boolean){
  if (blk.kind === 'image') {
    const existing=loadedImages.get(blk.id);
    if(existing)wireMedia(blkEl,owner,blk,existing,documentId);
    else {
      const message=document.createElement('span');message.className='image-loading';message.textContent=t('Loading image…');blkEl.append(message);
      void loadImage(blkEl,documentId,blk.id,img=>{
        message.remove();wireMedia(blkEl,owner,blk,img,documentId);
        if(interaction.block===blk.id)selectCard(owner());
      });
    }
  } else if(blk.kind==='math'&&deferMath){
    blkEl.classList.add('windowed-math');
    blkEl.style.minHeight=(mathSizes.get(blk.id)??52)+'px';
    blkEl.classList.add('math-pending');
    formulaBlocks.set(blkEl,blk);
  } else if(blk.kind==='math'){
    const content=document.createElement('div');
    content.className='equation-content';
    content.innerHTML=equationHtml(blk);
    blkEl.append(content);
  } else blkEl.innerHTML = blk.html;
  if(blk.kind==='math'){
    if(blk.equationNumber){
      const number=document.createElement('span');
      number.className='eq-number';number.textContent='('+blk.equationNumber+')';
      blkEl.append(number);
    }
    blkEl.ondblclick=e=>{if(!isBrowseMode()&&!(e.target as Element).closest('button'))editEquation(owner(),blk)};
  }
}
