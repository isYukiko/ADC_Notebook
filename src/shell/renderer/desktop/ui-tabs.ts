import {
  atInsertion,
  formatOwnsUndo,
  isDocumentField,
  isTextField,
  redo,
  saveDocument,
  undoDocument
} from './core-history.js';
import {tagFilter} from './core-view-state.js';
import {returnToCanvas} from './interaction-insert.js';
import {clearSelection, syncOutlineSelection, syncTagSelection} from './interaction-selection.js';
import {clearCanvasSelection} from './interaction-selection-events.js';
import {documentCommand, el, interaction, isBrowseMode, leaveField, sessionState, t} from './runtime.js';
import {button, placeMenu} from './ui-dialogs.js';
import {applyFold} from './ui-folding.js';
import {esc} from './ui-icons.js';
import {bindMenu} from './ui-menus.js';
import {renderFiles, syncFileSelection} from './ui-outline.js';
import {openFind} from './ui-search.js';
import {labelFor, tagType} from './ui-tools.js';

function tabs(a:string,b:string,one:string,two:string){
  const show=(flag:boolean)=>{
    el(a).classList.toggle('sel',flag);el(b).classList.toggle('sel',!flag);
    el(one).hidden=!flag;el(two).hidden=flag;
  };
  const activate=(first:boolean,event:MouseEvent)=>{
    show(first);
    if(two==='files-list'&&!first&&sessionState.currentState){renderFiles(sessionState.currentState);syncFileSelection()}
    // Pointer activation should not trap Enter on a tab. Keep keyboard tab navigation native.
    if(a==='tools-tab'&&event.detail&&interaction.ids.size)returnToCanvas();
  };
  el(a).onclick=e=>activate(true,e);el(b).onclick=e=>activate(false,e);
  return show;
}

export let showRightTab:ReturnType<typeof tabs>;

export function bindUiTabs(){
  tabs('outline-tab','files-tab','outline-list','files-list');
  showRightTab=tabs('tools-tab','properties-tab','toolbox-list','properties');
  bindMenu(el('tag-filter'),()=>{
    const menu=el('adcn-context-menu');
    const counts=new Map<string,number>();
    for(const section of sessionState.currentState?.sections??[])for(const block of section.blocks){
      const key=tagType(block);
      counts.set(key,(counts.get(key)??0)+1);
    }
    const caption=document.createElement('div');
    caption.className='menu-caption';caption.textContent=t('Filter by Tag');menu.append(caption);
    const choices=['',...Array.from(counts.keys()).sort((a,b)=>labelFor(a).localeCompare(labelFor(b)))];
    for(const key of choices){
      const label=key?labelFor(key):t('All Tags');
      const option=button(menu,'<span class="check"></span>'+esc(label)+
        (key?'<small>'+counts.get(key)+'</small>':''),()=>{},'tag-choice');
      option.dataset.kind=key;
      option.onclick=event=>{
        event.stopPropagation();
        if(!key)tagFilter.clear();
        else if(!tagFilter.delete(key))tagFilter.add(key);
        clearSelection();
        syncOutlineSelection();applyFold();updateChecks();
      };
    }
    function updateChecks(){
      for(const option of menu.querySelectorAll<HTMLElement>('.tag-choice')){
        const key=option.dataset.kind!;
        const checked=key?tagFilter.has(key):!tagFilter.size;
        option.setAttribute('role','menuitemcheckbox');
        option.setAttribute('aria-checked',String(checked));
        option.querySelector('.check')!.textContent=checked?'✓':'';
      }
    }
    const rect=el('tag-filter').getBoundingClientRect();
    menu.hidden=false;placeMenu(menu,rect.right-menu.offsetWidth,rect.bottom+4);updateChecks();
  });
  document.addEventListener('keydown',e=>{
    if(e.isComposing||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){
      const target=e.target as HTMLElement;
      const field=target.matches('#doc-view .adcn-textarea,#doc-view .adcn-title-input,#doc-view .code textarea');
      const card=field&&!isBrowseMode()?target.closest<HTMLElement>('.adcn-section-card'):null;
      if(card?.dataset.section){
        const block=target.closest<HTMLElement>('.adcn-block-item')?.dataset.block;
        e.preventDefault();
        leaveField(target as HTMLInputElement|HTMLTextAreaElement);
        interaction.escape(block??card.dataset.section);
        syncTagSelection(card.dataset.section,block);
        return;
      }
      if(interaction.ids.size)clearCanvasSelection();
      else clearSelection();
      if(target.closest('#doc-view'))target.blur();
    }
    const action=e.metaKey||(!e.ctrlKey&&!e.altKey)?undefined:documentCommand(e);
    if(sessionState.currentState?.layout.activeView==='document'){
      if(action==='redo'){
        if(!isBrowseMode()&&isTextField()&&!isDocumentField())return;
        e.preventDefault();redo();return;
      }
      if(action==='undo'){
        const target=e.target as Element;
        // A freshly opened cell has no native edit. Let document history handle
        // the preceding table operation instead of swallowing Ctrl+Z.
        if(target.closest('input:not([type=checkbox]),textarea,[contenteditable]')&&
          !target.matches('.adcn-table-cell-input,.table-header-input')&&!atInsertion(target)&&!formatOwnsUndo(target))return;
        e.preventDefault();undoDocument();return;
      }
    }
    if(EditorInput.chord(e)==='Ctrl+K'&&!e.metaKey){e.preventDefault();void openFind(true)}
    if(EditorInput.chord(e)==='Ctrl+F'&&!e.metaKey&&sessionState.currentState?.layout.activeView==='home'){e.preventDefault();void openFind(true)}
    if(action==='save'){
      e.preventDefault();if(!e.repeat)saveDocument();
    }
  });
}
