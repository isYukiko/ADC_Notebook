import {clampPx,sumPixels,type MediaSizing,type MeasuredSize} from './media-size.js';
import {beginResize} from './resize-gesture.js';
import {bindTableResize} from './table-resize.js';
import {mediaProperties} from './media-properties.js';
import {templateSlot} from './ui-tool-schema.js';
import {beginEdit} from './editor-commit.js';
import type {Command, MediaSize, ViewBlock} from './contracts.js';
import {commitAction} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {binding} from './core-shortcuts.js';
import {selectTag} from './interaction-block-actions.js';
import {requestModeUpdate} from './interaction-focus.js';
import {selectCanvasTag} from './interaction-navigation.js';
import {editorPoint,tagPoint} from './interaction-point.js';
import {clearSelection, selectCard, tagId} from './interaction-selection.js';
import {pinTable} from './render-layout.js';
import {createEquationContent, formulaBlocks, mathSizes} from './render-math.js';
import {documentBlocks, renderedBlocks} from './render-reuse.js';
import {layoutPages, spread} from './render-zoom.js';
import {
  api,
  docView,
  interaction,
  isBrowseMode,
  isDocReadOnly,
  pagePane,
  pendingDraftFlushes,
  pick,
  plainDelete,
  sessionState,
  t
} from './runtime.js';
import {editEquation} from './tags-equation.js';
import {loadImage, mediaControls} from './tags-image-controls.js';
import {button, scrollContent, tip} from './ui-dialogs.js';
import {expandPath} from './ui-folding.js';
import {esc, icon} from './ui-icons.js';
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

// Size protection is local to this app session, never a document edit.
const unlockedMedia=new Set<string>();

