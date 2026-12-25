namespace InsertionResolver {
  type Section={id:string;level:number;number:string;blocks:readonly {id:string}[]};
  export function at<T extends Section>(sections:readonly T[],anchor?:string,above=false){
    if(!anchor){
      const section=sections.at(-1);
      return {section,index:section?.blocks.length??0,before:null,after:undefined};
    }
    for(const [i,section] of sections.entries()){
      const pos=section.blocks.findIndex(block=>block.id===anchor);
      if(pos<0&&section.id!==anchor)continue;
      const index=pos<0?0:pos+(above?0:1);
      return {section,index,before:section.blocks[index]?.id??sections[i+1]?.id??null,
        after:section.blocks[index-1]?.id??null};
    }
  }
  export function boundary(sections:readonly Section[],doc:string,id:string,closed:boolean,
      y:number,box:{top:number;bottom:number}){
    if(y<box.top&&sections[0]?.id===id&&sections[0].number)
      return {section:'intro-'+doc,index:0,position:'before' as const};
    if(!closed||y<box.bottom)return;
    let i=sections.findIndex(s=>s.id===id);
    if(i<0)return;
    const level=sections[i]!.level;
    while(i+1<sections.length&&sections[i+1]!.level>level)i++;
    const last=sections[i]!;
    return {section:last.id,index:last.blocks.length,position:'after' as const};
  }
  export type Drop={target:Element;mark:HTMLElement;position:'before'|'after';before?:string;
    gap?:{section:string;index:number}};
  export function content(target:Element,outline:HTMLElement|null|undefined,sections:readonly Section[],
      doc:string,page:number,y:number,paged:boolean):Drop|undefined{
    if(outline)return {target,mark:outline,position:'after'};
    if(target instanceof HTMLElement&&target.classList.contains('empty-sheet'))
      return {target,mark:target,position:'after'};
    const card=target.closest<HTMLElement>('.adcn-section-card');
    if(!card?.dataset.section)return;
    const id=card.dataset.section,closed=card.classList.contains('closed');
    const gap=boundary(sections,doc,id,closed,y,card.getBoundingClientRect());
    if(gap)return {target,mark:card,position:gap.position,gap};
    // Hidden rows have no usable geometry. A drop on the title precedes the body.
    if(closed)return {target,mark:card,position:'after',before:at(sections,id)?.section?.blocks[0]?.id};
    const rows=Array.from(card.querySelectorAll<HTMLElement>('.adcn-block-item:not([hidden])'));
    const {before,after}=EditorCommands.dropSlot(rows,page,y,row=>{
      const rect=row.getBoundingClientRect();
      return {page:paged?Number(row.dataset.page):0,middle:rect.top+rect.height/2};
    });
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
    return {before:next?.id??null,position:next?'before' as const:'after' as const,mark};
  }
}
