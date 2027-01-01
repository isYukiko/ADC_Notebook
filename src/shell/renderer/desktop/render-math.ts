import type {ViewBlock} from './contracts.js';
import {docView, el, pagePane, pick} from './runtime.js';
import {esc} from './ui-icons.js';

export const formulaHtml=new Map<string,string>();

export function equationHtml(b:ViewBlock){
  const tex=b.tex??'';
  return b.html||displayHtml(tex)||mathError(tex);
}

function displayHtml(tex:string){
  const hit=formulaHtml.get(tex);
  if(hit)return hit;
  const katex=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
  try{
    const html=katex.renderToString(MathPunctuation.forRender(tex),{displayMode:true,output:'htmlAndMathml',
      strict:'ignore',trust:false,throwOnError:true,maxExpand:500,maxSize:25});
    if(html.length<65536){
      if(formulaHtml.size>=48)formulaHtml.delete(formulaHtml.keys().next().value!);
      formulaHtml.set(tex,html);
    }
    return html;
  }catch{return null}
}

function mathError(tex:string){
  return '<span class="math-error">'+esc(tex)+'</span>';
}

// All measurements are unzoomed CSS pixels. Keep the source separate from
// the visual layout: widening a wrapped formula must test its original width.
type Metrics={width:number;em:number;offsets:number[]};
type Display={source:string;shown:string;available:number;natural?:Metrics};
const displays=new WeakMap<HTMLElement,Display>();
const displaySelector='.equation-content,.adcn-rich-preview [data-display-tex]';

function measure(math:HTMLElement,width:number):Metrics{
  const box=math.getBoundingClientRect();
  const operators=math.querySelectorAll<HTMLElement>(':scope > .katex-html > .base > :is(.mrel,.mbin)');
  const offsets=Array.from(operators).filter(op=>/^[=≈≡≃≅+−-]$/.test(op.textContent??''))
    .map(op=>(op.getBoundingClientRect().left-box.left)*width/box.width);
  return {width,em:parseFloat(getComputedStyle(math).fontSize),offsets};
}

function contentWidth(host:HTMLElement){
  if(host.id!=='math-view')return host.clientWidth;
  const style=getComputedStyle(host);
  return host.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
}

function planned(display:Display,available:number){
  const {source,natural}=display;
  return !autoWrap||!natural||natural.width<=available?source:
    MathWrap.plan(source,available-2,natural.width,natural.em,natural.offsets);
}

function fitDisplays(hosts:Iterable<HTMLElement>,force=false){
  // Read the entire batch first. Most displays fit, so they require only a
  // width comparison and never incur another parse or DOM replacement.
  const changes:{host:HTMLElement;display:Display;next:string}[]=[];
  const loading:HTMLElement[]=[];
  for(const host of hosts){
    const display=displays.get(host);
    if(!display||!host.isConnected)continue;
    const available=contentWidth(host);
    if(available<=0){display.available=0;continue}
    if(!force&&available===display.available)continue;
    display.available=available;
    if(autoWrap&&!display.natural){
      const math=host.querySelector<HTMLElement>(':scope > .katex-display > .katex');
      if(!math)continue;
      const width=math.offsetWidth;
      if(document.fonts.status==='loading'){
        loading.push(host);
        continue;
      }
      if(width<=available||!MathWrap.breaks(display.source).length)continue;
      display.natural=measure(math,width);
    }
    const next=planned(display,available);
    if(next!==display.shown)changes.push({host,display,next});
  }
  // A cold font load can change glyph widths without resizing the host.
  if(loading.length)void document.fonts.ready.then(()=>fitDisplays(loading,true));
  if(!changes.length)return;
  const pin=pagePane.scrollTop&&changes.some(c=>docView?.contains(c.host))?
    ViewportController.viewAnchor(pagePane,docView!.classList.contains('spread')):undefined;
  const row=pin?.block?docView!.querySelector<HTMLElement>('[data-block="'+CSS.escape(pin.block)+'"]'):
    pin?.section?docView!.querySelector<HTMLElement>('[data-section="'+CSS.escape(pin.section)+'"] .adcn-section-head'):null;
  // Aligned spacing and font metrics can vary. Verify actual output, with
  // one tighter retry, then preserve the original scrollable display.
  let batch=changes;
  for(const {host} of changes)displaySizes.unobserve(host);
  for(let pass=0;batch.length;pass++){
    for(const {host,display,next} of batch){
      const html=displayHtml(next);
      display.shown=html?next:display.source;
      host.innerHTML=html||displayHtml(display.source)||mathError(display.source);
    }
    batch=batch.filter(item=>{
      const {host,display}=item;
      if(display.shown===display.source)return false;
      const extra=host.querySelector<HTMLElement>('.katex')!.offsetWidth-display.available;
      if(extra<=0)return false;
      const next=pass?display.source:planned(display,display.available-extra-2);
      item.next=next===display.shown?display.source:next;
      return true;
    });
  }
  if(pin&&row){
    const delta=row.getBoundingClientRect().top-pagePane.getBoundingClientRect().top-pin.offset;
    if(Math.abs(delta)*devicePixelRatio>0.5)pagePane.scrollTop+=delta;
  }
  // Do not observe our own height changes in the same ResizeObserver delivery.
  requestAnimationFrame(()=>{
    for(const {host,display} of changes)if(host.isConnected&&displays.get(host)===display)displaySizes.observe(host);
  });
}

