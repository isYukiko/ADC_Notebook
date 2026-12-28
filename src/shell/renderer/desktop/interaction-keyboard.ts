import {runAction} from './core-commands.js';
import {binding, bindings, commands} from './core-shortcuts.js';
import {recordForm} from './extensions-records.js';
import {removeTags} from './interaction-delete.js';
import {editorFocus, useInputHandlers} from './interaction-focus.js';
import {insertTextTag, insertingText, selectionInsertionPoint} from './interaction-insert.js';
import {jumpDocument, stepTag} from './interaction-navigation.js';
import {selectedTags} from './interaction-selection.js';
import {changeZoom, clearWheelPreview, wheelPreview} from './render-zoom.js';
import {api, contextMenuEl, interaction, isBrowseMode, isDocReadOnly, plainDelete, sessionState} from './runtime.js';
import {editEquation} from './tags-equation.js';
import {startImageCrop} from './tags-images.js';
import {closeQuickTags} from './tags-text.js';
import {branchOpener, collapseBranch, details, hideContextMenu, panel} from './ui-dialogs.js';
import {clearFormat, formatBar} from './ui-format-selection.js';
import {formatText} from './ui-formatting.js';
import {findPanel, openFind} from './ui-search.js';

export function installEditorInput(){
  const handlers=EditorInput.install({
    panel,overlayKey,bindings:()=>bindings,commands:()=>commands,paste:()=>void api.paste(),
    nested:()=>editorFocus.nested(),documentDialog:()=>!!details.querySelector('#doc-fields'),
    selection:interaction,
    documentId:()=>sessionState.currentState?.layout.activeView==='document'?sessionState.currentState.activeDocumentId:null,
    blocked:jump=>(!jump&&isDocReadOnly())||!!closeQuickTags||!!(contextMenuEl&&!contextMenuEl.hidden),
    canInsert:()=>!insertingText,step:stepTag,jump:jumpDocument,
    insert:(anchor,above)=>void insertTextTag(anchor,above),
    editImage:startImageCrop,
    editTable:node=>{
      const table=node.querySelector<HTMLTableElement>('.adcn-table');
      if(table)TableEditing.editLast(table);
    },
    openBlockDialog:node=>{
      const section=node.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
      const block=sessionState.currentState?.sections.find(s=>s.id===section)?.blocks.find(b=>b.id===node.dataset.block);
      if(!section||!block)return;
      if(block.kind==='math')editEquation(section,block);
      else if(block.record)recordForm(section,block.record,undefined,block);
    }
  });
  useInputHandlers(handlers);
}

