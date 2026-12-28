import {fitSheet, formulaBlocks, mountPendingInline, mountMath, nearbyMath} from './render-math.js';
import {api, btnZoom, el, pagePane, sessionState, sheet} from './runtime.js';
import {panel, tip} from './ui-dialogs.js';

export let viewZoom=100,spread=false,layoutFrame=0;

const zoomOut=el('zoom-out'),zoomIn=el('zoom-in');

const pageItems='.doc-heading,.adcn-section-card,.adcn-block-item,.image-slot,.empty-sheet,.end';

export const pageLayer=document.createElement('div');

export const observed=new Set<Element>();

export const sizes=new ResizeObserver(()=>schedulePages());

let deferredPages=false;

export function schedulePages(){
  if(wheelPreview){deferredPages=true;return}
  if(!layoutFrame)layoutFrame=requestAnimationFrame(layoutPages);
}

export function setPreviewHeight(preview:HTMLElement,height:number){
  if(height>0)preview.style.containIntrinsicBlockSize=`auto ${height}px`;
}

// A spread has no deferred text. Measure once at the new single-page width
// before offscreen previews can fall back to estimates above the reading point.
function reservePreviewHeights(scale:number){
  const previews=Array.from(sheet.querySelectorAll<HTMLElement>('.adcn-rich-preview.windowed-text'));
  for(const preview of previews)preview.style.contentVisibility='visible';
  const heights=previews.map(preview=>preview.getBoundingClientRect().height/scale);
  previews.forEach((preview,i)=>{
    setPreviewHeight(preview,heights[i]!);
    preview.style.contentVisibility='';
  });
}

export function layoutPages(){
  cancelAnimationFrame(layoutFrame);layoutFrame=0;
  deferredPages=false;
  if(pagePane.hidden)return;
  const computed=getComputedStyle(pagePane);
  const available=pagePane.clientWidth-parseFloat(computed.paddingLeft)-parseFloat(computed.paddingRight);
  if(available<=0)return;
  const scale=viewZoom/100,gap=Math.ceil(16/scale);
  const width=Math.floor(Math.min(850,available));
  const wasSpread=spread;
  spread=scale<1&&(2*width+gap)*scale<=available;
  sheet.style.zoom=String(scale);
  sheet.style.width=width+'px';
  sheet.classList.toggle('spread',spread);
  if(!spread){
    if(wasSpread){
      nearbyMath.disconnect();
      for(const preview of sheet.querySelectorAll<HTMLElement>('[data-pending-inline]'))nearbyMath.observe(preview);
      for(const node of sheet.querySelectorAll<HTMLElement>('.adcn-block-item.math'))if(formulaBlocks.has(node))nearbyMath.observe(node);
    }
    pageLayer.remove();sheet.style.height='';
    for(const n of observed)sizes.unobserve(n);
    observed.clear();
    if(wasSpread)fitSheet();
    if(wasSpread&&sheet.classList.contains('large-doc'))reservePreviewHeights(scale);
    return;
  }
  // Paired pages require exact heights for all blocks before pagination.
  mountPendingInline(sheet);
  for(const node of sheet.querySelectorAll<HTMLElement>('.math-pending'))mountMath(node);
  const margin=Math.min(46,Math.max(35,Math.round(width*.055)));
  const pageHeight=Math.round(width*Math.SQRT2);
  sheet.style.setProperty('--spread-margin',margin+'px');
  sheet.style.setProperty('--text-width',(width-2*margin)+'px');
  fitSheet();
  const nodes=Array.from(sheet.querySelectorAll<HTMLElement>(pageItems));
  const current=new Set<Element>(nodes);
  for(const n of observed)if(!current.has(n)){sizes.unobserve(n);observed.delete(n)}
  for(const n of nodes)if(!observed.has(n)){sizes.observe(n);observed.add(n)}
  SpreadLayout.place(sheet,pageLayer,nodes,scale,width,gap,margin,pageHeight);
}

let paneWidth=0;

export function showZoom(percent:number){
  viewZoom=percent;
  paintZoomLabel(percent);
}

export function paintZoomLabel(percent:number){
  btnZoom!.textContent=percent+'%';
  zoomOut.toggleAttribute('disabled',percent<=20);
  zoomIn.toggleAttribute('disabled',percent>=300);
}

