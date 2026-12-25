import {runTransition, updateWorkspace} from './core-commands.js';
import {shellState} from './core-view-state.js';
import {renderState} from './editor-store.js';
import {api, el, inputNewDoc, sessionState} from './runtime.js';
import {createButton, parentFolder} from './ui-projects.js';
import {createDoc} from './ui-templates.js';

export function bindUiFiles(){
  document.getElementById('project-home')?.addEventListener('click', () => {
    void runTransition(() => api.returnToHome());
  });
  for(const kind of ['project','doc']){
    const modal=el('create-'+kind) as HTMLDialogElement;
    const field=el('input-new-'+kind) as HTMLInputElement;
    modal.oncancel=()=>{shellState.suggestedDoc='';shellState.templateId=''};
    modal.querySelector('[data-close]')!.addEventListener('click',()=>{shellState.suggestedDoc='';shellState.templateId=''});
    modal.querySelector('form')!.onsubmit=async ev=>{
      ev.preventDefault();
      const name=field.value.trim();
      if(!name)return;
      if(kind==='project'){
        if(createButton.disabled||!parentFolder.value)return;
        createButton.disabled=true;
        try{
          const request=sessionState.begin();
          const result=await api.createProject(name,parentFolder.value);
          if(!sessionState.accept(request,result.state,'transition'))return;
          if(!result.ok){el('folder-error').textContent=result.message??'Cannot create project.';return}
          modal.close();renderState(result.state);
          if(shellState.suggestedDoc){inputNewDoc!.value=shellState.suggestedDoc;shellState.suggestedDoc='';createDoc()}
        }finally{createButton.disabled=false}
        return;
      }
      const tpl=shellState.templateId;
      field.value='';modal.close();shellState.templateId='';
      void runTransition(()=>tpl?api.fromTemplate(tpl,name):api.createDocument(name));
    };
  }
  document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
    void updateWorkspace(()=>api.toggleSidebar('left'));
  });
  document.getElementById('btn-toggle-right')?.addEventListener('click', () => {
    void updateWorkspace(()=>api.toggleSidebar('right'));
  });
}
