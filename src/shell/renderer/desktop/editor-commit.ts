import type {DesktopViewStateLike} from './contracts.js';
import {pruneHistory,rememberAfter,rememberBefore} from './core-history-log.js';
import {type CellDelta,type InsertionFocus,editorStore} from './editor-store.js';
import type {EditorPoint} from './interaction-point.js';

type RenderOptions={cellDelta?:CellDelta;insertionFocus?:InsertionFocus};

// Keep the dependency direction one-way. Modules describe local DOM effects;
// only this adapter validates replies and publishes command snapshots.
export const beginEdit=EditorTransaction.create<DesktopViewStateLike,EditorPoint,
    ReturnType<typeof editorStore.begin>,RenderOptions>({
  begin:()=>editorStore.begin(),
  accept:(ticket,next,mode)=>editorStore.accept(ticket,next,mode),
  record:rememberBefore,
  render:(state,options)=>{pruneHistory(state);editorStore.present(state,options?.cellDelta,options?.insertionFocus)},
  patch:state=>{pruneHistory(state);editorStore.patch(state)},
  finish:rememberAfter
});

export type CommitEdit=ReturnType<typeof beginEdit>;
