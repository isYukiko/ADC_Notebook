import {insertFromPanel} from './core-commands.js';
import {wireImeDraftInput} from './core-drafts.js';
import {formatsByField} from './core-formats.js';
import {addSelectionBar, dropBlocks, selectTag} from './interaction-block-actions.js';
import {pageAt, wireHeading} from './interaction-drag-source.js';
import {addTag, insertHeading} from './interaction-insert.js';
import {clearSelection, selectCard, tagId} from './interaction-selection.js';
import {type HeadingView, renderedHeadings} from './render-reuse.js';
import {spread} from './render-zoom.js';
import {WIRED_TAG_IDS, api, interaction, isBrowseMode, outlineCaptions, sessionState} from './runtime.js';
import {editPreview, positionCaret} from './tags-caret.js';
import {formula} from './tags-equation.js';
import {draftFocus} from './tags-text.js';
import {showContextMenu} from './ui-context-menu.js';
import {button} from './ui-dialogs.js';
import {toggleFold} from './ui-folding.js';
import {tones} from './ui-icons.js';
import {headingLevel, tagTone} from './ui-tool-schema.js';

export function createSectionCard(sec:HeadingView){
  const card = document.createElement('section');
  card.className = `adcn-section-card${sec.id === interaction.section ? ' selected' : ''}`;
  card.dataset.section=sec.id;
  card.dataset.level=String(sec.level);
  card.style.setProperty('--tone',tagTone('sec-h'+sec.level,tones[sec.level-1]!));
  card.addEventListener('click',event=>{
    if(!(event.ctrlKey||event.shiftKey))return;
    const target=event.target as Element;
    const block=target.closest<HTMLElement>('.adcn-block-item');
    if(sec.number&&target.closest('.adcn-title-preview')&&!target.closest('button,a')){
      event.preventDefault();event.stopImmediatePropagation();
      selectTag(event,card,sec.id);return;
    }
    const editingClick=event.ctrlKey&&!event.shiftKey&&block?.dataset.block===interaction.pressed&&target.matches('textarea.adcn-textarea');
    if(block&&!block.classList.contains('table')&&(editingClick||!target.closest('input,textarea,button,select,a,[data-address],.tag-gutter'))){
      event.preventDefault();event.stopImmediatePropagation();
      selectTag(event,block,sec.id,block.dataset.block);
    }
  },true);
  card.onclick=event=>{
    const target=event.target as Element;
    const block=target.closest<HTMLElement>('.adcn-block-item');
    const active=interaction.target;
    // Pointer capture retargets the click after a range drag to the table itself.
    if(target===card||target===active?.field||target.closest('[data-address]')||
      (active?.kind==='cell'&&active.owner.contains(target))||
      (!block&&target.closest('button,input,textarea')))return;
    clearSelection();
    if(block){
      if(!block.classList.contains('table')&&!target.closest('button,input,textarea,.adcn-rich-preview,[data-address]')){interaction.replace([tagId(block)]);block.classList.add('picked')}
      event.stopPropagation();
    }else if(!target.closest('.adcn-title-preview')){interaction.replace([sec.id]);card.classList.add('picked')}
    interaction.block=block?.dataset.block??null;
    selectCard(sec.id,true);
  };
  card.oncontextmenu=ev=>{
    ev.preventDefault();
    const target=ev.target as Element;
    const id=target.closest<HTMLElement>('.adcn-block-item')?.dataset.block;
    if(id)ev.stopPropagation();
    showContextMenu(ev.clientX,ev.clientY,sec.id,id,
      target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement?target:undefined);
  };
  card.addEventListener('dragover', (ev) => {
    if(isBrowseMode())return;
    ev.preventDefault();
    card.classList.add('drag-over');
  });
  card.addEventListener('dragleave', () => {
    card.classList.remove('drag-over');
  });
  card.addEventListener('drop', (ev) => {
    if(isBrowseMode())return;
    ev.preventDefault();
    card.classList.remove('drag-over');
    const tagId = ev.dataTransfer?.getData('application/x-adc-tag') || ev.dataTransfer?.getData('text/plain');
    const moved=ev.dataTransfer?.getData('application/x-adc-block');
    if(!moved&&(!tagId||!WIRED_TAG_IDS.has(tagId)))return;
    const target=ev.target as HTMLElement;
    const host=target.closest('.adcn-block-item')?.querySelector<HTMLTextAreaElement>('textarea.adcn-textarea') ??
      (target.closest('.adcn-title-preview,.adcn-section-head')?titleInput:null);
    if(!moved && host && ev.target!==host){
      const preview=target.closest('.adcn-title-preview,.adcn-rich-preview');
      if(preview)positionCaret(host,preview,ev.clientX,ev.clientY);
    }
    const blocks=sessionState.currentState?.sections.find(s=>s.id===sec.id)?.blocks;
    if(!blocks)return;
    const before=ev.dataTransfer?.getData('application/x-adc-append')==='1'?null:
      ev.dataTransfer?.getData('application/x-adc-before')||
      InsertionResolver.content(card,undefined,sessionState.currentState!.sections,sessionState.currentState!.activeDocumentId!,
        pageAt(ev.clientX,ev.clientY),ev.clientY,spread)?.before||null;
    if(moved){
      const raw=ev.dataTransfer?.getData('application/x-adc-selection');
      let ids:string[]=[moved];
      if(raw){
        try{ids=JSON.parse(raw)}catch{return}
        if(!Array.isArray(ids)||!ids.includes(moved)||ids.some(id=>typeof id!=='string'))return;
      }
      void dropBlocks(ids,sec.id,before,ev.ctrlKey);
    }else if(tagId&&headingLevel(tagId)){
      const sections=sessionState.currentState?.sections??[];
      const following=sections[sections.findIndex(s=>s.id===sec.id)+1];
      insertHeading(headingLevel(tagId)!,before??following?.id??null);
    }else if(tagId){
      const index=EditorCommands.insertionIndex(blocks,before);
      if(index<0)return;
      // Only inline math uses the pointer's text offset. Display math
      // belongs at the same block boundary as the other tools.
      if(tagId==='tag-math'&&host instanceof HTMLTextAreaElement){
        formula(sec.id,host,index,undefined,(tex,numbered)=>{
          void insertFromPanel(sec.id,index,()=>api.insertMathBlock(sec.id,tex,index,numbered));
        });
      }else addTag(tagId,sec.id,host,index);
    }
  });

  const head = document.createElement('div');
  head.className = 'adcn-section-head';

  const titleRow = document.createElement('div');
  titleRow.className = 'adcn-section-title-row';

  const titlePreview = document.createElement('div');
  titlePreview.className = 'adcn-title-preview';
  const numberButton=(parent:HTMLElement)=>{
    const n=button(parent,sec.number,()=>toggleFold(sec.id),'adcn-section-num');
    n.onmousedown=e=>e.preventDefault();
    return n;
  };
  numberButton(titleRow).tabIndex=-1;
  const previewNumber=numberButton(titlePreview);
  const renderTitle=(html:string)=>{
    titlePreview.innerHTML=html;
    titlePreview.prepend(previewNumber);
  };
  renderTitle(sec.titleHtml);

  const titleInput = document.createElement('input');
  titleInput.className = 'adcn-input adcn-title-input';
  titleInput.value = sec.titleText;
  let committed=sec;
  const syncCaption=()=>{
    const caption=outlineCaptions.get(sec.id);
    if(!caption||!titleInput.isConnected)return;
    if(titleInput.value===committed.titleText)caption.innerHTML=committed.titleHtml;
    else caption.textContent=titleInput.value;
  };
  titleInput.addEventListener('input',syncCaption);
  if(sec.formatRuns)formatsByField.set(titleInput,sec.formatRuns);
  titleInput.placeholder = 'Section title (supports $...$ inline math)';
  wireImeDraftInput(
    titleInput,
    `title:${sec.id}`,
    sec.titleText,
    (val,group) => api.updateSectionTitle(sec.id,val,group),
    (nextState) => {
      const updatedSec = nextState.sections.find((s) => s.id === sec.id);
      if (updatedSec) {
        formatsByField.set(titleInput,updatedSec.formatRuns??[]);
        renderTitle(updatedSec.titleHtml);
        committed=updatedSec;
        syncCaption();
      }
    },
  );
  draftFocus(titleInput,()=>sec.id,null);
  titlePreview.onclick=e=>{
    if((e.target as Element).closest('button,a'))return;
    if(e.detail>1){e.stopPropagation();return}
    if(window.getSelection()?.isCollapsed)selectTag(e,card,sec.id);
  };
  titlePreview.ondblclick=e=>editPreview(e,titleInput,titlePreview);
  titleRow.appendChild(titleInput);
  head.appendChild(titleRow);

  if(!sec.number)card.classList.add('preamble');
  card.appendChild(head);
  card.appendChild(titlePreview);
  if(sec.number)addSelectionBar(card,sec.id);
  wireHeading(titlePreview,sec.id);

  renderedHeadings.set(card,sec);
  return card;
}
