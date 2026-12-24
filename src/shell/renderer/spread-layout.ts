namespace SpreadLayout {
  // One measurement pass before positioning. No reparenting of the editor controls.
  export function place(sheet:HTMLElement,pageLayer:HTMLElement,nodes:HTMLElement[],scale:number,
    width:number,gap:number,margin:number,pageHeight:number){
    const rows=nodes.map(n=>({
      n,h:Math.ceil(n.getBoundingClientRect().height/scale),heading:n.classList.contains('adcn-section-card')
    })).filter(row=>row.h>0);
    // A tag stays intact. Oversized tags extend their page and the next pair starts below it.
    const heights=[pageHeight];
    let page=0,y=margin;
    const placements=rows.map(({n,h,heading},i)=>{
      const space=y===margin?0:heading?24:10;
      const next=rows[i+1];
      const keep=heading&&next&&!next.heading&&h+10+next.h<=pageHeight-2*margin?10+next.h:0;
      if(y!==margin&&y+space+h+keep>pageHeight-margin){
        heights[++page]=pageHeight;y=margin;
      }else y+=space;
      const top=y;y+=h;heights[page]=Math.max(heights[page]!,y+margin);
      return {n,top,page,heading};
    });
    const tops:number[]=[];
    let height=0;
    if(!pageLayer.isConnected)sheet.prepend(pageLayer);
    while(pageLayer.childElementCount>heights.length)pageLayer.lastElementChild!.remove();
    for(let i=0;i<heights.length;i++){
      if(i%2===0){
        tops.push(height);
        height+=Math.max(heights[i]!,heights[i+1]??0)+gap;
      }
      let paper=pageLayer.children[i] as HTMLElement|undefined;
      if(!paper){
        paper=document.createElement('div');paper.className='page-paper';
        paper.dataset.number=String(i+1);pageLayer.append(paper);
      }
      paper.style.width=width+'px';paper.style.height=heights[i]+'px';
      paper.style.left=(i%2)*(width+gap)+'px';paper.style.top=tops[i>>1]+'px';
    }
    sheet.style.width=(page?2*width+gap:width)+'px';
    sheet.style.height=(height-gap)+'px';
    let sectionX=0,sectionY=0;
    for(const item of placements){
      const {n,page,top,heading}=item;
      const x=margin+page%2*(width+gap),y=tops[page>>1]!+top;
      const nested=n.parentElement!==sheet;
      n.style.setProperty('--page-x',(nested?x-sectionX:x)+'px');
      n.style.setProperty('--page-y',(nested?y-sectionY:y)+'px');
      n.dataset.page=String(page);
      n.toggleAttribute('data-page-start',top===margin);
      if(heading){sectionX=x;sectionY=y}
    }
  }
}
