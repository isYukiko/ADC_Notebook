import {DesktopViewStateLike} from './contracts.js';
import {runAction} from './core-commands.js';
import {folded} from './core-view-state.js';
import {addTag, headingLevel, insertHeading} from './interaction-insert.js';
import {dropBlocks, selectedTags, tagId} from './interaction-selection.js';
import {sheet} from './render-layout.js';
import {pageLayer, spread} from './render-zoom.js';
import {api, docView, el, interaction, isBrowseMode, pick, sessionState, t} from './runtime.js';
import {sourceOffset} from './tags-caret.js';
import {applyFold} from './ui-folding.js';
import {rememberSelection} from './ui-formatting.js';
import {icon} from './ui-icons.js';
import {tags} from './ui-tools.js';
import {outlinePane, sidebarScroll} from './ui-workspace.js';

// Native Windows drag loops can consume wheel input. Capture the pointer
// instead and hit-test the current layout again after each scroll.
type DropRow={node:HTMLElement;id:string};

type HeadingDrop={before:string|null;position:'before'|'after';mark:HTMLElement;label:string};

type SheetDrag={fromContent?:boolean;slot?:InsertionResolver.Drop;headingSlot?:HeadingDrop;ids?:string[];copy?:boolean;headings?:{pane:HTMLElement;items:DropRow[];sections:DesktopViewStateLike['sections']};handle:HTMLElement;pointer:number;kind:'heading'|'block'|'tag';value:string;
  x:number;y:number;shift:boolean;active:boolean;titleAnchor?:Range;titleRange?:Range};

export let drag:SheetDrag|undefined;

let frame=0,previousTime=0,pauseEdgeUntil=0;

let marked:HTMLElement|undefined;

const ghost=document.createElement('div');

const dragSymbol=document.createElement('span'),dragCaption=document.createTextNode('');

let dragWidth=0;

function dragLabel(text:string){
  if(dragCaption.data!==text){dragCaption.data=text;dragWidth=0}
}

function startPreview(d:SheetDrag){
  const item=d.handle.closest<HTMLElement>('.adcn-block-item');
  const level=d.handle.closest<HTMLElement>('[data-level]')?.dataset.level;
  const id=d.kind==='tag'?d.value:d.kind==='heading'?'sec-h'+(level||1):'tag-'+item?.dataset.kind;
  const meta=tags[id]??(id.startsWith('extension-')?tags['tag-sim']:undefined);
  dragSymbol.innerHTML=icon(d.handle.dataset.extensionIcon??meta?.[1]??(d.kind==='tag'?'Boxes':'FileText'));
  dragSymbol.style.color=(d.handle.dataset.extensionIcon&&d.handle.style.getPropertyValue('--tone'))||meta?.[2]||d.handle.style.getPropertyValue('--tone')||'#1953a5';
  dragLabel(d.handle.getAttribute('aria-label')||d.handle.textContent?.trim().slice(0,45)||'Move');
  ghost.hidden=false;
}

export function wireSheetDrag(handle:HTMLElement,kind:SheetDrag['kind'],value:string){
  handle.classList.add('sheet-drag');
  handle.ondragstart=e=>e.preventDefault();
  handle.addEventListener('pointerdown',e=>beginSheetDrag(e,handle,kind,value));
  handle.addEventListener('lostpointercapture',e=>{
    if(drag?.handle===handle&&drag.pointer===e.pointerId)finishDrag();
  });
}

export function beginSheetDrag(e:PointerEvent,handle:HTMLElement,kind:SheetDrag['kind'],value:string,fromContent=false){
  if(isBrowseMode()||e.button!==0||!e.isPrimary||drag||(e.target as Element).closest('.adcn-section-num'))return;
  drag={fromContent,handle,pointer:e.pointerId,kind,value,x:e.clientX,y:e.clientY,shift:e.shiftKey,active:false};
  if(kind==='block'){
    const picked=selectedTags().map(tagId);
    drag.ids=picked.includes(value)?picked:[value];
  }
  drag.copy=e.ctrlKey;
  if(handle.matches('.adcn-title-preview')&&!e.shiftKey&&!e.ctrlKey){
    const anchor=document.caretRangeFromPoint(e.clientX,e.clientY);
    if(anchor&&handle.contains(anchor.startContainer)&&
       !anchor.startContainer.parentElement?.closest('.adcn-section-num,.katex'))drag.titleAnchor=anchor;
  }
  if(!handle.classList.contains('adcn-outline-item'))document.body.classList.add('sheet-holding');
  // Keep clicks on the original preview until the pointer crosses the drag threshold.
  if(!fromContent)handle.setPointerCapture(e.pointerId);
}

