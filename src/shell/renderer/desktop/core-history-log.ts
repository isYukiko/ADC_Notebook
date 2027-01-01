import type {DesktopViewStateLike} from './contracts.js';
import type {CellDelta} from './editor-store.js';
import {type EditorPoint, editorPoint} from './interaction-point.js';
import {sessionState} from './runtime.js';

export type DraftField=HTMLTextAreaElement|HTMLInputElement;

// Lifetime is bound to both sides of the document's actual history cursor.
// Closing a tab preserves its entries. A new edit prunes the abandoned branch.
export const viewHistory=new Map<string,{before:EditorPoint;after?:EditorPoint;expanded?:string[];closed?:string[]}>();
export const cellHistory=new Map<string,CellDelta>();
const retained=new Map<string,Set<string>>();

export function historyKey(state:DesktopViewStateLike,tx:string){
  return JSON.stringify([state.activeProjectId,state.activeDocumentId,tx]);
}

export function pruneHistory(state:DesktopViewStateLike){
  const ids=state.historyCursor?.ids;
  if(!state.activeDocumentId||!ids)return;
  const doc=JSON.stringify([state.activeProjectId,state.activeDocumentId]);
  const keep=new Set(ids);
  for(const id of retained.get(doc)??[]){
    if(keep.has(id))continue;
    const key=historyKey(state,id);
    viewHistory.delete(key);
    cellHistory.delete(key);
  }
  if(keep.size)retained.set(doc,keep);
  else retained.delete(doc);
}

export function rememberBefore(point:EditorPoint|undefined,state:DesktopViewStateLike){
  const id=state.historyCursor?.undo;
  if(!point||!id||!sessionState.sameView(state)||id===sessionState.currentState?.historyCursor?.undo||point.doc!==state.activeDocumentId)return;
  const key=historyKey(state,id);
  if(viewHistory.has(key))return;
  viewHistory.set(key,{before:point});
  return true;
}

export function rememberAfter(state:DesktopViewStateLike,point?:EditorPoint){
  const id=state.historyCursor?.undo,doc=state.activeDocumentId;
  const entry=id&&doc?viewHistory.get(historyKey(state,id)):undefined;
  if(entry&&sessionState.currentState?.activeDocumentId===doc)entry.after=point??editorPoint();
}

// Finish previously accepted commands before navigation. Never replay input
// received during a switch against the destination document.
const queue=EditorCommands.documentQueue(()=>String(sessionState.generation));
let navigating=false;
export const navigationPending=()=>navigating;
export function enqueueDocument(action:()=>Promise<void>){
  return navigating||!sessionState.currentState?.activeDocumentId?Promise.resolve():queue(action);
}
export function enqueueHomeSave(action:()=>Promise<void>){
  return navigating?Promise.resolve():queue(action);
}
export async function enqueueTransition(action:()=>Promise<boolean>){
  if(navigating)return false;
  navigating=true;
  let applied=false;
  try{
    await queue(async()=>{applied=await action()});
    return applied;
  }finally{navigating=false}
}
