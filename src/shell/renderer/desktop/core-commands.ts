import type {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {draftsReady} from './core-draft-queue.js';
import {rememberAfter, rememberBefore} from './core-history-log.js';
import {folded, tagFilter} from './core-view-state.js';
import {type CellDelta, type InsertionFocus, renderState} from './editor-store.js';
import {selectCanvasTag} from './interaction-navigation.js';
import {type EditorPoint, editorPoint, tagPoint} from './interaction-point.js';
import {resumePanel} from './interaction-restore.js';
import {clearSelection} from './interaction-selection.js';
import {documentBlocks} from './render-reuse.js';
import {interaction, isBrowseMode, sessionState} from './runtime.js';
import {panelState, tip} from './ui-dialogs.js';
import {syncSidebars} from './ui-sidebar.js';
import {updateChromeFromState} from './ui-status.js';

export type ActionResult=DesktopCommandResultLike & {
  cellDelta?:CellDelta;
  insertionFocus?:InsertionFocus;
  selectInserted?:string;
  prepare?:()=>void;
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
  const request=sessionState.begin();
  const res=await action();
  if(!sessionState.accept(request,res.state))return;
  if(!res.ok){updateChromeFromState(res.state);if(res.message&&!res.state.lastError)tip(res.message);return}
  const state=res.state;
  sessionState.patch(state);
  syncSidebars(state,state.layout.activeView==='home');
  updateChromeFromState(state);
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

export const commitEdit=EditorTransaction.create<ActionResult,DesktopViewStateLike,EditorPoint>({
  current:()=>sessionState.currentState?.activeDocumentId,
  record:rememberBefore,
  render:res=>renderState(res.state,res.cellDelta,res.insertionFocus),
  finish:rememberAfter
});

export function runAction(actionFn:()=>Promise<ActionResult>,insertSection?:string,record=true,
    insertion?:InsertOrigin){
  return execute('local',actionFn,record,insertSection,insertion);
}

// Only navigation and project commands can replace the active document.
export function runTransition(actionFn:()=>Promise<ActionResult>){
  return execute('transition',actionFn,true);
}

async function execute(mode:'local'|'transition',actionFn:()=>Promise<ActionResult>,record:boolean,
    insertSection?:string,insertion?:InsertOrigin){
  const generation=sessionState.generation;
  if(!await draftsReady()||generation!==sessionState.generation)return false;
  sessionState.setStatusNote('');
  const point=record?(insertion?.origin??editorPoint()):undefined;
  const request=sessionState.begin();
  const res = await actionFn();
  if(!sessionState.accept(request,res.state,mode))return false;
  if(!res.ok){
    updateChromeFromState(res.state);
    if(res.message&&!res.state.lastError)tip(res.message);
    return false;
  }
  commitAction(res,insertSection,point,insertion);
  return true;
}

export function commitAction(res:ActionResult,insertSection?:string,point?:EditorPoint,insertion?:InsertOrigin){
  commitEdit(res,point,{
    prepare:()=>{
      res.prepare?.();
      if(insertSection)revealInsertion(res.state,insertSection);
    },
    settle:()=>{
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
  });
}
