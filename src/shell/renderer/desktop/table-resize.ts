import {interaction,isDocReadOnly} from './runtime.js';
import type {MediaSizing} from './media-size.js';
import {beginResize} from './resize-gesture.js';
import {fit} from './table-autofit.js';

export function bindTableResize(ctx:MediaSizing,table:HTMLTableElement,corner:HTMLButtonElement){
  const {node,columns,locked,measure}=ctx;
  corner.ondblclick=e=>{e.preventDefault();e.stopPropagation();if(!isDocReadOnly())fit(ctx)};
  const edgeRadius=3;
  // Resolve a shared border from either side without adding controls to every cell.
  function edge(e:MouseEvent){
    if(locked()||isDocReadOnly()||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey||(e.target as Element).closest('.cell-fill'))return;
    const target=e.target as Element;
    let cell=target.closest<HTMLTableCellElement>('td[data-address],th[data-address]');
    // A collapsed outer border can hit the table itself or the adjacent tag gutter.
    if(!cell&&target.matches('table,tbody,thead,tr,.size-frame,.size-viewport,.tag-gutter')){
      const bounds=table.getBoundingClientRect();
      const dx=bounds.right-e.clientX,dy=bounds.bottom-e.clientY;
      if(dx < -edgeRadius||dy < -edgeRadius||e.clientX<bounds.left||e.clientY<bounds.top||Math.min(dx,dy)>edgeRadius)return;
      const inner=document.elementFromPoint(Math.min(e.clientX,bounds.right-3),Math.min(e.clientY,bounds.bottom-3));
      if(!inner||!table.contains(inner)||inner.closest('.cell-fill'))return;
      cell=inner.closest<HTMLTableCellElement>('td[data-address],th[data-address]');
    }
    if(!cell)return;
    const rect=cell.getBoundingClientRect();
    const x=Number(cell.dataset.col),y=Number(cell.dataset.row)+1;
    const internal=x+cell.colSpan<columns.children.length;
    const dx=Math.min(internal||e.type==='dblclick'?rect.right-e.clientX:Infinity,x?e.clientX-rect.left:Infinity);
    const dy=Math.min(rect.bottom-e.clientY,y?e.clientY-rect.top:Infinity);
    const radius=Math.min(edgeRadius,rect.width/4,rect.height/4);
    if(dx<=radius&&dx<=dy)return {cell,axis:'col' as const,index:e.clientX-rect.left<=radius&&x?x-1:x+cell.colSpan-1};
    if(dy<=radius)return {cell,axis:'row' as const,index:e.clientY-rect.top<=radius&&y?y-1:y+cell.rowSpan-1};
  }
  const cursor=(axis?:string)=>{
    if(node.dataset.resize===axis)return;
    if(axis)node.dataset.resize=axis;else delete node.dataset.resize;
  };
  node.addEventListener('pointermove',e=>{if(!e.buttons)cursor(edge(e)?.axis)},true);
  node.addEventListener('pointerleave',()=>cursor());
  node.addEventListener('pointerdown',e=>{
    const hit=edge(e);
    if(!hit||e.button!==0||!e.isPrimary)return;
    cursor(hit.axis);
    beginResize(ctx,e,hit.cell,hit.axis,hit.index);
  },true);
  node.addEventListener('dblclick',e=>{
    const hit=edge(e);
    if(!hit)return;
    e.preventDefault();e.stopImmediatePropagation();
    fit(ctx,hit.axis,hit.index);
  },true);
  // Keyboard navigation and selection restoration focus the cell without a pointer event.
  const syncTrack=(e:Event)=>{
    const cell=(e.target as Element).closest<HTMLElement>('[data-address]');
    if(!cell)return;
    const x=Number(cell.dataset.col),y=Number(cell.dataset.row)+1;
    if(ctx.col===x&&ctx.row===y)return;
    ctx.col=x;ctx.row=y;
    if(interaction.block===ctx.block.id&&node.isConnected)ctx.refresh(measure());
  };
  table.addEventListener('pointerdown',syncTrack);
  table.addEventListener('focusin',syncTrack);
}
