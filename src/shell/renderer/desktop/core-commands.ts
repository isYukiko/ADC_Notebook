import type {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {draftsReady} from './core-draft-queue.js';
import {enqueueTransition} from './core-history-log.js';
import {beginEdit, type CommitEdit} from './editor-commit.js';
import {folded, tagFilter} from './core-view-state.js';
import type {CellDelta, InsertionFocus} from './editor-store.js';
import {selectCanvasTag} from './interaction-navigation.js';
import {type EditorPoint, editorPoint, tagPoint} from './interaction-point.js';
import {resumePanel} from './interaction-restore.js';
import {clearSelection} from './interaction-selection.js';
import {documentBlocks} from './render-reuse.js';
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

export function focusHeading(result:DesktopCommandResultLike,id:string,caret:InsertionFocus['caret']){
  return {...focusResult(result,'title:'+id,caret),prepare:()=>revealInsertion(result.state,id)};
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

// Only a successful insert consumes the anchor and reveals its destination.
export function revealInsertion(state:DesktopViewStateLike,section:string){
  if(state.activeDocumentId!==sessionState.currentState?.activeDocumentId)return;
  clearSelection();
  interaction.host=null;
  interaction.block=null;
  interaction.section=section;
  if(!folded.size&&!tagFilter.size)return;
  tagFilter.clear();
  let i=state.sections.findIndex(s=>s.id===section),level=Infinity;
  for(;i>=0;i--){
    const item=state.sections[i]!;
    if(item.level<level){folded.delete(item.id);level=item.level}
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
      if(insertSection)revealInsertion(res.state,insertSection);
    },
    settle:()=>{
      res.settle?.();
      if(res.selectInserted&&!isBrowseMode()){
        const node=documentBlocks.get(res.selectInserted);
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
