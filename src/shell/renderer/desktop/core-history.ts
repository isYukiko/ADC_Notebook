import {runAction, updateWorkspace} from './core-commands.js';
import {type TextRedo, editedCells, enqueueDocument, historyKey, textRedos, viewHistory} from './core-history-log.js';
import {type EditorPoint, atInsertion, editorPoint} from './interaction-point.js';
import {restorePoint} from './interaction-restore.js';
import {beginTableRefresh} from './render-layout.js';
import {cellHistory} from './render-reuse.js';
import {spread} from './render-zoom.js';
import {api, docView, el, isBrowseMode, pendingDraftFlushes, sessionState} from './runtime.js';
import {tip} from './ui-dialogs.js';
import {isDocumentField, redoButton, redoTarget, updateRedo} from './ui-history-controls.js';

export let replayingText=false;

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

function replayDocument(direction:EditorCommands.Direction){
  return enqueueDocument(()=>applyHistory(direction)).catch(()=>tip('Could not apply document history.'));
}

export async function applyHistory(direction:EditorCommands.Direction,expected?:{documentId:string;revision:number}){
  await runAction(async()=>{
    const point=editorPoint();
    const doc=sessionState.currentState?.activeDocumentId;
    const result=direction==='undo'?await api.undo(expected):await api.redo();
    const cursor=result.state.historyCursor;
    const tx=direction==='undo'?cursor?.redo:cursor?.undo;
    const matched=tx&&sessionState.currentState?.historyCursor?.[direction]===tx;
    const key=matched?historyKey(result.state,tx):undefined;
    const cellDelta=key?cellHistory.get(key):undefined;
    let previous:EditorPoint|undefined,resume:EditorPoint|undefined;
    let restoreText:TextRedo[]|undefined;
    let selection:ReturnType<typeof TableEditing.selection>;
    let finish:ReturnType<typeof beginTableRefresh>|undefined;
    let viewport:ReturnType<typeof ViewportController.capture>|undefined;
    const pane=el('pane-center');
    // Stale IPC replies must never consume native redo or change the return point.
    function prepare(){
      selection=TableEditing.selection();
      const grid=selection&&docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(selection.id)+'"] .adcn-table');
      if(grid)finish=beginTableRefresh(grid,selection?.anchor,selection);
      const entry=key&&viewHistory.get(key);
      if(!entry)return;
      previous=direction==='undo'?entry.after:entry.before;
      if(direction==='undo'){
        entry.after??=point;
        if(point?.mode==='Editing'&&point.untouched&&textRedos.at(-1)?.key===point.key)
          entry.textRedo=textRedos.slice();
        resume=entry.before;
      }else{
        resume=entry.after;
        restoreText=entry.textRedo;
        delete entry.textRedo;
      }
      if(resume&&!selection)viewport=ViewportController.capture(pane,spread);
    }
    function settle(){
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
    return {...result,cellDelta,prepare,settle};
  },undefined,false);
}

// Formatting changes marks in document history without changing textarea
// contents. New native typing takes priority until its draft has committed.
export function formatOwnsUndo(field:Element){
  const key=(field as HTMLElement).dataset.draftKey;
  const state=sessionState.currentState,tx=state?.historyCursor?.undo;
  if(!key||!state?.activeDocumentId||!tx||pendingDraftFlushes.has(key))return false;
  const entry=viewHistory.get(historyKey(state,tx));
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
