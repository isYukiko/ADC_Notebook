import {activeCellHistory,draftReplay} from './core-input-history.js';
import {el, isDocReadOnly, pendingDraftFlushes, sessionState} from './runtime.js';

export const undoButton=el('btn-undo') as HTMLButtonElement;
export const redoButton=el('btn-redo') as HTMLButtonElement;

export const isTextField=()=>document.activeElement?.matches('textarea,input:not([type=checkbox]),[contenteditable]');

export const isDocumentField=()=>isTextField()&&!!document.activeElement?.closest('#doc-view');

export function updateHistoryButtons(){
  const state=sessionState.currentState;
  const locked=!state?.activeDocumentId||state.layout.activeView!=='document'||isDocReadOnly();
  const cell=activeCellHistory();
  const pending=pendingDraftFlushes.size>0;
  // Reverting a cell to its starting value cancels the session's grouped
  // document edit. Until that flush lands the document cursor can be stale.
  const pendingCell=cell&&pendingDraftFlushes.size===1&&pendingDraftFlushes.has(cell.field.dataset.draftKey!);
  const documentUndo=pendingCell?cell.canUndoBefore:pending||state?.canUndo;
  undoButton.disabled=locked||!(draftReplay('undo')||cell?.canUndo||documentUndo);
  redoButton.disabled=locked||!(draftReplay('redo')||cell?.canRedo||(!pending&&state.canRedo));
}