export function changeZoom(percent:number,x?:number,y?:number){
  if(pagePane.hidden||sheet.querySelector('.size-badge'))return;
  const next=Math.min(300,Math.max(20,percent));
  if(viewZoom===next){paintZoomLabel(next);return}
  const bounds=pagePane.getBoundingClientRect();
  const cx=x??(bounds.left+bounds.right)/2,cy=y??(bounds.top+bounds.bottom)/2;
  const under=document.elementFromPoint(cx,cy)?.closest<HTMLElement>(pageItems);
  const focused=document.activeElement?.closest<HTMLElement>(pageItems);
  const anchor=under&&sheet.contains(under)?under:focused&&sheet.contains(focused)?focused:sheet;
  const before=anchor.getBoundingClientRect(),ratio=next/viewZoom;
  // The first absolute-positioning pass can clamp scrollTop to zero.
  const preserveY=pagePane.scrollTop>0||ratio>1;
  showZoom(next);
  sessionState.setZoom(next);
  layoutPages();
  const after=anchor.getBoundingClientRect();
  if(preserveY)pagePane.scrollTop+=after.top+(cy-before.top)*ratio-cy;
  if(pagePane.scrollWidth>pagePane.clientWidth)pagePane.scrollLeft+=after.left+(cx-before.left)*ratio-cx;
  void api.setZoom(next).catch(()=>tip('Could not update zoom.'));
}

function nextZoom(base:number,direction:number){
  const snap=direction>0?Math.floor(base/10)+1:Math.ceil(base/10)-1;
  return Math.min(300,Math.max(20,snap*10));
}

function zoomStep(direction:number){
  changeZoom(nextZoom(viewZoom,direction));
}

// Preview wheel bursts on the existing sheet. Commit CSS zoom, exact pagination
// and the workspace preference once, before the next interaction or after idle.
export let wheelPreview:{percent:number;x:number;y:number}|undefined;

let wheelTimer=0,wheelFrame=0;

export function clearWheelPreview(){
  window.clearTimeout(wheelTimer);
  cancelAnimationFrame(wheelFrame);
  wheelFrame=0;
  wheelPreview=undefined;
  if(deferredPages)schedulePages();
  sheet.style.transform='';
  sheet.style.transformOrigin='';
}

function finishWheelZoom(){
  if(!wheelPreview)return;
  const {percent,x,y}=wheelPreview;
  clearWheelPreview();
  changeZoom(percent,x,y);
}

function previewWheelZoom(){
  wheelFrame=0;
  if(!wheelPreview)return;
  const {percent,x,y}=wheelPreview;
  if(!sheet.style.transform){
    const box=sheet.getBoundingClientRect();
    sheet.style.transformOrigin=(x-box.left)*100/viewZoom+'px '+(y-box.top)*100/viewZoom+'px';
  }
  sheet.style.transform='translateZ(0) scale('+percent/viewZoom+')';
  paintZoomLabel(percent);
}

let wheelTotal=0,wheelTime=0;

export function bindRenderZoom(dragActive:()=>boolean){
  pageLayer.className='page-layer';
  pageLayer.setAttribute('aria-hidden','true');
  new ResizeObserver(([entry])=>{
    if(entry&&entry.contentRect.width!==paneWidth){
      paneWidth=entry.contentRect.width;
      schedulePages();
    }
  }).observe(pagePane);
  new MutationObserver(()=>{if(spread)schedulePages()}).observe(sheet,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  zoomOut.onclick=()=>zoomStep(-1);
  zoomIn.onclick=()=>zoomStep(1);
  window.addEventListener('pointerdown',finishWheelZoom,true);
  window.addEventListener('keydown',finishWheelZoom,true);
  window.addEventListener('wheel',event=>{
    if(!event.ctrlKey){finishWheelZoom();return}
    if(pagePane.hidden||panel.open||dragActive()||!event.deltaY)return;
    event.preventDefault();
    const delta=event.deltaMode?Math.sign(event.deltaY)*100:event.deltaY;
    if(event.timeStamp-wheelTime>200||wheelTotal*delta<0)wheelTotal=0;
    wheelTime=event.timeStamp;wheelTotal+=delta;
    if(Math.abs(wheelTotal)<35)return;
    wheelTotal=0;
    const base=wheelPreview?.percent??viewZoom;
    const percent=nextZoom(base,-Math.sign(delta));
    if(percent===base||(!wheelPreview&&sheet.querySelector('.size-badge')))return;
    if(wheelPreview)wheelPreview.percent=percent;
    else wheelPreview={percent,x:event.clientX,y:event.clientY};
    if(!wheelFrame)wheelFrame=requestAnimationFrame(previewWheelZoom);
    window.clearTimeout(wheelTimer);
    wheelTimer=window.setTimeout(finishWheelZoom,140);
  },{passive:false,capture:true});
  btnZoom?.addEventListener('click',()=>changeZoom(viewZoom===100?125:100));
}
