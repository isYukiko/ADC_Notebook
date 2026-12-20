// Loaded as a local classic script, like the rest of the isolated renderer.
namespace TableEditing {
  type Style=import('../../contracts').CellStyle;
  type Action=import('../../tables').CellAction;
  type Cell=HTMLTableCellElement;
  type Data=import('../../tables/engineering').GridResult;
  let lastCopy:{text:string;origin?:[number,number]}|undefined;
  type Options={
    data:Data;
    axes:boolean;
    readOnly?:()=>boolean;
    tip:(message:string)=>void;
    show:(title:string,html:string)=>void;
    styles?:Readonly<Record<string,Style>>;
    fit:()=>void;
    fitMenu:(trigger:HTMLButtonElement)=>void;
    paints:Record<'color'|'background',string>;
    palette:(tool:HTMLElement,kind:'color'|'background',apply:(value:string)=>void)=>void;
    place:(menu:HTMLElement,x:number,y:number)=>void;
    history:(menu:HTMLElement)=>void;
    commit:(keys:string[],change:Action)=>void;
    popup:(x:number,y:number,items:[string,()=>void][],menu?:HTMLElement)=>void;
    branch:(trigger:HTMLButtonElement,build:(menu:HTMLElement)=>void)=>void;
  };
  const bar=document.getElementById('cell-bar')!;
  const address=(cell:Cell)=>cell.dataset.address!;
  const row=(cell:Cell)=>Number(cell.dataset.row);
  const col=(cell:Cell)=>Number(cell.dataset.col);
  const merged=(cell:Cell)=>cell.rowSpan>1||cell.colSpan>1;
  let active:Grid|undefined;
  const grids=new WeakMap<HTMLTableElement,Grid>();

  export function clear(){
    GridTools.stats();active?.reset();active=undefined;bar.hidden=true;bar.replaceChildren();
  }
  export function update(table:HTMLTableElement,data:Data){
    grids.get(table)?.update(data);
  }
  export function restore(table:HTMLTableElement,keys:string[]){
    grids.get(table)?.restore(keys);
  }
  document.addEventListener('pointerdown',e=>{
    if(!active)return;
    const target=e.target as Element;
    if(!active.table.contains(target)&&!target.closest('#cell-bar,#paint-options,#adcn-context-menu,.grid-axes'))clear();
  },true);
  document.addEventListener('focusin',event=>{
    if(active&&!active.table.contains(event.target as Node)&&
        !(event.target as Element).closest('#cell-bar,#paint-options,#adcn-context-menu'))clear();
  });
  document.addEventListener('copy',event=>{
    if(active&&event.clipboardData&&active.copySelection(event.clipboardData))event.preventDefault();
  });
  document.addEventListener('cut',event=>{
    if(active&&!active.isReadOnly()&&event.clipboardData&&active.copySelection(event.clipboardData,true))event.preventDefault();
  });
  document.addEventListener('paste',event=>{
    if(!active||!(event.target instanceof Element)||!active.table.contains(event.target))return;
    if(active.isReadOnly()){event.stopImmediatePropagation();event.preventDefault();return}
    const text=event.clipboardData?.getData('text/plain');
    if(!text||event.target instanceof HTMLTextAreaElement&&!text.includes('\t'))return;
    event.stopImmediatePropagation();event.preventDefault();active.paste(text);
  },true);
  document.addEventListener('keydown',event=>{
    if(!active||event.isComposing||document.querySelector('dialog[open],#adcn-context-menu:not([hidden])'))return;
    if(event.key==='Escape'){clear();return}
    if(active.key(event)){event.stopImmediatePropagation();event.preventDefault();return}
    if(active.isReadOnly())return;
    if(!event.ctrlKey||event.altKey||event.shiftKey)return;
    const key=event.key.toLowerCase();
    const mark=key==='b'?'bold':key==='i'?'italic':key==='u'?'underline':undefined;
    if(mark){
      event.preventDefault();event.stopImmediatePropagation();
      active.toggle(mark);
    }
  },true);

