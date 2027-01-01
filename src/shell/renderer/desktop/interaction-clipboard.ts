import {revealTransfer} from './core-commands.js';
import {folded} from './core-view-state.js';
import {beginEdit} from './editor-commit.js';
import {draftsReady} from './core-draft-queue.js';
import {reshapeTextTags, selectInserted} from './interaction-block-actions.js';
import {selectionInsertionPoint} from './interaction-insert.js';
import {stepTag} from './interaction-navigation.js';
import {editorPoint} from './interaction-point.js';
import {canMergeText, headingOnlyAction, paintClipboard, selectedTags, syncTagSelection, tagId, tagNodes} from './interaction-selection.js';
import {
  api,
  contextMenuEl,
  docView,
  el,
  interaction,
  isBrowseMode,
  isDocReadOnly,
  pick,
  sessionState
} from './runtime.js';
import {copyImage, fillImagePlaceholder, selectedImagePlaceholder} from './tags-images.js';
import {hideContextMenu, tip} from './ui-dialogs.js';

type TagCommand='copy'|'cut'|'paste'|'cancel';
let transferring=false;
let collecting:Promise<boolean|undefined>|undefined;

export async function tagCommand(command:TagCommand,target?:HTMLElement,explicitTags=false){
  // Ctrl+V can arrive while the OS clipboard revision is still being sampled.
  // Only resume at the same live destination after a successful copy or cut.
  if(command==='paste'&&collecting){
    const generation=sessionState.generation,doc=sessionState.currentState?.activeDocumentId;
    const gap=selectionInsertionPoint(target);
    if(!gap||!await collecting||generation!==sessionState.generation||doc!==sessionState.currentState?.activeDocumentId||
       sessionState.currentState?.layout.activeView!=='document'||document.querySelector('dialog[open]'))return;
    const current=selectionInsertionPoint(target);
    if(!current||current.section?.id!==gap.section?.id||current.before!==gap.before||
       current.after!==gap.after||current.unfold!==gap.unfold)return;
  }
  if(transferring||(isBrowseMode()&&command!=='copy'))return;
  transferring=true;
  const work=transfer(command,target,explicitTags);
  if(command==='copy'||command==='cut')collecting=work;
  try{await work}finally{collecting=undefined;transferring=false}
}

async function transfer(command:TagCommand,target:HTMLElement|undefined,explicitTags:boolean){
  const picked=selectedTags();
  const ids=picked.map(tagId);
  const headingOnly=picked.filter(node=>!node.dataset.block&&headingOnlyAction(tagId(node))).map(tagId);
  const doc=sessionState.currentState?.activeDocumentId;
  const clip=sessionState.currentState?.tagClipboard;
  const gap=command==='paste'?selectionInsertionPoint(target,clip?.cut&&clip.source===doc?clip.ids:undefined):undefined;
  if(command==='paste'&&!gap)return;
  try{
    if(command==='paste'&&!explicitTags){
      const generation=sessionState.generation;
      const useTags=await api.tagClipboardCurrent();
      if(generation!==sessionState.generation||doc!==sessionState.currentState?.activeDocumentId||
        sessionState.currentState?.layout.activeView!=='document'||isBrowseMode()||document.querySelector('dialog[open]'))return;
      if(!useTags){await api.paste();return}
    }
    if(!await draftsReady()||doc!==sessionState.currentState?.activeDocumentId)return;
    const point=command==='paste'?editorPoint():undefined;
    const commit=beginEdit();
    const res=await api.edit(command==='paste'?{action:'pasteTags',at:gap?.section?.id,after:gap?.after}:
      command==='cancel'?{action:'cancelCut'}:{action:'collectTags',ids,cut:command==='cut',headingOnly,
        folded:ids.some(id=>folded.has(id))?[...folded]:undefined});
    const error=()=>tip(res.message??'Cannot transfer tags.');
    if(command==='paste'){
      if(!commit(res,{
        before:point,
        prepare:()=>{
          (document.activeElement as HTMLElement)?.blur();
          revealTransfer(res,gap?.unfold);
        },
        settle:()=>selectInserted(res.insertedTags,false)
      },{error}))return;
      tip('Tags pasted · Ctrl+Z to undo');
    }else{
      if(!commit(res,{patch:paintClipboard},{error}))return;
      if(command==='copy'&&doc&&ids.length===1&&picked[0]?.classList.contains('image')&&!picked[0].querySelector('.image-placeholder')){
        const block=res.state.sections.find(s=>s.id===picked[0]!.closest<HTMLElement>('[data-section]')?.dataset.section)?.blocks.find(b=>b.id===ids[0]);
        if(!block||!await copyImage(doc,block)){tip('Tag copied. Could not copy the image to Windows.');return}
        tip('Image and Tag copied');return true;
      }
      if(command!=='cancel')tip(pick(
        ids.length+(ids.length===1?' tag':' tags')+(command==='cut'?' ready to move · Ctrl+V to paste · Esc to cancel':' copied · Ctrl+V to paste'),
        '已'+(command==='cut'?'剪切 ':'复制 ')+ids.length+' 个标签 · Ctrl+V 粘贴'+(command==='cut'?' · Esc 取消':''),
      ));
    }
    return true;
  }catch{tip('Could not transfer tags. Check the document and try again.')}
}

