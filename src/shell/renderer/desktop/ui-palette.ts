import {el, isBrowseMode, isDocReadOnly, t} from './runtime.js';
import {button} from './ui-dialogs.js';

export const paintOptions=el('paint-options');

export const standardColors=[
  ['Dark Red','#c00000'],['Red','#ff0000'],['Orange','#ffc000'],['Yellow','#ffff00'],
  ['Light Green','#92d050'],['Green','#00b050'],['Light Blue','#00b0f0'],
  ['Blue','#0070c0'],['Dark Blue','#002060'],['Purple','#7030a0'],['Light Gray','#d9d9d9']
] as const;

export type Paint='color'|'background';

export function showPaintOptions(tool:HTMLElement,current:string,apply:(value:string)=>void){
    paintOptions.replaceChildren();
    paintOptions.setAttribute('aria-label',(tool.getAttribute('aria-label')||tool.textContent)+' options');
    for(const [name,value] of standardColors){
      const label=t(name);
      const option=button(paintOptions,'',()=>{
        paintOptions.hidePopover();
        apply(value);
      },'',label);
      option.setAttribute('aria-label',label);
      option.setAttribute('aria-pressed',String(value===current.toLowerCase()));
      option.dataset.color=value;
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
