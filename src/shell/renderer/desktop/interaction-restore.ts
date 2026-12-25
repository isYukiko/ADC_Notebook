import type {InsertionFocus} from './editor-store.js';
import type {DraftField} from './core-history-log.js';
import {editorFocus, resetEnter} from './interaction-focus.js';
import {type EditorPoint, insertions} from './interaction-point.js';
import {clearSelection, syncTagSelection, tagId, tagNodes} from './interaction-selection.js';
import {layoutPages, spread} from './render-zoom.js';
import {docView, el, interaction, isBrowseMode, sessionState} from './runtime.js';
import {panel, panelState} from './ui-dialogs.js';
import {rememberSelection} from './ui-format-selection.js';

export function restorePoint(point?:EditorPoint,scroll=true){
  if(!point||isBrowseMode()||point.doc!==sessionState.currentState?.activeDocumentId||
    sessionState.currentState.layout.activeView!=='document'||document.querySelector('dialog[open]'))return;
  resetEnter();
  const pane=el('pane-center');
  const target=point.mode==='Editing'?docView?.querySelector<HTMLInputElement|HTMLTextAreaElement>(
    '[data-draft-key="'+CSS.escape(point.key)+'"]'):null;
  const active=document.activeElement;
  if(active!==target&&active instanceof HTMLElement)active.blur();
  if(TableEditing.selection())TableEditing.clear();
  clearSelection();interaction.host=null;interaction.block=null;
  window.getSelection()?.removeAllRanges();
  if(target&&point.mode==='Editing'&&!target.closest('[hidden]')&&!target.readOnly){
    target.focus({preventScroll:true});
    if(active===target)editorFocus.focusIn(target);
    target.setSelectionRange(point.start,point.end,point.direction);
    if(point.untouched)trackInsertion(target);
    if(point.start!==point.end)rememberSelection();
  }else if(point.mode==='Selected'&&point.cells){
    const {id,keys}=point.cells;
    const table=docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(id)+'"] .adcn-table');
    if(table&&!table.closest('[hidden]'))TableEditing.restore(table,keys,point.cells);
  }else if(point.mode==='Selected'){
    const wanted=new Set(point.ids);
    const nodes=tagNodes().filter(n=>wanted.has(tagId(n))&&!n.closest('[hidden]'));
    const primary=nodes.find(n=>tagId(n)===point.primary)??nodes.at(-1);
    const section=primary?.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(primary&&section){
      interaction.restore(point,new Set(nodes.map(tagId)));
      syncTagSelection(section,primary.dataset.block);
    }
  }
  if(scroll){pane.scrollLeft=point.left;pane.scrollTop=point.top}
}

function trackInsertion(field:DraftField){
  const doc=sessionState.currentState?.activeDocumentId,tx=sessionState.currentState?.historyCursor?.undo;
  if(doc&&tx)insertions.set(field,{doc,tx,initial:field.value,atStart:true,edits:[]});
}

export function focusInsertion({draftKey,caret}:InsertionFocus){
  const field=docView?.querySelector<HTMLInputElement|HTMLTextAreaElement>(
    '[data-draft-key="'+CSS.escape(draftKey)+'"]');
  if(!field||field.closest('[hidden]'))return;
  field.focus({preventScroll:true});
  if(document.activeElement!==field)return;
  if(caret==='select')field.select();
  else field.setSelectionRange(caret,caret);
  trackInsertion(field);
  if(spread)layoutPages();
  ViewportController.reveal(field);
}

export function resumePanel(point=panelState.panelReturn,scroll=true){
  const origin=panelState.panelReturn;
  const resume=()=>{if(!panel.open&&panelState.panelReturn===origin)restorePoint(point,scroll)};
  if(panel.open)panel.addEventListener('close',resume,{once:true});
  else resume();
}
