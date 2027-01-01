import {runAction, updateWorkspace} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {cellHistory, enqueueDocument, enqueueHomeSave, historyKey, navigationPending, viewHistory} from './core-history-log.js';
import {activeCellHistory, breakInput, draftReplay} from './core-input-history.js';
import {folded} from './core-view-state.js';
import {editorPoint} from './interaction-point.js';
import {prepareHistoryView} from './interaction-restore.js';
import {api, el, isBrowseMode, pendingDraftFlushes, pick, sessionState} from './runtime.js';
import {tip} from './ui-dialogs.js';
import {redoButton, undoButton, updateHistoryButtons} from './ui-history-controls.js';

function replay(direction:EditorCommands.Direction){
  if(navigationPending()||isBrowseMode())return;
  breakInput();
  if(activeCellHistory()?.replay(direction)){updateHistoryButtons();return}
  void replayDocument(direction);
}

export function redo(){replay('redo')}
export function undoDocument(){replay('undo')}

export function bindCoreHistory(){
  // OS Edit actions can produce beforeinput without a keyboard event.
  document.addEventListener('beforeinput',event=>{
    if(!event.cancelable||!(event.target instanceof HTMLElement)||!event.target.closest('#doc-view [data-draft-key]'))return;
    if(event.inputType!=='historyUndo'&&event.inputType!=='historyRedo')return;
    event.preventDefault();
    replay(event.inputType==='historyUndo'?'undo':'redo');
  },true);
  for(const event of ['input','focusin','focusout'])
    document.addEventListener(event,()=>queueMicrotask(updateHistoryButtons));
}

export function replayNativeDraft(key:string,direction:EditorCommands.Direction){
  if(navigationPending()||isBrowseMode())return;
  breakInput();
  void replayDocument(direction,key);
}

function replayDocument(direction:EditorCommands.Direction,nativeKey?:string){
  return enqueueDocument(async()=>{
    if(nativeKey){
      // Native history is field-local. Never consume an unrelated Tag's edit.
      const generation=sessionState.generation;
      if(!await draftsReady()||generation!==sessionState.generation||isBrowseMode())return;
      const state=sessionState.currentState;
      const id=state?.historyCursor?.[direction];
      const entry=state&&id?viewHistory.get(historyKey(state,id)):undefined;
      const point=direction==='undo'?entry?.after:entry?.before;
      if(point?.mode!=='Editing'||point.key!==nativeKey)return;
    }
    await applyHistory(direction,undefined,nativeKey);
  }).catch(()=>tip('Could not apply document history.'));
}

export async function applyHistory(direction:EditorCommands.Direction,expected?:{documentId:string;revision:number},nativeKey?:string){
  const scope=sessionState.currentState?.commandScope;
  if(!scope)return;
  const field=document.activeElement;
  const key=field instanceof HTMLElement?field.dataset.draftKey:undefined;
  if(!expected&&key&&(!nativeKey||key===nativeKey)){
    const flush=pendingDraftFlushes.get(key);
    if(flush&&direction==='undo'){
      const generation=sessionState.generation;
      await flush();
      if(generation!==sessionState.generation||isBrowseMode())return;
    }
    const local=draftReplay(direction);
    if(local&&document.activeElement===field){
      local();
      await pendingDraftFlushes.get(key)?.();
      updateHistoryButtons();
      return;
    }
  }
  await runAction(async()=>{
    const point=editorPoint();
    const result=direction==='undo'?await api.undo(expected,scope):await api.redo(scope);
    const cursor=result.state.historyCursor;
    const tx=direction==='undo'?cursor?.redo:cursor?.undo;
    const matched=tx&&sessionState.currentState?.historyCursor?.[direction]===tx;
    const key=matched?historyKey(result.state,tx):undefined;
    const cellDelta=key?cellHistory.get(key):undefined;
    let settle:ReturnType<typeof prepareHistoryView>;
    // Capture live geometry only after the reply has passed the ownership check.
    function prepare(){
      const live=document.activeElement;
      // A blur or click may have moved focus while the native edit was flushing.
      if(nativeKey&&(!(live instanceof HTMLElement)||live.dataset.draftKey!==nativeKey))return;
      if(live instanceof HTMLElement&&live.dataset.draftKey&&pendingDraftFlushes.has(live.dataset.draftKey))return;
      const entry=key?viewHistory.get(key):undefined;
      if(direction==='undo'){
        settle=prepareHistoryView(entry?.after,entry?.before);
        if(entry)entry.after??=point;
      }else{
        settle=prepareHistoryView(entry?.before,entry?.after);
        // The user may have folded the destination again since undo.
        entry?.expanded?.forEach(id=>folded.delete(id));
      }
      // A cut restores the original IDs on undo. A copy removes its new IDs.
      if(entry?.closed?.length){
        const live=new Set(result.state.sections.map(s=>s.id));
        for(const id of entry.closed)if(live.has(id))folded.add(id);else folded.delete(id);
      }
    }
    return {...result,cellDelta,prepare,settle:()=>settle?.()};
  },undefined,false);
}

// Browse Mode locks editing, not manual commits of existing drafts.
export function canSaveDocument(){
  return !!sessionState.currentState?.activeDocumentId&&!sessionState.currentState.readOnly;
}

export function saveDocument(){
  if(navigationPending())return;
  breakInput();
  const state=sessionState.currentState;
  if(!state)return;
  const scope=state.commandScope;
  if(state.extensionEditor){
    const save=el('extension-save') as HTMLButtonElement;
    if(save.disabled)return;
    save.disabled=true;
    void enqueueDocument(async()=>{
      if(!await draftsReady())return;
      const error=await api.finishExtension(true);
      if(error==='empty')tip(pick('Add at least one tag before saving.','保存前请至少添加一个标签。'));
      else if(error)tip(pick('Cannot save. Check the folder permissions and use only basic tags.',
        '无法保存。请检查目录权限，并仅使用基本标签。'));
    }).catch(()=>tip(pick('Unable to save the template.','模板保存失败。')))
      .finally(()=>{save.disabled=false});
    return;
  }
  if(state.layout.activeView==='home'){
    const project=state.activeProjectId;
    if(project&&!state.readOnly)void enqueueHomeSave(()=>updateWorkspace(()=>api.saveNow(project,scope)))
      .catch(()=>tip('Save failed. Press Ctrl+S to retry.'));
    return;
  }
  if(canSaveDocument())void enqueueDocument(()=>updateWorkspace(()=>api.saveNow(undefined,scope)))
    .catch(()=>tip('Could not save the document. Please try again.'));
}

const saveButton=el('btn-save');

export function bindHistoryButtons(){
  // Keep a live cell session focused while its local undo/redo runs.
  undoButton.onmousedown=redoButton.onmousedown=e=>e.preventDefault();
  undoButton.onclick=undoDocument;
  redoButton.onclick=redo;
  saveButton.onmousedown=e=>{if(e.button===0)e.preventDefault()};
  saveButton.onclick=()=>{saveButton.blur();saveDocument()};
}
