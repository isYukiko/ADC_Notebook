import {activeCellHistory,draftReplay} from './core-input-history.js';
import {el, isBrowseMode, pendingDraftFlushes, sessionState} from './runtime.js';

export const redoButton=el('btn-redo') as HTMLButtonElement;

export const isTextField=()=>document.activeElement?.matches('textarea,input:not([type=checkbox]),[contenteditable]');

export const isDocumentField=()=>isTextField()&&!!document.activeElement?.closest('#doc-view');

export function updateRedo(){
  if(isBrowseMode()){redoButton.disabled=true;return}
  redoButton.disabled=!draftReplay('redo')&&!activeCellHistory()?.canRedo&&(!sessionState.currentState?.canRedo||pendingDraftFlushes.size>0);
}
