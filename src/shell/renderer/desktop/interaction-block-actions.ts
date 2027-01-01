import {revealInsertion} from './core-commands.js';
import {beginEdit} from './editor-commit.js';
import {draftsReady} from './core-draft-queue.js';
import {shortcutHints} from './core-shortcuts.js';
import {wireSheetDrag} from './interaction-drag-source.js';
import {editorPoint} from './interaction-point.js';
import {clearSelection, paintSelection, selectCard, syncTagSelection, tagId, tagNodes} from './interaction-selection.js';
import {api, pagePane, interaction, isBrowseMode, isDocReadOnly, pick, sessionState} from './runtime.js';
import {button, tip} from './ui-dialogs.js';
import {expandPath} from './ui-folding.js';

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

export function selectInserted(ids?:string[],reveal=true){
  interaction.replace(ids??[]);
  const inserted=interaction.ids;
  const nodes=tagNodes().filter(node=>inserted.has(tagId(node)));
  paintSelection();
  const first=nodes[0];
  if(first){
    interaction.setAnchor(tagId(first));
    const card=first.closest<HTMLElement>('.adcn-section-card')!;
    if(reveal)expandPath(card);
    interaction.block=first.dataset.block??null;selectCard(card.dataset.section!);
    ViewportController.reveal(first,pagePane);
  }
}

export async function reshapeTextTags(documentId:string,ids:string[],merge:boolean){
  if(isDocReadOnly()||!await draftsReady()||sessionState.currentState?.activeDocumentId!==documentId)return;
  const point=editorPoint();
  const commit=beginEdit();
  const result=await api.edit({action:merge?'mergeText':'splitText',documentId,ids});
  commit(result,{
    before:point,
    prepare:()=>{clearSelection();interaction.block=ids[0]!},
    settle:()=>selectInserted([ids[0]!])
  },{error:()=>tip(result.message??'Could not update Text tags.')});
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
  const commit=beginEdit();
  const result=await api.edit({action:'dragBlocks',ids,section,index,copy});
  commit(result,{before:point,prepare:()=>revealInsertion(result.state,section),
    settle:()=>selectInserted(result.insertedTags,false)},
    {error:()=>tip(result.message??'Cannot drop here.')});
}

export function pickTag(node:HTMLElement,section:string,block?:string){
  interaction.replace([tagId(node)]);
  paintSelection();
  interaction.host=null;
  interaction.block=block??null;
  selectCard(section,true);
}

export function addSelectionBar(node:HTMLElement,section:string,block?:string){
  const label=block?pick('Select block','选择内容块'):pick('Select heading · Collapse to include contents','选择标题 · 折叠后包含下级内容');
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