function scrollPane(d:SheetDrag){
  const bounds=outlinePane.getBoundingClientRect();
  if(!outlinePane.hidden&&d.x>=bounds.left&&d.x<bounds.right)return sidebarScroll;
  return el('pane-center');
}

function clearMark(){
  if(marked)delete marked.dataset.drop;
  marked=undefined;
}

// In a spread, Y coordinates restart at the top of each right-hand page.
export function pageAt(x:number,y:number){
  if(!spread)return 0;
  const papers=pageLayer.children;
  let lo=0,hi=Math.ceil(papers.length/2);
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(papers[mid*2]!.getBoundingClientRect().top<=y)lo=mid+1;else hi=mid;
  }
  const left=Math.max(0,lo-1)*2;
  const box=sheet.getBoundingClientRect();
  return left+Number(left+1<papers.length&&x>box.left+box.width/2);
}

function outlineTarget(d:SheetDrag){
  const row=document.elementFromPoint(d.x,d.y)?.closest('.outline-row');
  return row?.querySelector<HTMLElement>('.adcn-outline-item');
}

function hit(d:SheetDrag){
  const pane=scrollPane(d);
  if(pane===sidebarScroll){
    const id=outlineTarget(d)?.dataset.section;
    return id?docView?.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(id)+'"]'):null;
  }
  const target=document.elementFromPoint(d.x,d.y);
  if(!target||!pane.contains(target))return null;
  if(target.closest('.adcn-section-card'))return target;
  if(d.kind==='tag'&&!sessionState.currentState?.sections.length)
    return docView?.querySelector<HTMLElement>('.empty-sheet')??null;
  // The selection bar travels outside the card. Project gutter and gap hits onto the page.
  const page=pageAt(d.x,d.y);
  const cards=Array.from(pane.querySelectorAll<HTMLElement>('.adcn-section-card:not([hidden])'));
  let preceding:HTMLElement|undefined;
  for(const card of cards){
    const nodes=spread?[card,...card.querySelectorAll<HTMLElement>('.adcn-block-item:not([hidden])')]:[card];
    for(const n of nodes){
      if(spread&&Number(n.dataset.page)!==page)continue;
      // The entire gap above a heading belongs to the preceding visible
      // section. A nearest-edge test sends the lower half below the heading.
      const box=n.getBoundingClientRect();
      if(d.y<box.top)return preceding??card;
      if(d.y<=box.bottom)return card;
      preceding=card;
    }
  }
  return preceding;
}

function headingDrop(d:SheetDrag):HeadingDrop|undefined{
  const pane=scrollPane(d),outline=pane===sidebarScroll;
  const hitNode=document.elementFromPoint(d.x,d.y);
  if(!hitNode||!pane.contains(hitNode)||hitNode.closest('.tit')||
     (outline&&el('outline-list').hidden))return;
  const sections=sessionState.currentState!.sections;
  if(d.headings?.pane!==pane||d.headings.sections!==sections){
    const items:DropRow[]=[];
    const selector=outline?'.adcn-outline-item':'.adcn-section-card,.adcn-block-item';
    for(const node of pane.querySelectorAll<HTMLElement>(selector)){
      if(node.closest('[hidden]')||node.classList.contains('preamble'))continue;
      const id=node.dataset.block??node.dataset.section;
      if(id)items.push({node,id});
    }
    d.headings={pane,items,sections};
  }
  const items=d.headings.items;
  if(!items.length){
    const mark=docView?.querySelector<HTMLElement>('.empty-sheet');
    if(mark&&!outline&&insertingHeading(d))return {before:null,position:'after',mark,label:'H'+headingLevel(d.value)};
    return;
  }
  const paged=spread&&!outline,page=paged?pageAt(d.x,d.y):0;
  return {...InsertionResolver.heading(items,page,d.y,paged),
    label:folded.has(d.value)?pick('Move section and contents','移动章节及内容'):pick('Move heading only','仅移动标题')};
}

const insertingHeading=(d:SheetDrag)=>d.kind==='tag'&&headingLevel(d.value)!==undefined;

