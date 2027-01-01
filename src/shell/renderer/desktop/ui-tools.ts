import {runAction} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {persist, stored} from './core-preferences.js';

import {customTools, defaultStyle, extensionNames, extensionStyle, icIcons, officeIcons} from './extensions-library.js';
import {wireSheetDrag} from './interaction-drag-source.js';
import {updateToolHints} from './interaction-focus.js';
import {insertTool} from './interaction-insert.js';
import {editorPolicy, api, el, isBrowseMode, isDocReadOnly, pick, sessionState, t} from './runtime.js';
import {type MenuChoices, button, closePanel, details, panel, panelActions, popup, showPanel, tip} from './ui-dialogs.js';
import {esc, icon} from './ui-icons.js';
import {standardColors, toolColor} from './ui-palette.js';
import {builtinId, builtinTools, contentTools, headingTools, tagTone, tags, toolName} from './ui-tool-schema.js';

function addPalette(apply:(color:string)=>void){
  const colors=details.querySelector<HTMLElement>('.sim-palette')!;
  colors.setAttribute('role','group');
  colors.setAttribute('aria-label',pick('Color','颜色'));
  for(const [label,color,tick] of standardColors){
    const b=button(colors,'',()=>apply(color),'',t(label));
    b.style.setProperty('--swatch',color);b.dataset.color=color;b.style.setProperty('--tick-ink',tick);b.setAttribute('aria-label',t(label));
  }
  return (current:string)=>{
    for(const b of colors.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.color===current.toLowerCase()));
  };
}

function styleDialog(key:string){
  if(isBrowseMode()||isDocReadOnly())return;
  const initial=extensionStyle(key);
  const draft={...initial};
  showPanel('Extension Properties','<div class="extension-settings"><div class="extension-preview"></div>'+
    '<label>'+t('Name')+'<input id="extension-label" maxlength="64" autocomplete="off"></label>'+
    '<div class="label">'+pick('Color','颜色')+'</div><div class="sim-palette"></div>'+
    '<div class="label">'+t('IC Icons')+'</div><div class="extension-icons"></div>'+
    '<div class="label">'+t('Office Icons')+'</div><div class="extension-icons"></div><small role="alert"></small></div>');
  const field=details.querySelector<HTMLInputElement>('#extension-label')!;
  const preview=details.querySelector<HTMLElement>('.extension-preview')!;
  const paintColor=addPalette(value=>{draft.color=value;paint()});
  const icons=details.querySelectorAll<HTMLElement>('.extension-icons');
  field.value=draft.name;
  function paint(){
    preview.style.setProperty('--tone',draft.color);
    preview.innerHTML=icon(draft.icon)+esc(field.value.trim()||key);
    paintColor(draft.color);
    for(const b of details.querySelectorAll<HTMLButtonElement>('.extension-icons button'))b.setAttribute('aria-pressed',String(b.dataset.icon===draft.icon));
  }
  const labels:Record<string,string>={FileText:'Document',FolderOpen:'Folder',ListChecks:'Checklist',MessageSquareText:'Comment',Table2:'Spreadsheet'};
  for(const [i,group] of [icIcons,officeIcons].entries())for(const id of group){
    const label=labels[id]??id;
    const b=button(icons[i]!,icon(id),()=>{draft.icon=id;paint()},'',label);
    b.dataset.icon=id;b.setAttribute('aria-label',label);
  }
  if(builtinId(key)){
    const original=defaultStyle(key).color;
    const reset=button(details.querySelector('.extension-settings .label')!,pick('Reset Color','\u6062\u590d\u9ed8\u8ba4\u989c\u8272'),()=>{
      draft.color=original;paint();
    },'reset-extension-color');
    reset.style.setProperty('--tone',original);
  }
  field.oninput=paint;paint();
  const actions=panelActions();
  button(actions,t('Reset'),()=>{Object.assign(draft,defaultStyle(key));field.value=key;paint()},'outline');
  const save=button(actions,t('Save'),async()=>{
    draft.name=field.value.trim();
    const reserved=[...extensionNames(),...Object.values(tags).map(x=>x[0])].filter(x=>x!==key);
    if(!draft.name||(reserved.some(x=>[x,extensionStyle(x).name].some(y=>y.toLowerCase()===draft.name.toLowerCase())))){
      details.querySelector('small')!.textContent=draft.name?t('This name is already in use.'):t('Enter an extension name.');
      field.focus();return;
    }
    if(persist('extension-style:'+key,draft)){
      panel.close();renderTools();
    }
  },'solid');
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click()}};
  field.focus();field.select();
}

