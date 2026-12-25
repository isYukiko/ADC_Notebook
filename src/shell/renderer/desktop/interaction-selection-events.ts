import {folded} from './core-view-state.js';
import {browseState} from './interaction-browse.js';
import {editorFocus, requestModeUpdate} from './interaction-focus.js';
import {clearSelection, tagId} from './interaction-selection.js';
import {el, interaction, isBrowseMode} from './runtime.js';
import {hideContextMenu} from './ui-context-menu.js';
import {menuState} from './ui-menus.js';
import {navigationState} from './ui-navigation.js';
import {openProperties, selectCard} from './ui-properties.js';
import {showRightTab} from './ui-tabs.js';

// Empty space between blocks belongs to the section container, not its heading.
// Require a click starting on the canvas so a drag out of a Tag keeps its selection.
const blankCanvas=(target:Element)=>target.matches('#pane-center,#doc-view,.adcn-section-card,.empty-sheet,.page-layer,.page-paper')||
  !!target.closest('#doc-view > .doc-heading');

let blankPress=false;

export function clearCanvasSelection(){
  if(isBrowseMode())browseState.browseReturn=undefined;
  clearSelection();
  interaction.block=null;
  interaction.host=null;
  showRightTab(true);
}

export const headingOnlyDelete=(row:{id:string})=>!folded.has(row.id);

export function bindCanvasSelection(){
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
    if(!input.closest('dialog,#properties')&&input.closest('input,textarea,select,[contenteditable]')){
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
