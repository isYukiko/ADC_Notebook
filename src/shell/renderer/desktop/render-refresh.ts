import type {DesktopViewStateLike} from './contracts.js';
import {renderButton, savingEquations} from './core-view-state.js';
import {beginEdit} from './editor-commit.js';
import {
  createEquationContent,
  displaySizes,
  formulaBlocks,
  formulaHtml
} from './render-math.js';
import {renderedBlocks} from './render-reuse.js';
import {api, docView, isBrowseMode, pick, sessionState, win} from './runtime.js';
import {tip} from './ui-dialogs.js';
import {updateChromeFromState} from './ui-status.js';

export function refreshEquationViews(state:DesktopViewStateLike){
  formulaHtml.clear();
  const math=new Map(state.sections.flatMap(s=>s.blocks.filter(b=>b.kind==='math').map(b=>[b.id,b] as const)));
  for(const node of docView!.querySelectorAll<HTMLElement>('.adcn-block-item.math')){
    const block=math.get(node.dataset.block!);
    if(!block)continue;
    renderedBlocks.set(node,block);
    if(formulaBlocks.has(node))formulaBlocks.set(node,block);
    // Pending equations already have a viewport observer. It will read the
    // latest block and wrap setting when the equation becomes visible.
    if(node.classList.contains('math-pending'))continue;
    const content=node.querySelector<HTMLElement>(':scope > .equation-content');
    if(content){
      displaySizes.unobserve(content);
      content.replaceWith(createEquationContent(block));
    }
  }
}

export async function resaveEquations(id:string){
  if(savingEquations.has(id))return;
  savingEquations.add(id);
  renderButton.disabled=true;
  try{
    const commit=beginEdit();
    const result=await api.resaveEquations(id);
    if(sessionState.currentState?.activeDocumentId!==id||sessionState.currentState.layout.activeView!=='document')return;
    if(!commit(result,{patch:()=>{
      refreshEquationViews(result.state);
      updateChromeFromState(result.state);
    }},{error:()=>{
      updateChromeFromState(result.state);
      if(!result.state.lastError)tip(result.message??'Could not re-render document.');
    }}))return;
    const count=result.saved??0;
    tip(pick('Equations refreshed: '+count,'已刷新公式：'+count)+(result.skipped?pick(' · Skipped: ',' · 跳过：')+result.skipped:''));
  }catch{tip('Could not re-render document.')}
  finally{savingEquations.delete(id);renderButton.disabled=isBrowseMode()||savingEquations.has(sessionState.currentState?.activeDocumentId??'')}
}

export async function refreshAndRender(): Promise<void> {
  const commit=beginEdit('transition');
  commit({ok:true,state:await api.getState()});
}

export function exposeDesktopHooks(){
  win.__adcnRenderFromMain = refreshAndRender;
}