function paintDrag(d:SheetDrag){
  clearMark();d.slot=undefined;d.headingSlot=undefined;
  if(d.kind==='heading'||insertingHeading(d)){
    const drop=d.headingSlot=headingDrop(d);
    const label=drop?.label??pick('Move heading','移动标题');
    dragLabel(insertingHeading(d)?'H'+headingLevel(d.value):d.copy?pick(label.replace('Move','Copy'),label.replace('移动','复制')):label);
    if(drop){
      marked=drop.mark;
      marked.dataset.drop=drop.position;
    }
    return;
  }
  if(d.kind==='block'){
    const count=d.ids?.length??1;
    dragLabel(pick((d.copy?'Copy ':'Move ')+(count===1?'block':count+' blocks'),(d.copy?'复制 ':'移动 ')+count+' 个块'));
  }
  const target=hit(d);
  if(!target||!sessionState.currentState?.activeDocumentId)return;
  const slot=d.slot=InsertionResolver.content(target,outlineTarget(d),sessionState.currentState.sections,
    sessionState.currentState.activeDocumentId,pageAt(d.x,d.y),d.y,spread);
  if(!slot)return;
  marked=slot.mark;
  marked.dataset.drop=slot.position;
}

function followDrag(now:number){
  const d=drag;
  if(!d?.active)return;
  const pane=scrollPane(d),rect=pane.getBoundingClientRect();
  const edge=Math.min(84,rect.height/4);
  const elapsed=Math.min(40,now-previousTime);
  previousTime=now;
  if(now>=pauseEdgeUntil&&edge>0&&d.x>=rect.left&&d.x<=rect.right){
    const distance=Math.min(d.y-rect.top,rect.bottom-d.y);
    if(distance<edge){
      const sign=d.y<rect.top+edge?-1:1;
      const ratio=Math.min(1,(edge-distance)/edge);
      pane.scrollTop+=sign*(0.10+1.15*ratio*ratio)*elapsed;
      paintDrag(d);
    }
  }
  frame=requestAnimationFrame(followDrag);
}

export function finishDrag(){
  const d=drag;
  if(!d)return;
  drag=undefined;
  cancelAnimationFrame(frame);clearMark();
  ghost.hidden=true;
  document.body.classList.remove('sheet-dragging','sheet-holding','moving-heading');
  if(d.handle.hasPointerCapture(d.pointer))d.handle.releasePointerCapture(d.pointer);
  CSS.highlights.delete('heading-selection');
  if(d.active||d.titleRange){
    const swallow=(e:MouseEvent)=>{e.preventDefault();e.stopImmediatePropagation()};
    window.addEventListener('click',swallow,true);
    setTimeout(()=>window.removeEventListener('click',swallow,true),0);
  }
}

export function wireHeading(handle:HTMLElement,id:string){
  handle.title=t('Drag the heading only, or collapse first to move its contents.');
  wireSheetDrag(handle,'heading',id);
}

async function moveHeading(source:string,{before}:HeadingDrop,copy=false){
  if(isBrowseMode())return;
  const doc=sessionState.currentState?.activeDocumentId;
  await runAction(async()=>{
    const result=await api.ic({action:'dragHeading',source,before,copy,folded:folded.has(source)});
    if(result.ok){
      source=result.insertedTags?.[0]??source;
      interaction.section=source;interaction.block=null;

    }
    return result;
  });
  if(doc!==sessionState.currentState?.activeDocumentId||interaction.section!==source)return;
  const card=docView?.querySelector<HTMLElement>('[data-section="'+CSS.escape(source)+'"]');
  ViewportController.reveal(card?.querySelector('.adcn-title-preview'));
  el('outline-list').querySelector('[data-section="'+CSS.escape(source)+'"]')?.scrollIntoView({block:'nearest'});
}

