// Loaded as a local classic script, like the rest of the isolated renderer.
namespace TableEditing {
  export function nextAlignment(current:string|undefined){
    if(current==='mixed')return 'left' as const;
    return current==='center'?'right' as const:current==='right'?'left' as const:'center' as const;
  }
  export function showAlignment(button:HTMLElement,value:string,image=false){
    const current=value==='center'||value==='right'||value==='mixed'?value:'left';
    const t=UiI18n.t;
    const label=t(image?'Alignment':'Text Alignment')+' · '+t(current==='mixed'?'Mixed':current==='right'?'Right':current==='center'?'Center':'Left');
    button.title=label;button.setAttribute('aria-label',label);
    if(button.dataset.align===current)return;
    button.dataset.align=current;
    if(current==='mixed'){
      button.innerHTML='<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4.5h18 M3 9.5h10 M7 14.5h10 M11 19.5h10"/></svg>';
      return;
    }
    const x=current==='right'?11:current==='center'?7:3;
    button.innerHTML='<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4.5h18 M'+x+' 9.5h10 M3 14.5h18 M'+x+' 19.5h10"/></svg>';
  }
  type Style=import('../../contracts').CellStyle;
  type Action=import('../../tables').CellAction;
  type Cell=HTMLTableCellElement;
  type Data=import('../../tables/engineering').GridResult;
  type Spans=Record<string,import('../../contracts').CellSpan>;
  type CellCopy={text:string;tsv?:string;origin?:[number,number];token?:string;spans?:Spans;styles?:Record<string,Style>};
  let lastCopy:CellCopy|undefined;
  function copiedCells(text:string,html:string){
    if(!lastCopy||lastCopy.token&&!html.includes('adc-'+lastCopy.token))return;
    if(lastCopy.text===text||lastCopy.text===text.replace(/\r\n/g,'\n'))return lastCopy;
  }
  const needsQuotes=(value:string)=>/[\t\n"\r]/.test(value);
  const tsvCell=(value:string)=>needsQuotes(value)?'"'+value.replace(/"/g,'""')+'"':value;
  const htmlCell=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\r?\n/g,'<br style="mso-data-placement:same-cell">');

  // Quote even empty cells so a single blank cell survives the TSV parser.
  export function markdownGrid(text:string){
    if(text.includes('\t'))return;
    const lines=text.trim().split(/\r?\n/);
    if(!lines[0]?.includes('|')||!lines[1]?.includes('|'))return;
    const split=(line:string)=>line.trim().replace(/^\||(?<!\\)\|$/g,'').split(/(?<!\\)\|/).map(v=>v.trim());
    const divider=split(lines[1]);
    if(!divider.every(v=>/^:?-{3,}:?$/.test(v)))return;
    lines.splice(1,1);
    const rows=lines.map(split);
    if(rows.some(r=>r.length!==divider.length))return null;
    return rows.map(r=>r.map(v=>'"'+v.replace(/\\\|/g,'|').replace(/<br\s*\/?>/gi,'\n').replace(/"/g,'""')+'"').join('\t')).join('\n');
  }
  // Parse only cell formatting. Clipboard markup stays in an inert template.
  function clipboardStyles(root:DocumentFragment){
    const classes=new Map<string,CSSStyleDeclaration>();
    const defaultColors=new Map<string,string>();
    // Excel often uses .xlNN rules instead of inline declarations.
    for(const tag of Array.from(root.querySelectorAll('style'))){
      const sheet=new CSSStyleSheet();
      sheet.replaceSync(tag.textContent??'');
      for(const rule of Array.from(sheet.cssRules)){
        if(!(rule instanceof CSSStyleRule))continue;
        for(const selector of rule.selectorText.split(',')){
          const key=selector.trim();
          const name=/^(?:td|th)?\.([\w-]+)$/i.exec(key)?.[1];
          if(name)classes.set(name,rule.style);
          else if(/^(table|thead|tbody|tfoot|tr|td|th)$/i.test(key)&&rule.style.color)
            defaultColors.set(key.toUpperCase(),rule.style.color);
        }
      }
    }
    const colors=new Map<string,string>();
    const probe=document.createElement('span').style;
    const pen=document.createElement('canvas').getContext('2d');
    function color(value:string){
      if(colors.has(value))return colors.get(value);
      if(!pen||!value||value==='transparent'||value==='currentcolor')return;
      probe.color='';
      probe.color=value;
      if(!probe.color||/var\(|inherit|initial|unset|currentcolor/i.test(probe.color))return;
      pen.fillStyle='transparent';
      pen.fillStyle=probe.color;
      const hex=String(pen.fillStyle);
      if(!/^#[\da-f]{6}$/i.test(hex))return;
      colors.set(value,hex);
      return hex;
    }
    const cache=new WeakMap<HTMLElement,Style>();
    function read(el:HTMLElement):Style{
      const cached=cache.get(el);
      if(cached)return cached;
      const style:Style={};
      const fill=color(el.getAttribute('bgcolor')??'');
      if(fill)style.fill=fill;
      const foreground=color(defaultColors.get(el.tagName)??'')??color(el.getAttribute('color')??'');
      if(foreground)style.color=foreground;
      const align=el.getAttribute('align')?.toLowerCase();
      if(align==='left'||align==='center'||align==='right')style.align=align;
      if(el.tagName==='TH')style.bold=true;
      const apply=(css:CSSStyleDeclaration)=>{
        const bg=color(css.backgroundColor);
        if(bg)style.fill=bg;
        const ink=color(css.color);
        if(ink)style.color=ink;
        if(css.textAlign==='left'||css.textAlign==='right'||css.textAlign==='center')style.align=css.textAlign;
        const w=css.fontWeight;
        if(w==='bold'||w==='bolder'||Number(w)>=600)style.bold=true;
        else if(w==='normal'||Number(w)>0)style.bold=false;
      };
      for(const name of Array.from(el.classList)){
        const css=classes.get(name);
        if(css)apply(css);
      }
      apply(el.style);
      if(el.tagName!=='TD'&&el.tagName!=='TH')cache.set(el,style);
      return style;
    }
    return (cell:HTMLTableCellElement)=>{
      const row=cell.parentElement!;
      const style={...read(row.closest('table')!),...read(row.parentElement!),...read(row),...read(cell)};
      // Excel may wrap all the text in several layers, e.g. <b><font color=...>.
      let child=cell.firstElementChild;
      const text=child?cell.textContent?.trim():'';
      while(child instanceof HTMLElement && child.textContent?.trim()===text){
        if(child.matches('strong,b'))style.bold=true;
        Object.assign(style,read(child));
        child=child.firstElementChild;
      }
      return style;
    };
  }
  // Work only on the inert clipboard fragment, after reading the cell's style.
  // Word folds long HTML source lines but uses paragraphs and BR for actual breaks.
  function clipboardCellText(cell:Cell){
    for(const node of cell.querySelectorAll('style,script,noscript,o\\:p'))node.remove();
    const walker=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      node.nodeValue=(node.nodeValue??'')
        .replace(/(?<=[\u3400-\u9fff])[ \t]*\r?\n[ \t]*(?=[\u3400-\u9fff])/g,'')
        .replace(/[ \t]*\r?\n[ \t]*/g,' ');
    }
    for(const br of cell.querySelectorAll('br'))br.replaceWith('\n');
    const paragraphs=cell.querySelectorAll('p');
    const value=(el:Element)=>(el.textContent??'').replace(/\u00a0/g,' ').trim();
    return paragraphs.length?Array.from(paragraphs,value).join('\n'):value(cell);
  }
  // Keep Excel's exact text when it has a slot for every column. Word and
  // stripped HTML fragments may omit the empty slots covered by a merge.
  function matchesMergedGrid(text:string,grid:Cell[][],width:number,height:number){
    // Only check positions. Tabs and newlines inside a quoted field are data.
    const lines=text.replace(/\r\n?/g,'\n').replace(/\n$/,'')
      .replace(/(^|[\t\n])"(?:[^"]|"")*"(?=[\t\n]|$)/g,(field,sep:string)=>
        field.length===sep.length+2?sep:sep+'x').split('\n');
    if(lines.length!==height)return false;
    return lines.every((line,r)=>{
      const fields=line.split('\t');
      return fields.length===width&&fields.every((value,c)=>!value||grid[r]?.[c]!==undefined);
    });
  }
  // Excel's CF_HTML fragment can start at <col> or <tr>, inside the table.
  export function clipboardTable(text:string,html:string,options:{image?:boolean;editing?:boolean}={}){
    if(!/<(?:table|tr)\b/i.test(html))return;
    const source=copiedCells(text,html);
    if(source?.tsv)return {tsv:source.tsv,spans:source.spans,styles:source.styles};
    const template=document.createElement('template');
    template.innerHTML=/<table\b/i.test(html)?html:'<table>'+html+'</table>';
    const table=template.content.querySelector('table');
    if(!table?.rows.length)return;
    // A standalone Word drawing can be wrapped in an empty layout table.
    if(!text.trim()&&!text.includes('\t')&&!table.textContent?.trim()&&
       (options.image||table.querySelector('img,svg,object,v\\:shape')))return;
    if(options.editing&&text&&!text.includes('\t')&&table.rows.length===1&&table.rows[0]!.cells.length===1)return;
    const styles:Record<string,Style>={},readStyle=clipboardStyles(template.content);
    const spans:Spans={},until:number[]=[],grid:Cell[][]=[];
    let width=0,height=table.rows.length;
    // Word's plain text loses merged columns and does not quote line breaks.
    // Sanitized clipboard fragments may retain only the paragraph tags.
    const word=/urn:schemas-microsoft-com:office:word|Word\.Document|mso-yfti-|MsoNormalTable/i.test(html)
      ||!!table.querySelector('td p,th p');
    const useHtml=word||!text.trim()||(!text.includes('\t')&&table.rows[0]!.cells.length>1);
    const needGrid=useHtml||!!table.querySelector('td[rowspan],th[rowspan],td[colspan],th[colspan]');
    for(let r=0;r<table.rows.length;r++){
      let c=0;
      const line:Cell[]=[];
      for(const cell of table.rows[r]!.cells){
        const rows=cell.rowSpan||table.rows.length-r,cols=cell.colSpan;
        // A prior rowspan may occupy the middle of a colspan, not just its first slot.
        for(let j=c;j<c+cols;j++)if((until[j]??0)>r)c=j+1;
        width=Math.max(width,c+cols);height=Math.max(height,r+rows);
        if(width*height>250000)return;
        const style=readStyle(cell);
        if(Object.keys(style).length)styles[r+':'+c]=style;
        if(rows>1||cols>1){
          spans[r+':'+c]={rows,cols};
          for(let j=c;j<c+cols;j++)until[j]=r+rows;
        }
        if(needGrid)line[c]=cell;
        c+=cols;
      }
      if(needGrid)grid.push(line);
    }
    if(useHtml||(needGrid&&!matchesMergedGrid(text,grid,width,height))){
      text=Array.from({length:height},(_,i)=>{
        const row=grid[i]??[];
        row.length=width;
        return row.map(cell=>tsvCell(clipboardCellText(cell))||'""').join('\t');
      }).join('\n')+'\n';
    }
    return {tsv:text,spans:Object.keys(spans).length?spans:undefined,styles:Object.keys(styles).length?styles:undefined};
  }
  type Options={
    memoryKey:string;
    data:Data;
    axes:boolean;
    pinSelection?:(key:string)=>()=>void;
    readOnly?:()=>boolean;
    tip:(message:string)=>void;
    standardColors:readonly (readonly [string,string,string])[];
    show:(title:string,html:string)=>void;
    spans?:Readonly<Spans>;
    styles?:Readonly<Record<string,Style>>;
    paints:Record<'color'|'background',string>;
    palette:(tool:HTMLElement,kind:'color'|'background',apply:(value:string)=>void)=>void;
    place:(menu:HTMLElement,x:number,y:number)=>void;
    commit:(keys:string[],change:Action)=>Promise<void>;
    enqueue:(task:()=>Promise<void>)=>Promise<void>;
    popup:(x:number,y:number,items:[string,()=>void][],menu?:HTMLElement)=>void;
    branch:(trigger:HTMLButtonElement,build:(menu:HTMLElement)=>void)=>void;
  };
  const bar=document.getElementById('cell-bar')!;
  const address=(cell:Cell)=>cell.dataset.address!;
  const row=(cell:Cell)=>Number(cell.dataset.row);
  const col=(cell:Cell)=>Number(cell.dataset.col);
  const merged=(cell:Cell)=>cell.rowSpan>1||cell.colSpan>1;
  let active:Grid|undefined;
  // Windows chooses the IME target before keydown. A writable single cell
  // already owns native focus while Selected, but the grid still owns commands.
  function editingCell(target:EventTarget|null):target is HTMLTextAreaElement{
    return target instanceof HTMLTextAreaElement&&!target.hasAttribute('data-cell-ready');
  }
  let gutterSelection:CellSelection|undefined;
  const grids=new WeakMap<HTMLTableElement,Grid>();

  // The selection swatch is independent of the remembered palette shortcut.
  export function paintState(button:HTMLElement,ink:boolean,values:(string|undefined)[]){
    const value=values[0]?.toLowerCase();
    const mixed=values.some(v=>v?.toLowerCase()!==value);
    button.setAttribute('aria-pressed',mixed?'mixed':String(!!value));
    button.style.setProperty('--paint',mixed?'transparent':value??(ink?'var(--fg)':'transparent'));
  }
  export function clear(){
    gutterSelection=undefined;
    const table=active?.table;
    if(table)document.dispatchEvent(new CustomEvent('adc-cell-clear',{detail:table}));
    GridTools.stats();active?.reset();active=undefined;bar.hidden=true;bar.replaceChildren();
  }
  export function beforeReindex(table:HTMLTableElement){
    if(active?.table===table)clear();
  }
  export function update(table:HTMLTableElement,data:Data,styles:Options['styles'],structure?:Pick<Options,'spans'>){
    grids.get(table)?.update(data,styles,structure);
  }
  export function paintStyle(cell:HTMLElement,style?:Style){
    const s=cell.style;
    s.borderStyle=style?.borders===undefined?'':[1,2,4,8].map(bit=>style.borders!&bit?'solid':'none').join(' ');
    s.color=style?.color??'';
    s.textAlign=style?.align??'';
    s.fontSize=style?.size?style.size+'px':'';
    s.fontWeight=style?.bold===undefined?'':style.bold?'700':'400';
    s.fontStyle=style?.italic?'italic':'';
    s.textDecoration=[style?.underline?'underline':'',style?.strike?'line-through':''].join(' ').trim();
  }
  export function selection(){
    return active?.selection();
  }
  export function refocusCell(cell:HTMLElement){
    if(!(cell instanceof HTMLTableCellElement)||!active?.table.contains(cell))return false;
    active.focus(cell);
    return true;
  }
  export function selectionDimensions(table:HTMLTableElement){
    return active?.table===table?active.dimensions():undefined;
  }
  // Remember addresses, never DOM nodes. Keep recent tables across document renders.
  const recentCells=new Map<string,string>();
  export function editLast(table:HTMLTableElement){
    grids.get(table)?.editLast();
  }
  export function transpose(table:HTMLTableElement){
    grids.get(table)?.transpose();
  }
  export interface CellSelection {id:string;keys:string[];anchor?:string;focus?:string}
  export function restore(table:HTMLTableElement,keys:string[],point?:CellSelection){
    grids.get(table)?.restore(keys,point);
  }
  const cellStatus='#cell-stats,#table-dimensions';
  const selectionControls=cellStatus+',#cell-bar,#paint-options,#adcn-context-menu';
  document.addEventListener('pointerdown',e=>{
    const target=e.target as Element;
    if(gutterSelection&&!target.closest('#adcn-context-menu'))gutterSelection=undefined;
    if(!active)return;
    // Keep only the current menu's addresses. Selecting the Tag clears the grid.
    if(e.button===2&&!active.isReadOnly()&&target.closest('.tag-gutter,.tag-bar')?.closest('[data-block]')?.contains(active.table)){
      const point=active.selection();
      clear();
      gutterSelection=point;
      return;
    }
    // Tools uses the cell's owning table as its insertion anchor.
    if(e.button===0&&target.closest('#tools-tab,#toolbox-list [data-tag]'))return;
    if(!active.table.contains(target)&&!target.closest(selectionControls+',.grid-axes,#btn-undo,#btn-redo,#project-home,#project-tabs,.tab'))clear();
  },true);
  document.addEventListener('focusin',event=>{
    if(active&&!active.table.contains(event.target as Node)&&
        !(event.target as Element).closest(selectionControls))clear();
  });
  document.addEventListener('copy',event=>{
    if(active&&event.clipboardData&&active.copySelection(event.clipboardData))event.preventDefault();
  });
  document.addEventListener('cut',event=>{
    if(active&&!active.isReadOnly()&&event.clipboardData&&active.copySelection(event.clipboardData,true))event.preventDefault();
  });
  document.addEventListener('paste',event=>{
    if(!active||!(event.target instanceof Element)||document.querySelector('dialog[open]'))return;
    if(!active.table.contains(event.target)&&event.target!==document.body&&!event.target.closest(cellStatus))return;
    if(active.isReadOnly()){event.stopImmediatePropagation();event.preventDefault();return}
    const data=event.clipboardData;
    if(!data)return;
    const text=data.getData('text/plain'),html=data.getData('text/html');
    if(active.paste(text,html,editingCell(event.target))){
      event.stopImmediatePropagation();event.preventDefault();
    }
  },true);
  const formatKeys=new Map([
    ['Ctrl+B','bold'],['Ctrl+I','italic'],['Ctrl+U','underline'],
    ['Ctrl+Shift+X','strike'],['Ctrl+Shift+C','color'],['Ctrl+Shift+H','fill'],
  ]);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'||event.key==='Tab')gutterSelection=undefined;
    if(!active||event.isComposing||document.querySelector('dialog[open],#adcn-context-menu:not([hidden])'))return;

    if(active.key(event)){event.stopImmediatePropagation();event.preventDefault();return}
    if(event.key==='Escape'){clear();return}
    if(active.isReadOnly())return;
    if(!event.ctrlKey||event.metaKey||event.altKey||bar.hidden)return;
    const tool=formatKeys.get(EditorInput.chord(event));
    if(!tool)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!event.repeat)bar.querySelector<HTMLButtonElement>('[data-tool="'+tool+'"]')?.click();
  },true);

