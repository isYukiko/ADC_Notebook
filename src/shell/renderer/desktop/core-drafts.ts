import {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {refreshFormat} from './core-formats.js';
import {activeInsertion, editedCells, replayingText, rewindDraft, textRedos, updateRedo} from './core-history.js';
import {activeIdleTimers, api, pendingDraftFlushes, sessionState, win} from './runtime.js';
import {normalizeFieldValue} from './tags-equation.js';
import {tip} from './ui-dialogs.js';
import {findPanel, scan} from './ui-search.js';
import {errorBanner, paintSaveStatus, updateChromeFromState} from './ui-status.js';

async function flushAllPendingDrafts(): Promise<void> {
  if (pendingDraftFlushes.size === 0) {
    return;
  }
  const flushes = Array.from(pendingDraftFlushes.values());
  for (const fn of flushes) {
    await fn();
  }
}

export async function draftsReady(): Promise<boolean> {
  try {
    await flushAllPendingDrafts();
    if (pendingDraftFlushes.size === 0) return true;
  } catch {
    tip('Save failed. Your draft is still in the editor.');
    return false;
  }
  const key = pendingDraftFlushes.keys().next().value;
  const field = Array.from(document.querySelectorAll<HTMLElement>('[data-draft-key]'))
    .find(node => node.dataset.draftKey === key);
  field?.focus();
  tip('Check unsaved changes first.');
  return false;
}

export function bindCoreDrafts(){
  win.__adcnFlushDrafts = draftsReady;
}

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

  let pending=Promise.resolve();
  const flush = async (): Promise<void> => {
    pending=pending.catch(()=>{}).then(commit);
    return pending;
  };
  const commit = async (): Promise<void> => {
    clearIdleTimer();
    if(isComposing)return;
    if(el.matches('.adcn-title-input,.adcn-textarea,.table-header-input,.adcn-table-cell-input'))normalizeFieldValue(el);
    if (el.value !== lastCommitted) {
      const sent = el.value;
      const mark=activeInsertion(el);
      const prev=sessionState.currentState?.historyCursor?.undo;
      const rewound=mark?.atStart&&sent===mark.initial?await rewindDraft(mark):undefined;
      const res=rewound??await commitFn(sent);
      const tx=res.state.historyCursor?.undo;
      if(mark&&!rewound&&res.ok&&tx&&tx!==prev)mark.edits.push(tx);
      sessionState.currentState = res.state;
      if (res.ok) {
        el.removeAttribute('aria-invalid');
        lastCommitted = sent;
        if(el.value===sent)pendingDraftFlushes.delete(draftKey);
        onSilentCommit?.(res.state);
        if(!findPanel.hidden)scan(false);
      } else {
        el.setAttribute('aria-invalid','true');
        pendingDraftFlushes.set(draftKey, flush);
      }
      updateChromeFromState(res.state,res.ok?undefined:el);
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
      activeIdleTimers.delete(draftKey);
      if (isComposing) {
        return;
      }
      void (async () => {
        await flush();
        if(pendingDraftFlushes.size)return;
        const failed=await api.idleSave();
        if(failed&&failed.state.activeDocumentId===sessionState.currentState?.activeDocumentId){
          sessionState.currentState=failed.state;
          updateChromeFromState(failed.state);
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
    if (!isComposing) {
      void flush();
    }
  });
  el.addEventListener('blur', () => {
    if (!isComposing && pendingDraftFlushes.has(draftKey)) {
      void flush();
    }
  });
  // A grid patch is already committed. Keep native input and its dirty baseline together.
  return (value:string,newKey?:string)=>{
    if(newKey)el.dataset.draftKey=draftKey=newKey;
    el.value=initialValue=lastCommitted=previousText=value;
    editedCells.delete(el);
  };
}
