import {el, isBrowseMode, isDocReadOnly, t} from './runtime.js';
import {button} from './ui-dialogs.js';

export const paintOptions=el('paint-options');

// Compare the contrast of white and the UI's navy tick on each swatch.
function tickInk(hex:string){
  const channel=(i:number)=>{
    const n=parseInt(hex.slice(i,i+2),16)/255;
    return n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4;
  };
  const luminance=0.2126*channel(1)+0.7152*channel(3)+0.0722*channel(5);
  return luminance>0.23?'#172e51':'white';
}
export const standardColors=([
  ['Dark Red','#c00000'],['Red','#ff0000'],['Orange','#f97316'],['Gold','#ffc000'],
  ['Yellow','#ffff00'],['Light Green','#92d050'],['Green','#00b050'],['Teal','#00897b'],
  ['Light Blue','#00b0f0'],['Blue','#0070c0'],
  ['Purple','#7030a0'],['Rose','#db2777'],['Pink White','#ea91a1'],['Slate','#64748b'],['Light Gray','#d9d9d9'],['Black','#000000']
] as const).map(([name,hex])=>[name,hex,tickInk(hex)] as const);

export type Paint='color'|'background';

export function showPaintOptions(tool:HTMLElement,current:string,apply:(value:string)=>void){
    paintOptions.replaceChildren();
    paintOptions.setAttribute('aria-label',(tool.getAttribute('aria-label')||tool.textContent)+' options');
    for(const [name,value,tick] of standardColors){
      const label=t(name);
      const option=button(paintOptions,'',()=>{
        paintOptions.hidePopover();
        apply(value);
      },'',label);
      option.setAttribute('aria-label',label);
      option.setAttribute('aria-pressed',String(value===current.toLowerCase()));
      option.dataset.color=value;option.style.setProperty('--tick-ink',tick);
      option.style.setProperty('--paint',value);
    }
    paintOptions.onmousedown=e=>e.preventDefault();
    if(!paintOptions.matches(':popover-open'))paintOptions.showPopover();
    const rect=tool.getBoundingClientRect();
    paintOptions.style.left=Math.max(6,Math.min(innerWidth-paintOptions.offsetWidth-6,
      rect.left+(rect.width-paintOptions.offsetWidth)/2))+'px';
    const top=rect.bottom+paintOptions.offsetHeight+12<=innerHeight?rect.bottom+6:rect.top-paintOptions.offsetHeight-6;
    paintOptions.style.top=Math.max(6,top)+'px';
}

export function toolColor(b:HTMLElement,color:string,apply:(value:string)=>void){
  if(isBrowseMode()||isDocReadOnly())return;
  showPaintOptions(b,color,value=>{if(value)apply(value)});
}
