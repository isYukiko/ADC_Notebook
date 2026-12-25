import {Input, ViewBlock} from './contracts.js';
import {draftsReady} from './core-drafts.js';
import {persist, stored} from './core-preferences.js';
import {Group} from './extensions-groups.js';
import {wireSheetDrag} from './interaction-drag.js';
import {insertTool} from './interaction-insert.js';
import {renderState} from './render-document.js';
import {WIRED_TAG_IDS, api, el, isBrowseMode, isDocReadOnly, pick, t} from './runtime.js';
import {button, details, panel, panelActions, popup, showPanel, tip} from './ui-dialogs.js';
import {standardColors} from './ui-formatting.js';
import {circuitPaths, esc, icon, officePaths} from './ui-icons.js';
import {MenuChoices} from './ui-menus.js';
import {renderTools, tags, toolColor} from './ui-tools.js';

export const toolState={
  removedGroups: (undefined) as Group[]|undefined,
};

export function deleteGroup(groups:Group[],group:Group){
  if(isBrowseMode())return;
  if(persist('groups',groups.filter(g=>g!==group))){
    toolState.removedGroups=groups;renderTools();tip('Group removed. Existing entries are unchanged.');
  }
}

export const extensionNames=()=>stored<string[]>('extension-names',[]);

export const extensionKey=(key:string,name?:string)=>name?key+':'+name:key;

type ExtensionStyle=NonNullable<Input['extensionStyle']>;

const icIcons=['Activity','SlidersHorizontal','Bug',...Object.keys(circuitPaths)];

const officeIcons=[...Object.keys(officePaths),'FileText','FolderOpen','ListChecks','MessageSquareText','Pencil','Table2'];

const extensionIcons=[...icIcons,...officeIcons];

export function defaultStyle(key:string):ExtensionStyle{
  const base=tags[key==='Debug'?'tag-debug':key==='Spec'?'tag-spec':key==='Layout'?'tag-layout':'tag-sim']!;
  return {name:key,icon:base[1],color:base[2]};
}

export function extensionStyle(key:string,style=stored<ExtensionStyle>('extension-style:'+key,defaultStyle(key))){
  return style&&extensionIcons.includes(style.icon)&&/^#[a-f0-9]{6}$/i.test(style.color)&&typeof style.name==='string'
    ?style:defaultStyle(key);
}

