import type {Input} from './contracts.js';
import {persist} from './core-preferences.js';
import {button, closePanel, panelFooter} from './ui-dialogs.js';

export type SimulationLayout={name:string;headings:Input['headings'];fields:NonNullable<Input['fieldLayout']>};

export function simulationTemplates(form:HTMLElement,key:string,layouts:SimulationLayout[],
    collect:ExtensionDraft.Session['collect']){
  const editor=document.createElement('div');editor.className='sim-layout-editor';editor.popover='auto';
  const save=button(panelFooter,'Save as Template',()=>{},'outline sim-save-layout');
  save.popoverTargetElement=editor;
  closePanel.after(save);
  editor.ontoggle=()=>{
    if(!editor.matches(':popover-open'))return;
    const rect=save.getBoundingClientRect();
    editor.style.left=Math.max(8,Math.min(rect.left+(rect.width-editor.offsetWidth)/2,innerWidth-editor.offsetWidth-8))+'px';
    editor.style.top=Math.max(8,rect.top-editor.offsetHeight-8)+'px';
    commit.textContent='Save Template';name.focus();name.select();
  };
  const name=document.createElement('input');name.maxLength=64;name.placeholder='Template Name';name.setAttribute('aria-label',name.placeholder);
  editor.append(name);
  const commit=button(editor,'Save Template',async()=>{
    const title=name.value.trim();
    if(!title){name.focus();return}
    if(layouts.some(x=>x.name===title)&&commit.textContent!=='Overwrite'){commit.textContent='Overwrite';return}
    const {headings,fieldLayout}=await collect();
    if(!form.isConnected)return;
    // Keep built-in removal markers so deleted defaults stay absent. Never store field contents or images.
    const fields=fieldLayout.filter(x=>!x.custom||!x.removed);
    const next=[{name:title,headings,fields},...layouts.filter(x=>x.name!==title)];
    if(!persist(key,next))return;
    layouts=next;editor.hidePopover();name.value='';commit.textContent='Save Template';
    save.textContent='Template Saved';setTimeout(()=>{save.textContent='Save as Template'},1800);
  },'outline');
  name.oninput=()=>{commit.textContent='Save Template'};
  name.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commit.click()}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();editor.hidePopover();save.focus()}
  };
  closePanel.before(editor);
}
