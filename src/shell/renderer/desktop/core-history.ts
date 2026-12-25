import {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {runAction, updateWorkspace} from './core-commands.js';
import {EditorPoint, editorPoint, restorePoint} from './interaction-focus.js';
import {beginTableRefresh} from './render-layout.js';
import {cellHistory} from './render-reuse.js';
import {spread} from './render-zoom.js';
import {api, docView, el, isBrowseMode, pendingDraftFlushes, sessionState} from './runtime.js';
import {tip} from './ui-dialogs.js';
import {ViewAnchor} from './ui-navigation.js';

export const redoButton=el('btn-redo') as HTMLButtonElement;

export const isTextField=()=>document.activeElement?.matches('textarea,input:not([type=checkbox]),[contenteditable]');

export const isDocumentField=()=>isTextField()&&!!document.activeElement?.closest('#doc-view');

// A text undo belongs to its editor even after focus leaves it. Save and
// layout changes can replace the DOM node, so retain the draft key and text.
export type DraftField=HTMLTextAreaElement|HTMLInputElement;

type TextRedo={key:string;before:string;after:string;caret:number};

export const textRedos:TextRedo[]=[];

// Chromium reports native undo availability across fields, including detached cells.
// The insertion boundary survives blur. Only commits from this exact draft may
// be rewound when Chromium returns the field to its original content.
type InsertBoundary={doc:string;tx:string;initial:string;atStart:boolean;edits:string[]};

export const insertions=new WeakMap<Element,InsertBoundary>();

export function activeInsertion(field:Element){
  const mark=insertions.get(field);
  if(mark&&mark.doc===sessionState.currentState?.activeDocumentId&&
      (mark.edits.at(-1)??mark.tx)===sessionState.currentState.historyCursor?.undo)return mark;
}

export const atInsertion=(field:Element)=>!!activeInsertion(field)?.atStart;

export async function rewindDraft(mark:InsertBoundary){
  let result:DesktopCommandResultLike|undefined;
  let state=sessionState.currentState!;
  while(mark.edits.length&&state.activeDocumentId===mark.doc&&state.historyCursor?.undo===mark.edits.at(-1)){
    const doc=state.documents.find(d=>d.id===mark.doc);
    if(!doc)break;
    result=await api.undo({documentId:mark.doc,revision:doc.revision});
    if(!result.ok)return result;
    mark.edits.pop();
    state=result.state;
  }
  return result;
}

export const editedCells=new WeakSet<Element>();

export let replayingText=false;

function redoTarget(step:TextRedo){
  const field=document.querySelector<DraftField>('#doc-view [data-draft-key="'+CSS.escape(step.key)+'"]');
  return field&&!field.readOnly&&field.value===step.before?field:null;
}

export function updateRedo(){
  if(isBrowseMode()){redoButton.disabled=true;return}
  const step=textRedos.at(-1);
  redoButton.disabled=!(step&&redoTarget(step))&&(!sessionState.currentState?.canRedo||pendingDraftFlushes.size>0);
}

export function redo(){
  if(isBrowseMode())return;
  const step=textRedos.at(-1);
  if(step){
    const field=redoTarget(step);
    if(!field){textRedos.length=0;updateRedo();return}
    field.focus({preventScroll:true});
    replayingText=true;
    try{
      // Replace only the changed span. The browser records a normal edit,
      // so Ctrl+Z still works after a redraw or a focus change.
      let start=0,end=0;
      const size=Math.min(step.before.length,step.after.length);
      while(start<size&&step.before[start]===step.after[start])start++;
      while(end<size-start&&step.before.at(-1-end)===step.after.at(-1-end))end++;
      field.setSelectionRange(start,step.before.length-end);
      const added=step.after.slice(start,step.after.length-end);
      document.execCommand(added?'insertText':'delete',false,added);
      if(field.value===step.after){
        textRedos.pop();
        field.setSelectionRange(step.caret,step.caret);
      }else tip('Could not redo this text edit.');
    }finally{replayingText=false;updateRedo()}
    return;
  }
  if(sessionState.currentState?.canRedo&&!pendingDraftFlushes.size)void replayDocument('redo');
}

export function bindCoreHistory(){
  // Keep the active text field's native edit history available to the toolbar.
  redoButton.onmousedown=e=>e.preventDefault();
  redoButton.onclick=redo;
  for(const event of ['input','focusin','focusout'])
    document.addEventListener(event,()=>queueMicrotask(updateRedo));
}

// Only UI metadata is cached. The transaction stack owns the document itself.
const viewHistory=new Map<string,{format?:boolean;before:EditorPoint;after?:EditorPoint;textRedo?:TextRedo[]}>();

export function historyKey(doc:string,tx:string){return doc+'|'+tx}

export function rememberBefore(point:EditorPoint|undefined,state:DesktopViewStateLike,format=false){
  const id=state.historyCursor?.undo;
  if(!point||!id||id===sessionState.currentState?.historyCursor?.undo||point.doc!==state.activeDocumentId)return;
  viewHistory.set(historyKey(point.doc,id),{before:point,format});
  if(viewHistory.size>128)viewHistory.delete(viewHistory.keys().next().value!);
  return true;
}

export function rememberAfter(state:DesktopViewStateLike,point?:EditorPoint){
  const id=state.historyCursor?.undo,doc=state.activeDocumentId;
  const entry=id&&doc?viewHistory.get(historyKey(doc,id)):undefined;
  if(entry&&sessionState.currentState?.activeDocumentId===doc)entry.after=point??editorPoint();
}

export const enqueueDocument=EditorCommands.documentQueue(()=>sessionState.currentState?.activeDocumentId);

function replayDocument(direction:EditorCommands.Direction){
  return enqueueDocument(()=>applyHistory(direction)).catch(()=>tip('Could not apply document history.'));
}

export async function applyHistory(direction:EditorCommands.Direction,expected?:{documentId:string;revision:number}){
  const selection=TableEditing.selection();
  const doc=sessionState.currentState?.activeDocumentId;
  const grid=selection&&docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(selection.id)+'"] .adcn-table');
  const finish=grid?beginTableRefresh(grid,selection?.anchor,selection):undefined;
  let previous:EditorPoint|undefined;
  let resume:EditorPoint|undefined;
  let restoreText:TextRedo[]|undefined;
  const pane=el('pane-center');
  let viewport:{anchor?:ViewAnchor;top:number;left:number}|undefined;
  await runAction(async()=>{
    const point=editorPoint();
    const result=direction==='undo'?await api.undo(expected):await api.redo();
    const cursor=result.state.historyCursor;
    const tx=direction==='undo'?cursor?.redo:cursor?.undo;
    if(result.ok&&tx&&doc&&doc===result.state.activeDocumentId){
      const entry=viewHistory.get(historyKey(doc,tx));
      if(entry){
        previous=direction==='undo'?entry.after:entry.before;
        if(direction==='undo'){
          entry.after??=point;
          if(point?.mode==='Editing'&&point.untouched&&textRedos.at(-1)?.key===point.key)
            entry.textRedo=textRedos.slice();
          resume=entry.before;
        }else {
          resume=entry.after;
          restoreText=entry.textRedo;
          delete entry.textRedo;
        }
      }
    }
    // Capture immediately before render. Rows added above the viewport
    // can move the visible content even when scrollTop is unchanged.
    if(resume&&!selection&&doc===sessionState.currentState?.activeDocumentId)
      viewport=ViewportController.capture(pane,spread);
    const cellDelta=result.ok&&tx&&doc&&doc===result.state.activeDocumentId&&
      sessionState.currentState?.historyCursor?.[direction]===tx?cellHistory.get(historyKey(doc,tx)):undefined;
    return cellDelta?{...result,cellDelta}:result;
  },undefined,false);
  if(resume&&!selection){
    // History owns the selection and caret, never a later user scroll.
    restorePoint(resume,false);
    if(viewport&&doc===sessionState.currentState?.activeDocumentId){
      ViewportController.preserve(pane,ViewportController.historyView(viewport,previous,resume));
    }
    if(restoreText?.length&&redoTarget(restoreText.at(-1)!)){
      textRedos.push(...restoreText);updateRedo();
    }
    return;
  }
  if(!selection||doc!==sessionState.currentState?.activeDocumentId||isBrowseMode())return;
  const table=docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(selection.id)+'"] .adcn-table');
  if(!table||table.closest('[hidden]'))return;
  // Re-selecting the same content after inserting above changes its row
  // address. Replay the transaction's selection, not the shifted live keys.
  const from=previous?.mode==='Selected'?previous.cells:undefined;
  const to=resume?.mode==='Selected'?resume.cells:undefined;
  if(!finish)return;
  if(from?.id===selection.id&&to?.id===selection.id&&previous&&resume){
    const last=table.rows.length-2;
    finish(table,{keys:to.keys,point:to,history:{from:previous.top,to:resume.top},
      remap:key=>{
        const [row,col]=key.split(':');
        return Math.min(Number(row),last)+':'+col;
      }
    });
  }else finish(table,{keys:selection.keys,point:selection,keepSelection:!!TableEditing.selection()});
}

