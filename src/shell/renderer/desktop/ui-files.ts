import {runTransition, updateWorkspace} from './core-commands.js';
import {shellState} from './core-view-state.js';
import {beginEdit} from './editor-commit.js';
import {api, el, inputNewDoc, pick, t} from './runtime.js';
import {createButton, parentFolder} from './ui-projects.js';
import {createDoc} from './ui-templates.js';

async function submitDocument(modal:HTMLDialogElement,field:HTMLInputElement,name:string){
  const submit=el('btn-new-doc') as HTMLButtonElement;
  if(submit.disabled)return;
  const template=shellState.templateId;
  const fallback=pick('Could not create the document. Try again.','无法创建文档，请重试。');
  let message=t('Check unsaved changes first.');
  modal.querySelector('.form-error')?.remove();
  submit.disabled=field.readOnly=true;
  try{
    const created=await runTransition(async()=>{
      const result=await (template?api.fromTemplate(template,name):api.createDocument(name));
      if(result.code==='DUPLICATE_DOCUMENT_NAME'){
        message=pick('A document with this name already exists. Choose another name.','已有同名文档，请换一个名称。');
      }else if(result.code==='INVALID_TEMPLATE'){
        message=pick('Could not read the template. Check the template and try again.','无法读取模板，请检查模板后重试。');
      }else{
        message=pick(result.message||fallback,'请检查项目是否可写，然后重试。');
      }
      return {...result,prepare:()=>{
        modal.close();field.value='';shellState.templateId='';
      }};
    });
    if(created)return;
  }catch{message=fallback}
  finally{submit.disabled=field.readOnly=false}
  if(!modal.open)return;
  const warning=document.createElement('p');
  warning.className='form-error';warning.setAttribute('role','alert');
  warning.textContent=message;field.after(warning);field.focus();
}

export function bindUiFiles(){
  for(const kind of ['project','doc']){
    const modal=el('create-'+kind) as HTMLDialogElement;
    const field=el('input-new-'+kind) as HTMLInputElement;
    modal.oncancel=()=>{shellState.suggestedDoc='';shellState.templateId=''};
    modal.querySelector('[data-close]')!.addEventListener('click',()=>{shellState.suggestedDoc='';shellState.templateId=''});
    modal.querySelector('form')!.onsubmit=async ev=>{
      ev.preventDefault();
      const name=field.value.trim();
      if(!name){field.focus();return}
      if(kind==='project'){
        if(createButton.disabled||!parentFolder.value)return;
        createButton.disabled=true;
        try{
          const commit=beginEdit('transition');
          const result=await api.createProject(name,parentFolder.value);
          if(!commit(result,{prepare:()=>modal.close()},{error:()=>{
            el('folder-error').textContent=t(result.message??'Cannot create project.');
          }}))return;
          if(shellState.suggestedDoc){inputNewDoc!.value=shellState.suggestedDoc;shellState.suggestedDoc='';createDoc()}
        }finally{createButton.disabled=false}
        return;
      }
      await submitDocument(modal,field,name);
    };
  }
  document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
    void updateWorkspace(()=>api.toggleSidebar('left'));
  });
  document.getElementById('btn-toggle-right')?.addEventListener('click', () => {
    void updateWorkspace(()=>api.toggleSidebar('right'));
  });
}
