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
  showPanel('Save as Template','<label for="template-name">'+t('Template Name')+'</label><input id="template-name" maxlength="96"><p class="dim">'+
    pick('Keep headings, table headers and equations. Clear text, conclusions and table data.','保留标题结构、表头和公式，清空正文、结论和表格数据。')+
    '</p>');
  const input=el('template-name') as HTMLInputElement;
  input.value=sessionState.currentState?.statusBar.documentName??'';
  const save=button(panelActions(),t('Save Template'),async()=>{
    if(save.disabled)return;
    const name=input.value.trim();
    if(!name){tip(pick('Enter a template name.','请输入模板名称。'));input.focus();return}
    details.querySelector('.form-error')?.remove();
    save.disabled=input.readOnly=true;
    try{
      if(!await draftsReady()||!panel.open||!input.isConnected)return;
      const result=await api.saveTemplate(name);
      if(!panel.open||!input.isConnected)return;
      if(result.ok){panel.close();tip('Template Saved');return}
      tip(pick(result.message||'Could not save the template. Try again.','无法保存模板，请检查写入权限后重试。'));
    }catch{
      if(panel.open&&input.isConnected)tip(pick('Could not save the template. Try again.','无法保存模板，请重试。'));
    }finally{
      save.disabled=input.readOnly=false;
      if(panel.open&&input.isConnected)input.focus();
    }
  },'solid');
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!e.repeat)save.click()}
  };
}

export function bindSearchButton(){
  el('search').onclick=()=>void openFind(sessionState.currentState?.layout.activeView!=='document');
}

export function createDoc(template='') {
  if(inputNewDoc?.readOnly)return;
  if(!sessionState.currentState?.activeProjectId){el('new-project').click();return}
  shellState.templateId=template;
  const modal=el('create-doc') as HTMLDialogElement;
  modal.querySelector('.form-error')?.remove();
  modal.showModal();
  inputNewDoc?.focus();
}
