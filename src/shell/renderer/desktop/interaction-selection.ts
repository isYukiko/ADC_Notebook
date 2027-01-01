import {renderedBlocks} from './render-reuse.js';
import {mergeableText} from '../../../tags/identity.js';
import {browseState, folded} from './core-view-state.js';
import {requestModeUpdate} from './interaction-focus.js';
import {el, interaction, isBrowseMode, pick, sessionState} from './runtime.js';
import {tip} from './ui-dialogs.js';
import {syncFileSelection} from './ui-file-list.js';
import {showRightTab} from './ui-sidebar.js';

export const tagNodes=()=>Array.from(document.querySelectorAll<HTMLElement>('#doc-view .adcn-section-card:not(.preamble),#doc-view .adcn-block-item'));

export const tagId=(node:HTMLElement)=>node.dataset.block??node.dataset.section!;

export const canMergeText=(nodes:HTMLElement[])=>nodes.length>1&&nodes.every(node=>{
  const block=renderedBlocks.get(node);
  return !!block&&mergeableText(block);
});

export const selectedTags=()=>interaction.ids.size?tagNodes().filter(node=>interaction.ids.has(tagId(node))&&!node.closest('[hidden]')):[];

export function pruneHiddenSelection(){
  if(!interaction.ids.size)return;
  const visible=selectedTags();
  if(visible.length===interaction.ids.size)return;
  if(!visible.length){clearCanvasSelection();return}
  interaction.retain(new Set(visible.map(tagId)));
  const primary=visible.find(n=>tagId(n)===(interaction.block??interaction.section))??visible.at(-1)!;
  if(!interaction.anchor)interaction.setAnchor(tagId(primary));
  interaction.pressed=null;
  syncTagSelection(primary.closest<HTMLElement>('.adcn-section-card')!.dataset.section!,primary.dataset.block);
}

export function syncOutlineSelection(){
  syncFileSelection();
  document.querySelectorAll<HTMLElement>('.adcn-outline-item').forEach(n=>n.classList.toggle('picked',interaction.ids.has(n.dataset.section!)));
}

export function paintSelection(){
  for(const node of tagNodes()){
    const id=tagId(node);
    node.classList.toggle('picked',interaction.ids.has(id));
    if(node.classList.contains('table'))node.classList.toggle('table-tag-picked',interaction.ids.has(id));
  }
  syncOutlineSelection();requestModeUpdate();
}

export function clearSelection(){
  if(interaction.ids.size){
    for(const node of document.querySelectorAll('#doc-view .picked,#doc-view .table-tag-picked,#outline-list .picked'))
      node.classList.remove('picked','table-tag-picked');
  }
  interaction.escape();syncFileSelection();requestModeUpdate();
}

type SelectionView=(id:string,revealProperties?:boolean)=>void;

export let selectCard:SelectionView;

export function bindSelectionView(view:SelectionView){selectCard=view}

export function syncTagSelection(section:string,block?:string){
  interaction.host=null;interaction.block=block??null;
  selectCard(section,interaction.ids.has(block??section));
  paintSelection();
  const count=interaction.ids.size;
  if(count>1&&!isBrowseMode())tip(pick(count+' tags selected · Drag to move · Ctrl+drag to copy · Delete to remove','已选中 '+count+' 个标签 · 拖动移动 · Ctrl+拖动复制 · Delete 删除'));
}

export function paintClipboard(){
  const clip=sessionState.currentState?.tagClipboard;
  const paste=el('paste-tags');
  paste.hidden=!clip||sessionState.currentState?.layout.activeView!=='document'||isBrowseMode();
  const ids=new Set(clip?.cut&&clip.source===sessionState.currentState?.activeDocumentId?clip.ids:[]);
  tagNodes().forEach(node=>node.classList.toggle('pending-cut',ids.has(tagId(node))));
  if(clip)paste.textContent=pick((clip.cut?'Move ':'Paste ')+clip.count+(clip.count===1?' tag':' tags'),(clip.cut?'移动 ':'粘贴 ')+clip.count+' 个标签');
}

export function clearCanvasSelection(){
  if(isBrowseMode())browseState.browseReturn=undefined;
  clearSelection();
  interaction.block=null;
  interaction.host=null;
  showRightTab(true);
}

export const headingOnlyAction=(id:string)=>!folded.has(id);
