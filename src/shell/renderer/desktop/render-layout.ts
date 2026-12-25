import {layoutPages, viewZoom} from './render-zoom.js';
import {el, pagePane} from './runtime.js';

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

export function trimTableSpace(){
  if(tableSpace.isConnected&&!pagePane.hidden)reserveTableSpace(pagePane.scrollTop);
}