  export function mount(table:HTMLTableElement,options:Options){
    grids.set(table,new Grid(table,options));
  }
  class Grid {
    private cells:Cell[];
    private selected=new Set<Cell>();
    private anchor?:Cell;
    private start?:Cell;
    private end?:Cell;
    constructor(readonly table:HTMLTableElement,private opts:Options){
      this.cells=Array.from(table.querySelectorAll<Cell>('[data-address]'));
      if(this.opts.axes)GridTools.coordinates(table,(axis,i,e)=>this.axis(axis,i,e));
      table.addEventListener('focusin',e=>{
        const cell=(e.target as Element).closest<Cell>('[data-address]');
        if(cell&&!this.selected.has(cell))this.select([cell],cell);
      });
      table.addEventListener('dblclick',e=>{
        if(this.isReadOnly()){e.preventDefault();e.stopPropagation();return}
        const target=e.target as Element;
        if(target.closest('button')||e.ctrlKey||e.shiftKey||e.metaKey)return;
        const cell=target.closest<Cell>('[data-address]');
        if(!cell)return;
        const input=cell.querySelector('textarea')!;
        if(document.activeElement===input)return;
        e.preventDefault();e.stopPropagation();
        this.select([cell],cell);
        input.focus({preventScroll:true});
        input.setSelectionRange(input.value.length,input.value.length);
      });
      table.addEventListener('pointerdown',e=>this.down(e));
      table.addEventListener('pointermove',e=>this.move(e));
      table.addEventListener('pointerup',()=>this.stop());
      table.addEventListener('pointercancel',()=>this.stop());
      table.addEventListener('lostpointercapture',()=>this.stop());
      table.addEventListener('contextmenu',e=>{
        const cell=(e.target as Element).closest<Cell>('[data-address]');
        if(!cell)return;
        if(!this.selected.has(cell)){this.partialAxis=false;this.select([cell],cell)}
        if(!this.table.contains(document.activeElement))this.focus(cell);
        const field=e.target;
        if(field instanceof HTMLTextAreaElement&&field===document.activeElement&&field.selectionStart!==field.selectionEnd)return;
        e.preventDefault();e.stopPropagation();
        this.menu(e.clientX,e.clientY,cell);
      });
    }
    isReadOnly(){
      return !!this.opts.readOnly?.();
    }
    reset(){
      this.stop();
      this.selected.forEach(cell=>cell.classList.remove('cell-picked'));
      this.selected.clear();this.anchor=undefined;
    }
    restore(keys:string[]){
      const wanted=new Set(keys);
      const cells=this.cells.filter(cell=>wanted.has(address(cell)));
      const first=cells[0]??this.cells[0];
      if(first){this.select(cells.length?cells:[first],first);this.focus(first)}
    }
    private stop(){
      this.start=undefined;this.end=undefined;
    }
    private down(event:PointerEvent){
      if(event.button!==0||!event.isPrimary)return;
      const target=event.target as Element;
      if(target.closest('button,.size-col,.size-row'))return;
      const cell=target.closest<Cell>('[data-address]');
      if(!cell)return;
      if(target instanceof HTMLTextAreaElement&&target===document.activeElement&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey)return;
      event.preventDefault();
      if(event.shiftKey&&this.anchor){
        event.preventDefault();this.range(this.anchor,cell);
      }else if(event.ctrlKey||event.metaKey){
        event.preventDefault();
        const next=new Set(this.selected);
        if(!next.delete(cell))next.add(cell);
        if(!next.size){clear();return}
        this.select([...next],next.has(cell)?cell:next.values().next().value!);
      }else{
        this.start=cell;this.end=cell;
        this.select([cell],cell);
      }
      // Focus after extending the range so focusin cannot replace its anchor.
      this.axisStart=undefined;this.partialAxis=false;
      const focus=this.selected.has(cell)?cell:this.anchor!;
      focus.tabIndex=-1;
      focus.focus({preventScroll:true});
    }
    private move(event:PointerEvent){
      if(!this.start)return;
      if(!(event.buttons&1)){this.stop();return}
      const cell=document.elementFromPoint(event.clientX,event.clientY)?.closest<Cell>('[data-address]');
      if(!cell||!this.table.contains(cell)||cell===this.end)return;
      this.end=cell;
      if(!this.table.hasPointerCapture(event.pointerId))this.table.setPointerCapture(event.pointerId);
      this.range(this.start,cell);
    }
    private range(a:Cell,b:Cell){
      const top=Math.min(row(a),row(b)),bottom=Math.max(row(a)+a.rowSpan,row(b)+b.rowSpan);
      const left=Math.min(col(a),col(b)),right=Math.max(col(a)+a.colSpan,col(b)+b.colSpan);
      this.select(this.cells.filter(c=>row(c)<bottom&&row(c)+c.rowSpan>top&&col(c)<right&&col(c)+c.colSpan>left),a);
    }
    private select(cells:Cell[],anchor:Cell){
      if(active!==this){clear();active=this}
      this.anchor=anchor;
      this.selected.forEach(cell=>cell.classList.remove('cell-picked'));
      this.selected=new Set(cells);
      this.selected.forEach(cell=>cell.classList.add('cell-picked'));
      if(cells.length>1&&this.table.contains(document.activeElement))(document.activeElement as HTMLElement).blur();
      GridTools.stats(this.selected,this.opts.data);
      this.toolbar();
    }
    private partialAxis=false;
    private axisStart?:{axis:string;i:number};
    private axis(axis:string,i:number,e:MouseEvent){
      const include=(c:Cell,k:number)=>axis==='row'?row(c)<=k&&k<row(c)+c.rowSpan:col(c)<=k&&k<col(c)+c.colSpan;
      const first=e.shiftKey&&this.axisStart?.axis===axis?this.axisStart.i:i;
      if(!e.shiftKey)this.axisStart={axis,i};
      const range=this.cells.filter(c=>{
        const n=axis==='row'?row(c):col(c);
        return axis==='all'||include(c,Math.min(first,i))||n>=Math.min(first,i)&&n<=Math.max(first,i);
      });
      if(!range.length)return;
      let cells=range;
      if(e.type==='contextmenu'&&range.every(c=>this.selected.has(c)))cells=[...this.selected];
      else if(e.ctrlKey){
        const set=new Set(this.selected);
        const remove=range.every(c=>set.has(c));
        for(const c of range)if(remove)set.delete(c);else set.add(c);
        cells=[...set];
      }
      if(!cells.length){clear();return}
      // Track axis selection separately. A merged cell may start outside
      // the selected row, so its address alone is unsafe for deletion.
      this.partialAxis=axis!=='all'&&cells.some(c=>{
        const start=axis==='row'?row(c):col(c),span=axis==='row'?c.rowSpan:c.colSpan;
        return span>1&&(start<Math.min(first,i)||start+span-1>Math.max(first,i));
      });
      this.select(cells,cells[0]!);this.focus(cells[0]!);
      if(e.type==='contextmenu')this.menu(e.clientX,e.clientY,cells[0]!);
    }
    private focus(c:Cell){
      c.tabIndex=-1;c.focus({preventScroll:true});
    }
    update(data:Data){
      this.opts.data=data;
      if(active===this)GridTools.stats(this.selected,data);
    }
    key(e:KeyboardEvent){
      if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLButtonElement)return;
      const editing=e.target instanceof HTMLTextAreaElement;
      const key=e.key;
      if(e.ctrlKey||e.metaKey){
        if(editing)return;
        if(key.toLowerCase()==='a'){this.select(this.cells,this.cells[0]!);return true}
        if(['c','v','x'].includes(key.toLowerCase()))e.stopImmediatePropagation();
        return;
      }
      if(!this.anchor||e.altKey)return;
      if(key==='Delete'&&!editing){if(!this.isReadOnly())this.apply({op:'erase'});return true}
      if(editing&&key!=='Tab'&&(key!=='Enter'||e.shiftKey))return;
      if(!['Tab','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))return;
      const current=this.anchor;
      let next:Cell|undefined;
      if(key==='Tab')next=this.cells[this.cells.indexOf(current)+(e.shiftKey?-1:1)];
      else{
        const dx=key==='ArrowLeft'?-1:key==='ArrowRight'?current.colSpan:0;
        const dy=dx?0:key==='ArrowUp'||key==='Enter'&&e.shiftKey?-1:current.rowSpan;
        const y=row(current)+dy,x=col(current)+dx;
        next=this.cells.find(c=>row(c)<=y&&row(c)+c.rowSpan>y&&col(c)<=x&&col(c)+c.colSpan>x);
      }
      if(!next)next=current;
      this.select([next],next);this.focus(next);
      next.scrollIntoView({block:'nearest',inline:'nearest'});
      return true;
    }
    private clipboard(cut=false,values=false){
      const cells=[...this.selected];
      if(!cells.length)return;
      let y=Infinity,x=Infinity,b=-1,r=-1;
      for(const c of cells){y=Math.min(y,row(c));x=Math.min(x,col(c));b=Math.max(b,row(c)+c.rowSpan);r=Math.max(r,col(c)+c.colSpan)}
      if((b-y)*(r-x)>250000){this.opts.tip(UiI18n.t('Copy a smaller range.'));return}
      const lines=Array.from({length:b-y},()=>Array<string>(r-x).fill(''));
      for(const cell of cells){
        const raw=cell.querySelector('textarea')!.value;
        const s=values?this.opts.data.display[address(cell)]??raw:raw;
        lines[row(cell)-y]![col(cell)-x]=/[\t\n"\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
      }
      const text=lines.map(r=>r.join('\t')).join('\n');
      return {text,origin:cut||values||!cells.some(c=>c.querySelector('textarea')!.value.startsWith('='))?undefined:[y,x] as [number,number]};
    }
    copySelection(data:DataTransfer,cut=false){
      if(cut&&this.isReadOnly())return false;
      if(document.activeElement instanceof HTMLTextAreaElement)return false;
      const clip=this.clipboard(cut);
      if(!clip?.text)return false;
      data.setData('text/plain',clip.text);lastCopy=clip.origin?clip:undefined;
      if(cut)this.apply({op:'erase'});
      return true;
    }
    paste(text:string){
      if(!text||this.isReadOnly())return;
      const normalize=(s:string)=>s.replace(/\r\n/g,'\n');
      const origin=lastCopy&&normalize(lastCopy.text)===normalize(text)?lastCopy.origin:undefined;
      this.apply({op:'paste',text,origin});
    }
    private menu(x:number,y:number,cell:Cell){
      type Items=[string,()=>void][];
      const t=UiI18n.t;
      const keys=[...this.selected].map(address);
      const commit=(change:Action)=>{
        if(this.partialAxis&&(change.op==='deleteRows'||change.op==='deleteCols')){
          this.opts.tip(t('Split merged cells before deleting a partial range.'));return;
        }
        this.opts.commit(keys,change);
      };
      const transfer=async(cut:boolean,values=false)=>{
        const clip=this.clipboard(cut,values);
        if(!clip?.text)return;
        try{
          await navigator.clipboard.writeText(clip.text);lastCopy=clip.origin?clip:undefined;
          if(cut)commit({op:'erase'});
        }catch{this.opts.tip(t('Use the keyboard shortcut to copy cells.'))}
      };
      const insert=(side:'above'|'below'|'left'|'right')=>this.opts.commit([address(cell)],{op:'insert',side});
      if(this.isReadOnly()){
        this.opts.popup(x,y,[
          [t('Copy'),()=>transfer(false)],
          [t('Copy Values'),()=>transfer(false,true)],
          [t('Select All'),()=>{this.select(this.cells,this.cells[0]!);this.focus(this.cells[0]!)}],
        ]);
        const menu=document.getElementById('adcn-context-menu')!;
        this.opts.place(menu,x,y);
        return;
      }
      const main:Items=[];
      const branches=new Map<string,Items>();
      const sub=(title:string,items:Items)=>{branches.set(title,items);main.push([title,()=>{}])};
      main.push([t('Copy'),()=>transfer(false)],[t('Cut'),()=>transfer(true)],[t('Paste'),async()=>{
        try{this.paste(await navigator.clipboard.readText())}catch{this.opts.tip(t('Use Ctrl+V to paste cells.'))}
      }],[t('Select All'),()=>{this.select(this.cells,this.cells[0]!);this.focus(this.cells[0]!)}]);
      sub(t('Insert'),[[t('Row Above'),()=>insert('above')],[t('Row Below'),()=>insert('below')],
        [t('Column Left'),()=>insert('left')],[t('Column Right'),()=>insert('right')]]);
      sub(t('Delete'),[[t('Clear Contents'),()=>commit({op:'erase'})],[t('Delete Rows'),()=>commit({op:'deleteRows'})],
        [t('Delete Columns'),()=>commit({op:'deleteCols'})]]);
      if(this.canMerge())main.push([t('Merge Cells'),()=>commit({op:'merge'})]);
      if([...this.selected].some(merged))main.push([t('Split Cells'),()=>commit({op:'split'})]);
      const eng=keys.every(k=>this.opts.styles?.[k]?.engineering);
      const engLabel=t('Engineering Notation');
      const moreLabel=t('More');
      sub(moreLabel,[[engLabel,()=>commit({op:'style',style:{engineering:!eng}})],
        [t('Conditional Formatting…'),()=>GridTools.rulePanel(this.opts.styles?.[address(cell)]?.rule,this.opts.show,rule=>commit({op:'rule',rule}))],
        [t('Copy Values'),()=>transfer(false,true)],[t('Transpose Table'),()=>commit({op:'transpose'})],
        [t('AutoFit Contents'),this.opts.fit],[t('Cell Shading…'),()=>this.palette('fill')],
        [t('Automatic Text Color'),()=>commit({op:'resetColor',key:'color'})],[t('No Fill'),()=>commit({op:'resetColor',key:'fill'})]]);
      this.opts.popup(x,y,main);
      const menu=document.getElementById('adcn-context-menu')!;
      const edit=document.createElement('div');edit.className='menu-row';
      edit.append(...Array.from(menu.children).slice(0,4));menu.prepend(edit);
      const more=menu.lastElementChild!;
      this.opts.history(menu);
      menu.append(more);
      menu.querySelectorAll('button').forEach(btn=>{
        const items=branches.get(btn.textContent!);
        if(items)this.opts.branch(btn,child=>{
          this.opts.popup(x,y,items,child);
          const toggle=Array.from(child.querySelectorAll('button')).find(b=>b.textContent===engLabel);
          if(toggle){
            toggle.setAttribute('role','menuitemcheckbox');
            toggle.setAttribute('aria-checked',String(eng));
          }
        });
        if(btn.textContent===moreLabel)btn.classList.add('menu-break');
      });
      this.opts.place(menu,x,y);
    }
    private canMerge(){
      if(this.selected.size<2)return false;
      let x=Infinity,y=Infinity,u=-1,v=-1;
      for(const c of this.selected){
        if(merged(c))return false;
        x=Math.min(x,col(c));y=Math.min(y,row(c));u=Math.max(u,col(c));v=Math.max(v,row(c));
      }
      return (u-x+1)*(v-y+1)===this.selected.size;
    }
    private apply(action:Action){
      if(this.isReadOnly())return;
      this.opts.commit([...this.selected].map(address),action);
    }
    private style(s:Style){this.apply({op:'style',style:s})}
    private enabled(key:'bold'|'italic'|'underline'|'strike'){
      return [...this.selected].every(c=>this.opts.styles?.[address(c)]?.[key]??(key==='bold'&&row(c)===-1));
    }
    toggle(key:'bold'|'italic'|'underline'|'strike'){this.style({[key]:!this.enabled(key)})}
    private palette(kind:'fill'|'color'){
      const trigger=bar.querySelector<HTMLElement>('[data-tool="'+kind+'"]')!;
      this.opts.palette(trigger,kind==='fill'?'background':'color',value=>this.style({[kind]:value}));
    }
    private toolbar(){
      if(this.isReadOnly()){bar.hidden=true;bar.replaceChildren();return}
      bar.replaceChildren();bar.hidden=false;
      const extra=document.createElement('div');extra.className='format-extra';
      const tool=(id:string,label:string,title:string,run:()=>void)=>{
        const b=document.createElement('button');b.dataset.tool=id;b.textContent=label;b.title=title;
        b.setAttribute('aria-label',title);b.onmousedown=e=>e.preventDefault();b.onclick=e=>{e.stopPropagation();run()};extra.append(b);return b;
      };
      const icons:Record<string,string>={
        borders:'M3 3h18v18H3z M12 3v2m0 3v2m0 4v2m0 3v2M3 12h2m3 0h2m4 0h2m3 0h2',
        fit:'M3 4v16M21 4v16M6 12h12M9 9l-3 3 3 3M15 9l3 3-3 3',
        merge:'M3 7V4h18v3M3 17v3h18v-3M2 12h7m-3-3 3 3-3 3M22 12h-7m3-3-3 3 3 3',
        split:'M12 3v18M9 12H2m3-3-3 3 3 3M15 12h7m-3-3 3 3-3 3',
      };
      const t=UiI18n.t;
      const first=this.opts.styles?.[address(this.anchor!)]??{};
      const select=(title:string,values:string[],value:string,change:(v:string)=>void,inExtra=false)=>{
        const s=document.createElement('select');s.title=title;s.setAttribute('aria-label',title);
        values.forEach(v=>s.add(new Option(t(v),v)));s.value=value;s.onchange=()=>change(s.value);(inExtra?extra:bar).append(s);
      };
      const sizes=new Set([...this.selected].map(c=>this.opts.styles?.[address(c)]?.size??13));
      select(t('Font Size'),GridTools.fontSizes,sizes.size>1?'':GridTools.fontName(first.size??13,13),
        v=>this.style({size:GridTools.fontPixels(v,13)}));
      // Reuse the exact text controls, including SVGs and semantic marks.
      for(const id of ['bold','italic','strike','underline','color','fill'] as const){
        const key=id==='fill'?'background':id;
        const source=document.querySelector<HTMLButtonElement>('#format-bar [data-format="'+key+'"]')!;
        const b=source.cloneNode(true) as HTMLButtonElement;
        b.removeAttribute('id');delete b.dataset.format;b.dataset.tool=id;
        b.onmousedown=e=>e.preventDefault();
        if(id==='color'||id==='fill'){
          const paint=id==='color'?'color':'background';
          b.title=t(id==='color'?'Text Color':'Cell Shading')+UiI18n.pick(' · Right-click to choose',' · 右键选色');
          const values=new Set([...this.selected].map(c=>this.opts.styles?.[address(c)]?.[id]));
          const active=values.size===1&&!!first[id];
          b.setAttribute('aria-pressed',values.size>1?'mixed':String(active));
          b.style.setProperty('--paint',active?first[id]!:this.opts.paints[paint]);
          b.onclick=e=>{
            e.stopPropagation();
            if(active)this.apply({op:'resetColor',key:id});
            else this.style({[id]:this.opts.paints[paint]});
          };
          b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();this.palette(id)};
        }else{
          b.title=source.title.split(' (')[0]!;
          b.setAttribute('aria-pressed',String(this.enabled(id)));
          b.onclick=e=>{e.stopPropagation();this.toggle(id)};
        }
        bar.append(b);
      }
      bar.append(extra);
      select(t('Text Alignment'),['Left','Center','Right'],({left:'Left',right:'Right',center:'Center'})[first.align??'left'],
        v=>this.style({align:v.toLowerCase() as Style['align']}),true);
      const framed=[...this.selected].every(cell=>(this.opts.styles?.[address(cell)]?.borders??15)===15);
      const borders=tool('borders','',t('Borders'),()=>this.apply({op:'borders',mode:framed?'none':'all'}));
      borders.setAttribute('aria-pressed',String(framed));
      const fit=tool('fit',t('AutoFit'),t('AutoFit'),()=>this.opts.fitMenu(fit));
      fit.setAttribute('aria-haspopup','menu');
      tool('merge',t('Merge'),t('Merge Cells'),()=>this.apply({op:'merge'})).disabled=!this.canMerge();
      tool('split',t('Split'),t('Split Cells'),()=>this.apply({op:'split'})).disabled=![...this.selected].some(merged);
      const splitting=[...this.selected].some(merged);
      extra.querySelector<HTMLElement>('[data-tool=split]')!.hidden=!splitting;
      extra.querySelector<HTMLElement>('[data-tool=merge]')!.hidden=splitting;
      const more=tool('more','',t('Cell Actions'),()=>{
        const p=more.getBoundingClientRect();this.menu(p.left,p.bottom+4,this.anchor!);
      });
      for(const [id,d] of Object.entries(icons)){
        bar.querySelector('[data-tool="'+id+'"]')!.innerHTML='<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
      }
      more.innerHTML='<svg class="lucide" aria-hidden="true"><use href="#ic-MoreHorizontal"/></svg>';
    }
  }
}