  export function mount(table:HTMLTableElement,options:Options){
    grids.set(table,new Grid(table,options));
  }
  class Grid {
    private cells:Cell[]=[];
    private removeAxes?:()=>void;
    private indexCells(){
      this.cells=Array.from(this.table.querySelectorAll<Cell>('[data-address]'));
      this.removeAxes?.();
      if(this.opts.axes)this.removeAxes=GridTools.coordinates(this.table,(axis,i,e)=>this.axis(axis,i,e));
    }
    private selected=new Set<Cell>();
    private fillHandle?:HTMLSpanElement;
    private cancelFill?:()=>void;
    private anchor?:Cell;
    private start?:Cell;
    private end?:Cell;
    constructor(readonly table:HTMLTableElement,private opts:Options){
      this.indexCells();
      table.addEventListener('focusout',e=>{
        if(e.target instanceof HTMLTextAreaElement&&e.target!==document.activeElement)e.target.removeAttribute('data-cell-ready');
      });
      const begin=(e:Event)=>{
        const field=e.target;
        if(e.defaultPrevented||!(field instanceof HTMLTextAreaElement)||!field.hasAttribute('data-cell-ready'))return;
        if(e instanceof InputEvent&&!e.inputType.startsWith('insert')){e.preventDefault();return}
        this.beginInput(field);
        const original=field.value;
        field.setSelectionRange(0,original.length);
        if(e.type==='compositionstart'&&original){
          // Cancelling a native replacement can leave the selection empty.
          // Restore it before the draft listener records compositionend.
          field.addEventListener('compositionend',event=>{
            if(!event.data&&!field.value)field.value=original;
          },{capture:true,once:true});
        }
      };
      table.addEventListener('compositionstart',begin,true);
      table.addEventListener('beforeinput',begin,true);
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
        if(document.activeElement===input&&editingCell(input))return;
        e.preventDefault();e.stopPropagation();
        this.select([cell],cell);
        this.edit(cell,e);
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
        if(!cell.contains(document.activeElement))this.focus(cell);
        e.preventDefault();e.stopPropagation();
        this.menu(e.clientX,e.clientY,cell);
      });
    }
    isReadOnly(){
      return !!this.opts.readOnly?.();
    }
    reset(){
      this.table.querySelector<HTMLTextAreaElement>('textarea[data-cell-ready]')?.blur();
      this.cancelFill?.();
      this.fillHandle?.remove();
      this.stop();
      this.selected.forEach(cell=>cell.classList.remove('cell-picked'));
      this.selected.clear();this.anchor=undefined;
    }
    selection(){
      const id=this.table.closest<HTMLElement>('[data-block]')?.dataset.block;
      if(!id||!this.selected.size||this.table.contains(document.activeElement)&&editingCell(document.activeElement))return;
      const focused=document.activeElement?.closest<Cell>('[data-address]');
      return {id,keys:Array.from(this.selected,address),anchor:this.anchor&&address(this.anchor),
        focus:focused&&this.selected.has(focused)?address(focused):undefined};
    }
    dimensions(){
      if(!this.selected.size)return;
      if(this.selected.size===1&&this.anchor){
        return {rows:this.anchor.rowSpan,columns:this.anchor.colSpan};
      }
      // Ctrl selections can have gaps. Count each covered track only once.
      const rows=new Set<number>(),columns=new Set<number>();
      for(const cell of this.selected){
        const y=row(cell),x=col(cell),bottom=y+cell.rowSpan,right=x+cell.colSpan;
        for(let r=y;r<bottom;r++)rows.add(r);
        for(let c=x;c<right;c++)columns.add(c);
      }
      return {rows:rows.size,columns:columns.size};
    }
    restore(keys:string[],point?:CellSelection){
      const wanted=new Set(keys);
      const cells=this.cells.filter(cell=>wanted.has(address(cell)));
      // A dialog must never redirect a missing range to an unrelated cell.
      const first=cells[0]??(point?undefined:this.cells[0]);
      if(!first)return;
      const anchor=point&&cells.find(c=>address(c)===point.anchor);
      const focus=point&&cells.find(c=>address(c)===point.focus);
      this.select(cells.length?cells:[first],anchor??first,false);
      this.focus(focus??anchor??first);
    }
    private stop(){
      this.start=undefined;this.end=undefined;
    }
    private down(event:PointerEvent){
      const target=event.target as Element;
      // Stop Chromium focusing the textarea before the cell menu opens.
      if(event.button===2&&target.closest('[data-address]')&&(target!==document.activeElement||!editingCell(target)))event.preventDefault();
      if(event.button!==0||!event.isPrimary)return;
      if(target.closest('button'))return;
      const cell=target.closest<Cell>('[data-address]');
      if(!cell)return;
      if(editingCell(target)&&target===document.activeElement&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey)return;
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
      this.focus(this.selected.has(cell)?cell:this.anchor!);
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
    private select(cells:Cell[],anchor:Cell,revealProperties=true){
      // Opening the toolbar can change the workspace origin on the first selection.
      const restore=revealProperties&&active!==this?this.opts.pinSelection?.(address(anchor)):undefined;
      // Range selection and keyboard navigation can run without a bubbling click.
      if(active!==this){clear();active=this}
      this.anchor=anchor;
      if(cells.length===1){
        const key=this.opts.memoryKey;
        recentCells.delete(key);
        recentCells.set(key,address(anchor));
        if(recentCells.size>256)recentCells.delete(recentCells.keys().next().value!);
      }
      this.selected.forEach(cell=>cell.classList.remove('cell-picked'));
      this.selected=new Set(cells);
      if(this.table.closest('#doc-view'))this.table.dispatchEvent(new CustomEvent('adc-cell-selection',{bubbles:true,detail:revealProperties}));
      this.selected.forEach(cell=>cell.classList.add('cell-picked'));
      if(cells.length>1&&this.table.contains(document.activeElement))(document.activeElement as HTMLElement).blur();
      GridTools.stats(this.selected,this.opts.data);
      this.toolbar();
      this.showFill();
      restore?.();
    }
    private showFill(){
      this.fillHandle?.remove();
      if(this.isReadOnly())return;
      let first:Cell|undefined,last:Cell|undefined;
      for(const c of this.selected){
        if(merged(c))return;
        if(!first||row(c)<row(first)||row(c)===row(first)&&col(c)<col(first))first=c;
        if(!last||row(c)>row(last)||row(c)===row(last)&&col(c)>col(last))last=c;
      }
      if(!first||!last||last!==first&&!this.canMerge())return;
      const handle=this.fillHandle??=document.createElement('span');
      handle.className='cell-fill';
      handle.title=UiI18n.pick('Drag to fill · Ctrl switches copy and series','拖动填充 · Ctrl 切换复制和序列');
      handle.onclick=e=>e.stopPropagation();
      handle.ondblclick=e=>e.stopPropagation();
      const a=first,b=last;
      handle.onpointerdown=e=>this.startFill(e,handle,a,b);
      last.append(handle);
    }
    private startFill(e:PointerEvent,handle:HTMLElement,a:Cell,b:Cell){
      if(e.button!==0||!e.isPrimary||this.isReadOnly())return;
      e.preventDefault();e.stopPropagation();
      const frame=this.table.parentElement!;
      const preview=document.createElement('div');
      preview.className='fill-preview';preview.hidden=true;frame.append(preview);
      let axis:'row'|'col'='row',end:number|undefined;
      const move=(ev:PointerEvent)=>{
        const first=a.getBoundingClientRect(),last=b.getBoundingClientRect();
        const x=ev.clientX,y=ev.clientY;
        const dx=Math.max(first.left-x,x-last.right,0),dy=Math.max(first.top-y,y-last.bottom,0);
        if(!dx&&!dy){end=undefined;preview.hidden=true;return}
        const vertical=dy>=dx;
        const rect=this.table.getBoundingClientRect();
        const hit=document.elementFromPoint(
          vertical?last.left+last.width/2:Math.max(rect.left+2,Math.min(rect.right-2,x)),
          vertical?Math.max(rect.top+2,Math.min(rect.bottom-2,y)):last.top+last.height/2
        )?.closest<Cell>('[data-address]');
        if(!hit||!this.table.contains(hit)){end=undefined;preview.hidden=true;return}
        const target=vertical?row(hit):col(hit);
        if(vertical?target>=row(a)&&target<=row(b):target>=col(a)&&target<=col(b)){
          end=undefined;preview.hidden=true;return;
        }
        if(end===target&&vertical===(axis==='row'))return;
        end=target;axis=vertical?'row':'col';
        const frameRect=frame.getBoundingClientRect(),t=hit.getBoundingClientRect();
        const left=vertical?first.left:Math.min(first.left,t.left);
        const top=vertical?Math.min(first.top,t.top):first.top;
        const right=vertical?last.right:Math.max(last.right,t.right);
        const bottom=vertical?Math.max(last.bottom,t.bottom):last.bottom;
        // Keep both axes in the frame's coordinate space. Inferring zoom from
        // rounded offsetWidth accumulates vertical error on tall tables.
        const xPercent=100/frameRect.width,yPercent=100/frameRect.height;
        Object.assign(preview.style,{
          left:(left-frameRect.left)*xPercent+'%',top:(top-frameRect.top)*yPercent+'%',
          width:(right-left)*xPercent+'%',height:(bottom-top)*yPercent+'%'
        });
        preview.hidden=false;
      };
      const cancel=()=>{
        handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null;
        if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
        this.cancelFill=undefined;preview.remove();
        window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',cancel);
      };
      const escape=(key:KeyboardEvent)=>{
        if(key.key==='Escape'){key.preventDefault();key.stopImmediatePropagation();cancel()}
      };
      this.cancelFill=cancel;
      handle.setPointerCapture(e.pointerId);
      handle.onpointermove=move;
      handle.onpointerup=ev=>{
        move(ev);cancel();
        if(end!==undefined)this.apply({op:'fill',axis,end,ctrl:ev.ctrlKey});
      };
      handle.onpointercancel=handle.onlostpointercapture=cancel;
      window.addEventListener('keydown',escape,true);window.addEventListener('blur',cancel);
    }
    private partialAxis=false;
    private axisStart?:{axis:string;i:number};
    private axis(axis:string,i:number,e?:MouseEvent,origin?:Cell){
      const include=(c:Cell,k:number)=>axis==='row'?row(c)<=k&&k<row(c)+c.rowSpan:col(c)<=k&&k<col(c)+c.colSpan;
      const first=e?.shiftKey&&this.axisStart?.axis===axis?this.axisStart.i:i;
      if(!e?.shiftKey)this.axisStart={axis,i};
      const range=this.cells.filter(c=>{
        const n=axis==='row'?row(c):col(c);
        return axis==='all'||include(c,Math.min(first,i))||n>=Math.min(first,i)&&n<=Math.max(first,i);
      });
      if(!range.length)return;
      let cells=range;
      if(e?.type==='contextmenu'&&range.every(c=>this.selected.has(c)))cells=[...this.selected];
      else if(e?.ctrlKey){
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
      const anchor=origin??cells[0]!;
      this.select(cells,anchor);this.focus(anchor);
      if(e?.type==='contextmenu')this.menu(e.clientX,e.clientY,anchor);
    }
    private lastCell(){
      const last=recentCells.get(this.opts.memoryKey);
      return (last&&this.cells.find(c=>address(c)===last))||this.cells[0];
    }
    transpose(){
      if(this.isReadOnly()||!this.table.isConnected)return;
      // Restore before commit so history captures the pre-transpose range.
      const point=gutterSelection;
      gutterSelection=undefined;
      if(point&&point.id===this.table.closest<HTMLElement>('[data-block]')?.dataset.block)
        this.restore(point.keys,point);
      const keys=Array.from(this.selected,address);
      if(!keys.length){
        const cell=this.lastCell();
        if(!cell)return;
        keys.push(address(cell));
      }
      void this.opts.commit(keys,{op:'transpose'});
    }
    editLast(){
      if(this.isReadOnly())return;
      const cell=this.lastCell();
      if(!cell)return;
      this.select([cell],cell);
      this.edit(cell);
      cell.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    private edit(cell:Cell,pointer?:MouseEvent){
      const input=cell.querySelector('textarea')!;
      this.beginInput(input);
      const hit=pointer&&document.caretPositionFromPoint?.(pointer.clientX,pointer.clientY);
      const offset=hit?.offsetNode===input?hit.offset:input.value.length;
      input.setSelectionRange(offset,offset);
    }
    private beginInput(input:HTMLTextAreaElement){
      input.removeAttribute('data-cell-ready');
      if(document.activeElement===input){
        input.dispatchEvent(new CustomEvent('adc-cell-edit',{bubbles:true}));
      }else input.focus({preventScroll:true});
    }
    focus(c:Cell){
      const input=c.querySelector('textarea');
      if(this.selected.size===1&&this.anchor===c&&!this.isReadOnly()&&input&&!input.disabled&&!input.readOnly){
        // Esc and navigation at the edge of the table must finish the previous draft.
        if(document.activeElement===input&&editingCell(input))input.blur();
        input.setAttribute('data-cell-ready','');
        input.focus({preventScroll:true});
        input.setSelectionRange(0,0);
        return;
      }
      c.tabIndex=-1;c.focus({preventScroll:true});
    }
    update(data:Data,styles:Options['styles'],structure?:Pick<Options,'spans'>){
      if(structure){
        this.opts.spans=structure.spans;
        this.axisStart=undefined;this.partialAxis=false;
        this.indexCells();
      }
      this.opts.data=data;
      this.opts.styles=styles;
      if(active===this){
        GridTools.stats(this.selected,data);
        if(this.anchor)this.toolbar();
      }
    }
    key(e:KeyboardEvent){
      if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLButtonElement)return;
      const editing=editingCell(e.target);
      const ready=e.target instanceof HTMLTextAreaElement&&!editing;
      const key=e.key;
      if(key==='Escape'&&editing&&this.table.contains(e.target)){
        const cell=e.target.closest<Cell>('[data-address]');
        if(!cell)return;
        // Blur commits the edit normally. Keep navigation on this exact cell.
        this.focus(cell);
        this.select([cell],cell);
        return true;
      }
      if((e.code==='Space'||key===' ')&&!e.altKey&&!e.metaKey&&e.ctrlKey!==e.shiftKey){
        const cell=e.target instanceof Element?e.target.closest<Cell>('[data-address]'):null;
        if(!cell||!this.selected.has(cell))return;
        if(!e.repeat){
          if(editing)this.focus(cell);
          this.axis(e.shiftKey?'row':'col',e.shiftKey?row(cell):col(cell),undefined,cell);
        }
        return true;
      }
      if(ready&&(['Backspace','Home','End','PageUp','PageDown'].includes(key)||
          (e.ctrlKey||e.metaKey)&&key.startsWith('Arrow')))return true;
      if(e.ctrlKey||e.metaKey){
        if(editing||e.shiftKey||e.altKey||e.metaKey)return;
        if(key.toLowerCase()==='a'){this.select(this.cells,this.cells[0]!);return true}
        if(['c','v','x'].includes(key.toLowerCase()))e.stopImmediatePropagation();
        return;
      }
      if(editing&&key==='Enter'&&e.altKey&&!e.shiftKey&&this.table.contains(e.target)){
        // Native editing preserves the selection replacement and text undo history.
        if(!this.isReadOnly())document.execCommand('insertLineBreak');
        return true;
      }
      if(!this.anchor||e.altKey)return;
      if(!editing&&this.selected.size===1&&(ready||e.target===this.anchor)&&!this.isReadOnly()){
        if(key==='F2'&&!e.shiftKey){
          this.edit(this.anchor);
          return true;
        }
        if(key.length===1||key==='Process'||key==='Dead'||e.keyCode===229){
          // Never move focus or reset the native range mid-composition.
          if(!ready)this.focus(this.anchor);
          e.stopImmediatePropagation();
          return;
        }
      }
      if(key==='Delete'&&!editing){
        if(!e.shiftKey&&!e.repeat&&!this.isReadOnly())this.apply({op:'erase'});
        return true;
      }
      if(editing&&key!=='Tab'&&key!=='Enter')return;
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
      // Blur commits the current edit. Navigation always lands in Selected.
      next??=current;
      this.axisStart=undefined;this.partialAxis=false;
      this.select([next],next);
      this.focus(next);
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
      let special=false,formula=false;
      for(const cell of cells){
        const raw=cell.querySelector('textarea')!.value;
        const value=values?this.opts.data.display[address(cell)]??raw:raw;
        lines[row(cell)-y]![col(cell)-x]=value;
        special||=needsQuotes(value);
        formula||=raw.startsWith('=');
      }
      // Plain-text consumers need literal cell contents, including quotes and
      // newlines. Keep escaped TSV private to the matching clipboard item.
      const mergedRange=!values&&cells.some(merged);
      const single=cells.length===1;
      const text=single&&lines[0]![0]||lines.map(line=>line.join('\t')).join('\n');
      const origin:[number,number]|undefined=!cut&&!values&&formula?[y,x]:undefined;
      let html:string|undefined,source:CellCopy|undefined;
      if(mergedRange||special||text.endsWith('\n')){
        const token=crypto.randomUUID();
        let tsv=single&&!mergedRange?tsvCell(text):lines.map(line=>line.map(tsvCell).join('\t')).join('\n');
        if(tsv.endsWith('\n'))tsv+='""';
        const spans:Spans|undefined=mergedRange?{}:undefined;
        source={text,tsv,token,origin,spans};
        if(single&&!mergedRange){
          // A one-cell HTML table would turn a normal paste in Word or
          // a Text Tag into a table.
          html='<span id="adc-'+token+'" style="white-space:pre-wrap">'+htmlCell(text)+'</span>';
        }else{
          const rows=lines.map(line=>line.map(()=>'<td></td>'));
          for(const cell of cells){
            const i=row(cell)-y,j=col(cell)-x;
            const h=values?1:cell.rowSpan,w=values?1:cell.colSpan;
            if(spans&&merged(cell)){
              spans[i+':'+j]={rows:h,cols:w,lengths:this.opts.spans?.[address(cell)]?.lengths};
              for(let k=i;k<i+h;k++)rows[k]!.fill('',j,j+w);
            }
            rows[i]![j]='<td rowspan="'+h+'" colspan="'+w+'">'+htmlCell(lines[i]![j]!)+'</td>';
          }
          html='<table id="adc-'+token+'">'+rows.map(line=>'<tr>'+line.join('')+'</tr>').join('')+'</table>';
        }
      }else if(origin)source={text,origin};
      return {text,html,source};
    }
    copySelection(data:DataTransfer,cut=false){
      if(cut&&this.isReadOnly())return false;
      if(editingCell(document.activeElement))return false;
      const clip=this.clipboard(cut);
      if(!clip?.text)return false;
      data.setData('text/plain',clip.text);
      if(clip.html)data.setData('text/html',clip.html);
      lastCopy=clip.source;
      if(cut)this.apply({op:'erase'});
      return true;
    }
    paste(text:string,html='',editing=false){
      if(this.isReadOnly())return false;
      const source=copiedCells(text,html);
      const table=source?.tsv?source:clipboardTable(text,html,{editing});
      if(!text&&!table)return false;
      // In-cell text editing keeps native caret paste for ordinary text and single cells.
      if(editing&&text&&!text.includes('\t')&&(!table||source))return false;
      this.apply({op:'paste',text:table?.tsv??text,origin:source?.origin,spans:table?.spans,styles:table?.styles});
      return true;
    }
    private menu(x:number,y:number,cell:Cell,toolbar=false){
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
          if(clip.html)await navigator.clipboard.write([new ClipboardItem({
            'text/plain':new Blob([clip.text],{type:'text/plain'}),
            'text/html':new Blob([clip.html],{type:'text/html'})
          })]);
          else await navigator.clipboard.writeText(clip.text);
          lastCopy=clip.source;
          if(cut)commit({op:'erase'});
        }catch{this.opts.tip(t('Use the keyboard shortcut to copy cells.'))}
      };
      let quantity:HTMLInputElement|undefined;
      const tracks=(horizontal:boolean)=>{
        const start=horizontal?col:row;
        const end=(c:Cell)=>start(c)+(horizontal?c.colSpan:c.rowSpan);
        let first=cell,last=cell;
        const indices=new Set<number>();
        for(const c of this.selected){
          if(start(c)<start(first))first=c;
          if(end(c)>end(last))last=c;
          for(let n=start(c);n<end(c);n++)indices.add(n);
        }
        return {first,last,count:this.selected.size===1?1:indices.size};
      };
      const rowRange=tracks(false),colRange=tracks(true);
      const count=(n:number)=>quantity?.value?quantity.valueAsNumber:n;
      const insert=(side:'above'|'below'|'left'|'right')=>{
        const range=side==='left'||side==='right'?colRange:rowRange;
        const anchor=side==='above'||side==='left'?range.first:range.last;
        this.opts.commit([address(anchor)],{op:'insert',side,count:count(range.count)});
      };
      const labels=()=>{
        const r=count(rowRange.count),c=count(colRange.count);
        return [
          r===1?t('Row Above'):UiI18n.pick(r+' Rows Above','向上插入 '+r+' 行'),
          r===1?t('Row Below'):UiI18n.pick(r+' Rows Below','向下插入 '+r+' 行'),
          c===1?t('Column Left'):UiI18n.pick(c+' Columns Left','向左插入 '+c+' 列'),
          c===1?t('Column Right'):UiI18n.pick(c+' Columns Right','向右插入 '+c+' 列')
        ];
      };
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
      const eng=this.markState('engineering');
      const engLabel=t('Engineering Notation');
      const moreLabel=t('More');
      const actions:Items=[[engLabel,()=>commit({op:'style',style:{engineering:eng!=='true'}})],
        [t('Conditional Formatting…'),()=>GridTools.rulePanel(this.opts.styles?.[address(cell)]?.rule,this.opts.standardColors,this.opts.show,rule=>commit({op:'rule',rule}))],
        [t('Copy Values'),()=>transfer(false,true)]];
      const markEngineering=(container:HTMLElement)=>{
        const toggle=Array.from(container.querySelectorAll('button')).find(b=>b.textContent===engLabel);
        if(toggle){
          toggle.classList.add('control-switch');
          toggle.setAttribute('role','menuitemcheckbox');
          toggle.setAttribute('aria-checked',eng);
        }
      };
      if(toolbar){
        this.opts.popup(x,y,actions);
        const menu=document.getElementById('adcn-context-menu')!;
        markEngineering(menu);
        this.opts.place(menu,x,y);
        return;
      }
      const main:Items=[];
      const branches=new Map<string,Items>();
      const sub=(title:string,items:Items)=>{branches.set(title,items);main.push([title,()=>{}])};
      main.push([t('Copy'),()=>transfer(false)],[t('Cut'),()=>transfer(true)],[t('Paste'),async()=>{
        try{
          const [item]=await navigator.clipboard.read();
          if(item)this.paste(item.types.includes('text/plain')?await (await item.getType('text/plain')).text():'',
            item.types.includes('text/html')?await (await item.getType('text/html')).text():'');
        }catch{
          try{this.paste(await navigator.clipboard.readText())}catch{this.opts.tip(t('Use Ctrl+V to paste cells.'))}
        }
      }],[t('Select All'),()=>{this.select(this.cells,this.cells[0]!);this.focus(this.cells[0]!)}]);
      const sides=['above','below','left','right'] as const;
      sub(t('Insert'),labels().map((label,i)=>[label,()=>insert(sides[i]!)]));
      if(this.canMerge())main.push([t('Merge Cells'),()=>commit({op:'merge'})]);
      if([...this.selected].some(merged))main.push([t('Split Cells'),()=>commit({op:'split'})]);
      sub(moreLabel,actions);
      sub(t('Delete'),[[t('Clear Contents'),()=>commit({op:'erase'})],[t('Delete Rows'),()=>commit({op:'deleteRows'})],
        [t('Delete Columns'),()=>commit({op:'deleteCols'})]]);
      this.opts.popup(x,y,main);
      const menu=document.getElementById('adcn-context-menu')!;
      const edit=document.createElement('div');edit.className='menu-row';
      edit.append(...Array.from(menu.children).slice(0,4));menu.prepend(edit);
      menu.querySelectorAll('button').forEach(btn=>{
        const items=branches.get(btn.textContent!);
        if(items)this.opts.branch(btn,child=>{
          this.opts.popup(x,y,items,child);
          if(items===branches.get(t('Insert'))){
            const label=document.createElement('label');
            label.className='insert-count';
            label.textContent=UiI18n.pick('Count','数量');
            const field=document.createElement('input');
            quantity=field;field.type='number';field.min='1';field.step='1';
            field.placeholder=UiI18n.pick('Auto','自动');
            const updateCount=()=>{
              const titles=labels();
              child.querySelectorAll('button').forEach((button,i)=>{
                button.disabled=!field.validity.valid;
                if(!button.disabled)button.textContent=titles[i]!;
              });
            };
            label.onclick=e=>e.stopPropagation();
            label.append(field);child.prepend(label);
            field.oninput=updateCount;updateCount();
          }
          markEngineering(child);
        });
        if(btn.textContent===t('Delete'))btn.classList.add('menu-break');
      });
      this.opts.place(menu,x,y);
    }
    private canMerge(){
      if(this.selected.size<2)return false;
      let x=Infinity,y=Infinity,u=-1,v=-1,area=0;
      for(const c of this.selected){
        x=Math.min(x,col(c));y=Math.min(y,row(c));
        u=Math.max(u,col(c)+c.colSpan);v=Math.max(v,row(c)+c.rowSpan);
        area+=c.rowSpan*c.colSpan;
      }
      return (u-x)*(v-y)===area;
    }
    private apply(action:Action){
      if(this.isReadOnly())return;
      this.opts.commit([...this.selected].map(address),action);
    }
    private style(s:Style){this.apply({op:'style',style:s})}
    private reflectPaint(button:HTMLElement,id:'color'|'fill'){
      // The fill control edits only the manual layer. A rule may mask it.
      const keys=[...this.selected].map(cell=>address(cell));
      paintState(button,id==='color',keys.map(k=>this.opts.styles?.[k]?.[id]));
      if(id==='fill'&&keys.some(k=>this.opts.data.fills[k])){
        button.title+=' · Conditional formatting overrides manual fill';
      }
    }
    private markState(key:'bold'|'italic'|'underline'|'strike'|'engineering'){
      let value:boolean|undefined;
      for(const c of this.selected){
        const on=this.opts.styles?.[address(c)]?.[key]??false;
        if(value!==undefined&&value!==on)return 'mixed';
        value=on;
      }
      return String(!!value);
    }
    toggle(key:'bold'|'italic'|'underline'|'strike'){this.style({[key]:this.markState(key)!=='true'})}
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
        merge:'M3 7V4h18v3M3 17v3h18v-3M2 12h7m-3-3 3 3-3 3M22 12h-7m3-3-3 3 3 3',
        split:'M12 3v18M9 12H2m3-3-3 3 3 3M15 12h7m-3-3 3 3-3 3',
      };
      const t=UiI18n.t;
      const size=document.createElement('select');
      size.title=t('Font Size')+' (pt)';
      size.setAttribute('aria-label',t('Font Size'));
      for(let pt=6;pt<=24;pt+=2)size.add(new Option(String(pt),String(pt)));
      // Stored cell sizes use CSS pixels. Keep legacy values visible without rounding.
      const points=new Set([...this.selected].map(c=>{
        const px=this.opts.styles?.[address(c)]?.size;
        return px===undefined?10:px*3/4;
      }));
      const value=points.size===1?String(points.values().next().value):'';
      GridTools.showFontSize(size,value);
      if(value&&size.selectedIndex<0){
        const legacy=new Option(value,value);legacy.hidden=true;size.add(legacy);size.value=value;
      }
      size.onchange=()=>this.style({size:Number(size.value)*4/3});
      bar.append(size);
      const keys=[...this.selected].map(cell=>address(cell));
      const alignment=()=>{
        const values=new Set(keys.map(key=>this.opts.styles?.[key]?.align??'left'));
        return values.size===1?values.values().next().value!:'mixed';
      };
      const align=tool('align','',t('Text Alignment'),()=>{
        // Capture the cells now but resolve the next value after prior edits.
        void this.opts.enqueue(async()=>{
          if(this.isReadOnly()||!this.table.isConnected)return;
          await this.opts.commit(keys,{op:'style',style:{align:nextAlignment(alignment())}});
        }).catch(()=>this.opts.tip('Could not change alignment.'));
      });
      showAlignment(align,alignment());
      bar.append(align);
      // Reuse the exact text controls, including SVGs and semantic marks.
      for(const id of ['bold','italic','strike','underline','color','fill'] as const){
        const key=id==='fill'?'background':id;
        const source=document.querySelector<HTMLButtonElement>('#format-bar [data-format="'+key+'"]')!;
        const b=source.cloneNode(true) as HTMLButtonElement;
        b.removeAttribute('id');delete b.dataset.format;b.dataset.tool=id;
        b.onmousedown=e=>e.preventDefault();
        if(id==='color'||id==='fill'){
          const paint=id==='color'?'color':'background';
          const label=t(id==='color'?'Text Color':'Fill');
          b.setAttribute('aria-label',label);
          b.title=label+UiI18n.pick(' · Right-click to choose',' · 右键选色');
          this.reflectPaint(b,id);
          const pressed=b.getAttribute('aria-pressed');
          const active=pressed==='true'||(id==='fill'&&pressed==='mixed');
          b.onclick=e=>{
            e.stopPropagation();
            if(active)this.apply({op:'resetColor',key:id});
            else this.style({[id]:this.opts.paints[paint]});
          };
          b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();this.palette(id)};
        }else{
          b.title=source.title.split(' (')[0]!;
          b.setAttribute('aria-pressed',this.markState(id));
          b.onclick=e=>{e.stopPropagation();this.toggle(id)};
        }
        bar.append(b);
      }
      bar.append(extra);
      const framed=keys.every(key=>(this.opts.styles?.[key]?.borders??15)===15);
      const partial=!framed&&keys.some(key=>(this.opts.styles?.[key]?.borders??15)!==0);
      if(partial)icons.borders='M3 3h18v18H3z M7 12h10';
      const borders=tool('borders','',t('Borders'),()=>this.apply({op:'borders',mode:framed?'none':'all'}));
      borders.setAttribute('aria-pressed',partial?'mixed':String(framed));
      const canMerge=this.canMerge();
      const splitOnly=this.selected.size===1&&merged(this.selected.values().next().value!);
      const merge=tool('merge',t('Merge'),t('Merge Cells'),()=>this.apply({op:'merge'}));
      const split=tool('split',t('Split'),t('Split Cells'),()=>this.apply({op:'split'}));
      merge.hidden=splitOnly;merge.disabled=!canMerge;
      split.hidden=!splitOnly;split.disabled=!splitOnly;
      const more=tool('more','',t('Cell Actions'),()=>{
        const p=more.getBoundingClientRect();this.menu(p.left,p.bottom+4,this.anchor!,true);
      });
      for(const [id,d] of Object.entries(icons)){
        bar.querySelector('[data-tool="'+id+'"]')!.innerHTML='<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
      }
      more.innerHTML='<svg class="lucide" aria-hidden="true"><use href="#ic-MoreHorizontal"/></svg>';
    }
  }
}
