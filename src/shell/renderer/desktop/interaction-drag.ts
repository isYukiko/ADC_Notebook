import {revealTransfer, runAction} from './core-commands.js';
import {folded} from './core-view-state.js';
import {dropBlocks} from './interaction-block-actions.js';
import {bindDragPreview, drag, finishDrag, insertingHeading, paintDrag} from './interaction-drag-source.js';
import {addTag, insertHeading, insertionPoint} from './interaction-insert.js';
import {api, el, isBrowseMode} from './runtime.js';
import {sourceOffset} from './tags-caret.js';
import {rememberSelection} from './ui-format-selection.js';
import {headingLevel} from './ui-tool-schema.js';

function moveHeading(source:string,before:string|null,copy:boolean,unfold?:string){
  if(isBrowseMode())return;
  return runAction(async()=>{
    const result=await api.ic({action:'dragHeading',source,before,copy,folded:folded.has(source),
      foldedIds:copy&&folded.has(source)?[...folded]:undefined});
    const id=result.insertedTags?.[0];
    if(!result.ok||!id)return result;
    return {...result,selectInserted:id,
      prepare:()=>revealTransfer(result,unfold),
      settle:()=>el('outline-list').querySelector('[data-section="'+CSS.escape(id)+'"]')?.scrollIntoView({block:'nearest'})
    };
  });
}

export function bindInteractionDrag(){
  bindDragPreview();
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
        const point=drop.previous&&folded.has(drop.previous)?insertionPoint(drop.previous):undefined;
        const before=point?point.before:drop.before;
        if(insertingHeading(d))insertHeading(headingLevel(d.value)!,before,point?.unfold);
        else void moveHeading(d.value,before,e.ctrlKey,point?.unfold);
      }
      return;
    }
    const slot=d.active?d.slot:undefined;
    finishDrag();
    if(!slot?.target.isConnected||!slot.mark.isConnected)return;
    const {target,gap,before}=slot;
    if(target.classList.contains('empty-sheet')){addTag(d.value,null,null,0);return}
    if(gap){
      if(d.kind==='block')void dropBlocks(d.ids??[d.value],gap.section,null,e.ctrlKey);
      else addTag(d.value,gap.section,null,gap.index);
      return;
    }
    const dataTransfer=new DataTransfer();
    if(d.ids)dataTransfer.setData('application/x-adc-selection',JSON.stringify(d.ids));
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
