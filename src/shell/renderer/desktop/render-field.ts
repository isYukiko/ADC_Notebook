import type {DesktopViewStateLike as State,ViewBlock} from './contracts.js';
import {localChanges} from './view-materialize.js';
import {documentBlocks,renderedBlocks,renderTokens,sameView,wordCounts} from './render-reuse.js';
import {pendingDraftFlushes,sessionState} from './runtime.js';

type Field=HTMLTextAreaElement|HTMLInputElement;
type Patch=(state:State,block:ViewBlock)=>void;
export const patchField=new WeakMap<Field,Patch>();

// An isolated field edit has no membership, numbering or navigation changes.
// Keep the live editor (including its draft binding) and skip page reconciliation.
export function patchLocalField(state:State,publish:()=>void){
  const change=localChanges.get(state);
  if(!change||change.before!==sessionState.currentState?.sections||!sessionState.sameView(state))return false;
  const {block,previous}=change;
  if(block.kind!==previous.kind||!sameView(block.tags,previous.tags))return false;
  const owner=documentBlocks.get(block.id);
  const field=owner?.querySelector<HTMLTextAreaElement>('textarea[data-draft-key]');
  const patch=field&&patchField.get(field);
  if(!owner?.isConnected||!field||!patch||!field.dataset.draftKey)return false;
  publish();
  patch(state,block);
  wordCounts.delete(owner);
  if(pendingDraftFlushes.has(field.dataset.draftKey))return true;
  const token=state.renderTokens?.[block.id];
  if(token!==undefined)renderTokens.set(block,token);
  renderedBlocks.set(owner,block);
  return true;
}
