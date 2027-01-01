import type {ViewBlock} from './contracts.js';
import {beginEdit} from './editor-commit.js';
import {draftsReady} from './core-draft-queue.js';
import {wireImeDraftInput} from './core-drafts.js';
import {enqueueDocument} from './core-history-log.js';
import type {CellDelta} from './editor-store.js';
import {editorPoint} from './interaction-point.js';
import {selectCard} from './interaction-selection.js';
import {beginTableRefresh, pinTable} from './render-layout.js';
import {
  type SectionView,
  type TablePatch,
  documentBlocks,
  rememberCells,
  renderedBlocks,
  sameView,
  tablePatches,
  wordCounts
} from './render-reuse.js';
import {priorTracks, syncTracks} from './render-tracks.js';
import {spread} from './render-zoom.js';
import {api, interaction, isDocReadOnly, sessionState} from './runtime.js';
import {standardColors} from './ui-palette.js';
import {wireMedia} from './tags-images.js';
import {branch, placeMenu, popup, showPanel, tip} from './ui-dialogs.js';
import {paints, palette} from './ui-formatting.js';
import {findPanel, scan} from './ui-search.js';
import {updateChromeFromState, updateCount} from './ui-status.js';

export function mountTable(blkEl:HTMLElement,blk:ViewBlock,owner:()=>string,documentId:string,
  rebuild:(section:SectionView,next:ViewBlock)=>HTMLElement){

  const table = document.createElement('table');
  table.className = 'adcn-table';
  const thead = document.createElement('thead');
  const trH = document.createElement('tr');
  const tbody=document.createElement('tbody');
  const computed=new Map<string,(b:ViewBlock)=>void>();
  let bindings=new Map<string,ReturnType<typeof cellEditor>>();
  let bodyRows:HTMLTableRowElement[]=[];
  function cellEditor(initial:ViewBlock,row:number,col:number){
    let key=row+':'+col;
    const text=row<0?initial.headers![col]!:initial.rows![row]![col]!.text;
    const parent=document.createElement(row===-1?'th':'td');
    parent.dataset.address=key;parent.dataset.row=String(row);parent.dataset.col=String(col);
    const span=initial.spans?.[key];
    if(span){parent.rowSpan=span.rows;parent.colSpan=span.cols}
    const style=initial.cellStyles?.[key];
    if(style)TableEditing.paintStyle(parent,style);
    const input=document.createElement('textarea');
    input.rows=1;
    input.className=row<0?'table-header-input':'adcn-table-cell-input';
    input.value=text;
    const label=()=>input.setAttribute('aria-label',row<0?'Header '+(col+1):'Row '+(row+1)+', column '+(col+1));
    label();parent.append(input);
    const preview=(b:ViewBlock)=>{
      const html=b.cellMath?.[key],result=b.computed?.display[key];
      parent.style.backgroundColor=b.computed?.fills[key]??b.cellStyles?.[key]?.fill??'';
      parent.querySelector('.cell-preview')?.remove();
      if(!html&&!result&&row>=0)return;
      const display=document.createElement('div');
      display.className='cell-preview';
      if(result)display.textContent=result;
      else if(html)display.innerHTML=html;
      else display.textContent=input.value;
      display.title=input.value;
      input.after(display);
    };
    preview(initial);
    const watch=(b:ViewBlock)=>{
      if(input.value.startsWith('=')||b.cellStyles?.[key]?.rule)computed.set(key,preview);
      else computed.delete(key);
    };
    watch(initial);
    const resetText=wireImeDraftInput(input,'cell:'+blk.id+':'+key,text,
      (val,group)=>api.updateTableCellText(blk.id,row,col,val,group),
      next=>{
        const updated=next.sections.find(s=>s.id===owner())?.blocks.find(b=>b.id===blk.id);
        if(!updated?.computed||!input.isConnected)return;
        preview(updated);watch(updated);
        refreshResults(updated,new Set([key]));
        rememberCells(next,{block:blk.id,keys:[key],checkResults:true});
        TableEditing.update(table,updated.computed,updated.cellStyles);
        blk=updated;
        renderedBlocks.set(blkEl,updated);
      });
    return {parent,patch(next:ViewBlock,y?:number,x?:number){
      const previous=key;
      if(y!==undefined&&x!==undefined&&(y!==row||x!==col)){
        row=y;col=x;key=y+':'+x;
        parent.dataset.address=key;parent.dataset.row=String(y);parent.dataset.col=String(x);
        label();
      }
      if(y!==undefined){
        const span=next.spans?.[key];
        if(parent.rowSpan!==(span?.rows??1))parent.rowSpan=span?.rows??1;
        if(parent.colSpan!==(span?.cols??1))parent.colSpan=span?.cols??1;
      }
      const value=row<0?next.headers![col]!:next.rows![row]![col]!.text;
      const changed=value!==input.value;
      const old=blk.cellStyles?.[previous],style=next.cellStyles?.[key];
      if(!sameView(old,style))TableEditing.paintStyle(parent,style);
      if(previous!==key)resetText(value,'cell:'+next.id+':'+key);
      else if(changed)resetText(value);
      if(y!==undefined||changed||old?.rule!==style?.rule)watch(next);
      if(changed||blk.cellMath?.[previous]!==next.cellMath?.[key]||
         blk.computed?.display[previous]!==next.computed?.display[key])preview(next);
      else if(old?.fill!==style?.fill||blk.computed?.fills[previous]!==next.computed?.fills[key])
        parent.style.backgroundColor=next.computed?.fills[key]??style?.fill??'';
    }};
  }
  function reconcile(next:ViewBlock,tracks?:ReturnType<typeof priorTracks>){
    const covered=new Set<string>();
    let crossHeader=false;
    for(const [key,span] of Object.entries(next.spans??{})){
      const [r,c]=key.split(':').map(Number) as [number,number];
      if(r===-1&&span.rows>1)crossHeader=true;
      for(let y=r;y<Math.min(next.rows!.length,r+span.rows);y++)
        for(let x=c;x<Math.min(next.headers!.length,c+span.cols);x++)
          if(y!==r||x!==c)covered.add(y+':'+x);
    }
    const cells=new Map<string,ReturnType<typeof cellEditor>>();
    const rows:HTMLTableRowElement[]=[];
    for(let y=-1;y<next.rows!.length;y++){
      const oldRow=tracks?.row(y);
      const tr=y<0?trH:(oldRow!==undefined&&bodyRows[oldRow])||document.createElement('tr');
      if(y>=0)rows.push(tr);
      const nodes:HTMLTableCellElement[]=[];
      for(let x=0;x<next.headers!.length;x++){
        const key=y+':'+x;
        if(covered.has(key))continue;
        const oldCol=tracks?.col(x);
        const prior=oldRow===undefined||oldCol===undefined?undefined:bindings.get(oldRow+':'+oldCol);
        prior?.patch(next,y,x);
        const cell=prior??cellEditor(next,y,x);
        cells.set(key,cell);nodes.push(cell.parent);
      }
      syncTracks(tr,nodes);
    }

    bindings=cells;bodyRows=rows;
    if(crossHeader)thead.remove();
    else if(trH.parentNode!==thead){thead.append(trH);table.insertBefore(thead,tbody)}
    syncTracks(tbody,crossHeader?[trH,...rows]:rows);
  }
  table.append(tbody);
  reconcile(blk);
  const refreshTracks=wireMedia(blkEl,owner,blk,table,documentId,size=>{
    // A cell draft invalidates its own cache entry. A resize must not revive it.
    const cached=renderedBlocks.get(blkEl);
    const updated={...blk,size};
    if(cached)renderedBlocks.set(blkEl,cached===blk?updated:{...cached,size});
    blk=updated;
  });
  // Direct commands and history both enter here. Rebuild only for incompatible layouts.
  function refreshResults(next:ViewBlock,dirty:Set<string>){
    for(const [key,paint] of computed){
      if(!dirty.has(key)&&(blk.computed?.display[key]!==next.computed?.display[key]||
         blk.computed?.fills[key]!==next.computed?.fills[key]))paint(next);
    }
  }
  function patchTable(next:ViewBlock,delta?:CellDelta):TablePatch{
    if(!next.computed||!next.rows||!next.headers||next.kind!=='table'||next.link||
       !sameView(blk.tags,next.tags)||blk.tablePrefix!==next.tablePrefix||
       !renderedBlocks.has(blkEl))return false;
    const resized=next.headers.length!==blk.headers?.length||next.rows.length!==blk.rows?.length;
    if(resized){
      const tracks=priorTracks(blk,next);
      if(!tracks)return false;
      TableEditing.beforeReindex(table);
      computed.clear();
      reconcile(next,tracks);
      refreshTracks(next);
    }else{
      if(!sameView(blk.spans,next.spans))return false;
      // Undo, redo and reset can change track sizes without changing any cells.
      if(!sameView(blk.size,next.size))refreshTracks(next);
      if(delta?.block===next.id){
        for(const key of delta.keys)bindings.get(key)?.patch(next);
        if(delta.checkResults&&computed.size)refreshResults(next,new Set(delta.keys));
      }else{
        // External snapshots and evicted history entries have no reliable write set.
        for(const cell of bindings.values())cell.patch(next);
      }
    }
    blk=next;
    renderedBlocks.set(blkEl,next);wordCounts.delete(blkEl);
    TableEditing.update(table,next.computed,next.cellStyles,resized?{spans:next.spans}:undefined);
    return resized?'tracks':'cells';
  }
  tablePatches.set(blkEl,patchTable);
  TableEditing.mount(table,{
    enqueue:enqueueDocument,
    memoryKey:JSON.stringify([documentId,blk.id]),
    pinSelection:key=>pinTable(table,key),
    axes:!!blk.tags.showCoordinates,readOnly:()=>isDocReadOnly(),data:blk.computed!,tip,show:showPanel,standardColors,
    spans:blk.spans,styles:blk.cellStyles,paints,palette,popup,branch,place:placeMenu,
    commit:async(keys,change)=>{
      if(!await draftsReady()||!blkEl.isConnected)return;
      const before=editorPoint();
      const base=blk;
      const commit=beginEdit();
      const res=await api.edit({action:'cells',block:blk.id,section:owner(),keys,change});
      commit(res,()=>{
        if(!blkEl.isConnected||sessionState.currentState?.activeDocumentId!==documentId)return false;
        const section=res.state.sections.find(s=>s.id===owner());
        const next=section?.blocks.find(b=>b.id===blk.id);
        if(!section||!next)return {};
        // Keep the surrounding document and measured math heights intact.
        let originalSelection=change.op==='transpose'&&before?.mode==='Selected'?before.cells:TableEditing.selection();
        if(originalSelection?.id!==blk.id)originalSelection=undefined;
        const insertRow=change.op==='insert'&&(change.side==='above'||change.side==='below');
        const start=insertRow&&originalSelection?.focus?originalSelection.focus
          :change.op==='fill'?table.querySelector('.cell-fill')?.closest<HTMLElement>('[data-address]')?.dataset.address
          :change.op==='merge'?table.querySelector<HTMLElement>('.cell-picked')?.dataset.address
          :originalSelection?.anchor??keys[0];

        const rangeEnd=change.op==='fill'&&change.axis==='row'&&start
          ?change.end+':'+start.split(':')[1]
          :keys[0]===start?keys.at(-1):keys[0];
        const finish=beginTableRefresh(table,start,{keys:originalSelection?.keys??keys,end:rangeEnd,insertRow});
        const point=before?.mode==='Editing'&&before.key.startsWith('cell:'+blk.id+':')||
          before?.mode==='Selected'&&before.cells?.id===blk.id?before:undefined;
        return {before:point,patch:()=>{

          const priorSpans=blk.spans;
          const delta=res.dirtyCells&&base===blk?{
            block:blk.id,keys:res.dirtyCells,
            checkResults:change.op==='erase'||change.op==='paste'||change.op==='fill'||
              (change.op==='style'&&change.style.engineering!==undefined)
          }:undefined;
          const patched=change.op!=='transpose'&&patchTable(next,delta);
          if(delta&&patched==='cells')rememberCells(res.state,delta);
          const keepSelection=patched==='cells'&&change.op!=='fill';
          // Reflow above the source can move the selection even at a fixed scrollTop.
          const deleting=change.op==='deleteRows'||change.op==='deleteCols';
          let remap:((key:string)=>string)|undefined;
          const updated=patched?blkEl:rebuild(section,next);
          if(!patched){
            TableEditing.clear();
            blkEl.replaceWith(updated);
            documentBlocks.set(next.id,updated);
          }
          const grid=updated.querySelector<HTMLTableElement>('.adcn-table')!;
          let selection=keys;
          if(deleting&&next.rows&&next.headers){
            // Keep the same grid position, clamped to the new bottom/right edge.
            const lastRow=next.rows.length-1,lastCol=next.headers.length-1;
            const clamp=(key:string)=>{
              const [r,c]=key.split(':').map(Number) as [number,number];
              return Math.min(r,lastRow)+':'+Math.min(c,lastCol);
            };
            selection=keys.map(clamp);
            remap=clamp;
            const destination=start&&clamp(start);
            if(originalSelection)originalSelection={...originalSelection,keys:selection,anchor:destination,
              focus:originalSelection.focus&&clamp(originalSelection.focus)};
            if(destination&&!updated.querySelector('[data-address="'+destination+'"]')){
              const [y,x]=destination.split(':').map(Number) as [number,number];
              for(const [key,span] of Object.entries(next.spans??{})){
                const [r,c]=key.split(':').map(Number) as [number,number];
                if(y>=r&&y<r+span.rows&&x>=c&&x<c+span.cols){
                  selection.push(key);break;
                }
              }
            }
          }
          if(change.op==='fill'){
            const vertical=change.axis==='row';
            const all=new Set(keys);
            for(const k of keys){
              const [r,c]=k.split(':').map(Number) as [number,number];
              const start=vertical?r:c,step=change.end>start?1:-1;
              for(let i=start+step;!all.has(vertical?i+':'+c:r+':'+i);i+=step){
                all.add(vertical?i+':'+c:r+':'+i);
                if(i===change.end)break;
              }
            }
            selection=[...all];
          }
          if(change.op==='insert'){
            const anchor=keys[0]!;
            const [r,c]=anchor.split(':').map(Number) as [number,number];
            const span=priorSpans?.[anchor];
            const y=change.side==='below'?r+(span?.rows??1):r;
            const x=change.side==='right'?c+(span?.cols??1):c;
            selection=[y+':'+x];
            interaction.block=blk.id;
          }
          if(change.op==='transpose'){
            const swap=(key:string)=>{
              const [r,c]=key.split(':').map(Number) as [number,number];
              return (c-1)+':'+(r+1);
            };
            selection=keys.map(swap);
            remap=swap;
            if(originalSelection)originalSelection={...originalSelection,keys:selection,
              anchor:originalSelection.anchor&&swap(originalSelection.anchor),
              focus:originalSelection.focus&&swap(originalSelection.focus)};
          }
          if(change.op==='insert')originalSelection=undefined;
          finish(grid,{
            keys:selection,point:originalSelection,remap,keepSelection,
            layout:spread,
            afterSelection:()=>{
              if(!keepSelection&&interaction.block===blk.id)selectCard(section.id);
              updateChromeFromState(res.state);
              if(change.op!=='style'&&change.op!=='borders'&&change.op!=='resetColor'&&change.op!=='rule')updateCount(true);
              if(!findPanel.hidden)scan(false);
            }
          });
        }};
      },{error:()=>tip(res.message||'Could not update cells.')});
    }
  });
}
