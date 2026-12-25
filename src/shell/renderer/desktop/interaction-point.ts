import type {DesktopViewStateLike} from './contracts.js';
import {interaction, isBrowseMode, pagePane, sessionState} from './runtime.js';

export type EditorPoint=EditorFocus.Point;

function position(doc:string){
  return {doc,top:pagePane.scrollTop,left:pagePane.scrollLeft};
}

export function tagPoint(state:DesktopViewStateLike,id:string):EditorPoint{
  return {...position(state.activeDocumentId!),mode:'Selected',ids:[id],anchor:id,primary:id};
}

// A formatting control can own focus while the source field still owns the range.
export function draftPoint(field:EditorFocus.Field,range?:{start:number;end:number}):Extract<EditorPoint,{mode:'Editing'}>|undefined{
  const doc=sessionState.currentState?.activeDocumentId,key=field.dataset.draftKey;
  if(!doc||!key)return;
  return {...position(doc),mode:'Editing',key,start:range?.start??field.selectionStart??0,
    end:range?.end??field.selectionEnd??0,direction:field.selectionDirection??'none'};
}

export function editorPoint():EditorPoint|undefined{
  const doc=sessionState.currentState?.activeDocumentId;
  if(!doc||isBrowseMode()||sessionState.currentState?.layout.activeView!=='document')return;
  const target=interaction.target;
  // A cell editor has a draft key too. A cell range instead needs grid addresses.
  if(target?.field&&target.kind!=='crop'&&EditorFocus.textEditor(target.field)&&target.field.dataset.draftKey)
    return draftPoint(target.field);
  const base=position(doc);
  if(target?.kind==='cell'&&!target.field){
    const cells=TableEditing.selection();
    if(cells)return {...base,mode:'Selected',ids:[],anchor:null,primary:cells.id,cells};
  }
  if(interaction.ids.size)return {...base,mode:'Selected',...interaction.snapshot(),
    primary:interaction.block??interaction.section};
  return {...base,mode:'Idle'};
}
