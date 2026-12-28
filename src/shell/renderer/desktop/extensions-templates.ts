import type {Input} from './contracts.js';
import {t} from './runtime.js';
import {persist} from './core-preferences.js';
import {button, closePanel, panelFooter} from './ui-dialogs.js';

export type SimulationLayout={name:string;headings:Input['headings'];fields:NonNullable<Input['fieldLayout']>};

export function simulationTemplates(form:HTMLElement,key:string,layouts:SimulationLayout[],
    collect:ExtensionDraft.Session['collect']){
  const editor=document.createElement('div');editor.className='sim-layout-editor';editor.popover='auto';
  const save=button(panelFooter,t('Save as Template'),()=>{},'outline sim-save-layout');
  save.popoverTargetElement=editor;
  closePanel.after(save);
  let overwriteTitle='';
  function resetCommit(){overwriteTitle='';commit.textContent=t('Save Template')}
  editor.ontoggle=()=>{
    if(!editor.matches(':popover-open'))return;
    const rect=save.getBoundingClientRect();
    editor.style.left=Math.max(8,Math.min(rect.left+(rect.width-editor.offsetWidth)/2,innerWidth-editor.offsetWidth-8))+'px';
    editor.style.top=Math.max(8,rect.top-editor.offsetHeight-8)+'px';
    resetCommit();name.focus();name.select();
  };
  const name=document.createElement('input');name.maxLength=64;name.placeholder=t('Template Name');name.setAttribute('aria-label',name.placeholder);
  editor.append(name);
  const commit=button(editor,t('Save Template'),async()=>{
    const title=name.value.trim();
    if(!title){name.focus();return}
    if(layouts.some(x=>x.name===title)&&overwriteTitle!==title){overwriteTitle=title;commit.textContent=t('Overwrite');return}
    const {headings,fieldLayout}=await collect();
    if(!form.isConnected)return;
    // Keep built-in removal markers so deleted defaults stay absent. Never store field contents or images.
    const fields=fieldLayout.filter(x=>!x.custom||!x.removed);
    const next=[{name:title,headings,fields},...layouts.filter(x=>x.name!==title)];
    if(!persist(key,next))return;
    layouts=next;editor.hidePopover();name.value='';resetCommit();
    save.textContent=t('Template Saved');setTimeout(()=>{save.textContent=t('Save as Template')},1800);
  },'outline');
  name.oninput=resetCommit;
  name.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commit.click()}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();editor.hidePopover();save.focus()}
  };
  closePanel.before(editor);
}
