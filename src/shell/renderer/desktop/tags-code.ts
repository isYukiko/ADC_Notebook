import type {ViewBlock} from './contracts.js';
import {runAction} from './core-commands.js';
import {patchField} from './render-field.js';
import {wireImeDraftInput} from './core-drafts.js';
import {selectTag} from './interaction-block-actions.js';
import {insertTextTag} from './interaction-insert.js';
import {clearSelection, selectCard} from './interaction-selection.js';
import {api, interaction, isBrowseMode} from './runtime.js';
import {type Language, highlight, languageOptions} from './tags-language.js';

export function mountCode(blkEl:HTMLElement,blk:ViewBlock,owner:()=>string,documentId:string){
  const lang=document.createElement('select');
  lang.setAttribute('aria-label','Code language');
  lang.innerHTML=languageOptions(blk.language??'text');
  const language=document.createElement('span');
  language.className='code-language';
  const editor=document.createElement('div');editor.className='source';
  const pre=document.createElement('pre');pre.setAttribute('aria-hidden','true');
  const area=document.createElement('textarea');
  area.setAttribute('aria-label','Source code');area.spellcheck=false;area.wrap='off';area.value=blk.text;
  const paint=()=>{
    language.textContent=lang.selectedOptions[0]?.textContent??lang.value;
    pre.innerHTML=highlight(area.value,lang.value as Language)+'\n';
    area.style.height=Math.min(480,Math.max(86,area.value.split('\n').length*21+28))+'px';
    pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft;
  };
  const reset=wireImeDraftInput(area,'code:'+blk.id,blk.text,(code,group)=>api.edit({action:'code',group,section:owner(),block:blk.id,code,language:lang.value as Language}));
  patchField.set(area,(_,next)=>{
    reset(next.text,undefined,()=>{lang.value=next.language??'text';paint()});
  });
  lang.onchange=()=>{if(!isBrowseMode())void runAction(()=>api.edit({action:'code',section:owner(),block:blk.id,code:area.value,language:lang.value as Language}))};
  area.oninput=paint;area.onscroll=()=>{pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft};
  // Commit selection on click, after a possible group drag has been ruled out.
  EditorFocus.selectBeforeEdit(area);
  area.onfocus=()=>{clearSelection();interaction.block=blk.id;selectCard(owner());interaction.host=null};
  area.onclick=e=>{
    e.stopPropagation();
    if(document.activeElement===area&&!area.readOnly)return;
    if(isBrowseMode()&&area.selectionStart!==area.selectionEnd)return;
    selectTag(e,blkEl,owner(),blk.id);
  };
  area.onpaste=e=>{e.stopPropagation();if(isBrowseMode())e.preventDefault()};
  area.onkeydown=e=>{
    if(isBrowseMode())return;
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();document.execCommand('insertText',false,'    ')}
    if(e.key==='Enter'&&!e.isComposing&&area.selectionStart===area.value.length&&/(^|\n)\x60{3}$/.test(area.value)){
      e.preventDefault();area.value=area.value.slice(0,-3);area.dispatchEvent(new Event('input'));
      void insertTextTag(blk.id);
    }
  };
  editor.append(pre,area);blkEl.append(language,lang,editor);paint();
}