function overlayKey(event:KeyboardEvent):boolean{
  const target=event.target;
  if(!(target instanceof Element))return false;
  const dialog=target.closest('dialog[open]');
  // A modal supersedes any document menu that may still be mounted.
  const scope=dialog??document;
  // Text and crop menus navigate virtually so arrow keys never blur the editor.
  const editorMenu=!dialog&&contextMenuEl&&!contextMenuEl.hidden&&(
    contextMenuEl.querySelector('[data-text-menu]')||target.closest('[data-cropping]'));
  const popup=scope.querySelector<HTMLElement>(':popover-open')??(editorMenu?contextMenuEl:null);
  if(popup){
    if(popup.classList.contains('sim-layout-editor')&&popup.contains(target))return false;
    // Tab dismisses a command menu, but still moves between palette swatches.
    const menu=popup===contextMenuEl||popup.classList.contains('sim-tag-menu');
    if(event.key==='Escape'||(menu&&event.key==='Tab')){
      if(!event.isComposing){
        if(popup===contextMenuEl)hideContextMenu();else popup.hidePopover();
      }
      return true;
    }
    // Leave focus and native selection in the editor. A command menu can
    // contain only Delete, so never choose a default command on open.
    const buttons=Array.from(popup.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const marked=buttons.findIndex(b=>b.hasAttribute('data-key-active'));
    const index=marked<0&&!menu?buttons.findIndex(b=>b.matches(':focus')):marked;
    const key=event.key;
    if(!event.isComposing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&buttons.length){
      if(key==='Enter'||key===' '){
        if(!event.repeat)buttons[index]?.click();
      }else if(['Tab','ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(key)){
        const backwards=key==='ArrowUp'||key==='ArrowLeft'||(key==='Tab'&&event.shiftKey);
        const next=key==='Home'?0:key==='End'?buttons.length-1:backwards?
          (index<=0?buttons.length-1:index-1):(index+1)%buttons.length;
        buttons.forEach((b,i)=>b.toggleAttribute('data-key-active',i===next));
      }
    }
    return true;
  }
  if(dialog||!contextMenuEl||contextMenuEl.hidden)return false;
  if(event.key==='Escape'||event.key==='Tab'){hideContextMenu(true);return true}
  if(event.isComposing)return !contextMenuEl.contains(target);
  if(contextMenuEl.contains(target)&&target.matches('input,textarea,select'))return false;
  if(['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(event.key)){
    navigateMenu(event,contextMenuEl);return true;
  }
  if((event.key==='Enter'||event.key===' ')&&!event.repeat&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&
    target instanceof HTMLButtonElement&&contextMenuEl.contains(target))target.click();
  return true;
}

function navigateMenu(event:KeyboardEvent,root:HTMLElement){
  const current=document.activeElement;
  const menu=current?.closest<HTMLElement>('.context')??root;
  if(event.key==='ArrowRight'){
    if(current instanceof HTMLButtonElement)branchOpener.get(current)?.().querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    return;
  }
  if(event.key==='ArrowLeft'){
    if(menu.classList.contains('flyout')){
      const parent=menu.parentElement!;
      const owner=parent.querySelector<HTMLButtonElement>('[aria-expanded="true"]');
      collapseBranch(parent);owner?.focus();
    }
    return;
  }
  collapseBranch(menu);
  const buttons=Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const index=buttons.findIndex(b=>b===document.activeElement);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
    event.key==='ArrowDown'?(index+1)%buttons.length:index<=0?buttons.length-1:index-1;
  buttons[next]?.focus();
}

let ribbonStep=0,ribbonUntil=0;

export function bindInteractionKeyboard(){
  document.addEventListener('keydown',e=>{
    if(!(e.target instanceof Element)||e.isComposing||sessionState.currentState?.layout.activeView!=='document'||document.querySelector('dialog[open]'))return;
    const key=e.key.toLowerCase();
    if(e.key==='Escape'){ribbonStep=0;clearFormat();return}
    if(!formatBar.hidden&&!e.ctrlKey&&!e.metaKey&&binding('Ctrl+Shift+X')==='Ctrl+Shift+X'){
      if(Date.now()>ribbonUntil)ribbonStep=0;
      if(key==='alt'){ribbonStep=1;ribbonUntil=Date.now()+2800;return}
      if(ribbonStep===1&&key==='h'){
        e.preventDefault();ribbonStep=2;ribbonUntil=Date.now()+2800;return;
      }
      if(ribbonStep===2&&key==='4'){
        e.preventDefault();ribbonStep=0;void formatText('strike');return;
      }
    }
    ribbonStep=0;
    if(!e.ctrlKey||e.altKey||e.metaKey)return;
    if(key==='0'&&!e.shiftKey){
      e.preventDefault();
      if(wheelPreview)clearWheelPreview();
      changeZoom(100);return;
    }
    if(EditorInput.chord(e)==='Ctrl+F'){e.preventDefault();void openFind();return}
    if(isBrowseMode())return;
    if((!formatBar.hidden&&(document.activeElement===document.body||formatBar.contains(document.activeElement)))||e.target.matches('.adcn-textarea,.adcn-title-input')){
      const format=e.code==='Equal'||e.code==='NumpadAdd'?(e.shiftKey?'superscript':'subscript'):
        e.shiftKey?(key==='c'?'color':key==='h'?'background':key==='x'?'strike':e.code==='Minus'?'subscript':null):
        key==='i'?'italic':key==='b'?'bold':key==='u'?'underline':null;
      if(format){e.preventDefault();void formatText(format)}
    }
  });
}

export function bindDocumentCommands(){
  // Global Delete key guard: when editing text in input/textarea, never delete sections/blocks!
  document.addEventListener('keydown', (ev) => {
    if (isBrowseMode() || document.querySelector('dialog[open]') || sessionState.currentState?.layout.activeView!=='document' || !plainDelete(ev)) {
      return;
    }
    if(contextMenuEl&&!contextMenuEl.hidden)return;
    const activeTag = document.activeElement?.tagName;
    if (!findPanel.hidden || activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      return;
    }
    if(!(ev.target instanceof Element)||ev.target.closest('[contenteditable],.image-slot,[data-address]'))return;
    const picked=selectedTags();
    if(!picked.length||!window.getSelection()?.isCollapsed)return;
    if(picked.some(n=>!n.getClientRects().length))return;
    ev.preventDefault();
    void removeTags(picked);
  });
  // Native clipboard paste into the active section. Editors and grids own their input.
  document.addEventListener('paste', (ev) => {
    const activeTag = document.activeElement?.tagName;
    if(isBrowseMode()||document.querySelector('dialog[open]')||sessionState.currentState?.layout.activeView!=='document')return;
    if ((activeTag === 'INPUT'||activeTag==='TEXTAREA')&&!document.activeElement?.matches('.adcn-textarea'))return;
    const text = ev.clipboardData?.getData('text/plain') ?? '';
    if(!ev.defaultPrevented&&!text.trim()&&!text.includes('\t')&&ev.clipboardData?.files.length&&
       Array.from(ev.clipboardData.files).some(file=>file.type.startsWith('image/'))){
      const gap=selectionInsertionPoint();
      if(!gap||!sessionState.currentState.activeDocumentId)return;
      ev.preventDefault();
      const section=gap.section?.id??'intro-'+sessionState.currentState.activeDocumentId;
      void runAction(()=>api.pasteImage(section,gap.index),section);
      return;
    }
    const fromTable=TableEditing.clipboardTable(text,ev.clipboardData?.getData('text/html')??'');
    if(!ev.defaultPrevented&&(text.includes('\t')||(fromTable&&text.trim()))){
      const gap=selectionInsertionPoint();
      if(!gap||!sessionState.currentState.activeDocumentId)return;
      ev.preventDefault();
      const section=gap.section?.id??'intro-'+sessionState.currentState.activeDocumentId;
      void runAction(()=>api.pasteExcelTable(section,fromTable?.tsv??text,gap.index,fromTable?.spans,fromTable?.styles),section);
      return;
    }
    if(!ev.defaultPrevented&&text.trim()&&!TableEditing.selection()&&
       !document.activeElement?.closest('input,textarea,select,[contenteditable],#find-panel,.image-slot')){
      const gap=selectionInsertionPoint();
      if(!gap||!sessionState.currentState.activeDocumentId)return;
      ev.preventDefault();
      const section=gap.section?.id??'intro-'+sessionState.currentState.activeDocumentId;
      void runAction(()=>api.insertParagraph(section,text.replace(/\r\n?/g,'\n'),gap.index),section);
    }
  });
}
