import {DesktopViewStateLike} from './contracts.js';
import {InsertionFocus} from './core-commands.js';
import {DraftField, atInsertion, insertions} from './core-history.js';
import {resetEnter} from './interaction-keyboard.js';
import {clearSelection, syncTagSelection, tagId, tagNodes} from './interaction-selection.js';
import {layoutPages, spread} from './render-zoom.js';
import {docView, el, interaction, isBrowseMode, sessionState} from './runtime.js';
import {panel} from './ui-dialogs.js';
import {rememberSelection} from './ui-formatting.js';
import {documentMode, extensionMode, updateTableDimensions} from './ui-status.js';

export let editorFocus:ReturnType<typeof EditorFocus.create>;
export let requestModeUpdate:typeof editorFocus.requestModeUpdate;
export function installEditorFocus(){
  editorFocus=EditorFocus.create(panel,interaction,(mode,nested)=>{
    const badge=nested?extensionMode:documentMode;
    documentMode.hidden=sessionState.currentState?.layout.activeView!=='document'||nested;
    extensionMode.hidden=!nested;
    updateTableDimensions();
    if(!badge.hidden&&badge.dataset.mode!==mode){
      badge.dataset.mode=mode;
      badge.textContent=mode;
    }
  });

  requestModeUpdate=editorFocus.requestModeUpdate;
}

export type EditorPoint=EditorFocus.Point;

export function tagPoint(state:DesktopViewStateLike,id:string):EditorPoint{
  const pane=el('pane-center');
  return {doc:state.activeDocumentId!,mode:'Selected',ids:[id],anchor:id,primary:id,
    top:pane.scrollTop,left:pane.scrollLeft};
}

export function editorPoint():EditorPoint|undefined{
  const doc=sessionState.currentState?.activeDocumentId;
  if(!doc||isBrowseMode()||sessionState.currentState?.layout.activeView!=='document')return;
  const pane=el('pane-center'),base={doc,top:pane.scrollTop,left:pane.scrollLeft};
  // Only draft fields have a restorable caret. Crop returns to its Tag.
  const target=interaction.target;
  if(target?.kind==='cell'&&!target.field){
    const cells=TableEditing.selection();
    if(cells)return {...base,mode:'Selected',ids:[],anchor:null,primary:cells.id,cells};
  }
  if(target?.kind==='draft'&&EditorFocus.textEditor(target.field)){
    const field=target.field;
    if(field.dataset.draftKey)return {...base,mode:'Editing',key:field.dataset.draftKey,untouched:atInsertion(field),
      start:field.selectionStart??0,end:field.selectionEnd??0,direction:field.selectionDirection??'none'};
  }
  if(interaction.ids.size)return {...base,mode:'Selected',...interaction.snapshot(),
    primary:interaction.block??interaction.section};
  return {...base,mode:'Idle'};
}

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
