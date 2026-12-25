import {runAction} from './core-commands.js';
import {folded} from './core-view-state.js';
import {dropBlocks} from './interaction-block-actions.js';
import {type HeadingDrop, bindDragPreview, drag, finishDrag, insertingHeading, paintDrag} from './interaction-drag-source.js';
import {addTag, insertHeading} from './interaction-insert.js';
import {api, docView, el, interaction, isBrowseMode, sessionState} from './runtime.js';
import {sourceOffset} from './tags-caret.js';
import {applyFold} from './ui-folding.js';
import {rememberSelection} from './ui-format-selection.js';
import {headingLevel} from './ui-tool-schema.js';

async function moveHeading(source:string,{before}:HeadingDrop,copy=false){
  if(isBrowseMode())return;
  const doc=sessionState.currentState?.activeDocumentId;
  const applied=await runAction(async()=>{
    const result=await api.ic({action:'dragHeading',source,before,copy,folded:folded.has(source)});
    return {...result,prepare:()=>{
      source=result.insertedTags?.[0]??source;
      interaction.section=source;interaction.block=null;
    }};
  });
  if(!applied||doc!==sessionState.currentState?.activeDocumentId||interaction.section!==source)return;
  const card=docView?.querySelector<HTMLElement>('[data-section="'+CSS.escape(source)+'"]');
  ViewportController.reveal(card?.querySelector('.adcn-title-preview'));
  el('outline-list').querySelector('[data-section="'+CSS.escape(source)+'"]')?.scrollIntoView({block:'nearest'});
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
