import type {InsertionFocus} from './editor-store.js';
import {editorFocus, resetEnter} from './interaction-focus.js';
import type {EditorPoint} from './interaction-point.js';
import {clearSelection, syncTagSelection, tagId, tagNodes} from './interaction-selection.js';
import {beginTableRefresh} from './render-layout.js';
import {layoutPages, spread} from './render-zoom.js';
import {docView, interaction, isBrowseMode, pagePane, sessionState} from './runtime.js';
import {panel, panelState} from './ui-dialogs.js';
import {rememberSelection} from './ui-format-selection.js';

function canRestore(doc:string){
  return !isBrowseMode()&&doc===sessionState.currentState?.activeDocumentId&&
    sessionState.currentState.layout.activeView==='document'&&!document.querySelector('dialog[open]');
}

function grid(id:string){
  return docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(id)+'"] .adcn-table');
}

export function restorePoint(point?:EditorPoint,scroll=true){
  if(!point||!canRestore(point.doc))return;
  resetEnter();
  const target=point.mode==='Editing'?docView?.querySelector<HTMLInputElement|HTMLTextAreaElement>(
    '[data-draft-key="'+CSS.escape(point.key)+'"]'):null;
  const active=document.activeElement;
  // Reused draft nodes do not fire focus again. Keep their insertion host.
  if(active!==target||!target){
    if(active instanceof HTMLElement)active.blur();
    if(TableEditing.selection())TableEditing.clear();
    clearSelection();interaction.host=null;interaction.block=null;
  }
  window.getSelection()?.removeAllRanges();
  if(target&&point.mode==='Editing')target.removeAttribute('data-cell-ready');
  if(target&&point.mode==='Editing'&&!target.closest('[hidden]')&&EditorFocus.textEditor(target)){
    target.focus({preventScroll:true});
    if(active===target)editorFocus.focusIn(target);
    target.setSelectionRange(point.start,point.end,point.direction);
    rememberSelection();
  }else if(point.mode==='Selected'&&point.cells){
    const {id,keys}=point.cells;
    const table=grid(id);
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
  if(scroll){pagePane.scrollLeft=point.left;pagePane.scrollTop=point.top}
}

// Capture reading position immediately before rendering. The transaction supplies
// the selection, even if focus has since moved to a different field or grid.
export function prepareHistoryView(previous?:EditorPoint,resume?:EditorPoint){
  const doc=sessionState.currentState?.activeDocumentId;
  if(!doc||!canRestore(doc)||resume&&resume.doc!==doc)return;
  const selection=TableEditing.selection();
  if(!resume&&!selection)return;
  const live=ViewportController.capture(pagePane,spread);
  const view=resume?ViewportController.historyView(live,previous,resume):live;
  const cells=resume?.mode==='Selected'?resume.cells:undefined;
  const target=resume?cells:selection;
  // If the reader scrolled past the grid, pin the visible document row instead.
  if(selection&&target?.id===selection.id&&
      (view!==live||!live.anchor||live.anchor.block===selection.id)){
    const table=grid(selection.id);
    if(table){
      const finish=beginTableRefresh(table,selection.anchor,selection);
      return ()=>{
        if(!canRestore(doc))return;
        const next=grid(target.id);
        if(!next||next.closest('[hidden]'))return;
        const last=next.rows.length-2;
        finish(next,{keys:target.keys,point:target,keepSelection:!resume&&!!TableEditing.selection(),
          history:view===live?undefined:view,
          remap:key=>{
            const [row,col]=key.split(':');
            return Math.min(Number(row),last)+':'+col;
          }
        });
      };
    }
  }
  return ()=>{
    if(!canRestore(doc))return;
    restorePoint(resume,false);
    ViewportController.preserve(pagePane,view);
  };
}

export function focusInsertion({draftKey,caret}:InsertionFocus){
  const field=docView?.querySelector<HTMLInputElement|HTMLTextAreaElement>(
    '[data-draft-key="'+CSS.escape(draftKey)+'"]');
  if(!field||field.closest('[hidden]'))return;
  field.focus({preventScroll:true});
  if(document.activeElement!==field)return;
  if(caret==='select')field.select();
  else field.setSelectionRange(caret,caret);
  if(spread)layoutPages();
  ViewportController.reveal(field,pagePane);
}

export function resumePanel(point=panelState.panelReturn,scroll=true){
  const origin=panelState.panelReturn;
  const resume=()=>{if(!panel.open&&panelState.panelReturn===origin)restorePoint(point,scroll)};
  if(panel.open)panel.addEventListener('close',resume,{once:true});
  else resume();
}