export function startImageCrop(node:HTMLElement){
  if(isDocReadOnly())return;
  if(renderedBlocks.get(node)?.imagePlaceholder){void fillImagePlaceholder(node,true);return}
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
  const sizing:MediaSizing={
    node,frame,viewport,table,image,clip,columns,locked,measure,paint,pinSize,mediaPoint,tableWidthBudget,save,saveRows,
    col:0,row:0,refresh:()=>{},
    get block(){return block},get rows(){return rows},get saved(){return saved},
    setLocked(value){if(value)unlockedMedia.delete(lockKey);else unlockedMedia.add(lockKey)}
  };
  function updateFitLabel(){
    const {fitProperty}=sizing;
    if(!fitProperty)return;
    const mode=saved?.kind==='table'?saved.fitMode:undefined;
    const label=t(mode==='col'?'Fit Widths':mode==='row'?'Fit Heights':mode==='both'?'AutoFit Contents':'AutoFit');
    fitProperty.title=label;
    fitProperty.setAttribute('aria-label',label);
    fitProperty.innerHTML=esc(label)+' '+icon('ChevronDown');
  }
  const fallback='center';
  let alignment=table?fallback:block.alignment;
  function paintAlignment(){
    const {alignButton}=sizing;
    const active=alignment??fallback;
    frame.dataset.align=active;
    if(alignButton&&alignButton.dataset.align!==active){
      TableEditing.showAlignment(alignButton,active,true);
      alignButton.append(t(active==='center'?'Center':active==='right'?'Right':'Left'));
    }
  }
  function cycleAlignment(){
    if(isDocReadOnly())return;
    alignment=TableEditing.nextAlignment(alignment??fallback);
    paintAlignment();
    persist({action:'alignMedia',section:owner(),block:block.id,alignment});
  }
  paintAlignment();
  function measure():MeasuredSize{
    if(saved?.kind==='image')return saved;
    if(image)return {kind:'image',widthPx:image.offsetWidth||image.naturalWidth,heightPx:image.offsetHeight||image.naturalHeight,lockAspect:true};
    const zoom=frame.currentCSSZoom||1;
    return {...saved,kind:'table',
      columnWidthsPx:saved?.columnWidthsPx??GridTools.trackSizes(columns.children,'width',zoom),
      rowHeightsPx:saved?.rowHeightsPx??GridTools.trackSizes(rows,'height',zoom)};
  }
  function tableWidthBudget(){
    // The track sum excludes the row-number gutter and collapsed outer border.
    // Measure both in the same coordinate space as the pointer, even on overflow.
    const grid=table!.getBoundingClientRect(),tracks=rows[0]!.getBoundingClientRect();
    const inset=grid.left-frame.getBoundingClientRect().left+grid.width-tracks.width;
    return (viewport.getBoundingClientRect().width-inset)/(frame.currentCSSZoom||1);
  }
  function paint(size:MediaSize|null,rowsOnly=false){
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
      const widths=rowsOnly?(saved?.kind==='table'?saved.columnWidthsPx:undefined):tracks?.columnWidthsPx;
      // Sized rows use compact padding, but automatic columns still fill the viewport.
      frame.style.width=tracks&&!widths?'auto':'';
      if(!rowsOnly){
        table.style.width=widths?sumPixels(widths)+'px':'';
        table.style.tableLayout=widths?'fixed':'';
        Array.from(columns.children).forEach((c,i)=>(c as HTMLElement).style.width=widths?widths[i]+'px':'');
      }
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
  function mediaPoint(){
    const active=editorPoint();
    return table&&active?.mode==='Selected'&&active.cells?.id===block.id?active:
      tagPoint(sessionState.currentState!,block.id);
  }
  function save(size:MediaSize|null,restoreView=pinSize(),before=mediaPoint()){
    if(isDocReadOnly())return;
    const rowsOnly=size?.kind==='table'&&!size.columnWidthsPx;
    paint(size,rowsOnly);
    restoreView?.();
    const applied=rowsOnly&&saved?.kind==='table'?{...size,columnWidthsPx:saved.columnWidthsPx}:size;
    if(JSON.stringify(saved)===JSON.stringify(applied))return;
    saved=applied;
    if(table)updateFitLabel();
    sizing.refresh(measure());
    persist({action:'resize',section:owner(),block:block.id,size},before);
  }
  function saveRows(size:MeasuredSize,restoreView=pinSize(),before=mediaPoint()){
    if(size.kind==='table')save({kind:'table',rowHeightsPx:size.rowHeightsPx},restoreView,before);
  }
  function persist(command:Extract<Command,{action:'resize'|'alignMedia'}>,before=mediaPoint()){
    const after=mediaPoint();
    // The grid remains valid while its optimistic size is being committed.
    if(!table)renderedBlocks.delete(node);

    const current=()=>node.isConnected&&sessionState.currentState?.activeDocumentId===documentId&&
      sessionState.currentState.activeProjectId===projectId&&documentBlocks.get(block.id)===node;
    const latest=()=>pendingDraftFlushes.get(key)===flush;
    const commit=async()=>{
      if(table&&!current())return;
      const commitView=beginEdit();
      const result=await api.edit(command);
      const applyLayout=()=>{
        if(!node.isConnected)return false;
        if(table){
          const next=result.state.sections.find(s=>s.id===command.section)?.blocks.find(b=>b.id===block.id);
          if(!current()||next?.kind!=='table')return false;
          // Keep the last acknowledged size for rollback without repainting an earlier drag.
          block=next;
          if(!latest())return false;
          onTableSize?.(next.size);
        }
        return true;
      };
      const paint=()=>updateChromeFromState(result.state);
      commitView(result,()=>applyLayout()?{before,after,patch:paint}:current()?{before,after,patch:()=>{}}:false,{error:()=>{
        if(!applyLayout())return;
        const next=result.state.sections.find(s=>s.id===command.section)?.blocks.find(b=>b.id===block.id);
        if(command.action==='resize')restoreSize(next?.size);
        else{alignment=next?.alignment;paintAlignment()}
        tip(result.message??'Could not update layout.');
        return {refresh:'patch',settle:paint};
      }});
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
  corner.onpointerdown=e=>beginResize(sizing,e,corner,'corner');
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
          handle.onpointerdown=e=>beginResize(sizing,e,handle,'corner');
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
    // Prevent single-click crop focus, but still release the previous editor
    // before the click selects the image. Otherwise it keeps the Tag shortcuts.
    frame.onmousedown=e=>{
      if(e.button!==0)return;
      e.preventDefault();
      if((e.target as Element).closest('button'))return;
      const active=document.activeElement;
      if(active instanceof HTMLElement)active.blur();
    };
  }
  if(table)bindTableResize(sizing,table,corner);
  const properties=(pane:HTMLElement)=>mediaProperties(sizing,pane,corner,{updateFitLabel,resetSize,cycleAlignment,paintAlignment});
  mediaControls.set(node,{properties,...(table?{transpose:()=>TableEditing.transpose(table)}:{cycleAlignment})});
  function restoreSize(size:ViewBlock['size']){
    saved=size??null;
    paint(saved);updateFitLabel();
    if(image||sizing.fitProperty?.isConnected)sizing.refresh(measure());
  }
  return (next:ViewBlock)=>{
    if(!table||!next.headers)return;
    block=next;
    rows=Array.from(table.rows);
    const count=next.headers.length;
    while(columns.childElementCount<count)columns.append(document.createElement('col'));
    while(columns.childElementCount>count)columns.lastElementChild!.remove();
    sizing.row=Math.max(0,Math.min(sizing.row,rows.length-1));
    sizing.col=Math.max(0,Math.min(sizing.col,count-1));
    restoreSize(next.size);
  };
}

// Template placeholders are real Image Tags. Only the transient insertion
// prompt uses .image-slot, which navigation and browse mode remove.
const templateImageHint=()=>pick('Image placeholder · The template keeps the position only. Add the image after insertion.',
  '图片占位 · 模板只保留位置，不保存图片内容。插入模板后可添加图片。');

export function selectedImagePlaceholder(){
  if(isDocReadOnly()||interaction.mode!=='Selected'||!interaction.single)return;
  const node=documentBlocks.get(interaction.single);
  if(node&&renderedBlocks.get(node)?.imagePlaceholder&&!node.closest('[hidden]'))return node;
}

export async function fillImagePlaceholder(node:HTMLElement,browse:boolean,file?:File){
  const slot=node.querySelector<HTMLElement>('.image-placeholder');
  if(!slot||slot.hasAttribute('aria-busy')||isDocReadOnly())return;
  if(templateSlot('tag-image')){tip(templateImageHint());return}
  const id=tagId(node);
  slot.setAttribute('aria-busy','true');
  try{
    if(interaction.single!==id)selectCanvasTag(node);
    const data=file?new Uint8Array(await file.arrayBuffer()):undefined;
    if(!await draftsReady()||!node.isConnected||isDocReadOnly())return;
    const owner=node.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    const section=sessionState.currentState?.sections.find(s=>s.id===owner);
    if(!section)return;
    const index=section.blocks.findIndex(b=>b.id===id&&b.imagePlaceholder);
    if(index<0)return;
    const point=editorPoint(),commit=beginEdit();
    const result=browse?await api.insertImage(section.id,index,id):await api.pasteImage(section.id,index,data,id);
    if(result.code==='CANCELED')return;
    commitAction(commit,{...result,selectInserted:id},undefined,point,undefined,()=>tip(result.message??'Unable to insert image.'));
  }catch{tip('Could not insert the image. Try again.')}
  finally{slot.removeAttribute('aria-busy')}
}

function imagePrompt(persistent=false){
  const slot=document.createElement('div');
  slot.className=persistent?'image-placeholder row':'image-slot row';
  slot.setAttribute('role','group');slot.setAttribute('aria-label',t('Paste an image'));
  slot.innerHTML=icon('Image')+'<span>'+t('Paste an image')+' <kbd>'+esc(binding('Ctrl+V'))+'</kbd></span><span class="space"></span>';
  return slot;
}

function mountImagePlaceholder(node:HTMLElement,owner:()=>string){
  if(templateSlot('tag-image')){
    const hint=document.createElement('div');
    hint.className='image-placeholder row';
    hint.innerHTML=icon('Image')+'<span>'+esc(templateImageHint())+'</span>';
    node.append(hint);return;
  }
  const slot=imagePrompt(true);
  const choose=button(slot,t('Choose file…'),()=>void fillImagePlaceholder(node,true),'outline');
  choose.disabled=isDocReadOnly();
  slot.onclick=event=>{
    event.stopPropagation();
    if(!(event.target as Element).closest('button'))selectTag(event,node,owner(),tagId(node));
  };
  slot.ondblclick=event=>{
    if(!(event.target as Element).closest('button')&&!event.ctrlKey&&!event.shiftKey&&!event.metaKey)choose.click();
  };
  node.append(slot);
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
  if(card)expandPath(card);
  const slot=imagePrompt();slot.tabIndex=0;
  let busy=false;
  const insert=async(browse:boolean,file?:File)=>{
    if(busy)return;
    busy=true;
    try{
      const data=file?new Uint8Array(await file.arrayBuffer()):undefined;
      if(!await draftsReady()||!slot.isConnected)return;
      const commitView=beginEdit();
      const result=browse?await api.insertImage(section,index):await api.pasteImage(section,index,data);
      if(!slot.isConnected||result.code==='CANCELED')return;
      commitAction(commitView,{...result,prepare:()=>{
        interaction.block=result.state.sections.find(s=>s.id===section)?.blocks[index]?.id??null;
      }},section,origin,undefined,()=>tip(result.message??'Unable to insert image.'));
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
    if(blk.imagePlaceholder){mountImagePlaceholder(blkEl,owner);return}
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
    blkEl.append(createEquationContent(blk));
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