export function styleDialog(key:string,target?:{block:ViewBlock;section:string}){
  if(isBrowseMode()||isDocReadOnly())return;
  const initial=target?extensionStyle(key,target.block.record?.extensionStyle??defaultStyle(key)):extensionStyle(key);
  const draft={...initial};
  showPanel('Extension Properties','<div class="extension-settings"><div class="extension-preview"></div>'+
    '<label>Name<input id="extension-label" maxlength="64" autocomplete="off"></label>'+
    '<div class="label">Color</div><div class="sim-palette"></div>'+
    '<div class="label">IC Icons</div><div class="extension-icons"></div>'+
    '<div class="label">Office Icons</div><div class="extension-icons"></div><small role="alert"></small></div>');
  const field=details.querySelector<HTMLInputElement>('#extension-label')!;
  const preview=details.querySelector<HTMLElement>('.extension-preview')!;
  const colors=details.querySelector<HTMLElement>('.sim-palette')!;
  const icons=details.querySelectorAll<HTMLElement>('.extension-icons');
  field.value=draft.name;
  function paint(){
    preview.style.setProperty('--tone',draft.color);
    preview.innerHTML=icon(draft.icon)+esc(field.value.trim()||key);
    for(const b of colors.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.color===draft.color));
    for(const b of details.querySelectorAll<HTMLButtonElement>('.extension-icons button'))b.setAttribute('aria-pressed',String(b.dataset.icon===draft.icon));
  }
  for(const [label,color] of standardColors){
    const b=button(colors,'',()=>{draft.color=color;paint()},'',t(label));
    b.style.setProperty('--swatch',color);b.dataset.color=color;b.setAttribute('aria-label',t(label));
  }
  const labels:Record<string,string>={FileText:'Document',FolderOpen:'Folder',ListChecks:'Checklist',MessageSquareText:'Comment',Table2:'Spreadsheet'};
  for(const [i,group] of [icIcons,officeIcons].entries())for(const id of group){
    const label=labels[id]??id;
    const b=button(icons[i]!,icon(id),()=>{draft.icon=id;paint()},'',label);
    b.dataset.icon=id;b.setAttribute('aria-label',label);
  }
  field.oninput=paint;paint();
  const actions=panelActions();
  button(actions,'Reset',()=>{Object.assign(draft,defaultStyle(key));field.value=key;paint()},'outline');
  const save=button(actions,t('Save'),async()=>{
    draft.name=field.value.trim();
    const reserved=[...extensionNames(),...Object.values(tags).map(x=>x[0])].filter(x=>x!==key);
    if(!draft.name||(!target&&reserved.some(x=>[x,extensionStyle(x).name].some(y=>y.toLowerCase()===draft.name.toLowerCase())))){
      details.querySelector('small')!.textContent=draft.name?'This name is already in use.':'Enter an extension name.';
      field.focus();return;
    }
    if(target){
      const {block,section}=target;
      if(!await draftsReady())return;
      const result=await api.ic({action:'record',section,block:block.id,input:{...block.record!,extensionStyle:draft},browse:false});
      if(!result.ok){tip(result.message??'Unable to save properties.');return}
      panel.close();renderState(result.state);
    }else if(persist('extension-style:'+key,draft)){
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
    const items:MenuChoices=[[pick('Color','颜色'),()=>toolColor(b,color,value=>{
      if(persist('extension-style:'+key,{...extensionStyle(key),color:value}))renderTools();
    })],[t('Properties'),()=>styleDialog(key)]];
    if(custom)items.push(['Remove from Tools',()=>{
      if(persist('extension-names',extensionNames().filter(x=>x!==key)))renderTools();
    }]);
    popup(e.clientX,e.clientY,items);
  };
}

function extensionEditor(){
  if(isBrowseMode()||isDocReadOnly())return;
  showPanel('New Extension','<label>Extension Name<input id="extension-name" maxlength="64" autocomplete="off"></label><small role="alert"></small>');
  const field=details.querySelector<HTMLInputElement>('#extension-name')!;
  const create=button(panelActions(),'Create',()=>{
    const name=field.value.trim(),names=extensionNames();
    const reserved=[...names,...Object.values(tags).map(x=>x[0])];
    if(!name||reserved.some(x=>[x,extensionStyle(x).name].some(y=>y.toLowerCase()===name.toLowerCase()))){
      details.querySelector('small')!.textContent=name?'This name is already in use.':'Enter an extension name.';
      field.focus();return;
    }
    if(!persist('extension-names',[...names,name]))return;
    panel.close();renderTools();
    el('toolbox-list').querySelector('[data-tag="extension-'+names.length+'"]')?.scrollIntoView({block:'nearest'});
  },'solid');
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();create.click()}};
  field.focus();
}

export function renderExtensions(grid:HTMLElement){
  const create=button(grid.previousElementSibling as HTMLElement,icon('Plus'),extensionEditor,'extension-create','New Extension');
  create.setAttribute('aria-label','New Extension');create.disabled=isBrowseMode()||isDocReadOnly();
  for(const id of WIRED_TAG_IDS)if(id.startsWith('extension-'))WIRED_TAG_IDS.delete(id);
  extensionNames().forEach((name,i)=>{
    if(name==='Layout')return;
    const id='extension-'+i;
    WIRED_TAG_IDS.add(id);
    extensionTool(grid,id,name,true);
  });
}

export const tagTone=(id:string,color:string)=>'var(--tool-'+id+','+color+')';
