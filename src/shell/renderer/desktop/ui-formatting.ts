import {commitEdit} from './core-commands.js';
import {draftsReady} from './core-drafts.js';
import {FormatRuns, formatsByField, refreshFormat} from './core-formats.js';
import {DraftField, enqueueDocument, textRedos} from './core-history.js';
import {persist, stored} from './core-preferences.js';
import {editorPoint} from './interaction-focus.js';
import {renderState} from './render-document.js';
import {renderedBlocks, renderedHeadings} from './render-reuse.js';
import {api, el, isBrowseMode, sessionState, t} from './runtime.js';
import {button, tip} from './ui-dialogs.js';
import {findPanel, scan} from './ui-search.js';
import {updateChromeFromState} from './ui-status.js';

export const formatBar=el('format-bar');

const navigation=formatBar.closest('nav')!;

type Format=import('../../../editor/text-format').Format;

const paintOptions=el('paint-options');

export const standardColors=[
  ['Dark Red','#c00000'],['Red','#ff0000'],['Orange','#ffc000'],['Yellow','#ffff00'],
  ['Light Green','#92d050'],['Green','#00b050'],['Light Blue','#00b0f0'],
  ['Blue','#0070c0'],['Dark Blue','#002060'],['Purple','#7030a0'],['Light Gray','#d9d9d9']
] as const;

type Paint='color'|'background';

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

export function palette(tool:HTMLElement,kind:Paint,apply:(value:string|null)=>void){
  const current=tool.getAttribute('aria-pressed')==='true'?tool.style.getPropertyValue('--paint'):'';
  showPaintOptions(tool,current,value=>{
    if(value){setPaint(kind,value);persist('paint-'+kind,value)}
    apply(value);
  },tool.dataset.tool==='fill');
}

export function showPaintOptions(tool:HTMLElement,current:string,apply:(value:string|null)=>void,fill=false){
    paintOptions.replaceChildren();
    paintOptions.setAttribute('aria-label',(tool.getAttribute('aria-label')||tool.textContent)+' options');
    if(fill){
      const reset=button(paintOptions,t('No Fill'),()=>{
        paintOptions.hidePopover();
        apply(null);
      },'no-fill');
      reset.setAttribute('aria-pressed',String(tool.getAttribute('aria-pressed')==='false'));
    }
    for(const [name,value] of standardColors){
      const label=t(name);
      const option=button(paintOptions,'',()=>{
        paintOptions.hidePopover();
        apply(value);
      },'',label);
      option.setAttribute('aria-label',label);
      option.setAttribute('aria-pressed',String(value===current.toLowerCase()));
      option.style.setProperty('--paint',value);
    }
    paintOptions.onmousedown=e=>e.preventDefault();
    if(!paintOptions.matches(':popover-open'))paintOptions.showPopover();
    const rect=tool.getBoundingClientRect();
    paintOptions.style.left=Math.max(6,Math.min(innerWidth-paintOptions.offsetWidth-6,
      rect.left+(rect.width-paintOptions.offsetWidth)/2))+'px';
    const top=rect.bottom+paintOptions.offsetHeight+12<=innerHeight?rect.bottom+6:rect.top-paintOptions.offsetHeight-6;
    paintOptions.style.top=Math.max(6,top)+'px';
}

let selection:(({block:string}|{heading:string})&{start:number;end:number;source:string})|null=null;

export function clearFormat(){
  if(paintOptions.matches(':popover-open'))paintOptions.hidePopover();
  selection=null;formatBar.hidden=true;
}

export function rememberSelection(){
  if(isBrowseMode()){clearFormat();return}
  const field=document.activeElement;
  if(!(field instanceof HTMLTextAreaElement||field instanceof HTMLInputElement)||
     !field.matches('.adcn-textarea,.adcn-title-input'))return;
  const start=field.selectionStart,end=field.selectionEnd;
  if(start===null||end===null||start===end){clearFormat();return}
  const host=field.matches('.adcn-title-input')
    ?{heading:field.closest<HTMLElement>('[data-section]')!.dataset.section!}
    :{block:field.closest<HTMLElement>('[data-block]')!.dataset.block!};
  selection={...host,start,end,source:field.value};
  normalTextSize=parseFloat(getComputedStyle(field).fontSize)||15;
  centerText.hidden=!field.closest('.adcn-block-item[data-kind="paragraph"]');
  if(!centerText.hidden)TableEditing.showAlignment(centerText,field.style.textAlign);
  showFormatting(formatsByField.get(field));
}

function showFormatting(runs?:FormatRuns){
  if(!selection)return;
  const {start,end}=selection;
  const parts=runs?.filter(([a,b])=>a<end&&b>start)??[];
  const sizes=new Set(parts.map(([, ,marks])=>marks.find(m=>m.startsWith('font-size:'))));
  const size=sizes.values().next().value;
  textSize.value=sizes.size>1?'':GridTools.fontName(size?parseFloat(size.slice(10)):normalTextSize,normalTextSize);
  for(const btn of formatButtons){
    const kind=btn.dataset.format!;
    const paint=kind==='color'||kind==='background';
    const marks=parts.map(([, ,list])=>list.find(m=>paint?m.startsWith(kind+':'):m===kind));
    if(paint){
      TableEditing.paintState(btn,kind==='color',marks.map(m=>m?.split(':')[1]));
    }else{
      btn.setAttribute('aria-pressed',marks.some(m=>m!==marks[0])?'mixed':String(!!marks[0]));
    }
  }
  formatBar.hidden=false;
}

const textSize=el('text-size') as HTMLSelectElement;

const formatButtons=Array.from(formatBar.querySelectorAll<HTMLButtonElement>('button[data-format]'));

let normalTextSize=15;

export function populateTextSizes(){
  const currentVal=textSize.value||'Normal';
  textSize.replaceChildren();
  for(const size of GridTools.fontSizes)textSize.add(new Option(t(size),size));
  textSize.value=currentVal;
}

const centerText=el('center-text');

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
  const res=format==='center'
    ?section&&'block' in range?await api.edit({action:'alignText',section,block:range.block,alignment:TableEditing.nextAlignment(centerText.dataset.align)}):null
    :await api.edit({action:'format',...range,format,color,size});
  if(!res)return;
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
    sessionState.currentState=res.state;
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
