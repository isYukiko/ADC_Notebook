import {DesktopViewStateLike} from './contracts.js';
import {renderButton} from './interaction-browse.js';
import {renderState} from './render-document.js';
import {
  equationHtml,
  formulaBlocks,
  formulaHtml,
  mathSizes,
  mountMath,
  nearbyMath,
  updateDisplayMath
} from './render-math.js';
import {renderedBlocks} from './render-reuse.js';
import {api, docView, isBrowseMode, pick, sessionState, win} from './runtime.js';
import {tip} from './ui-dialogs.js';
import {updateChromeFromState} from './ui-status.js';

export const savingEquations=new Set<string>();

export function refreshEquationViews(state:DesktopViewStateLike){
  formulaHtml.clear();mathSizes.clear();
  for(const preview of docView!.querySelectorAll('.adcn-rich-preview:has([data-display-tex])'))updateDisplayMath(preview);
  const math=new Map(state.sections.flatMap(s=>s.blocks.filter(b=>b.kind==='math').map(b=>[b.id,b] as const)));
  for(const node of docView!.querySelectorAll<HTMLElement>('.adcn-block-item.math')){
    const block=math.get(node.dataset.block!);
    if(!block)continue;
    renderedBlocks.set(node,block);
    if(formulaBlocks.has(node))formulaBlocks.set(node,block);
    const content=node.querySelector<HTMLElement>(':scope > .equation-content');
    if(content)content.innerHTML=equationHtml(block);
    else{
      mountMath(node);
      nearbyMath.unobserve(node);
      nearbyMath.observe(node);
    }
  }
}

export async function resaveEquations(id:string){
  if(savingEquations.has(id))return;
  savingEquations.add(id);
  renderButton.disabled=true;
  try{
    const result=await api.resaveEquations(id);
    if(sessionState.currentState?.activeDocumentId!==id||sessionState.currentState.layout.activeView!=='document'||result.state.activeDocumentId!==id)return;
    if(!result.ok){updateChromeFromState(result.state);if(!result.state.lastError)tip(result.message??'Could not re-render document.');return}
    const state=result.state;
    const revision=(s:DesktopViewStateLike)=>s.documents.find(d=>d.id===id)?.revision??0;
    if(revision(sessionState.currentState)>revision(state))return;
    sessionState.currentState=state;
    refreshEquationViews(state);
    updateChromeFromState(state);
    {
      const count=result.saved??0;
      tip(pick('Equations refreshed: '+count,'已刷新公式：'+count)+(result.skipped?pick(' · Skipped: ',' · 跳过：')+result.skipped:''));
    }
  }catch{tip('Could not re-render document.')}
  finally{savingEquations.delete(id);renderButton.disabled=isBrowseMode()||savingEquations.has(sessionState.currentState?.activeDocumentId??'')}
}

export async function refreshAndRender(): Promise<void> {
  const state = await api.getState();
  renderState(state);
}

export function exposeDesktopHooks(){
  win.__adcnRenderFromMain = refreshAndRender;
}
