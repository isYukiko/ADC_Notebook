namespace InsertionResolver {
  type Section={id:string;level:number;number:string;blocks:readonly {id:string}[]};
  // Flat document order includes hidden descendants. The following section
  // of the same or higher rank is the first tag outside this subtree.
  function tail(sections:readonly Section[],i:number){
    const level=sections[i]!.level;
    while(i+1<sections.length&&sections[i+1]!.level>level)i++;
    return i;
  }
  export function at<T extends Section>(sections:readonly T[],anchor?:string,above=false,folded?:ReadonlySet<string>){
    if(!anchor){
      const section=sections.at(-1);
      return {section,index:section?.blocks.length??0,before:null,after:undefined,unfold:undefined};
    }
    for(const [i,section] of sections.entries()){
      const pos=section.blocks.findIndex(block=>block.id===anchor);
      if(pos<0&&section.id!==anchor)continue;
      const unfold=pos<0&&!above&&folded?.has(anchor)?anchor:undefined;
      const owner=unfold?tail(sections,i):i;
      const dest=sections[owner]!;
      const index=unfold?dest.blocks.length:pos<0?0:pos+(above?0:1);
      return {section:dest,index,before:dest.blocks[index]?.id??sections[owner+1]?.id??null,
        after:dest.blocks[index-1]?.id??null,unfold};
    }
  }
  export function boundary(sections:readonly Section[],doc:string,id:string,closed:boolean,
      y:number,box:{top:number;bottom:number}){
    if(y<box.top&&sections[0]?.id===id&&sections[0].number)
      return {section:'intro-'+doc,index:0,position:'before' as const};
    if(!closed||y<box.top)return;
    const i=sections.findIndex(s=>s.id===id);
    if(i<0)return;
    const last=sections[tail(sections,i)]!;
    return {section:last.id,index:last.blocks.length,position:'after' as const};
  }
  export type Drop={target:Element;mark:HTMLElement;position:'before'|'after'|'left'|'right';before?:string;
    gap?:{section:string;index:number}};
  export function content(target:Element,outline:HTMLElement|null|undefined,sections:readonly Section[],
      doc:string,page:number,y:number,paged:boolean,fieldX?:number):Drop|undefined{
    if(target instanceof HTMLElement&&target.classList.contains('empty-sheet'))
      return {target,mark:target,position:'after'};
    const card=target.closest<HTMLElement>('.adcn-section-card');
    if(!card?.dataset.section)return;
    const id=card.dataset.section,closed=card.classList.contains('closed');
    if(outline&&!closed)return {target,mark:outline,position:'after'};
    const box=card.getBoundingClientRect();
    // Include the upper rim of the next title in the gap. Never send a drop
    // intended for the gap to a heading's inline editor.
    if(!outline&&y<box.top+6&&!card.classList.contains('preamble')){
      const title=card.querySelector<HTMLElement>('.adcn-title-preview');
      const height=title?.getBoundingClientRect().height||box.height;
      if(y<box.top+Math.min(6,height/5)){
        const prior=sections[sections.findIndex(s=>s.id===id)-1];
        if(prior)return {target,mark:card,position:'before',
          gap:{section:prior.id,index:prior.blocks.length}};
      }
    }
    const gap=boundary(sections,doc,id,closed,outline?box.bottom:y,box);
    if(gap)return {target,mark:outline??card,position:gap.position,gap};
    const rows=Array.from(card.querySelectorAll<HTMLElement>('.adcn-block-item:not([hidden])'));
    // Adjacent headings have no body row to receive a synthetic drop.
    // Commit the marked slot directly even when the upper heading is selected.
    if(!rows.length&&y>=box.bottom&&target===card){
      const owner=sections.find(s=>s.id===id);
      if(owner)return {target,mark:card,position:'after',gap:{section:id,index:owner.blocks.length}};
    }
    // In the body of a Field row, compare horizontal centres in document order.
    // Keep the top and bottom edges available for vertical drops.
    const fieldRow=(row:HTMLElement,r:DOMRect)=>fieldX!==undefined&&row.classList.contains('field-card')&&
      (!paged||Number(row.dataset.page)===page)&&y>=r.top+r.height*.12&&y<=r.bottom-r.height*.12;
    const {before,after}=EditorCommands.dropSlot(rows,page,y,row=>{
      const rect=row.getBoundingClientRect();
      const middle=fieldRow(row,rect)?y+(rect.left+rect.width/2-fieldX!):rect.top+rect.height/2;
      return {page:paged?Number(row.dataset.page):0,middle};
    });
    if(fieldX!==undefined){
      for(const mark of [before,after]){
        if(mark&&fieldRow(mark,mark.getBoundingClientRect()))
          return {target:card,mark,position:mark===before?'left':'right',before:before?.dataset.block};
      }
    }
    return {target,mark:before??after??card,position:before?'before':'after',before:before?.dataset.block};
  }
  export function heading(items:readonly {id:string;node:HTMLElement}[],page:number,y:number,paged:boolean){
    const slot=EditorCommands.dropSlot(items,page,y,({node})=>{
      const title=node.classList.contains('adcn-section-card')?
        node.querySelector<HTMLElement>('.adcn-title-preview')!:node;
      const box=(title.offsetHeight?title:node).getBoundingClientRect();
      return {page:paged?Number(node.dataset.page):0,middle:box.top+box.height/2};
    });
    const next=slot.before,mark=(next??slot.after!).node;
    return {before:next?.id??null,previous:slot.after?.id,position:next?'before' as const:'after' as const,mark};
  }
}