export function bindInteractionClipboard(){
  el('paste-tags').onclick=()=>void tagCommand('paste',undefined,true);
  document.addEventListener('keydown',event=>{
    if(event.isComposing||event.altKey||document.querySelector('dialog[open]')||sessionState.currentState?.layout.activeView!=='document')return;
    const target=event.target;
    if(!(target instanceof Element)||target.closest('input,textarea,select,[contenteditable],.image-slot,#find-panel'))return;
    const browse=isBrowseMode();
    if(browse){
      if(event.defaultPrevented||event.metaKey||event.shiftKey)return;
      if(!event.ctrlKey){
        if(interaction.ids.size&&['ArrowUp','ArrowDown'].includes(event.key)){
          event.preventDefault();stepTag(event.key==='ArrowDown');
        }
        return;
      }
      const key=event.key.toLowerCase();
      if(key!=='a'&&key!=='c')return;
      if(key==='a'&&!interaction.ids.size){
        event.preventDefault();
        if(event.repeat)return;
        const selection=window.getSelection();
        const cards=docView?.querySelectorAll('.adcn-section-card:not([hidden])');
        selection?.removeAllRanges();
        if(selection&&cards?.length){
          const range=document.createRange();
          range.setStartBefore(cards[0]!);
          range.setEndAfter(cards[cards.length-1]!);
          selection.addRange(range);
        }
        return;
      }
      // Selected Tags use the same copy and select-all commands in both modes.
    }
    if(event.key==='Escape'&&sessionState.currentState.tagClipboard?.cut){void tagCommand('cancel');return}
    if(!event.ctrlKey||event.metaKey||event.shiftKey)return;
    const key=event.key.toLowerCase();
    if(key==='a'&&sessionState.currentState.activeDocumentId&&(browse||!isDocReadOnly())){
      // Text fields keep native Select All. The table owns its cell range.
      if(event.defaultPrevented||target.closest('[data-address],.adcn-table'))return;
      event.preventDefault();
      if(event.repeat||interaction.mode!=='Selected'||(contextMenuEl&&!contextMenuEl.hidden))return;
      const nodes=tagNodes().filter(n=>!n.closest('[hidden]'));
      const last=nodes.at(-1);
      if(!last)return;
      window.getSelection()?.removeAllRanges();
      if(!interaction.selectAll(nodes.map(tagId)))return;
      syncTagSelection(last.closest<HTMLElement>('.adcn-section-card')!.dataset.section!,last.dataset.block);
      return;
    }
    if(key==='m'&&sessionState.currentState.activeDocumentId&&!isDocReadOnly()){
      const selected=selectedTags();
      if(!canMergeText(selected))return;
      event.preventDefault();
      if(!event.repeat){
        hideContextMenu();
        void reshapeTextTags(sessionState.currentState.activeDocumentId,selected.map(tagId),true);
      }
    }else if(key==='v'&&!event.defaultPrevented){
      if(sessionState.currentState.tagClipboard||collecting){
        event.preventDefault();if(!event.repeat)void tagCommand('paste');
      }else{
        const placeholder=selectedImagePlaceholder();
        if(placeholder){
          event.preventDefault();if(!event.repeat)void fillImagePlaceholder(placeholder,false);
        }
      }
    }else if((key==='c'||key==='x')&&selectedTags().length&&!window.getSelection()?.toString()){
      event.preventDefault();if(!event.repeat)void tagCommand(key==='c'?'copy':'cut');
    }
  });
}
