import {beginSheetDrag, drag, finishDrag} from './interaction-drag.js';
import {tagId} from './interaction-selection.js';
import {layoutPages, viewZoom} from './render-zoom.js';
import {el, interaction, isBrowseMode, isDocReadOnly} from './runtime.js';

// Keep the editor nodes in place so zoom never replaces an IME draft, selection or undo stack.
export const pagePane=el('pane-center'),sheet=el('doc-view');

// A shorter last row can clamp scrollTop before the caret or selection is restored.
// Reserve only the missing space, releasing it as the reader scrolls back up.
export const tableSpace=document.createElement('div');

function reserveTableSpace(top:number){
  const extra=tableSpace.offsetHeight;
  const needed=Math.max(0,Math.ceil(top+pagePane.clientHeight-pagePane.scrollHeight+extra));
  if(needed===extra)return;
  if(!needed){tableSpace.remove();return}
  tableSpace.style.height=needed+'px';
  if(!extra)pagePane.append(tableSpace);
}

// Pin a cell in screen coordinates across both local reflow and table replacement.
// Resolve by address again after layout. Never keep a detached cell for later scrolls.
type TableRange=ViewportController.TableRange;

// Capture before touching the DOM. Selection, toolbar and layout must settle
// before the one final viewport correction, including during history replay.
export function beginTableRefresh(table:HTMLTableElement,start?:string,range?:TableRange){
  const restore=pinTable(table,start,range);
  const props=el('pane-right'),propsTop=props.scrollTop,top=pagePane.scrollTop;
  return (grid:HTMLTableElement,plan:{
    keys:string[];point?:TableEditing.CellSelection;keepSelection?:boolean;
    remap?:(key:string)=>string;layout?:boolean;afterSelection?:()=>void;
    history?:{from:number;to:number}
  })=>{
    if(!grid.isConnected||grid.closest('[hidden]'))return;
    if(plan.layout)layoutPages();
    if(!plan.keepSelection||plan.point&&!grid.contains(document.activeElement))
      TableEditing.restore(grid,plan.keys,plan.point);
    plan.afterSelection?.();
    props.scrollTop=propsTop;
    const h=plan.history;
    restore(grid,plan.remap,h&&Math.abs(h.from-top)<2?h.to:undefined);
  };
}

export function pinTable(table:HTMLTableElement,preferred?:string,range?:TableRange){
  return ViewportController.pinTable(pagePane,()=>viewZoom,reserveTableSpace,table,preferred,range);
}

function trimTableSpace(){
  if(tableSpace.isConnected&&!pagePane.hidden)reserveTableSpace(pagePane.scrollTop);
}

let pendingReflow:(()=>void)|undefined;

export function bindRenderLayout(){
  sheet.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag||interaction.mode!=='Selected'||isDocReadOnly()||isBrowseMode())return;
    const target=e.target as Element;
    const block=target.closest<HTMLElement>('.adcn-block-item:is(.paragraph,.conclusion,.math,.image,.code)');
    if(!block||!interaction.ids.has(tagId(block))||
       target.closest('button,a,input,select,.eq-ref,.tag-gutter,.size-handle,[contenteditable]'))return;
    // Native scrollbars belong to the formula/preview/code viewport.
    if(target instanceof HTMLElement&&target.matches('.equation-content,.katex-display,textarea,.size-viewport')&&
       (e.offsetX>=target.clientWidth||e.offsetY>=target.clientHeight))return;
    const gutter=block.querySelector<HTMLElement>(':scope > .tag-gutter');
    if(gutter)beginSheetDrag(e,gutter,'block',tagId(block),true);
  });
  sheet.addEventListener('mousedown',e=>{
    if(!drag?.fromContent||e.button!==0)return;
    if(e.detail>1){finishDrag();return}
    e.preventDefault();
  },true);
  sheet.addEventListener('dragstart',e=>{if(drag?.fromContent)e.preventDefault()});
  tableSpace.className='table-scroll-space';
  tableSpace.setAttribute('aria-hidden','true');
  pagePane.addEventListener('scroll',trimTableSpace,{passive:true});
  new ResizeObserver(trimTableSpace).observe(sheet);
  pagePane.addEventListener('beforeinput',event=>{
    pendingReflow=undefined;
    const field=event.target;
    if(!(field instanceof HTMLTextAreaElement)||event.isComposing)return;
    if(field.selectionStart===field.selectionEnd&&!/^(delete|history|insertFrom)/.test(event.inputType))return;
    const table=field.closest<HTMLTableElement>('.adcn-table');
    if(table)pendingReflow=pinTable(table,field.closest<HTMLElement>('[data-address]')?.dataset.address);
  });
  pagePane.addEventListener('input',()=>{
    const restore=pendingReflow;
    pendingReflow=undefined;
    restore?.();
  });
}
