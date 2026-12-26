import {documentBlocks} from './render-reuse.js';
import {el, interaction, pick, sessionState} from './runtime.js';
import {panel} from './ui-dialogs.js';

export let editorFocus:ReturnType<typeof EditorFocus.create>;

export let requestModeUpdate:typeof editorFocus.requestModeUpdate;

export function installEditorFocus(){
  editorFocus=EditorFocus.create(panel,interaction,(mode,nested)=>{
    const badge=nested?extensionMode:documentMode;
    documentMode.hidden=sessionState.currentState?.layout.activeView!=='document'||nested;
    extensionMode.hidden=!nested;
    updateTableDimensions();
    if(!badge.hidden&&badge.dataset.mode!==mode){
      badge.dataset.mode=mode;
      badge.textContent=mode;
    }
  });

  requestModeUpdate=editorFocus.requestModeUpdate;
}

export function returnToCanvas(){
  const active=document.activeElement;
  if(active instanceof HTMLElement&&active.closest('#tools-tab,#properties-tab,#toolbox-list'))active.blur();
}

type InputHandlers=ReturnType<typeof EditorInput.install>;

export let enterField:InputHandlers['enterField'];

export let resetEnter:InputHandlers['resetEnter'];

export function useInputHandlers(handlers:InputHandlers){
  enterField=handlers.enterField;
  resetEnter=handlers.resetEnter;
}

function createModeIndicator(){
  const badge=document.createElement('span');
  badge.className='editor-mode';
  badge.hidden=true;
  badge.setAttribute('role','status');
  return badge;
}

export const documentMode=createModeIndicator();

export const extensionMode=createModeIndicator();

const tableDimensions=document.createElement('span');

export function updateTableDimensions(){
  const target=interaction.target;
  const id=interaction.single;
  const block=id?documentBlocks.get(id):undefined;
  const table=target?.kind==='cell'?target.owner:
    block?.classList.contains('table')?block.querySelector('table.adcn-table'):null;
  // Count logical tracks, since merged cells can span both rows and columns.
  const tracks=table?.firstElementChild;
  const active=!documentMode.hidden&&table instanceof HTMLTableElement&&table.isConnected&&tracks?.tagName==='COLGROUP';
  const counts=document.getElementById('document-counts');
  if(counts&&counts.hidden!==active)counts.hidden=active;
  if(tableDimensions.hidden===active)tableDimensions.hidden=!active;
  if(!active)return;
  const range=target?.kind==='cell'?TableEditing.selectionDimensions(table):undefined;
  const rows=range?.rows??table.rows.length,columns=range?.columns??tracks.childElementCount;
  const label=pick('Rows '+rows+' · Columns '+columns,rows+' 行 · '+columns+' 列');
  if(tableDimensions.textContent!==label)tableDimensions.textContent=label;
}

export function attachStatusIndicators(){
  el('editor-status').prepend(documentMode);
  tableDimensions.id='table-dimensions';
  tableDimensions.hidden=true;
  tableDimensions.style.flex='none';
  el('document-counts').after(tableDimensions);
}