export function extensionTool(grid:HTMLElement,id:string,key:string,custom=false){
  const {name,color,icon:svg}=extensionStyle(key);
  const b=button(grid,icon(svg)+esc(name),()=>insertTool(id),'adcn-tag-btn',name);
  b.dataset.tag=id;b.dataset.extensionIcon=svg;b.setAttribute('aria-label',name);b.style.setProperty('--tone',color);
  b.disabled=isBrowseMode()||isDocReadOnly();b.draggable=!b.disabled;wireSheetDrag(b,'tag',id);
  b.oncontextmenu=e=>{
    e.preventDefault();
    if(b.disabled)return;
    const items:MenuChoices=[
      [pick('Edit Template','编辑模板'),()=>void editTemplate(key,name,false)],
      [t('Properties'),()=>styleDialog(key)]
    ];
    if(custom)items.push([t('Remove from Tools'),()=>{
      showPanel('Remove from Tools',pick(
        '<p>Remove “'+esc(name)+'” from Tools? Existing entries in your documents will stay unchanged.</p>',
        '<p>确定从工具栏移除“'+esc(name)+'”吗？文档中已有的内容不会受到影响。</p>'
      ));
      button(panelActions(),pick('Remove','移除'),()=>{
        if(!persist('extension-names',extensionNames().filter(x=>x!==key)))return;
        panel.close();
        renderTools();
      },'danger');
      closePanel.focus();
    },'danger']);
    popup(e.clientX,e.clientY,items);
  };
}

async function editTemplate(key:string,name:string,creating:boolean){
  if(isDocReadOnly()||!editorPolicy().extensions||!await draftsReady())return;
  try{
    if(!await api.editExtension(key,name,creating))return;
    if(creating){
      const names=extensionNames();
      if(!persist('extension-names',[...names,key]))return;
      renderTools();
      el('toolbox-list').querySelector('[data-tag="extension-'+names.length+'"]')?.scrollIntoView({block:'nearest'});
    }
    tip(pick('Extension template saved.','扩展模板已保存。'));
  }catch{tip(pick('Could not open the extension template.','无法打开扩展模板。'))}
}

function extensionEditor(){
  if(isBrowseMode()||isDocReadOnly())return;
  showPanel('New Extension','<label>'+t('Extension Name')+'<input id="extension-name" maxlength="64" autocomplete="off"></label><small role="alert"></small>');
  const field=details.querySelector<HTMLInputElement>('#extension-name')!;
  const create=button(panelActions(),t('Create'),()=>{
    const name=field.value.trim(),names=extensionNames();
    const reserved=[...names,...Object.values(tags).map(x=>x[0])];
    if(!name||reserved.some(x=>[x,extensionStyle(x).name].some(y=>y.toLowerCase()===name.toLowerCase()))){
      details.querySelector('small')!.textContent=name?t('This name is already in use.'):t('Enter an extension name.');
      field.focus();return;
    }
    panel.close();
    void editTemplate(name,name,true);
  },'solid');
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();create.click()}};
  field.focus();
}

