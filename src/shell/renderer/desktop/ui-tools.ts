import type {Input, ViewBlock} from './contracts.js';
import {draftsReady} from './core-draft-queue.js';
import {persist, stored} from './core-preferences.js';
import {tagPoint} from './interaction-point.js';
import {beginEdit} from './editor-commit.js';
import {type Group, starter} from './extensions-groups.js';
import {defaultStyle, extensionNames, extensionStyle, icIcons, officeIcons} from './extensions-library.js';
import {wireSheetDrag} from './interaction-drag-source.js';
import {updateToolHints} from './interaction-focus.js';
import {insertTool} from './interaction-insert.js';
import {WIRED_TAG_IDS, api, el, isBrowseMode, isDocReadOnly, pick, plainDelete, t} from './runtime.js';
import {type MenuChoices, button, details, panel, panelActions, popup, showPanel, tip} from './ui-dialogs.js';
import {esc, icon} from './ui-icons.js';
import {standardColors, toolColor} from './ui-palette.js';
import {labelFor, schema, tagTone, tags} from './ui-tool-schema.js';

function addPalette(apply:(color:string)=>void){
  const colors=details.querySelector<HTMLElement>('.sim-palette')!;
  colors.setAttribute('role','group');
  colors.setAttribute('aria-label',pick('Color','颜色'));
  for(const [label,color] of standardColors){
    const b=button(colors,'',()=>apply(color),'',t(label));
    b.style.setProperty('--swatch',color);b.dataset.color=color;b.setAttribute('aria-label',t(label));
  }
  return (current:string)=>{
    for(const b of colors.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.color===current.toLowerCase()));
  };
}

export function groupEditor(groups:Group[],at:number,seed?:Group){
  if(isBrowseMode())return;
  const old=groups[at]??seed;
  showPanel('Tag Group','<label>'+t('Name')+'<input id="group-name"></label>'+
    '<div class="row">'+pick('Color','颜色')+'<input type="hidden" id="group-color"><span id="group-preview"></span></div><div class="sim-palette"></div>'+
    '<p>'+pick('Choose blocks in order. Set optional defaults, one Field=Value per line.','按顺序添加内容块，可设置默认字段（每行一条 Field=Value）。')+'</p><div id="parts"></div>');
  const name=el('group-name') as HTMLInputElement,color=el('group-color') as HTMLInputElement;
  name.value=old?.name??'';color.value=old?.color??'#3272ce';
  const preview=el('group-preview');
  const paintColor=addPalette(value=>{color.value=value;refreshColor()});
  function refreshColor(){
    preview.style.backgroundColor=preview.title=color.value;
    paintColor(color.value);
  }
  refreshColor();
  const part=(item:Input)=>{
    const row=document.createElement('div');row.className='part row';
    const select=document.createElement('select');
    // Retain the original type when editing a legacy group.
    for(const k of Object.keys(schema)){
      if(k==='custom'||k===item.type||WIRED_TAG_IDS.has('tag-'+k))select.add(new Option(labelFor(k),k));
    }
    select.value=item.type;
    const area=document.createElement('textarea');area.rows=2;
    const defaults=()=>{area.value=schema[select.value]!.map(x=>x+'=').join('\n');area.placeholder='Field=Value'};
    select.onchange=defaults;defaults();
    if(Object.keys(item.fields).length)area.value=Object.entries(item.fields).map(([k,v])=>k+'='+v).join('\n');
    row.draggable=true;
    row.ondragstart=e=>e.dataTransfer?.setData('application/x-part',String(Array.from(el('parts').children).indexOf(row)));
    row.ondragover=e=>e.preventDefault();
    row.ondrop=e=>{
      const id=e.dataTransfer?.getData('application/x-part');
      if(!id)return;
      e.preventDefault();
      const source=el('parts').children[Number(id)];
      if(source&&source!==row)el('parts').insertBefore(source,e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2?row:row.nextSibling);
    };
    row.append(select,area);button(row,'↑',()=>{if(row.previousSibling)row.parentNode!.insertBefore(row,row.previousSibling)});
    button(row,'×',()=>row.remove());el('parts').append(row);
  };
  (old?.items??[{type:'paragraph',fields:{}}]).forEach(part);
  const actions=panelActions();
  button(actions,t('+ Block'),()=>part({type:'paragraph',fields:{}}),'outline');
  if(at>=0)button(actions,t('Delete'),()=>{
    panel.close();deleteGroup(groups,old!);
  },'outline danger');
  button(actions,t('Save Group'),()=>{
    try{
      const items=Array.from(details.querySelectorAll('.part')).map(row=>{
        const type=row.querySelector('select')!.value;
        const fields:Record<string,string>=Object.create(null);
        for(const line of row.querySelector('textarea')!.value.split('\n').filter(x=>x.trim())){
          const cut=line.indexOf('='),key=line.slice(0,cut).trim();
          if(cut<1||!key||type!=='custom'&&!schema[type]!.includes(key)&&!(type==='sim'&&/^(Interactive \d+ · (Corner|Supply|Temperature|Variables|Comment|Analysis \d+|Run Options \d+|Outputs \d+)|Run)$|^(Analysis |Run Options |Outputs )\d+$|^(History|Result|Cell|Revision|Environment|Simulator|Options|Analyses|Outputs|Conclusion)$/.test(key)))throw Error('Use Field=Value, or select Custom fields.');
          fields[key]=line.slice(cut+1);
        }
        return {type,fields};
      });
      if(!name.value.trim()||!items.length)throw Error('Enter a name and at least one block.');
      const group={name:name.value.trim(),color:color.value,items};
      if(at>=0)groups[at]=group;else groups.push(group);
      if(persist('groups',groups)){toolState.removedGroups=undefined;panel.close();renderTools()}
    }catch(err){tip((err as Error).message)}
  },'solid');
}

