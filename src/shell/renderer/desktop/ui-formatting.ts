import {commitEdit} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {refreshFormat} from './core-formats.js';
import {type DraftField, enqueueDocument, textRedos} from './core-history-log.js';
import {persist, stored} from './core-preferences.js';
import {renderState} from './editor-store.js';
import {editorPoint} from './interaction-point.js';
import {renderedBlocks, renderedHeadings} from './render-reuse.js';
import {api, el, isBrowseMode, sessionState} from './runtime.js';
import {tip} from './ui-dialogs.js';
import {
  centerText,
  clearFormat,
  formatBar,
  formatButtons,
  normalTextSize,
  populateTextSizes,
  rememberSelection,
  selection,
  textSize
} from './ui-format-selection.js';
import {type Paint, showPaintOptions, standardColors} from './ui-palette.js';
import {findPanel, scan} from './ui-search.js';
import {updateChromeFromState} from './ui-status.js';

const navigation=formatBar.closest('nav')!;

type Format=import('../../../editor/text-format').Format;

export const paints:Record<Paint,string>={color:'#ff0000',background:'#ffff00'};

function setPaint(kind:Paint,color:string){
  paints[kind]=color;
  // The last paint is for the next action. Icon swatches reflect the selection only.
}

export function initPaint(kind:Paint){
  const tool=el(kind==='color'?'ink':'shade');
  const saved=stored<string>('paint-'+kind,'');
  setPaint(kind,standardColors.find(([,value])=>value===saved)?.[1]??paints[kind]);
  tool.oncontextmenu=event=>{
    event.preventDefault();event.stopPropagation();
    rememberSelection();
    if(!selection)return;
    palette(tool,kind,value=>void formatText(kind,undefined,value));
  };
}

export function palette(tool:HTMLElement,kind:Paint,apply:(value:string)=>void){
  const current=tool.getAttribute('aria-pressed')==='true'?tool.style.getPropertyValue('--paint'):'';
  showPaintOptions(tool,current,value=>{
    setPaint(kind,value);persist('paint-'+kind,value);
    apply(value);
  });
}

export async function formatText(format:Format|'center',size?:number,chosen?:string|null){
  if(isBrowseMode())return;
  rememberSelection();
  const range=selection;
  if(!range)return;
  const active=formatButtons.find(btn=>btn.dataset.format===format)?.getAttribute('aria-pressed')==='true';
  const color=chosen===null||!(format==='color'||format==='background')?undefined:chosen??(active?undefined:paints[format]);
  if(!await draftsReady())return;
  const section=document.activeElement?.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
  const beforeFormat=editorPoint();
  const request=sessionState.begin();
  const res=format==='center'
    ?section&&'block' in range?await api.edit({action:'alignText',section,block:range.block,alignment:TableEditing.nextAlignment(centerText.dataset.align)}):null
    :await api.edit({action:'format',...range,format,color,size});
  if(!res||!sessionState.accept(request,res.state))return;
  if(!res.ok){tip(res.message||'Select text first.');return}
  const point=beforeFormat?.mode==='Editing'?beforeFormat:undefined;
  commitEdit(res,point,{format:true,after:point,patch:()=>{
    // A native size picker can own focus. Restore the source selection even then.
    const key='heading' in range?'title:'+range.heading:'blk:'+range.block;
    const selector='[data-draft-key="'+CSS.escape(key)+'"]';
    const field=document.querySelector<DraftField>(selector);
    const refresh=field&&refreshFormat.get(field);
    if(!field||!refresh){renderState(res.state);return}
    // Formatting only changes marks. Keep the live editor, scroll offsets and
    // measured heights of nearby equations intact.
    sessionState.patch(res.state);
    textRedos.length=0;
    const owner=field.closest<HTMLElement>('.adcn-block-item,.adcn-section-card');
    if(owner){renderedBlocks.delete(owner);renderedHeadings.delete(owner)}
    refresh(res.state);
    updateChromeFromState(res.state);
    if(!findPanel.hidden)scan(false);
    if(field.value===range.source&&formatBar.contains(document.activeElement)&&selection){
      field.focus({preventScroll:true});
    }
    if(document.activeElement===field)rememberSelection();
  }},beforeFormat?.doc);
}

export function bindUiFormatting(){
  // Use the available layout width after the workspace zoom is applied.
  new ResizeObserver(()=>{
    const width=navigation.clientWidth;
    navigation.classList.toggle('compact',width<=1200);
    navigation.classList.toggle('dense',width<=1000);
    navigation.classList.toggle('scroll-format',width<=750);
  }).observe(navigation);
  document.addEventListener('focusin',rememberSelection);
  document.addEventListener('selectionchange',rememberSelection);
  document.addEventListener('select',rememberSelection,true);
  document.addEventListener('pointerdown',e=>{
    // Keep the navigation layout stable between pointer down and click.
    if(!(e.target as Element).closest('nav,#paint-options'))clearFormat();
  },true);
  navigation.addEventListener('click',e=>{
    if(!formatBar.contains(e.target as Node))clearFormat();
  });
  formatBar.onmousedown=e=>{if((e.target as Element).closest('button'))e.preventDefault()};
  populateTextSizes();
  textSize.onchange=()=>void formatText('font-size',textSize.value==='Normal'?undefined:GridTools.fontPixels(textSize.value,normalTextSize));
  centerText.onclick=()=>{
    const owner=selection&&'block' in selection?selection.block:undefined;
    if(!owner)return;
    void enqueueDocument(async()=>{
      if(selection&&'block' in selection&&selection.block===owner)await formatText('center');
    }).catch(()=>tip('Could not change alignment.'));
  };
  formatButtons.forEach(b=>b.onclick=()=>void formatText(b.dataset.format as Format));
}