export function renderExtensions(grid:HTMLElement){
  const create=button(grid.previousElementSibling as HTMLElement,icon('Plus'),extensionEditor,'extension-create',t('New Extension'));
  create.setAttribute('aria-label',t('New Extension'));create.disabled=isBrowseMode()||isDocReadOnly();
  for(const {id,key} of customTools())extensionTool(grid,id,key,true);
}

export function renderTools() {
  const box=el('toolbox-list');box.replaceChildren();
  const editor=sessionState.currentState?.extensionEditor;
  if(editor){
    if(!document.getElementById('extension-save')){
      const root=el('adcn'),header=root.querySelector('header')!;
      root.classList.add('template-editor');
      const title=document.createElement('strong');
      title.className='template-title space';
      title.textContent=pick('Extension','扩展模板')+'  /  '+editor.name;
      header.append(title);
      button(header,t('Cancel'),()=>void api.finishExtension(false),'outline').id='extension-cancel';
      button(header,pick('Save Template','保存模板'),()=>el('btn-save').click(),'solid').id='extension-save';
      const note=document.createElement('span');
      note.className='template-note';
      note.textContent=pick('Headings, structure and Annotation defaults are saved. Other content is cleared.',
        '保留标题、结构与注释默认值，其他内容留空。');
      root.querySelector('.nav-tabs')!.append(note);
      document.title=title.textContent;
    }
  }
  const headings=headingTools();
  for(const [groupTitle,keys] of [
    ['Headings',headings],['Content',contentTools],['Extension',builtinTools]
  ] as const){
    if(!editorPolicy().extensions&&groupTitle==='Extension'){
      if(!editor)break;
      if(!editor.creating&&builtinId(editor.key)){
        const title=pick('Reset to Default Template','恢复默认模板');
        const reset=button(box,title,()=>{
          showPanel(title,pick(
            '<p>Replace this draft with the default template? Choose Save Template to keep the change.</p>',
            '<p>将当前草稿恢复为默认模板？点击保存模板后才会生效。</p>'));
          const confirm=button(panelActions(),pick('Reset','重置'),async()=>{
            if(confirm.disabled)return;
            confirm.disabled=true;
            panel.close();
            await runAction(()=>api.resetExtension());
          },'danger');
          closePanel.focus();
        },'outline',title);
        reset.id='extension-reset';
      }
      break;
    }
    box.insertAdjacentHTML('beforeend','<div class="label">'+t(groupTitle)+'</div>');
    const grid=document.createElement('div');grid.className='grid';box.append(grid);
    if(groupTitle==='Headings')grid.style.gridTemplateColumns='repeat('+headings.length+',1fr)';
    for(const id of keys){
      const [rawName,svg,color]=tags[id]!;
      if(groupTitle==='Extension'){extensionTool(grid,id,rawName);continue}
      const name=toolName(id);
      const heading=id.startsWith('sec-');
      const b=button(grid,heading?name:icon(svg)+name,()=>insertTool(id), 'adcn-tag-btn',name);
      if(heading)b.id='btn-add-'+rawName.toLowerCase();
      const key='tool-'+id;
      const saved=stored<string>(key,'');
      el('adcn').style.removeProperty('--'+key);
      if(typeof saved==='string'&&/^#[0-9a-f]{6}$/i.test(saved))el('adcn').style.setProperty('--'+key,saved);
      b.setAttribute('aria-label',name);b.dataset.tag=id;b.style.setProperty('--tone',tagTone(id,color));
      b.disabled=isBrowseMode()||isDocReadOnly();b.draggable=!b.disabled;
      wireSheetDrag(b,'tag',id);
      b.oncontextmenu=e=>{
        e.preventDefault();
        const root=el('adcn').style;
        toolColor(b,root.getPropertyValue('--'+key)||color,value=>{
          if(persist(key,value))root.setProperty('--'+key,value);
        });
      };
    }
    if(groupTitle==='Extension')renderExtensions(grid);
  }
  box.removeAttribute('data-drag-only');
  updateToolHints();
}