export const toolState={
  removedGroups: (undefined) as Group[]|undefined,
};

export function deleteGroup(groups:Group[],group:Group){
  if(isBrowseMode())return;
  if(persist('groups',groups.filter(g=>g!==group))){
    toolState.removedGroups=groups;renderTools();tip('Group removed. Existing entries are unchanged.');
  }
}

export function styleDialog(key:string,target?:{block:ViewBlock;section:string}){
  if(isBrowseMode()||isDocReadOnly())return;
  const initial=target?extensionStyle(key,target.block.record?.extensionStyle??defaultStyle(key)):extensionStyle(key);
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
  field.oninput=paint;paint();
  const actions=panelActions();
  button(actions,t('Reset'),()=>{Object.assign(draft,defaultStyle(key));field.value=key;paint()},'outline');
  const save=button(actions,t('Save'),async()=>{
    draft.name=field.value.trim();
    const reserved=[...extensionNames(),...Object.values(tags).map(x=>x[0])].filter(x=>x!==key);
    if(!draft.name||(!target&&reserved.some(x=>[x,extensionStyle(x).name].some(y=>y.toLowerCase()===draft.name.toLowerCase())))){
      details.querySelector('small')!.textContent=draft.name?t('This name is already in use.'):t('Enter an extension name.');
      field.focus();return;
    }
    if(target){
      const {block,section}=target;
      if(!await draftsReady())return;
      const commit=beginEdit();
      const result=await api.ic({action:'record',section,block:block.id,input:{...block.record!,extensionStyle:draft},browse:false});
      const point=tagPoint(result.state,block.id);
      commit(result,{before:point,after:point,prepare:()=>panel.close()},{error:()=>tip(result.message??'Unable to save properties.')});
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
    const items:MenuChoices=[[t('Properties'),()=>styleDialog(key)]];
    if(custom)items.push([t('Remove from Tools'),()=>{
      if(persist('extension-names',extensionNames().filter(x=>x!==key)))renderTools();
    }]);
    popup(e.clientX,e.clientY,items);
  };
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
    if(!persist('extension-names',[...names,name]))return;
    panel.close();renderTools();
    el('toolbox-list').querySelector('[data-tag="extension-'+names.length+'"]')?.scrollIntoView({block:'nearest'});
  },'solid');
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();create.click()}};
  field.focus();
}

export function renderExtensions(grid:HTMLElement){
  const create=button(grid.previousElementSibling as HTMLElement,icon('Plus'),extensionEditor,'extension-create',t('New Extension'));
  create.setAttribute('aria-label',t('New Extension'));create.disabled=isBrowseMode()||isDocReadOnly();
  for(const id of WIRED_TAG_IDS)if(id.startsWith('extension-'))WIRED_TAG_IDS.delete(id);
  extensionNames().forEach((name,i)=>{
    if(name==='Layout')return;
    const id='extension-'+i;
    WIRED_TAG_IDS.add(id);
    extensionTool(grid,id,name,true);
  });
}

