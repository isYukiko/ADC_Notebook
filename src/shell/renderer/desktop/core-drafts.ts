import {beginEdit} from './editor-commit.js';
import type {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {refreshFormat} from './core-formats.js';
import {replayingText} from './core-history.js';
import {editedCells, rewindDraft, textRedos} from './core-history-log.js';
import {activeInsertion} from './interaction-point.js';
import {activeIdleTimers, api, pendingDraftFlushes, sessionState} from './runtime.js';
import {normalizeFieldValue} from './tags-math-input.js';
import {updateRedo} from './ui-history-controls.js';
import {findPanel, scan} from './ui-search.js';
import {errorBanner, paintSaveStatus, updateChromeFromState} from './ui-status.js';

export async function commitDraft(documentId:string,section:string,id:string,field:'body'|'conclusion',value:string):Promise<DesktopCommandResultLike>{
  const base=sessionState.currentState;
  const revision=base?.documents.find(d=>d.id===documentId)?.revision??-1;
  const result=await api.commitDraft(documentId,revision,section,id,field,value);
  if('state' in result)return result;
  if(!base||base!==sessionState.currentState||base.activeDocumentId!==documentId)
    return {ok:true,state:await api.getState()};
  const sections=base.sections.map(s=>s.id===section?
    {...s,blocks:s.blocks.map(b=>b.id===id?result.block:b)}:s);
  const documents=base.documents.map(doc=>doc.id===documentId?
    {...doc,revision:result.revision,updatedAt:result.updatedAt}:doc);
  const projects=base.projects.map(p=>p.id===base.activeProjectId?
    {...p,revision:result.projectRevision,updatedAt:result.projectUpdatedAt}:p);
  const dirty=new Set(base.dirtyDocuments);
  if(result.statusBar.saveStatus==='saved')dirty.delete(documentId);
  else dirty.add(documentId);
  // A partial draft response does not carry a fresh projection token.
  return {ok:true,state:{...base,renderTokens:undefined,sections,documents,projects,historyCursor:result.historyCursor,dirtyDocuments:[...dirty],statusBar:result.statusBar,lastError:null,canRedo:false}};
}

export function wireImeDraftInput(
  el: HTMLInputElement | HTMLTextAreaElement,
  draftKey: string,
  initialValue: string,
  commitFn: (val: string) => Promise<DesktopCommandResultLike>,
  onSilentCommit?: (state: DesktopViewStateLike) => void,
){
  el.dataset.draftKey = draftKey;
  if(onSilentCommit&&el.matches('.adcn-textarea,.adcn-title-input'))refreshFormat.set(el,onSilentCommit);
  let previousText=initialValue,previousCaret=initialValue.length;
  el.addEventListener('beforeinput',()=>{
    previousText=el.value;
    previousCaret=el.selectionEnd??el.value.length;
  });
  el.addEventListener('input',event=>{
    if(draftKey.startsWith('cell:')){
      if(el.value===initialValue)editedCells.delete(el);else editedCells.add(el);
    }
    if(!replayingText){
      const type=(event as InputEvent).inputType;
      if(type==='historyUndo'&&previousText!==el.value){
        textRedos.push({key:draftKey,before:el.value,after:previousText,caret:previousCaret});
      }else if(type==='historyRedo'&&textRedos.at(-1)?.key===draftKey)textRedos.pop();
      else textRedos.length=0;
    }
    const mark=activeInsertion(el);
    if(mark)mark.atStart=(event as InputEvent).inputType==='historyUndo'&&el.value===mark.initial;
    previousText=el.value;
  });
  let isComposing = false;
  let lastCommitted = initialValue;

  const clearIdleTimer = (): void => {
    const t = activeIdleTimers.get(draftKey);
    if (t) {
      clearTimeout(t);
      activeIdleTimers.delete(draftKey);
    }
  };

  let binding=0;
  let pending=Promise.resolve();
  const flush = async (): Promise<void> => {
    const bound=binding;
    pending=pending.catch(()=>{}).then(()=>commit(bound));
    return pending;
  };
  const commit = async (bound:number): Promise<void> => {
    const owns=()=>bound===binding&&pendingDraftFlushes.get(draftKey)===flush;
    if(!owns())return;
    clearIdleTimer();
    if(isComposing)return;
    if(el.matches('.adcn-title-input,.adcn-textarea,.table-header-input,.adcn-table-cell-input'))normalizeFieldValue(el);
    if (el.value !== lastCommitted) {
      const sent = el.value;
      const mark=activeInsertion(el);
      const prev=sessionState.currentState?.historyCursor?.undo;
      const apply=beginEdit();
      const rewound=mark?.atStart&&sent===mark.initial?await rewindDraft(mark,owns):undefined;
      if(!owns())return;
      const res=rewound?.result??await commitFn(sent);
      // A structural table patch can rebind the same input to a different cell.
      if(!owns())return;
      const acknowledge=()=>{
        lastCommitted=sent;
        if(isComposing||el.value!==sent)return false;
        pendingDraftFlushes.delete(draftKey);
        return true;
      };
      apply(res,{
        prepare:()=>{
          if(!mark)return;
          const tx=res.state.historyCursor?.undo;
          if(rewound)mark.edits.length=rewound.remaining;
          else if(tx&&tx!==prev)mark.edits.push(tx);
        },
        patch:()=>{
          if(acknowledge()){
            el.removeAttribute('aria-invalid');
            onSilentCommit?.(res.state);
            if(!findPanel.hidden)scan(false);
          }
          updateChromeFromState(res.state);
        }
      },{
        stale:()=>{if(res.ok)acknowledge()},
        error:()=>{
          if(isComposing||el.value!==sent)return;
          if(mark&&rewound)mark.edits.length=rewound.remaining;
          el.setAttribute('aria-invalid','true');
          return {refresh:'patch',settle:()=>updateChromeFromState(res.state,el)};
        }
      });
    } else {
      pendingDraftFlushes.delete(draftKey);
      updateRedo();
      if(sessionState.currentState)paintSaveStatus(sessionState.currentState);
      el.removeAttribute('aria-invalid');
      if(!pendingDraftFlushes.size && errorBanner&&!sessionState.currentState?.projects.some(p=>p.missing))errorBanner.hidden=true;
    }
  };

  let firstInput=0;
  const scheduleIdleSave = (): void => {
    if(!activeIdleTimers.has(draftKey))firstInput=performance.now();
    clearIdleTimer();
    const timer = setTimeout(() => {
      if(activeIdleTimers.get(draftKey)!==timer||pendingDraftFlushes.get(draftKey)!==flush)return;
      activeIdleTimers.delete(draftKey);
      if (isComposing) {
        return;
      }
      void (async () => {
        await flush();
        if(pendingDraftFlushes.size)return;
        const apply=beginEdit();
        const failed=await api.idleSave();
        if(failed){
          const paint=()=>updateChromeFromState(failed.state);
          apply(failed,{patch:paint},{error:()=>({refresh:'patch',settle:paint})});
        }else if(sessionState.currentState)paintSaveStatus(sessionState.currentState);
      })();
    }, Math.min(650,Math.max(0,2500-(performance.now()-firstInput))));
    activeIdleTimers.set(draftKey, timer);
  };

  el.addEventListener('compositionstart', () => {
    isComposing = true;
    pendingDraftFlushes.set(draftKey,flush);
    if(sessionState.currentState)updateChromeFromState(sessionState.currentState);
    clearIdleTimer();
  });
  el.addEventListener('compositionend', () => {
    isComposing = false;
    pendingDraftFlushes.set(draftKey, flush);
    scheduleIdleSave();
  });
  el.addEventListener('input', event => {
    if (!isComposing) {
      const clean=!pendingDraftFlushes.size;
      pendingDraftFlushes.set(draftKey, flush);
      if(clean&&sessionState.currentState)updateChromeFromState(sessionState.currentState);
      const type=(event as InputEvent).inputType;
      if(type==='historyUndo'||type==='historyRedo'||replayingText)void flush();
      else scheduleIdleSave();
    }
  });
  el.addEventListener('change', () => {
    if (!isComposing && el.value!==lastCommitted && !pendingDraftFlushes.has(draftKey))pendingDraftFlushes.set(draftKey,flush);
    if (!isComposing && pendingDraftFlushes.get(draftKey)===flush) {
      void flush();
    }
  });
  el.addEventListener('blur', () => {
    if (!isComposing && pendingDraftFlushes.get(draftKey)===flush) {
      void flush();
    }
  });
  // A grid patch is already committed. Keep native input and its dirty baseline together.
  return (value:string,newKey?:string)=>{
    binding++;
    if(pendingDraftFlushes.get(draftKey)===flush){
      clearIdleTimer();
      pendingDraftFlushes.delete(draftKey);
    }
    if(newKey)el.dataset.draftKey=draftKey=newKey;
    el.value=initialValue=lastCommitted=previousText=value;
    editedCells.delete(el);
  };
}
