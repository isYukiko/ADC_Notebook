import type {FormatRuns} from './contracts.js';
import {formatsByField} from './core-formats.js';
import {el, isBrowseMode, t} from './runtime.js';
import {paintOptions} from './ui-palette.js';

export const paragraphInsert=new WeakMap<HTMLTextAreaElement,(value:BodyContent,start:number,end:number)=>void>();

export type BodyContent=import('../../desktop-session').BodyContent;

export const formatBar=el('format-bar');

export let selection:(({block:string}|{heading:string})&{start:number;end:number;source:string})|null=null;

export function clearFormat(){
  if(paintOptions.matches(':popover-open'))paintOptions.hidePopover();
  selection=null;formatBar.hidden=true;
}

export function rememberSelection(){
  if(isBrowseMode()){clearFormat();return}
  const field=document.activeElement;
  if(!(field instanceof HTMLTextAreaElement||field instanceof HTMLInputElement)||
     !field.matches('.adcn-textarea,.adcn-title-input'))return;
  const start=field.selectionStart,end=field.selectionEnd;
  if(start===null||end===null||start===end){clearFormat();return}
  const host=field.matches('.adcn-title-input')
    ?{heading:field.closest<HTMLElement>('[data-section]')!.dataset.section!}
    :{block:field.closest<HTMLElement>('[data-block]')!.dataset.block!};
  selection={...host,start,end,source:field.value};
  normalTextSize=parseFloat(getComputedStyle(field).fontSize)||15;
  centerText.hidden=!field.closest('.adcn-block-item[data-kind="paragraph"]');
  if(!centerText.hidden)TableEditing.showAlignment(centerText,field.style.textAlign);
  showFormatting(formatsByField.get(field));
}

function showFormatting(runs?:FormatRuns){
  if(!selection)return;
  const {start,end}=selection;
  const parts=runs?.filter(([a,b])=>a<end&&b>start)??[];
  const sizes=new Set(parts.map(([, ,marks])=>marks.find(m=>m.startsWith('font-size:'))));
  const size=sizes.values().next().value;
  GridTools.showFontSize(textSize,sizes.size>1?'':GridTools.fontName(size?parseFloat(size.slice(10)):normalTextSize,normalTextSize));
  for(const btn of formatButtons){
    const kind=btn.dataset.format!;
    const paint=kind==='color'||kind==='background';
    const marks=parts.map(([, ,list])=>list.find(m=>paint?m.startsWith(kind+':'):m===kind));
    if(paint){
      TableEditing.paintState(btn,kind==='color',marks.map(m=>m?.split(':')[1]));
    }else{
      btn.setAttribute('aria-pressed',marks.some(m=>m!==marks[0])?'mixed':String(!!marks[0]));
    }
  }
  formatBar.hidden=false;
}

export const textSize=el('text-size') as HTMLSelectElement;

export const formatButtons=Array.from(formatBar.querySelectorAll<HTMLButtonElement>('button[data-format]'));

export let normalTextSize=15;

export function populateTextSizes(){
  const currentVal=textSize.value||'Normal';
  textSize.replaceChildren();
  for(const size of GridTools.fontSizes)textSize.add(new Option(t(size),size));
  textSize.value=currentVal;
}

export const centerText=el('center-text');