export function renderTools() {
  const box=el('toolbox-list');box.replaceChildren();
  const ids=Object.keys(tags).filter(id=>WIRED_TAG_IDS.has(id));
  for(const [groupTitle,keys] of [
    ['Headings',ids.slice(0,4)],['Content',ids.slice(4,10)],['Extension',ids.slice(10)]
  ] as const){
    box.insertAdjacentHTML('beforeend','<div class="label">'+t(groupTitle)+'</div>');
    const grid=document.createElement('div');grid.className='grid';box.append(grid);
    if(groupTitle==='Headings')grid.style.gridTemplateColumns='repeat(4,1fr)';
    for(const id of keys){
      const [rawName,svg,color]=tags[id]!;
      if(groupTitle==='Extension'){extensionTool(grid,id,rawName);continue}
      const name=t(rawName);
      const heading=id.startsWith('sec-');
      const b=button(grid,heading?name:icon(svg)+name,()=>insertTool(id), 'adcn-tag-btn',name);
      if(heading)b.id='btn-add-'+rawName.toLowerCase();
      const key='tool-'+id;
      const saved=stored<string>(key,'');
      if(standardColors.some(([,hex])=>hex===saved))el('adcn').style.setProperty('--'+key,saved);
      b.setAttribute('aria-label',name);b.dataset.tag=id;b.style.setProperty('--tone',tagTone(id,color));
      b.disabled=isBrowseMode()||!WIRED_TAG_IDS.has(id);b.draggable=!b.disabled;
      if(!WIRED_TAG_IDS.has(id))b.title=name+pick(' · Unavailable',' · 暂不可用');
      if(WIRED_TAG_IDS.has(id)){
        wireSheetDrag(b,'tag',id);
        b.oncontextmenu=e=>{
          e.preventDefault();
          const root=el('adcn').style;
          toolColor(b,root.getPropertyValue('--'+key)||color,value=>{
            if(persist(key,value))root.setProperty('--'+key,value);
          });
        };
      }
    }
    if(groupTitle==='Extension')renderExtensions(grid);
  }
  const groups=stored<Group[]>('groups',[starter]);
  const groupLabel=document.createElement('div');groupLabel.className='label';
  groupLabel.textContent=t('Tag Groups');box.append(groupLabel);
  const title=pick('New Group','新建标签组');
  const newGroupBtn=button(groupLabel,icon('Plus'),()=>groupEditor(groups,-1),'extension-create',title);
  newGroupBtn.setAttribute('aria-label',title);
  newGroupBtn.disabled=isBrowseMode()||isDocReadOnly();
  groups.forEach((group,i)=>{
    const line=document.createElement('div');line.className='group-row';box.append(line);
    const id='group-'+i;
    WIRED_TAG_IDS.add(id);
    const tag=button(line,icon('Boxes')+esc(t(group.name)),()=>insertTool(id),'tag');
    tag.disabled=isBrowseMode();tag.draggable=!tag.disabled;tag.dataset.tag=id;tag.style.setProperty('--tone',group.color);tag.style.borderLeft='3px solid '+group.color;
    wireSheetDrag(tag,'tag',id);
    tag.oncontextmenu=e=>{
      e.preventDefault();
      if(isBrowseMode())return;
      popup(e.clientX,e.clientY,[
        [t('Edit'),()=>groupEditor(groups,i)],
        [t('Duplicate'),()=>groupEditor(groups,-1,{...group,name:group.name+' copy'})],
        [t('Delete'),()=>deleteGroup(groups,group)]
      ]);
    };
    tag.onkeydown=e=>{if(plainDelete(e)&&!isBrowseMode()){e.stopPropagation();deleteGroup(groups,group)}};
    tag.title=t('Click to insert · Right-click to edit, duplicate or delete');
  });
  if(toolState.removedGroups){
    const undoGroupBtn=button(box,t('Undo Deletion'),()=>{
      if(isBrowseMode())return;
      if(persist('groups',toolState.removedGroups)){toolState.removedGroups=undefined;renderTools()}
    },'outline');
    undoGroupBtn.disabled=isBrowseMode();
  }
  box.removeAttribute('data-drag-only');
  updateToolHints();
}
