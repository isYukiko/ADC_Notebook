import {rebaseDraft} from './draft-rebase.js';
import {beginEdit} from './editor-commit.js';
import type {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {refreshFormat} from './core-formats.js';
import {replayNativeDraft} from './core-history.js';
import {rememberAfter} from './core-history-log.js';
import {cellSession,InputGroups,invalidateDraft,leaveCell,rejectDraft,sample} from './core-input-history.js';
import {activeIdleTimers, api, pendingDraftFlushes, sessionState} from './runtime.js';
import {draftPoint} from './interaction-point.js';
import {normalizeFieldValue} from './tags-math-input.js';
import {updateHistoryButtons} from './ui-history-controls.js';
import {findPanel, scan} from './ui-search.js';
import {errorBanner, paintSaveStatus, updateChromeFromState} from './ui-status.js';

export async function commitDraft(documentId:string,section:string,id:string,field:'body'|'conclusion',value:string,group:string,projectId:string|null):Promise<DesktopCommandResultLike>{
  const base=sessionState.currentState;
  const revision=base?.documents.find(d=>d.id===documentId)?.revision??-1;
  const result=await api.commitDraft(documentId,revision,section,id,field,value,group,projectId);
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
  const renderTokens={...base.renderTokens};
  if(result.token===undefined)delete renderTokens[id];else renderTokens[id]=result.token;
  return {ok:true,state:{...base,renderTokens,sections,documents,projects,historyCursor:result.historyCursor,dirtyDocuments:[...dirty],statusBar:result.statusBar,lastError:null,canUndo:result.canUndo,canRedo:false}};
}

export function wireImeDraftInput(
  el: HTMLInputElement | HTMLTextAreaElement,
  draftKey: string,
  initialValue: string,
  commitFn: (val:string,group:string) => Promise<DesktopCommandResultLike>,
  onSilentCommit?: (state: DesktopViewStateLike) => void,
){
  el.dataset.draftKey = draftKey;
  if(onSilentCommit&&el.matches('.adcn-textarea,.adcn-title-input'))refreshFormat.set(el,onSilentCommit);
  const cell=draftKey.startsWith('cell:');
  let groups:InputGroups|undefined;
  type Sample=ReturnType<typeof sample>;
  type Chunk={value:string;group:string;before?:EditorFocus.Point;after?:EditorFocus.Point};
  let queue:Chunk[]|undefined;
  let previous:Sample|undefined,origin:EditorFocus.Point|undefined;
  let composing=false,pasting=false;
  let lastCommitted=initialValue;

  function point(s:Sample):EditorFocus.Point|undefined{
    if(!cell)return draftPoint(el,s);
    const doc=sessionState.currentState?.activeDocumentId;
    if(!doc)return;
    const pane=document.getElementById('pane-center')!;
    const base={doc,top:pane.scrollTop,left:pane.scrollLeft};
    const key=el.closest<HTMLElement>('[data-address]')?.dataset.address;
    const id=el.closest<HTMLElement>('[data-block]')?.dataset.block;
    if(id&&key)return {...base,mode:'Selected',ids:[],primary:id,anchor:null,
      cells:{id,keys:[key],anchor:key,focus:key}};
  }

  function capture(){
    previous=sample(el);
    origin=point(previous);
  }

  function record(type:string){
    invalidateDraft(el);
    const after=sample(el);
    const before=previous??{...after,value:queue?.at(-1)?.value??lastCommitted};
    if(before.value!==after.value){
      const burst=(groups??=new InputGroups()).next(type,before,after);
      const session=cell?cellSession(el,!!sessionState.currentState?.canUndo):undefined;
      if(session&&type!=='historyUndo'&&type!=='historyRedo')session.push(burst,before,after);
      const group=session?.id??burst;
      const steps=queue??=[];
      const last=steps.at(-1);
      const chunk={group,value:after.value,before:origin??point(before),after:point(after)};
      if(last?.group===group){
        chunk.before=last.before;
        steps[steps.length-1]=chunk;
      }else steps.push(chunk);
      // Bound unflushed snapshots during a sustained stream of distinct edits.
      if(steps.length>=16)queueMicrotask(()=>void flush());
    }
    previous=after;
    origin=undefined;
    const clean=!pendingDraftFlushes.size;
    pendingDraftFlushes.set(draftKey,flush);
    if(clean&&sessionState.currentState)updateChromeFromState(sessionState.currentState);
    scheduleIdleSave();
  }

  const clearIdleTimer=()=>{
    const timer=activeIdleTimers.get(draftKey);
    if(timer){clearTimeout(timer);activeIdleTimers.delete(draftKey)}
  };

  let binding=0;
  let pending=Promise.resolve();
  const flush=():Promise<void>=>{
    const bound=binding;
    pending=pending.catch(()=>{}).then(()=>commit(bound));
    return pending;
  };

  const commit=async(bound:number):Promise<void>=>{
    const owns=()=>bound===binding&&pendingDraftFlushes.get(draftKey)===flush;
    if(!owns()||composing)return;
    clearIdleTimer();
    if(el.matches('.adcn-title-input,.adcn-textarea,.table-header-input,.adcn-table-cell-input'))normalizeFieldValue(el);
    const steps=queue??=[];
    const last=steps.at(-1);
    if(last&&last.value!==el.value){
      last.value=el.value;
      last.after=point(sample(el));
    }else if(!last&&el.value!==lastCommitted){
      const now=point(sample(el));
      steps.push({group:crypto.randomUUID(),value:el.value,before:now,after:now});
    }
    while(steps.length&&owns()&&!composing){
      const step=steps[0]!;
      const sent=step.value;
      if(sent===lastCommitted){steps.shift();continue}
      const cursor=sessionState.currentState?.historyCursor?.undo;
      const apply=beginEdit();
      const res=await commitFn(sent,step.group);
      // A structural grid patch can rebind this input to another address.
      if(!owns())return;
      const acknowledge=()=>{
        lastCommitted=sent;
        if(steps[0]===step)steps.shift();
        if(composing||steps.length||el.value!==sent)return false;
        pendingDraftFlushes.delete(draftKey);
        return true;
      };
      const accepted=apply(res,{
        before:step.before,after:step.after,
        patch:()=>{
          if(cursor&&cursor===res.state.historyCursor?.undo&&step.after)rememberAfter(res.state,step.after);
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
          if(composing||el.value!==sent)return;
          if(step.before?.mode==='Editing'&&(res.code==='INVALID_TITLE_MATH'||res.code==='INVALID_INLINE_MATH')){
            const {start,end,direction}=step.before;
            rejectDraft(el,{value:lastCommitted,start,end,direction});
          }
          el.setAttribute('aria-invalid','true');
          return {refresh:'patch',settle:()=>updateChromeFromState(res.state,el)};
        }
      });
      if(!accepted){
        // An intermediate draft may be invalid while a later edit fixes it.
        if(!res.ok&&steps[0]===step&&steps.length>1){steps.shift();continue}
        return;
      }
    }
    if(owns()&&!composing&&el.value===lastCommitted){
      pendingDraftFlushes.delete(draftKey);
      updateHistoryButtons();
      if(sessionState.currentState)paintSaveStatus(sessionState.currentState);
      el.removeAttribute('aria-invalid');
      if(!pendingDraftFlushes.size&&errorBanner&&!sessionState.currentState?.projects.some(p=>p.missing))errorBanner.hidden=true;
    }
  };
  let firstInput=0;
  const scheduleIdleSave = (): void => {
    if(!activeIdleTimers.has(draftKey))firstInput=performance.now();
    clearIdleTimer();
    const timer = setTimeout(() => {
      if(activeIdleTimers.get(draftKey)!==timer||pendingDraftFlushes.get(draftKey)!==flush)return;
      activeIdleTimers.delete(draftKey);
      if (composing) {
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

  el.addEventListener('beforeinput',()=>{if(!composing)capture()});
  el.addEventListener('paste',()=>{
    pasting=true;
    queueMicrotask(()=>{pasting=false});
  },true);
  el.addEventListener('compositionstart',()=>{
    capture();
    composing=true;
    pendingDraftFlushes.set(draftKey,flush);
    if(sessionState.currentState)updateChromeFromState(sessionState.currentState);
    clearIdleTimer();
  });
  el.addEventListener('compositionend',()=>{
    composing=false;
    record('composition');
  });
  el.addEventListener('input',event=>{
    if(composing)return;
    const type=(event as InputEvent).inputType;
    // Chromium can apply native history without a cancelable beforeinput.
    // Keep the pending draft intact so undo doesn't become a second edit.
    if(!cell&&event.isTrusted&&(type==='historyUndo'||type==='historyRedo')){
      el.value=queue?.at(-1)?.value??lastCommitted;
      if(previous)el.setSelectionRange(previous.start,previous.end,previous.direction);
      replayNativeDraft(draftKey,type==='historyUndo'?'undo':'redo');
      return;
    }
    record(pasting?'insertFromPaste':type??'');
  });
  el.addEventListener('change',()=>{
    if(!composing&&el.value!==lastCommitted&&!pendingDraftFlushes.has(draftKey))record('change');
    if(!composing&&pendingDraftFlushes.get(draftKey)===flush)void flush();
  });
  el.addEventListener('blur',()=>{
    groups=undefined;
    if(!el.hasAttribute('aria-invalid'))invalidateDraft(el);
    if(cell)leaveCell(el);
    if(!composing&&pendingDraftFlushes.get(draftKey)===flush)void flush();
  });
  const reset=(value:string,newKey?:string,paint?:()=>void)=>{
    if(!cell&&pendingDraftFlushes.get(draftKey)===flush){
      // Never interrupt a live IME candidate. Rebase after its final input
      // has entered the queue, including when composition was cancelled.
      if(composing){
        el.addEventListener('compositionend',()=>reset(value,newKey,paint),{once:true});
        return;
      }
      if(value!==lastCommitted){
        const live=sample(el);
        const next=rebaseDraft(lastCommitted,value,queue??[],live);
        lastCommitted=value;
        el.value=next.value;
        el.setSelectionRange(next.start,next.end,live.direction);
        previous=sample(el);
      }
      paint?.();
      return;
    }
    binding++;
    invalidateDraft(el);
    if(pendingDraftFlushes.get(draftKey)===flush){
      clearIdleTimer();
      pendingDraftFlushes.delete(draftKey);
    }
    if(newKey)el.dataset.draftKey=draftKey=newKey;
    if(cell)leaveCell(el);
    queue=previous=origin=groups=undefined;
    composing=false;
    el.value=lastCommitted=value;
    paint?.();
  };
  return reset;
}
