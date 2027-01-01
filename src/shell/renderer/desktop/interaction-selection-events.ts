import {beginSheetDrag, drag, finishDrag} from './interaction-drag-source.js';
import {editorFocus, requestModeUpdate} from './interaction-focus.js';
import {clearCanvasSelection, clearSelection, selectCard, tagId} from './interaction-selection.js';
import {pinTable, tableSpace, trimTableSpace} from './render-layout.js';
import {el, interaction, isBrowseMode, isDocReadOnly, pagePane, sheet} from './runtime.js';
import {hideContextMenu, menuState} from './ui-dialogs.js';
import {clearFormat} from './ui-format-selection.js';
import {navigationState} from './ui-project-list.js';
import {openProperties} from './ui-properties.js';

// Empty space between blocks belongs to the section container, not its heading.
// Require a click starting on the canvas so a drag out of a Tag keeps its selection.
const blankCanvas=(target:Element)=>target.matches('#pane-center,#doc-view,.adcn-section-card,.empty-sheet,.page-layer,.page-paper')||
  !!target.closest('#doc-view > .doc-heading');

let blankPress=false;

export function bindCanvasSelection(){
  // Window deactivation emits focusout but Chromium retains the active
  // textarea. Release it too, or reactivation silently resumes the draft.
  window.addEventListener('blur',()=>{
    const field=document.activeElement;
    if(document.hasFocus()||!EditorFocus.textEditor(field)||
       !field.matches('#doc-view .paragraph textarea.adcn-textarea'))return;
    EditorFocus.leaveField(field);
    hideContextMenu();
    clearFormat();
    clearCanvasSelection();
  });
  el('pane-center').addEventListener('click',event=>{
    if(!blankPress||event.button!==0||!blankCanvas(event.target as Element)||!window.getSelection()?.isCollapsed)return;
    clearCanvasSelection();
  });
  document.addEventListener('click', () => hideContextMenu());
  document.addEventListener('pointerdown',event=>{
    const target=event.target as Element;
    navigationState.tabOrigin=undefined;
    blankPress=event.button===0&&blankCanvas(target);
    // The editor loses focus between pointerdown and the tag's click.
    const active=document.activeElement;
    interaction.pressed=null;
    if(event.button===0&&active?.matches('textarea.adcn-textarea,.adcn-title-input')){
      const from=active.closest<HTMLElement>('.adcn-block-item,.adcn-section-card:not(.preamble)');
      if(from&&(event.shiftKey||event.ctrlKey&&from.matches('.paragraph')&&target.closest('.adcn-block-item.paragraph')))
        interaction.pressed=tagId(from);
    }
    if(!target.closest('#adcn-context-menu')&&!menuState.menuOwner?.contains(target))hideContextMenu();
    if(target.closest('#pane-center')&&!target.closest('.adcn-section-card'))
      clearSelection();
  },true);
  document.addEventListener('adc-cell-selection',event=>{
    const table=event.target;
    if(!(table instanceof HTMLTableElement))return;
    const target=interaction.target;
    clearSelection();
    const sameTable=target?.kind==='cell'&&target.owner===table;
    interaction.cells(table,sameTable?target.field:undefined);
    // Dragging a range can change its dimensions without moving focus.
    requestModeUpdate();
    const block=table.closest<HTMLElement>('.adcn-block-item')?.dataset.block;
    const section=table.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(!block||!section)return;
    const reveal=(event as CustomEvent<boolean>).detail;
    // Keep cell selection exclusive. Only rebuild Properties when its owner changes.
    if(!sameTable||interaction.block!==block){
      interaction.host=null;
      interaction.block=block;
      selectCard(section,reveal);
    }else if(reveal&&(!el('properties-tab').classList.contains('sel')||el('pane-right').hidden)){
      openProperties();
    }
  });
  document.addEventListener('adc-cell-clear',event=>{
    interaction.releaseCells((event as CustomEvent<HTMLTableElement>).detail);
    requestModeUpdate();
  });
  document.addEventListener('focusin',event=>{
    const input=event.target;
    if(!(input instanceof HTMLElement))return;
    if(!input.hasAttribute('data-cell-ready')&&!input.closest('dialog,#properties')&&input.closest('input,textarea,select,[contenteditable]')){
      clearSelection();
      if(input.matches('.adcn-table-cell-input,.table-header-input,.code select')){
        const block=input.closest<HTMLElement>('.adcn-block-item')!;
        interaction.block=block.dataset.block!;interaction.host=null;
        selectCard(block.closest<HTMLElement>('.adcn-section-card')!.dataset.section!);
      }
    }
    editorFocus.focusIn(input);
  });
}

let pendingReflow:(()=>void)|undefined;

export function bindRenderLayout(){
  sheet.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag||interaction.mode!=='Selected'||isDocReadOnly()||isBrowseMode())return;
    const target=e.target as Element;
    const block=target.closest<HTMLElement>('.adcn-block-item:is(.paragraph,.conclusion,.math,.image,.code)');
    if(!block||!interaction.ids.has(tagId(block))||
       target.closest('button,a,input,select,.eq-ref,.tag-gutter,.size-handle,[contenteditable]'))return;
    // Native scrollbars belong to the formula/preview/code viewport.
    if(target instanceof HTMLElement&&target.matches('.equation-content,.katex-display,textarea,.size-viewport')&&
       (e.offsetX>=target.clientWidth||e.offsetY>=target.clientHeight))return;
    const gutter=block.querySelector<HTMLElement>(':scope > .tag-gutter');
    if(gutter)beginSheetDrag(e,gutter,'block',tagId(block),true);
  });
  sheet.addEventListener('mousedown',e=>{
    if(!drag?.fromContent||e.button!==0)return;
    if(e.detail>1){finishDrag();return}
    e.preventDefault();
  },true);
  sheet.addEventListener('dragstart',e=>{if(drag?.fromContent)e.preventDefault()});
  tableSpace.className='table-scroll-space';
  tableSpace.setAttribute('aria-hidden','true');
  pagePane.addEventListener('scroll',trimTableSpace,{passive:true});
  new ResizeObserver(trimTableSpace).observe(sheet);
  pagePane.addEventListener('beforeinput',event=>{
    pendingReflow=undefined;
    const field=event.target;
    if(!(field instanceof HTMLTextAreaElement)||event.isComposing)return;
    if(field.selectionStart===field.selectionEnd&&!/^(delete|history|insertFrom)/.test(event.inputType))return;
    const table=field.closest<HTMLTableElement>('.adcn-table');
    if(table)pendingReflow=pinTable(table,field.closest<HTMLElement>('[data-address]')?.dataset.address);
  });
  pagePane.addEventListener('input',()=>{
    const restore=pendingReflow;
    pendingReflow=undefined;
    restore?.();
  });
}
