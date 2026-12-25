import {runTransition} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {tagFilter} from './core-view-state.js';
import {beginEdit} from './editor-commit.js';
import {api, el, inputNewProject, interaction, pick, sessionState, t} from './runtime.js';
import {button, details, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {esc} from './ui-icons.js';
import {updateChromeFromState} from './ui-status.js';

export function projectDialog(p:{id:string;name:string},action:'rename'|'archive'|'restore'){
  const title=t({rename:'Rename project',archive:'Move to Recycle Bin',restore:'Restore project'}[action]);
  showPanel(title,(action==='archive'
    ?pick('<p>Move <b>'+esc(p.name)+'</b> and its documents to the app Recycle Bin?</p>','<p>将 <b>'+esc(p.name)+'</b> 及其文档移至应用回收站？</p>')
    :'<label>'+t('Project name')+'<input maxlength="120" value="'+esc(p.name)+'"></label>'));
  const input=details.querySelector('input');
  input?.select();
  const apply=button(panelActions(),title,()=>{
    if(input&&!input.value.trim()){input.focus();return}
    panel.close();
    void runTransition(()=>api.edit({action,id:p.id,name:input?.value}));
  },action==='archive'?'solid danger':'solid');
  input?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply.click()}});
}

export function bindUiProjects(){
  el('recycle-bin').onclick=async()=>{
    try{
      const items=await api.bin();
      const docs=sessionState.currentState?.deletedDocuments??[];
      showPanel('Recycle Bin',docs.length
        ?pick('<p>Deleted documents in the current project</p>','<p>当前项目中已删除的文档</p>')
        :items.length
          ?pick('<p>Restore a project or send all deleted projects to the Windows Recycle Bin.</p>','<p>可恢复项目，或将所有已删除项目移至 Windows 回收站。</p>')
          :pick('<p>The Recycle Bin is empty.</p>','<p>回收站为空。</p>'));
      for(const doc of docs)button(details,esc(doc.name)+'<span class="space"></span>'+t('Restore'),()=>{
        panel.close();void runTransition(()=>api.edit({action:'documentAction',id:doc.id,operation:'restore'}));
      },'file restore-document');
      if(items.length&&docs.length)details.insertAdjacentHTML('beforeend',pick('<p>Deleted projects</p>','<p>已删除的项目</p>'));
      for(const p of items)button(details,esc(p.name)+'<span class="space"></span>'+t('Restore'),()=>{
        panel.close();projectDialog(p,'restore');
      },'file');
      if(items.length)button(panelActions(false),t(docs.length?'Empty deleted projects':'Empty Recycle Bin'),()=>{
        panel.close();
        void runTransition(async()=>{const result=await api.edit({action:'empty'});
          if(result.ok)tip('Moved to the Windows Recycle Bin.');return result});
      },'solid danger');
    }catch{tip('Unable to read the Recycle Bin.')}
  };
}

export const parentFolder=el('storage-path') as HTMLInputElement;

export const createButton=el('btn-new-project') as HTMLButtonElement;

const newProject=el('create-project') as HTMLDialogElement;

export function updateLocation(){
  const name=inputNewProject!.value.trim();
  el('folder-error').textContent='';
  createButton.disabled=!name||!parentFolder.value;
  el('folder-preview').textContent=parentFolder.value&&name
    ?pick('Project folder: ','项目文件夹：')+parentFolder.value.replace(/[\\/]$/,'')+'\\'+name
    :t('Choose a folder outside the application. Keep the entire project folder together when moving or backing it up.');
}

export async function changeLocation(id:string){
  if(!await draftsReady())return;
  const commit=beginEdit('transition');
  const res=await api.changeLocation(id);
  if(!res)return;
  if(commit(res,{},{error:()=>{
    updateChromeFromState(res.state);
    tip(res.message??'Could not change storage.');
  }}))tip('Project saved in the new location.');
}

export async function openProject(reconnect?:string){
  if(!await draftsReady())return;
  const commit=beginEdit('transition');
  const res=await api.openProject(reconnect);
  if(res&&commit(res,{},{error:()=>tip(res.message??'Cannot open this project.')})&&res.message)tip(res.message);
}

let importing=false;

export async function importDocument(kind:'word'|'markdown',file?:File){
  if(importing)return;
  importing=true;
  try{
    if(!await draftsReady())return;
    const commit=beginEdit('transition');
    const result=await (kind==='word'?api.importWord(file):api.importMarkdown(file));
    if(!result)return;
    const dialog=el('create-doc') as HTMLDialogElement;
    const prepare=()=>{
      if(dialog.open)dialog.close();
      interaction.section=null;interaction.block=null;interaction.host=null;
      tagFilter.clear();sessionState.setStatusNote('');
    };
    const settle=()=>{el('pane-center').scrollTop=0};
    const applied=commit(result,{prepare,settle},{error:()=>{
      if(dialog.open)dialog.close();
      if(result.message)tip(result.message);
      if(result.state.activeDocumentId!==sessionState.currentState?.activeDocumentId){
        prepare();
        return {refresh:'render',settle};
      }
    }});
    if(applied&&result.message)tip(result.message);
  }catch{tip(kind==='word'?'Cannot read this Word document. Choose a valid, unencrypted .docx file.':'Could not import this file. Please try Import Markdown again.')}
  finally{importing=false}
}

export function bindProjectCreation(){
  el('open-project').onclick=()=>void openProject();
  el('new-project').onclick=()=>{
    parentFolder.value='';parentFolder.title='';inputNewProject!.value='';updateLocation();
    newProject.showModal();inputNewProject!.focus();
  };
  inputNewProject!.oninput=updateLocation;
  parentFolder.onclick=()=>el('choose-storage').click();
  el('choose-storage').onclick=async()=>{
    const folder=await api.chooseStorage();
    if(!folder)return;
    if(typeof folder!=='string'){parentFolder.value='';updateLocation();el('folder-error').textContent=folder.error;return}
    parentFolder.value=folder;parentFolder.title=folder;updateLocation();
  };
}
