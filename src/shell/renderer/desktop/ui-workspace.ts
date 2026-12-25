import {runAction} from './core-commands.js';
import {persist} from './core-preferences.js';
import {folded, shellState, tagFilter} from './core-view-state.js';
import {api, el, inputNewDoc, sessionState} from './runtime.js';
import {dropdown} from './ui-menus.js';
import {importDocument} from './ui-projects.js';
import {openTemplates} from './ui-templates.js';

export const outlinePane=el('pane-left'),divider=el('outline-resizer');

export const sidebarScroll=el('sidebar-scroll');

export const dragState={
  widthLibrary: (undefined) as string|undefined,
};

export function setOutlineWidth(width:number){
  if(width>0)outlinePane.style.setProperty('--outline-width',width+'px');
  else outlinePane.style.removeProperty('--outline-width');
}

function resetOutlineWidth(){
  setOutlineWidth(0);
  persist('outline-width',0);
}

export function restoreWorkspace(){
  resetOutlineWidth();
  folded.clear();tagFilter.clear();
  el('outline-tab').click();el('tools-tab').click();
  void runAction(()=>api.edit({action:'reset'}));
}

export function newDocumentMenu(trigger:HTMLElement){
  dropdown(trigger,[['Blank Document',()=>createDoc()],['From Template',()=>void openTemplates()],
    ['Import Markdown',()=>void importDocument('markdown')],['Import Word',()=>void importDocument('word')]]);
}

export function createDoc(template='') {
  if(!sessionState.currentState?.activeProjectId){el('new-project').click();return}
  shellState.templateId=template;
  (el('create-doc') as HTMLDialogElement).showModal();
  inputNewDoc?.focus();
}

export function bindUiWorkspace(){
  divider.ondblclick=resetOutlineWidth;
  divider.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    e.preventDefault();
    const initial=outlinePane.offsetWidth;
    const limit=Math.floor(el('adcn-workspace-body').clientWidth*.30);
    let width=initial;
    divider.setPointerCapture(e.pointerId);
    divider.classList.add('resizing');
    divider.onpointermove=move=>{
      if(move.pointerId!==e.pointerId)return;
      const next=Math.max(182,Math.min(limit,initial+move.clientX-e.clientX));
      if(next!==width)setOutlineWidth(width=next);
    };
    divider.onlostpointercapture=()=>{
      divider.onpointermove=divider.onlostpointercapture=null;
      divider.classList.remove('resizing');
      if(width!==initial)persist('outline-width',width);
    };
  };
}
