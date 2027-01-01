namespace ViewportController {
  let jumpFrame=0;
  export function cancelJump(){cancelAnimationFrame(jumpFrame);jumpFrame=0}
  export function anchorJump(valid:()=>boolean,place:()=>void){
    cancelJump();
    const deadline=performance.now()+350;
    const align=()=>{
      if(!valid())return;
      place();
      if(performance.now()<deadline)jumpFrame=requestAnimationFrame(align);
    };
    align();
  }
  export function navigate(target:HTMLElement,block:'start'|'center',virtual:boolean){
    cancelJump();
    if(!virtual){
      target.scrollIntoView({block,behavior:'smooth'});
      return;
    }
    anchorJump(()=>target.isConnected&&!target.closest('[hidden]'),()=>{
      target.scrollIntoView({block,behavior:'instant',inline:'nearest'});
    });
  }
  export function reveal(node:Element|null|undefined,pane?:HTMLElement){
    if(!node)return;
    // Keep the horizontal reading position if a zoomed row already intersects the pane.
    const left=pane?.scrollLeft;
    const box=pane?.getBoundingClientRect();
    const row=box&&node.getBoundingClientRect();
    node.scrollIntoView({block:'nearest',inline:'nearest'});
    if(pane&&box&&row&&left!==undefined&&row.right>box.left&&row.left<box.left+pane.clientWidth&&pane.scrollLeft!==left)
      pane.scrollLeft=left;
  }
  export type ViewAnchor={block?:string;section?:string;offset:number};
  // Virtualized rows can change height when a tab is remounted. Track a visible
  // row, without measuring the entire document or retaining detached elements.
  export function viewAnchor(pane:HTMLElement,spread:boolean):ViewAnchor|undefined{
    if(!pane.scrollTop||pane.hidden)return;
    const box=pane.getBoundingClientRect();
    for(const dy of [12,36,72,128,200])for(const ratio of spread?[0.25,0.75]:[0.5]){
      const x=box.left+pane.clientWidth*ratio;
      if(dy>=pane.clientHeight)break;
      const row=document.elementFromPoint(x,box.top+dy)?.closest<HTMLElement>('.adcn-block-item,.adcn-section-head');
      if(!row||!pane.contains(row))continue;
      return {block:row.dataset.block,section:row.closest<HTMLElement>('.adcn-section-card')?.dataset.section,
        offset:row.getBoundingClientRect().top-box.top};
    }
  }
  export function restoreViewport(pane:HTMLElement,anchor:ViewAnchor|undefined,top:number){
    const row=anchor?.block?pane.querySelector<HTMLElement>('[data-block="'+CSS.escape(anchor.block)+'"]'):
      anchor?.section?pane.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(anchor.section)+'"] .adcn-section-head'):null;
    if(!anchor||!row||row.closest('[hidden]')){pane.scrollTop=top;return}
    anchorJump(()=>row.isConnected&&pane.contains(row)&&!row.closest('[hidden]'),()=>{
      const delta=row.getBoundingClientRect().top-pane.getBoundingClientRect().top-anchor.offset;
      // At 200% scaling a half CSS pixel is a full scroll step. Ignoring
      // it on every tab restore lets the reading position slowly drift.
      if(Math.abs(delta)*window.devicePixelRatio>0.5)pane.scrollTop+=delta;
    });
  }
  export function capture(pane:HTMLElement,spread:boolean){
    return {top:pane.scrollTop,left:pane.scrollLeft,anchor:viewAnchor(pane,spread)};
  }
  export type Offset={top:number;left:number};
  // With no user scroll, replay the exact offset even for a reorder: the
  // first visible row may itself have changed position during the move.
  // Otherwise keep the current visible row through the layout change.
  export function historyView(live:Offset & {anchor?:ViewAnchor},from:Offset|undefined,to:Offset){
    if(from&&Math.abs(live.top-from.top)<1&&Math.abs(live.left-from.left)<1)
      return {top:to.top,left:to.left};
    return live;
  }
  export function preserve(pane:HTMLElement,view:{top:number;left:number;anchor?:ViewAnchor}){
    pane.scrollLeft=view.left;
    restoreViewport(pane,view.anchor,view.top);
  }
  export type TableRange={keys:readonly string[];end?:string;insertRow?:boolean};
  export function pinTable(pagePane:HTMLElement,zoom:()=>number,reserveTableSpace:(top:number)=>void,table:HTMLTableElement,preferred?:string,range?:TableRange){
    const viewport=table.closest<HTMLElement>('.size-viewport')!;
    const paneBox=pagePane.getBoundingClientRect(),box=viewport.getBoundingClientRect();
    const top=pagePane.scrollTop,left=pagePane.scrollLeft,x=viewport.scrollLeft;
    const lookup=(grid:HTMLTableElement,key:string)=>grid.querySelector<HTMLElement>('[data-address="'+key+'"]');
    const visible=(b?:DOMRect):boolean=>!!b&&b.bottom>paneBox.top&&b.top<paneBox.bottom;
    const inView=(b?:DOMRect)=>b&&visible(b)&&b.right>Math.max(box.left,paneBox.left)&&b.left<Math.min(box.right,paneBox.right);
    let cell=preferred?lookup(table,preferred):table.querySelector<HTMLElement>('.cell-picked');
    let bounds=cell?.getBoundingClientRect();
    // Use the visible end of a long selection, independently of keyboard focus.
    if(range&&!inView(bounds)){
      for(const address of [range.end,range.keys.at(-1),range.keys[0]]){
        if(!address||address===preferred)continue;
        const candidate=lookup(table,address),b=candidate?.getBoundingClientRect();
        if(inView(b)){cell=candidate;bounds=b;break}
      }
    }
    let fraction=0;
    if(!inView(bounds)){
      const x1=Math.max(box.left,paneBox.left),x2=Math.min(box.right,paneBox.right);
      const y1=Math.max(box.top,paneBox.top),y2=Math.min(box.bottom,paneBox.bottom);
      const y=bounds&&visible(bounds)?(Math.max(bounds.top,y1)+Math.min(bounds.bottom,y2))/2:(y1+y2)/2;
      const hit=document.elementFromPoint((x1+x2)/2,y)?.closest<HTMLElement>('[data-address]');
      cell=hit&&table.contains(hit)?hit:null;
      bounds=cell?.getBoundingClientRect();
      if(bounds&&!range&&!preferred)fraction=(y-bounds.top)/bounds.height;
    }
    let key=cell?.dataset.address;
    // A merged cell may cover the whole viewport. Its logical row survives
    // split/undo even when the cell at that address is hidden by a span.
    if(cell&&bounds&&bounds.top<paneBox.top&&Number(cell.getAttribute('rowspan'))>1){
      const y=Math.min(bounds.bottom-1,(paneBox.top+paneBox.bottom)/2);
      let lo=Number(cell.dataset.row)+1,hi=lo+Number(cell.getAttribute('rowspan'))-1;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(table.rows[mid]!.getBoundingClientRect().bottom<=y)lo=mid+1;else hi=mid;
      }
      key=(lo-1)+':'+cell.dataset.col;
      bounds=table.rows[lo]!.getBoundingClientRect();
      cell=null;
    }
    // Chromium can round a flush edge by a fraction of a CSS pixel.
    // Inserting a blank row changes the height at this address. Keep the
    // insertion edge fixed instead of aligning the new bottom to the old one.
    if(range&&!range.insertRow&&bounds&&bounds.top<paneBox.top-1&&bounds.bottom<=paneBox.bottom)fraction=1;
    const rect=bounds;
    return (grid=table,remap?:(key:string)=>string,history?:Offset)=>{
      if(!grid.isConnected||pagePane.hidden)return;
      const view=grid.closest<HTMLElement>('.size-viewport')!;
      pagePane.scrollLeft=history?.left??left;
      view.scrollLeft=x;
      const destination=key&&remap?remap(key):key;
      const targetCell=destination?lookup(grid,destination):null;
      const row=destination?grid.rows[Number(destination.split(':')[0])+1]:undefined;
      const now=(targetCell??row)?.getBoundingClientRect();
      const target=history?.top??(rect&&now?pagePane.scrollTop+now.top-rect.top+fraction*(now.height-rect.height):top);
      reserveTableSpace(target);
      pagePane.scrollTop=target;
      if(cell&&targetCell&&rect&&now&&view.scrollWidth>view.clientWidth)view.scrollLeft+=(now.left-rect.left)*100/zoom();
    };
  }
}