export const displaySizes=new ResizeObserver(entries=>fitDisplays(entries.map(e=>e.target as HTMLElement)));

export function watchDisplay(host:HTMLElement,source:string){
  if(displays.has(host))displaySizes.unobserve(host);
  if(!source){displays.delete(host);return}
  displays.set(host,{source,shown:source,available:0});
  displaySizes.observe(host);
}

export function forgetDisplays(parent:Element){
  for(const host of parent.querySelectorAll<HTMLElement>(displaySelector)){
    displaySizes.unobserve(host);
    displays.delete(host);
  }
}

export function createEquationContent(block:ViewBlock){
  const content=document.createElement('div');
  content.className='equation-content';
  if(block.tex===''){
    content.classList.add('empty-equation');
    content.textContent=pick('Equation · Double-click to edit','公式 · 双击编辑');
    return content;
  }
  content.innerHTML=equationHtml(block);
  watchDisplay(content,block.tex??'');
  return content;
}

export function fitSheet(force=false){
  if(docView)fitDisplays(docView.querySelectorAll<HTMLElement>(displaySelector),force);
}

// content-visibility skips layout, but parsing every offscreen KaTeX tree
// still allocates thousands of nodes on every tab switch.
const pendingInline=new WeakMap<HTMLElement,string>();

export function renderBody(preview:HTMLElement,html:string,placeholder?:string){
  if(placeholder!==undefined&&html?.includes('class="katex')){
    pendingInline.set(preview,html);
    preview.dataset.pendingInline='';
    preview.textContent=placeholder;
    nearbyMath.observe(preview);
    return;
  }
  if(pendingInline.delete(preview)){
    nearbyMath.unobserve(preview);
    delete preview.dataset.pendingInline;
  }
  if(preview.firstElementChild)forgetDisplays(preview);
  preview.innerHTML=html||'<span style="color:#94a3b8">(Empty)</span>';
  if(html?.includes('data-display-tex=')){
    for(const host of preview.querySelectorAll<HTMLElement>('[data-display-tex]'))watchDisplay(host,host.dataset.displayTex!);
  }
}

function mountInline(preview:HTMLElement){
  const html=pendingInline.get(preview);
  if(html!==undefined)renderBody(preview,html);
}

// Search needs the rendered text nodes. Pagination needs actual line heights.
export function mountPendingInline(root:Element){
  for(const preview of root.querySelectorAll<HTMLElement>('[data-pending-inline]'))mountInline(preview);
}

export const formulaBlocks=new WeakMap<HTMLElement,ViewBlock>();

export const mathSizes=new Map<string,number>();

export function mountMath(node:HTMLElement){
  const block=formulaBlocks.get(node);
  if(!block||!node.classList.contains('math-pending'))return;
  node.classList.remove('math-pending');
  node.style.removeProperty('min-height');
  node.prepend(createEquationContent(block));
}

function releaseMath(node:HTMLElement){
  if(node.classList.contains('math-pending'))return;
  const height=mathSizes.get(node.dataset.block!);
  if(!height)return;
  const formula=node.querySelector<HTMLElement>(':scope > .equation-content');
  if(!formula)return;
  // Selection.containsNode flushes layout after each preceding removal.
  // Range intersection only needs the DOM tree, even during a fast scroll.
  const selection=window.getSelection();
  if(selection?.rangeCount&&selection.getRangeAt(0).intersectsNode(formula))return;
  node.style.minHeight=height+'px';
  node.classList.add('math-pending');
  displaySizes.unobserve(formula);
  displays.delete(formula);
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
    if(!node.isConnected||docView?.classList.contains('spread'))continue;
    if(pendingInline.has(node)){
      if(entry.isIntersecting)mountInline(node);
      continue;
    }
    if(!formulaBlocks.has(node))continue;
    if(entry.isIntersecting)mountMath(node);else releaseMath(node);
  }
},{root:el('pane-center'),rootMargin:'512px 0px'});

export let autoWrap=localStorage.getItem('adc:wrap-equations')!=='off';

export function flipWrap(){
  autoWrap=!autoWrap;
  localStorage.setItem('adc:wrap-equations',autoWrap?'on':'off');
}
