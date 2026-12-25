import {commitEdit} from './core-commands.js';
import {draftsReady} from './core-drafts.js';
import {wireSheetDrag} from './interaction-drag.js';
import {editorPoint, requestModeUpdate} from './interaction-focus.js';
import {clearCanvasSelection} from './interaction-selection-events.js';
import {api, el, interaction, isBrowseMode, isDocReadOnly, pick, sessionState} from './runtime.js';
import {button, tip} from './ui-dialogs.js';
import {syncFileSelection} from './ui-outline.js';
import {selectCard} from './ui-properties.js';
import {expandPath} from './ui-search.js';
import {shortcutHints} from './ui-shortcuts.js';

export const tagNodes=()=>Array.from(document.querySelectorAll<HTMLElement>('#doc-view .adcn-section-card:not(.preamble),#doc-view .adcn-block-item'));

export const tagId=(node:HTMLElement)=>node.dataset.block??node.dataset.section!;

export const canMergeText=(nodes:HTMLElement[])=>nodes.length>1&&nodes.every(n=>n.classList.contains('paragraph'));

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

export function selectTag(event:MouseEvent,node:HTMLElement,section:string,block?:string){
  window.getSelection()?.removeAllRanges();
  event.stopPropagation();
  if(interaction.pressed&&event.ctrlKey&&!event.shiftKey){
    const active=document.activeElement;
    if(active instanceof HTMLTextAreaElement)active.blur();
  }
  interaction.select(tagId(node),event.shiftKey,event.ctrlKey||event.metaKey,start=>{
    const visible=tagNodes().filter(n=>!n.closest('[hidden]'));
    const from=visible.find(n=>tagId(n)===start);
    if(!from)return [];
    const nodes=visible.filter(n=>!!from.dataset.block!==!!block||!!n.dataset.block===!!block);
    const a=nodes.indexOf(from),b=nodes.indexOf(node);
    return b<0?[]:nodes.slice(Math.min(a,b),Math.max(a,b)+1).map(tagId);
  });
  syncTagSelection(section,block);
}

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

export function selectInserted(ids?:string[]){
  interaction.replace(ids??[]);
  const inserted=interaction.ids;
  const nodes=tagNodes().filter(node=>inserted.has(tagId(node)));
  paintSelection();
  const first=nodes[0];
  if(first){
    interaction.setAnchor(tagId(first));
    const card=first.closest<HTMLElement>('.adcn-section-card')!;
    expandPath(card);interaction.block=first.dataset.block??null;selectCard(card.dataset.section!);
    ViewportController.reveal(first);
  }
}

export async function reshapeTextTags(documentId:string,ids:string[],merge:boolean){
  if(isDocReadOnly()||!await draftsReady()||sessionState.currentState?.activeDocumentId!==documentId)return;
  const point=editorPoint();
  const result=await api.edit({action:merge?'mergeText':'splitText',documentId,ids});
  if(sessionState.currentState?.activeDocumentId!==documentId)return;
  if(!result.ok){tip(result.message??'Could not update Text tags.');return}
  commitEdit(result,point,{
    prepare:()=>{clearSelection();interaction.block=ids[0]!},
    settle:()=>selectInserted([ids[0]!])
  },documentId);
}

export async function dropBlocks(ids:string[],section:string,before:string|null,copy:boolean){
  if(isBrowseMode())return;
  const doc=sessionState.currentState?.activeDocumentId;
  if(!await draftsReady()||doc!==sessionState.currentState?.activeDocumentId)return;
  const blocks=sessionState.currentState?.sections.find(s=>s.id===section)?.blocks??
    (section==='intro-'+doc?[]:undefined);
  if(!blocks)return;
  const index=EditorCommands.insertionIndex(blocks,before);
  if(index<0)return;
  const point=editorPoint();
  const result=await api.edit({action:'dragBlocks',ids,section,index,copy});
  if(!result.ok){tip(result.message??'Cannot drop here.');return}
  commitEdit(result,point,{settle:()=>selectInserted(result.insertedTags)},doc);
}

export function pickTag(node:HTMLElement,section:string,block?:string){
  interaction.replace([tagId(node)]);
  paintSelection();
  interaction.host=null;
  interaction.block=block??null;
  selectCard(section,true);
}

export function addSelectionBar(node:HTMLElement,section:string,block?:string){
  const label=block?pick('Select block','选择内容块'):pick('Select heading and its contents','选择标题及其内容');
  const bar=button(node,'',()=>{},'tag-bar',label+shortcutHints(pick(' · Ctrl+click to toggle · Shift+click for range · Delete to remove',' · Ctrl 点击多选 · Shift 连选 · Delete 删除')));
  bar.setAttribute('aria-label',label);
  bar.onclick=event=>selectTag(event,node,node.closest<HTMLElement>('.adcn-section-card')?.dataset.section??section,block);
  bar.title+=pick(' · Drag to move · Ctrl+drag to copy',' · 拖动移动 · Ctrl+拖动复制');
  const gutter=document.createElement('span');
  gutter.className='tag-gutter';
  gutter.setAttribute('aria-hidden','true');
  gutter.onclick=bar.onclick;
  node.append(gutter);
  for(const target of [bar,gutter])wireSheetDrag(target,block?'block':'heading',block??section);
}
