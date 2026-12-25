import type {ViewBlock} from './contracts.js';
import {docView, el} from './runtime.js';
import {esc} from './ui-icons.js';

// Keep every tag, ID and drop target in the document. Defer only the bulky
// KaTeX subtree, which has no editable fields or searchable body text.
export const formulaHtml=new Map<string,string>();

export function equationHtml(b:ViewBlock){
  const wrap=autoWrap;
  if(b.html&&wrap===(b.tags.wrapEquation!==false))return b.html;
  return displayHtml(b.tex??'',wrap);
}

function displayHtml(raw:string,wrap:boolean){
  const key=(wrap?'W:':'N:')+raw;
  const hit=formulaHtml.get(key);
  if(hit)return hit;
  const katex=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
  const renderOne=(tex:string)=>katex.renderToString(MathPunctuation.forRender(tex),{displayMode:true,output:'htmlAndMathml',
    strict:'ignore',trust:false,throwOnError:true,maxExpand:500,maxSize:25});
  try{
    const html=MathWrap.layout(raw,wrap,renderOne);
    if(html.length<65536){
      if(formulaHtml.size>=48)formulaHtml.delete(formulaHtml.keys().next().value!);
      formulaHtml.set(key,html);
    }
    return html;
  }catch{return '<span class="math-error">'+esc(raw)+'</span>'}
}

export function updateDisplayMath(host:Element){
  for(const span of host.querySelectorAll<HTMLElement>('[data-display-tex]')){
    const tex=span.dataset.displayTex!;
    if(autoWrap&&MathWrap.wrap(tex)===tex)continue;
    span.innerHTML=displayHtml(tex,autoWrap);
  }
}

export function renderBody(preview:HTMLElement,html:string){
  preview.innerHTML=html||'<span style="color:#94a3b8">(Empty)</span>';
  if(autoWrap&&html?.includes('data-display-tex='))updateDisplayMath(preview);
}

export const formulaBlocks=new WeakMap<HTMLElement,ViewBlock>();

export const mathSizes=new Map<string,number>();

export function mountMath(node:HTMLElement){
  const block=formulaBlocks.get(node);
  if(!block||!node.classList.contains('math-pending'))return;
  node.classList.remove('math-pending');
  node.style.removeProperty('min-height');
  const content=document.createElement('div');
  content.className='equation-content';
  content.innerHTML=equationHtml(block);
  node.prepend(content);
}

function releaseMath(node:HTMLElement){
  if(node.classList.contains('math-pending'))return;
  const height=mathSizes.get(node.dataset.block!);
  if(!height)return;
  const formula=node.querySelector(':scope > .equation-content');
  if(!formula||window.getSelection()?.containsNode(formula,true))return;
  node.style.minHeight=height+'px';
  node.classList.add('math-pending');
  formula.remove();
}

export const mathMeasure=new ResizeObserver(entries=>{
  for(const entry of entries){
    const node=entry.target as HTMLElement,height=entry.borderBoxSize[0]?.blockSize;
    if(height&&node.isConnected&&!node.classList.contains('math-pending'))mathSizes.set(node.dataset.block!,height);
  }
});

export const nearbyMath=new IntersectionObserver(entries=>{
  for(const entry of entries){
    const node=entry.target as HTMLElement;
    if(!node.isConnected||!formulaBlocks.has(node)||docView?.classList.contains('spread'))continue;
    if(entry.isIntersecting)mountMath(node);else releaseMath(node);
  }
},{root:el('pane-center'),rootMargin:'900px 0px'});

export let autoWrap=localStorage.getItem('adc:wrap-equations')!=='off';

export function flipWrap(){
  autoWrap=!autoWrap;
  localStorage.setItem('adc:wrap-equations',autoWrap?'on':'off');
}