// Formatting changes marks in document history without changing textarea
// contents. New native typing takes priority until its draft has committed.
export function formatOwnsUndo(field:Element){
  const key=(field as HTMLElement).dataset.draftKey;
  const doc=sessionState.currentState?.activeDocumentId,tx=sessionState.currentState?.historyCursor?.undo;
  if(!key||!doc||!tx||pendingDraftFlushes.has(key))return false;
  const entry=viewHistory.get(historyKey(doc,tx));
  return entry?.format&&entry.before.mode==='Editing'&&entry.before.key===key;
}

export function undoDocument(){
  if(isBrowseMode())return;
  const field=document.activeElement;
  const native=!field?.matches('.table-header-input,.adcn-table-cell-input')||editedCells.has(field);
  if(native&&!(field&&(atInsertion(field)||formatOwnsUndo(field)))&&isDocumentField()&&document.queryCommandEnabled('undo')&&document.execCommand('undo'))return;
  void replayDocument('undo');
}

// Browse Mode locks editing, not manual commits of existing drafts.
export function canSaveDocument(){
  return !!sessionState.currentState?.activeDocumentId&&!sessionState.currentState.readOnly;
}

export function saveDocument(){
  if(canSaveDocument())void enqueueDocument(()=>updateWorkspace(()=>api.saveNow()))
    .catch(()=>tip('Could not save the document. Please try again.'));
}

const undoDocumentButton=el('btn-undo');

const saveButton=el('btn-save');

export function bindHistoryButtons(){
  undoDocumentButton.onmousedown=e=>e.preventDefault();
  undoDocumentButton.onclick=undoDocument;
  saveButton.onmousedown=e=>{if(e.button===0)e.preventDefault()};
  saveButton.onclick=()=>{saveButton.blur();saveDocument()};
}
