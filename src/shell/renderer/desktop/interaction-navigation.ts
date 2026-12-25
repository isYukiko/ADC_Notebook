import {selectCard, syncTagSelection, tagId, tagNodes} from './interaction-selection.js';
import {spread} from './render-zoom.js';
import {docView, el, interaction, sessionState} from './runtime.js';
import {expandPath} from './ui-folding.js';

export function jumpTo(target:HTMLElement,block:'start'|'center'){
  ViewportController.navigate(target,block,!!docView?.classList.contains('large-doc')&&!spread);
}

export function jumpToSection(id:string){
  const card=Array.from(document.querySelectorAll<HTMLElement>('.adcn-section-card')).find(c=>c.dataset.section===id);
  if(card)jumpTo(card,'start');
}

export function reveal(id:string) {
  const card=docView?.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(id)+'"]');
  if(card)expandPath(card);
  jumpToSection(id);
  interaction.block=null;selectCard(id);
}

export function bindInteractionNavigation(){
  for(const type of ['wheel','pointerdown','keydown'])window.addEventListener(type,cancelJump,{capture:true,passive:true});
}

export function selectCanvasTag(node:HTMLElement){
  const section=node.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
  if(!section)return;
  (document.activeElement as HTMLElement|null)?.blur();
  window.getSelection()?.removeAllRanges();
  const id=tagId(node);
  interaction.replace([id]);
  syncTagSelection(section,node.dataset.block);
  const row=node.dataset.block?node:node.querySelector('.adcn-title-preview');
  ViewportController.reveal(row);
}

let pendingJump:AbortController|undefined;

export function jumpDocument(end:boolean){
  if(interaction.ids.size){
    const nodes=tagNodes().filter(node=>!node.closest('[hidden]'));
    const target=end?nodes.at(-1):nodes[0];
    if(target)selectCanvasTag(target);
  }
  const pane=el('pane-center');
  pendingJump?.abort();
  pane.scrollTop=end?pane.scrollHeight:0;
  if(!end||!sessionState.currentState?.windowed)return;
  // Offscreen rows have estimated heights until Chromium lays out the new viewport.
  const gesture=pendingJump=new AbortController(),doc=sessionState.currentState.activeDocumentId;
  const stop=()=>gesture.abort();
  for(const type of ['wheel','pointerdown','keydown','touchstart']){
    window.addEventListener(type,stop,{capture:true,passive:true,signal:gesture.signal});
  }
  let frames=0,stable=0;
  const settle=()=>{
    if(gesture.signal.aborted)return;
    if(sessionState.currentState?.activeDocumentId!==doc||sessionState.currentState.layout.activeView!=='document'){stop();return}
    const bottom=pane.scrollHeight-pane.clientHeight;
    if(Math.abs(pane.scrollTop-bottom)>1){pane.scrollTop=bottom;stable=0}
    else stable++;
    if(++frames>=8||stable>=3)stop();
    else requestAnimationFrame(settle);
  };
  requestAnimationFrame(settle);
}

export function stepTag(down:boolean){
  const nodes=tagNodes().filter(node=>!node.closest('[hidden]'));
  const id=interaction.adjacent(nodes.map(tagId),down);
  const next=id&&nodes.find(n=>tagId(n)===id);
  if(next)selectCanvasTag(next);
}

// A long smooth scroll crosses hundreds of unmeasured rows. Jump directly
// and anchor the destination while nearby equations and text acquire size.
export const {anchorJump,cancelJump}=ViewportController;
