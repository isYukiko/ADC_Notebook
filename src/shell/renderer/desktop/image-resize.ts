import {clampPx} from './media-size.js';

// Move one edge in display pixels. Keep the opposite edge in source coordinates.
export function cropAxis(px:number,start:number,span:number,delta:number,leading:boolean){
  const limit=leading?start+span:1-start;
  const full=px/span;
  const max=Math.max(px,Math.round(limit*full));
  const size=Math.min(max,clampPx(px+(leading?-delta:delta),Math.min(px,12)));
  if(size===px)return {size,start,span};
  const length=size===max?limit:size/full;
  return {size,start:leading?Math.max(0,limit-length):start,span:length};
}

// Scale the existing crop window, not the SVG's layout box. Keep the document
// and the hit target at their original sizes until the pointer is released.
export function imageResizePreview(clip:HTMLElement,grip:HTMLElement,viewport:HTMLElement,zoom:number,available:number,center:boolean){
  const rect=clip.getBoundingClientRect(),w=rect.width/zoom,h=rect.height/zoom;
  if(!w||!h)return null;
  const scroll=viewport.scrollLeft;
  const margin=(width:number)=>center?Math.max(0,(available-width)/2):0;
  const start=margin(w);
  const overflow=viewport.style.overflow,minHeight=viewport.style.minHeight;
  // An enlarged transparent drawing must cover the text in the next block.
  const paper=getComputedStyle(viewport.parentElement!).backgroundColor;
  if(viewport.scrollWidth>viewport.clientWidth)viewport.style.minHeight=viewport.offsetHeight+'px';
  viewport.style.overflow='visible';
  clip.style.position='relative';
  clip.style.zIndex='2';
  clip.style.backgroundColor=paper;
  clip.style.transformOrigin='0 0';
  clip.style.willChange='transform';
  function show(width:number,height:number){
    const x=margin(width)-start-scroll;
    clip.style.transform=`translateX(${x}px) scale(${width/w},${height/h})`;
    grip.style.transform=`translate(${x+width-w}px,${height-h}px)`;
  }
  show(w,h);
  return {show,restore(){
    clip.style.position=clip.style.zIndex=clip.style.backgroundColor='';
    clip.style.transform=clip.style.transformOrigin=clip.style.willChange=grip.style.transform='';
    viewport.style.overflow=overflow;
    viewport.style.minHeight=minHeight;
    if(scroll)viewport.scrollLeft=scroll;
  }};
}