export function bindInteractionDrag(){
  ghost.className='drag-label';
  ghost.hidden=true;
  document.body.append(ghost);
  ghost.append(dragSymbol,dragCaption);
  window.addEventListener('pointermove',e=>{
    const d=drag;
    if(!d||e.pointerId!==d.pointer)return;
    if(!d.active){
      if(Math.hypot(d.x-e.clientX,d.y-e.clientY)<5)return;
      // Horizontal selection stays in the title. Leaving the row starts a section drag.
      if(d.titleAnchor&&!e.shiftKey&&Math.abs(e.clientX-d.x)>Math.abs(e.clientY-d.y)&&
         d.handle.contains(document.elementFromPoint(e.clientX,e.clientY))){
        const end=document.caretRangeFromPoint(e.clientX,e.clientY);
        if(end&&d.handle.contains(end.startContainer)){
          const [left,right]=d.titleAnchor.compareBoundaryPoints(Range.START_TO_START,end)<=0
            ?[d.titleAnchor,end]:[end,d.titleAnchor];
          const range=left.cloneRange();
          range.setEnd(right.startContainer,right.startOffset);
          d.titleRange=range;
          CSS.highlights.set('heading-selection',new Highlight(range));
          return;
        }
      }
      d.titleRange=undefined;CSS.highlights.delete('heading-selection');
      if(d.fromContent){
        if(!d.handle.isConnected||interaction.mode!=='Selected'||!interaction.ids.has(d.value)){finishDrag();return}
        d.handle.setPointerCapture(d.pointer);
      }
      d.active=true;previousTime=performance.now();pauseEdgeUntil=0;
      document.body.classList.add('sheet-dragging');
      if(d.kind==='heading'||insertingHeading(d))document.body.classList.add('moving-heading');
      startPreview(d);
      frame=requestAnimationFrame(followDrag);
    }
    d.x=e.clientX;d.y=e.clientY;d.shift=e.shiftKey;d.copy=e.ctrlKey;
    paintDrag(d);
    // Keep the symbol beside the pointer without forcing a layout on every move.
    dragWidth ||= ghost.offsetWidth;
    // The 22px hand sits inside the badge, centered on its 11px hotspot.
    const left=d.x+dragWidth-12>innerWidth;
    const x=left?Math.min(innerWidth,d.x+12)-dragWidth:Math.max(0,d.x-12);
    const y=Math.max(15,Math.min(innerHeight-15,d.y));
    ghost.style.transform='translate3d('+x+'px,'+y+'px,0) translateY(-50%)';
    ghost.classList.toggle('drag-left',left);
  },true);
  window.addEventListener('wheel',e=>{
    if(!drag?.active)return;
    e.preventDefault();
    const pane=scrollPane(drag);
    const unit=e.deltaMode===1?18:e.deltaMode===2?pane.clientHeight:1;
    pane.scrollTop+=e.deltaY*unit;
    pauseEdgeUntil=performance.now()+180;
    paintDrag(drag);
  },{capture:true,passive:false});
  window.addEventListener('pointerup',e=>{
    const d=drag;
    if(!d||d.pointer!==e.pointerId)return;
    // Pointer-up may be the first event at the final coordinate.
    if(d.active&&!d.titleRange&&(d.x!==e.clientX||d.y!==e.clientY||d.shift!==e.shiftKey)){
      d.x=e.clientX;d.y=e.clientY;d.shift=e.shiftKey;paintDrag(d);
    }
    if(d.titleRange){
      const range=d.titleRange;
      const input=d.handle.closest('section')!.querySelector<HTMLInputElement>('.adcn-title-input')!;
      const start=sourceOffset(d.handle,range.startContainer,range.startOffset);
      const end=sourceOffset(d.handle,range.endContainer,range.endOffset);
      finishDrag();
      input.focus({preventScroll:true});input.setSelectionRange(start,end);rememberSelection();
      return;
    }
    if(d.kind==='heading'||insertingHeading(d)){
      d.shift=e.shiftKey;
      const drop=d.active?d.headingSlot:undefined;
      finishDrag();
      if(drop?.mark.isConnected){
        if(insertingHeading(d))insertHeading(headingLevel(d.value)!,drop.before);
        else void moveHeading(d.value,drop,e.ctrlKey);
      }
      return;
    }
    const slot=d.active?d.slot:undefined;
    finishDrag();
    if(!slot?.target.isConnected||!slot.mark.isConnected)return;
    const {target,gap,before}=slot;
    if(target.classList.contains('empty-sheet')){addTag(d.value,null,null,0);return}
    const destination=target.closest<HTMLElement>('.adcn-section-card')!;
    if(gap){
      if(d.kind==='block')void dropBlocks(d.ids??[d.value],gap.section,null,e.ctrlKey);
      else addTag(d.value,gap.section,null,gap.index);
      return;
    }
    const dataTransfer=new DataTransfer();
    if(d.ids)dataTransfer.setData('application/x-adc-selection',JSON.stringify(d.ids));
    // Table insertion reveals its section only after the picker commits.
    if(!(d.kind==='tag'&&d.value==='tag-table')&&folded.delete(destination.dataset.section!))applyFold();
    if(before)dataTransfer.setData('application/x-adc-before',before);
    else dataTransfer.setData('application/x-adc-append','1');
    dataTransfer.setData('application/x-adc-'+d.kind,d.value);
    target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer,
      clientX:d.x,clientY:d.y,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey}));
  },true);
  window.addEventListener('pointercancel',finishDrag,true);
  window.addEventListener('blur',finishDrag);
  for(const event of ['keydown','keyup'] as const)window.addEventListener(event,e=>{
    if(!drag||(!drag.active&&!drag.titleRange))return;
    if(e.key==='Escape'){finishDrag();e.preventDefault();e.stopPropagation()}
    else if(drag.active&&e.key==='Control'){drag.copy=e.ctrlKey;paintDrag(drag)}
    else if(drag.active&&e.key==='Shift'){drag.shift=e.shiftKey;paintDrag(drag)}
  },true);
}
