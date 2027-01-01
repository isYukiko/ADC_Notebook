import type {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {draftsReady} from './core-draft-queue.js';
import {enqueueTransition, historyKey, viewHistory} from './core-history-log.js';
import {beginEdit, type CommitEdit} from './editor-commit.js';
import {folded, tagFilter} from './core-view-state.js';
import type {CellDelta, InsertionFocus} from './editor-store.js';
import {selectCanvasTag} from './interaction-navigation.js';
import {type EditorPoint, editorPoint, tagPoint} from './interaction-point.js';
import {resumePanel} from './interaction-restore.js';
import {clearSelection} from './interaction-selection.js';
import {documentBlocks, documentCards} from './render-reuse.js';
import {interaction, isBrowseMode, sessionState} from './runtime.js';
import {panelState, tip} from './ui-dialogs.js';
import {syncSidebars} from './ui-sidebar.js';
import {paintHomeDrafts, updateChromeFromState} from './ui-status.js';

export type ActionResult=DesktopCommandResultLike & {
  cellDelta?:CellDelta;
  insertionFocus?:InsertionFocus;
  selectInserted?:string;
  prepare?:()=>void;
  settle?:()=>void;
};

type InsertOrigin={origin?:EditorPoint;panel?:{index?:number}};

export function focusResult(result:DesktopCommandResultLike,draftKey:string,caret:InsertionFocus['caret']=0){
  return {...result,insertionFocus:{draftKey,caret}};
}

export function focusHeading(result:DesktopCommandResultLike,id:string,caret:InsertionFocus['caret'],unfold?:string){
  return {...focusResult(result,'title:'+id,caret),prepare:()=>revealInsertion(result.state,id,{heading:true,unfold})};
}

export function insertedField(result:DesktopCommandResultLike,section:string,index?:number,selectOnly=false):ActionResult{
  const block=result.ok&&result.state.sections.find(s=>s.id===section)?.blocks.at(index??-1);
  if(!block)return result;
  if(selectOnly)return {...result,selectInserted:block.id};
  return block.kind==='code'?focusResult(result,'code:'+block.id,block.text.length):focusResult(result,'blk:'+block.id);
}

// Saving and toggling panels do not change document contents.
export async function updateWorkspace(action:()=>Promise<DesktopCommandResultLike>){
  const generation=sessionState.generation;
  if(!await draftsReady()||generation!==sessionState.generation)return;
  const commit=beginEdit();
  const res=await action();
  commit(res,{patch:()=>{
    syncSidebars(res.state,res.state.layout.activeView==='home');
    if(res.state.layout.activeView==='home')paintHomeDrafts();
    updateChromeFromState(res.state);
  }},{error:()=>reportFailure(res)});
}

function reportFailure(res:DesktopCommandResultLike){
  updateChromeFromState(res.state);
  if(res.message&&!res.state.lastError)tip(res.message);
}

// A cut can reparent the anchor. Find the actual owner of the first transferred tag.
export function revealTransfer(result:DesktopCommandResultLike,unfold?:string){
  const id=result.insertedTags?.[0];
  if(!id)return;
  const section=result.state.sections.find(s=>s.id===id||s.blocks.some(b=>b.id===id));
  if(section)revealInsertion(result.state,section.id,{heading:section.id===id,unfold,closed:result.insertedFolded});
}

// Resolve the path in the committed order before rendering can prune hidden selections.
export function revealInsertion(state:DesktopViewStateLike,section:string,
    {heading,unfold,closed}:{heading?:boolean;unfold?:string;closed?:string[]}={}){
  if(state.activeDocumentId!==sessionState.currentState?.activeDocumentId)return;
  clearSelection();
  interaction.host=null;
  interaction.block=null;
  interaction.section=section;
  closed?.forEach(id=>folded.add(id));
  if(!folded.size&&!tagFilter.size)return;
  tagFilter.clear();
  const expanded:string[]=[];
  // A peer dropped after a folded section is outside that section's ancestor path.
  if(unfold&&unfold!==section&&folded.delete(unfold))expanded.push(unfold);
  let i=state.sections.findIndex(s=>s.id===section);
  // A heading is visible even when its own subtree is folded. A block needs its owner open.
  let level=heading?state.sections[i]?.level??0:Infinity;
  for(;i>=0&&folded.size&&level>1;i--){
    const item=state.sections[i]!;
    if(item.level>=level)continue;
    if(folded.delete(item.id))expanded.push(item.id);
    level=item.level;
  }
  const tx=state.historyCursor?.undo;
  if((expanded.length||closed?.length)&&tx&&tx!==sessionState.currentState?.historyCursor?.undo){
    const entry=viewHistory.get(historyKey(state,tx));
    if(entry){entry.expanded=expanded;entry.closed=closed}
  }
}

export function insertFromPanel(section:string,index:number|undefined,action:()=>Promise<ActionResult>){
  return runAction(action,section,true,{panel:{index},origin:panelState.panelReturn});
}

export function runAction(actionFn:()=>Promise<ActionResult>,insertSection?:string,record=true,
    insertion?:InsertOrigin){
  return execute('local',actionFn,record,insertSection,insertion);
}

// Only navigation and project commands can replace the active document.
export function runTransition(actionFn:()=>Promise<ActionResult>){
  return enqueueTransition(()=>execute('transition',actionFn,true));
}

async function execute(mode:'local'|'transition',actionFn:()=>Promise<ActionResult>,record:boolean,
    insertSection?:string,insertion?:InsertOrigin){
  const generation=sessionState.generation;
  if(!await draftsReady()||generation!==sessionState.generation)return false;
  sessionState.setStatusNote('');
  const point=record?(insertion?.origin??editorPoint()):undefined;
  const commit=beginEdit(mode);
  const res=await actionFn();
  return commitAction(commit,res,insertSection,point,insertion);
}

export function commitAction(commit:CommitEdit,res:ActionResult,insertSection?:string,point?:EditorPoint,insertion?:InsertOrigin,
    error=()=>reportFailure(res)){
  return commit(res,{
    before:point,render:res,
    prepare:()=>{
      res.prepare?.();
      if(insertSection&&res.code!=='CANCELED')revealInsertion(res.state,insertSection);
    },
    settle:()=>{
      res.settle?.();
      if(res.selectInserted&&!isBrowseMode()){
        const node=documentBlocks.get(res.selectInserted)??documentCards.get(res.selectInserted);
        if(node)selectCanvasTag(node);
      }
      if(insertion?.panel&&!res.insertionFocus&&insertion.origin===panelState.panelReturn){
        const blocks=res.state.sections.find(s=>s.id===insertSection)?.blocks;
        const id=blocks?.at(insertion.panel.index??-1)?.id;
        if(id)resumePanel(tagPoint(res.state,id),false);
      }
    }
  },{error});
}
