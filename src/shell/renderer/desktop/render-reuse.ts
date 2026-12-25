import {DesktopViewStateLike, ViewBlock} from './contracts.js';
import {historyKey} from './core-history.js';
import {formulaBlocks, mathMeasure, mathSizes, mountMath, nearbyMath} from './render-math.js';
import {docView} from './runtime.js';

export const wordCounts=new WeakMap<HTMLElement,number>();

export type SectionView=DesktopViewStateLike['sections'][number];

export type HeadingView=Omit<SectionView,'blocks'>;

export const renderedHeadings=new WeakMap<HTMLElement,HeadingView>();

export type TablePatch=false|'cells'|'tracks';

export type CellDelta={block:string;keys:string[];checkResults:boolean};

export const tablePatches=new WeakMap<HTMLElement,(next:ViewBlock,delta?:CellDelta)=>TablePatch>();

// Undo and redo touch the same addresses. Bound both transaction count and retained keys.
export const cellHistory=new Map<string,CellDelta>();

export function rememberCells(state:DesktopViewStateLike,delta:CellDelta){
  const tx=state.historyCursor?.undo,doc=state.activeDocumentId;
  if(!doc||!tx)return;
  const id=historyKey(doc,tx);
  if(delta.keys.length>2048||cellHistory.has(id)){
    cellHistory.delete(id);
    return;
  }
  cellHistory.set(id,delta);
  if(cellHistory.size>128)cellHistory.delete(cellHistory.keys().next().value!);
}

export const renderedBlocks=new WeakMap<HTMLElement,ViewBlock>();

export const renderTokens=new WeakMap<ViewBlock,number>();

export const documentBlocks=new Map<string,HTMLElement>();

export const documentCards=new Map<string,HTMLElement>();

export const cardOrder=new WeakMap<HTMLElement,string[]>();

export function sameSurvivors(card:HTMLElement,blocks:ViewBlock[]){
  const before=cardOrder.get(card);
  if(!before)return false;
  let i=0;
  for(const block of blocks){
    if(!documentBlocks.has(block.id))continue;
    while(i<before.length&&!documentBlocks.has(before[i]!))i++;
    if(before[i++]!==block.id)return false;
  }
  return true;
}

export const renderStateFlags={
  lastSelection: new Set<string>(),
  lastFilter: false,
};

export function forgetBlock(node:HTMLElement){
  if(formulaBlocks.has(node)){
    nearbyMath.unobserve(node);mathMeasure.unobserve(node);
    mathSizes.delete(node.dataset.block!);
  }
  node.remove();
}

export function reuseBlock(node:HTMLElement,block:ViewBlock,deferMath:boolean,delta?:CellDelta){
  const prior=renderedBlocks.get(node);
  if(block.kind==='math'&&formulaBlocks.has(node)!==deferMath){
    if(!prior||!sameView({...prior,html:''},{...block,html:''}))return false;
    node.classList.toggle('windowed-math',deferMath);
    if(deferMath){
      formulaBlocks.set(node,block);
      nearbyMath.observe(node);mathMeasure.observe(node);
    }else{
      nearbyMath.unobserve(node);mathMeasure.unobserve(node);
      formulaBlocks.set(node,block);mountMath(node);formulaBlocks.delete(node);
      mathSizes.delete(block.id);
    }
    renderedBlocks.set(node,block);
    return true;
  }
  const token=renderTokens.get(block);
  if(prior&&token!==undefined&&renderTokens.get(prior)===token)return true;
  if(delta?.block===block.id)return !!tablePatches.get(node)?.(block,delta);
  if(sameView(prior,block)){
    renderedBlocks.set(node,block);
    return true;
  }
  return !!tablePatches.get(node)?.(block);
}

// IPC returns fresh plain objects. Compare only what's needed, without serializing HTML.
export function sameView(a:unknown,b:unknown):boolean{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameView(v,b[i]));
  if(Array.isArray(b))return false;
  const left=a as Record<string,unknown>,right=b as Record<string,unknown>;
  for(const key in left)if(!sameView(left[key],right[key]))return false;
  for(const key in right)if(!(key in left))return false;
  return true;
}

export function bindBlockInvalidation(){
  docView!.addEventListener('input',event=>{
    const node=(event.target as Element).closest<HTMLElement>('.adcn-block-item,.adcn-section-card');
    if(node){wordCounts.delete(node);renderedHeadings.delete(node);renderedBlocks.delete(node)}
  },true);
}
