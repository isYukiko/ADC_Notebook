import type {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {type EditorPoint, type InsertBoundary, editorPoint} from './interaction-point.js';
import {api, sessionState} from './runtime.js';

// A text undo belongs to its editor even after focus leaves it. Save and
// layout changes can replace the DOM node, so retain the draft key and text.
export type DraftField=HTMLTextAreaElement|HTMLInputElement;

export type TextRedo={key:string;before:string;after:string;caret:number};

export const textRedos:TextRedo[]=[];

export async function rewindDraft(mark:InsertBoundary,owns:()=>boolean){
  let result:DesktopCommandResultLike|undefined;
  let state=sessionState.currentState!;
  let remaining=mark.edits.length;
  const generation=sessionState.generation;
  while(remaining&&owns()&&generation===sessionState.generation&&state.activeDocumentId===mark.doc&&
        state.historyCursor?.undo===mark.edits[remaining-1]){
    const doc=state.documents.find(d=>d.id===mark.doc);
    if(!doc)break;
    result=await api.undo({documentId:mark.doc,revision:doc.revision});
    if(!result.ok)break;
    remaining--;
    state=result.state;
  }
  return result?{result,remaining}:undefined;
}

export const editedCells=new WeakSet<Element>();

// Only UI metadata is cached. The transaction stack owns the document itself.
export const viewHistory=new Map<string,{format?:boolean;before:EditorPoint;after?:EditorPoint;textRedo?:TextRedo[]}>();

export function historyKey(state:DesktopViewStateLike,tx:string){
  return JSON.stringify([state.activeProjectId,state.activeDocumentId,tx]);
}

export function rememberBefore(point:EditorPoint|undefined,state:DesktopViewStateLike,format=false){
  const id=state.historyCursor?.undo;
  if(!point||!id||!sessionState.sameView(state)||id===sessionState.currentState?.historyCursor?.undo||point.doc!==state.activeDocumentId)return;
  viewHistory.set(historyKey(state,id),{before:point,format});
  if(viewHistory.size>128)viewHistory.delete(viewHistory.keys().next().value!);
  return true;
}

export function rememberAfter(state:DesktopViewStateLike,point?:EditorPoint){
  const id=state.historyCursor?.undo,doc=state.activeDocumentId;
  const entry=id&&doc?viewHistory.get(historyKey(state,id)):undefined;
  if(entry&&sessionState.currentState?.activeDocumentId===doc)entry.after=point??editorPoint();
}

export const enqueueDocument=EditorCommands.documentQueue(()=>
  sessionState.currentState?.activeDocumentId?String(sessionState.generation):null);
