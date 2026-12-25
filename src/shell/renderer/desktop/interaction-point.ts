import type {DesktopViewStateLike} from './contracts.js';
import {el, interaction, isBrowseMode, sessionState} from './runtime.js';

// Chromium reports native undo availability across fields, including detached cells.
// The insertion boundary survives blur. Only commits from this exact draft may
// be rewound when Chromium returns the field to its original content.
export type InsertBoundary={doc:string;tx:string;initial:string;atStart:boolean;edits:string[]};

export const insertions=new WeakMap<Element,InsertBoundary>();

export function activeInsertion(field:Element){
  const mark=insertions.get(field);
  if(mark&&mark.doc===sessionState.currentState?.activeDocumentId&&
      (mark.edits.at(-1)??mark.tx)===sessionState.currentState.historyCursor?.undo)return mark;
}

export const atInsertion=(field:Element)=>!!activeInsertion(field)?.atStart;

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
