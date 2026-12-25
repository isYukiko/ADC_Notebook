import {type DraftField, type TextRedo, textRedos} from './core-history-log.js';
import {el, isBrowseMode, pendingDraftFlushes, sessionState} from './runtime.js';

export const redoButton=el('btn-redo') as HTMLButtonElement;

export const isTextField=()=>document.activeElement?.matches('textarea,input:not([type=checkbox]),[contenteditable]');

export const isDocumentField=()=>isTextField()&&!!document.activeElement?.closest('#doc-view');

export function redoTarget(step:TextRedo){
  const field=document.querySelector<DraftField>('#doc-view [data-draft-key="'+CSS.escape(step.key)+'"]');
  return field&&!field.readOnly&&field.value===step.before?field:null;
}

export function updateRedo(){
  if(isBrowseMode()){redoButton.disabled=true;return}
  const step=textRedos.at(-1);
  redoButton.disabled=!(step&&redoTarget(step))&&(!sessionState.currentState?.canRedo||pendingDraftFlushes.size>0);
}
