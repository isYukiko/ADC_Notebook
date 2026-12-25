import {draftsReady} from './core-drafts.js';
import {canSaveDocument, updateRedo} from './core-history.js';
import {finishDrag} from './interaction-drag.js';
import {EditorPoint, editorPoint, restorePoint} from './interaction-focus.js';
import {paintClipboard} from './interaction-selection.js';
import {clearCanvasSelection} from './interaction-selection-events.js';
import {resaveEquations, savingEquations} from './render-refresh.js';
import {schedulePages, spread} from './render-zoom.js';
import {
  WIRED_TAG_IDS,
  docView,
  el,
  interaction,
  isBrowseMode,
  isDocReadOnly,
  sessionState,
  t,
  unlockedDocs
} from './runtime.js';
import {hideContextMenu} from './ui-context-menu.js';
import {tip} from './ui-dialogs.js';
import {clearFormat} from './ui-formatting.js';
import {selectCard} from './ui-properties.js';
import {findPanel, projectScope} from './ui-search.js';
import {updateChromeFromState} from './ui-status.js';

export const renderButton=el('render-document') as HTMLButtonElement;

const browseButton=el('btn-browse') as HTMLButtonElement;

export const browseState={
  browseReturn: (undefined) as EditorPoint|undefined,
};

export function syncBrowseMode(mounted?:HTMLElement[]){
  const prior=el('adcn').hasAttribute('data-browse');
  const locked=isBrowseMode();
  el('adcn').toggleAttribute('data-browse',locked);
  browseButton.setAttribute('aria-pressed',String(sessionState.browseMode));
  browseButton.classList.toggle('sel',sessionState.browseMode);
  const label=t(sessionState.browseMode?'Exit Browse Mode':'Browse Mode');
  browseButton.title=label;
  browseButton.setAttribute('aria-label',label);
  (el('btn-undo') as HTMLButtonElement).disabled=locked;
  for(const id of ['btn-save','save-menu']){
    (el(id) as HTMLButtonElement).disabled=!canSaveDocument();
  }
  renderButton.disabled=locked||savingEquations.has(sessionState.currentState?.activeDocumentId??'');
  updateRedo();
  if(!findPanel.hidden)el('replace-row').hidden=projectScope||locked;
  for(const btn of el('toolbox-list').querySelectorAll<HTMLButtonElement>('button')){
    const tag=btn.dataset.tag;
    const disabled=locked||(!!tag&&!WIRED_TAG_IDS.has(tag));
    if(btn.disabled!==disabled)btn.disabled=disabled;
    if(tag&&btn.draggable===disabled)btn.draggable=!disabled;
  }
  for(const root of mounted&&prior===locked?mounted:docView?[docView]:[]){
    for(const field of root.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>(
      '.adcn-title-input,textarea.adcn-textarea,.adcn-table-cell-input,.table-header-input')){
      field.readOnly=locked;
      field.tabIndex=locked?-1:0;
    }
    for(const area of root.querySelectorAll<HTMLTextAreaElement>('.source textarea')){
      area.readOnly=locked;
    }
    for(const sel of root.querySelectorAll<HTMLSelectElement>('.code select')){
      sel.disabled=locked;
    }
  }
}

export async function setBrowseMode(next:boolean,restore=true){
  if(sessionState.browseMode===next)return;
  const origin=next?editorPoint():browseState.browseReturn;
  if(next){
    if(!await draftsReady())return;
    finishDrag();
    hideContextMenu();
    clearFormat();
    TableEditing.clear();
    document.querySelector('.image-slot')?.remove();
    if(document.activeElement instanceof HTMLElement&&document.activeElement.closest('#doc-view,#properties,#toolbox-list')){
      document.activeElement.blur();
    }
  }
  browseState.browseReturn=next?origin:undefined;
  // Browse changes write permissions, not an existing Tag selection.
  if(next&&origin?.mode!=='Selected')clearCanvasSelection();
  browseButton.blur();
  sessionState.browseMode=next;
  if(sessionState.currentState?.activeDocumentId){
    if(next)unlockedDocs.delete(sessionState.currentState.activeDocumentId);
    else unlockedDocs.add(sessionState.currentState.activeDocumentId);
  }
  syncBrowseMode();
  if(spread)schedulePages();
  if(sessionState.currentState){
    if(sessionState.currentState.layout.activeView==='document'&&interaction.section)selectCard(interaction.section);
    paintClipboard();
    updateChromeFromState(sessionState.currentState);
  }
  // Tag selection is live in Browse. Only resume a suspended text caret.
  if(!next&&restore&&origin?.mode==='Editing'&&!interaction.ids.size)restorePoint(origin,false);
  tip(sessionState.browseMode?'Browse mode enabled':'Browse mode exited');
}

export function bindInteractionBrowse(){
  browseButton.addEventListener('mousedown',e=>{if(e.button===0)e.preventDefault()});
  docView?.addEventListener('dblclick',event=>{
    if(!isBrowseMode()||event.button!==0||!(event.target instanceof Element))return;
    if(!event.target.closest('.adcn-block-item,.adcn-section-card')||event.target.closest('button,a,.adcn-rich-preview,.adcn-title-preview'))return;
    if(event.target.closest('.ic-record,.math,.code,.image')){
      void setBrowseMode(false,false);
      if(event.target instanceof HTMLTextAreaElement&&!isDocReadOnly())event.target.focus({preventScroll:true});
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    void setBrowseMode(false);
  },true);
  browseButton.onclick=()=>void setBrowseMode(!sessionState.browseMode);
  docView?.addEventListener('focusin',event=>{
    if(!isBrowseMode())return;
    const target=event.target as HTMLElement|null;
    if(target?.matches('.adcn-title-input,textarea.adcn-textarea,.adcn-table-cell-input,.table-header-input,.code select')){
      target.blur();
    }
  },true);
  renderButton.onclick=async()=>{
    if(isBrowseMode())return;
    const id=sessionState.currentState?.activeDocumentId;
    if(id&&await draftsReady()&&sessionState.currentState?.activeDocumentId===id)await resaveEquations(id);
  };
}
