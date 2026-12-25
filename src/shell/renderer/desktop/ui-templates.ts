import {draftsReady} from './core-draft-queue.js';
import {shellState} from './core-view-state.js';
import {api, el, inputNewDoc, pick, sessionState, t} from './runtime.js';
import {button, details, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {esc, icon} from './ui-icons.js';
import {openFind} from './ui-search.js';

export async function openTemplates(){
  const items=await api.listTemplates();
  showPanel('Templates',items.length
    ?pick('<p class="dim">Choose a template to create a document.</p>','<p class="dim">选择一个模板以创建新文档。</p>')
    :pick('<p class="dim">Use Save as Template in a document to reuse it in other projects.</p>','<p class="dim">在文档中使用“另存为模板”，即可在其他项目中复用。</p>'));
  for(const item of items)button(details,icon('LayoutTemplate')+esc(item.name),()=>{
    panel.close();createDoc(item.id);
  },'file');
}

export function saveTemplate(){
  showPanel('Save as Template','<label>'+t('Template name')+'</label><input id="template-name" maxlength="96"><p class="dim">'+
    pick('Keep headings, table headers and equations. Clear text, conclusions and table data.','保留标题结构、表头和公式，清空正文、结论和表格数据。')+
    '</p>');
  const input=el('template-name') as HTMLInputElement;
  input.value=sessionState.currentState?.statusBar.documentName??'';
  button(panelActions(),t('Save template'),async()=>{
    if(!input.value.trim())return;
    if(!await draftsReady()){panel.close();return}
    const result=await api.saveTemplate(input.value.trim());
    panel.close();tip(result.ok?'Template saved':result.message||'Save failed');
  },'solid');
}

export function bindSearchButton(){
  el('search').onclick=()=>void openFind(sessionState.currentState?.layout.activeView!=='document');
}

export function createDoc(template='') {
  if(!sessionState.currentState?.activeProjectId){el('new-project').click();return}
  shellState.templateId=template;
  (el('create-doc') as HTMLDialogElement).showModal();
  inputNewDoc?.focus();
}
