import {ViewBlock} from './contracts.js';
import {persist, stored} from './core-preferences.js';
import {Group, groupEditor, starter} from './extensions-groups.js';
import {deleteGroup, extensionTool, renderExtensions, tagTone, toolState} from './extensions-library.js';
import {wireSheetDrag} from './interaction-drag.js';
import {insertTool} from './interaction-insert.js';
import {WIRED_TAG_IDS, el, isBrowseMode, isDocReadOnly, pick, plainDelete, t} from './runtime.js';
import {button, popup} from './ui-dialogs.js';
import {showPaintOptions, standardColors} from './ui-formatting.js';
import {esc, icon, tones} from './ui-icons.js';

export const tags:Record<string,[string,string,string]>={
  'sec-h1':['H1','Heading1',tones[0]!],'sec-h2':['H2','Heading2',tones[1]!],'sec-h3':['H3','Heading3',tones[2]!],'sec-h4':['H4','Type',tones[3]!],
  'tag-paragraph':['Text','Type','#537091'],'tag-math':['Math','Sigma','#7853c7'],'tag-image':['Image','Image','#078c8b'],
  'tag-table':['Table','Table2','#21864e'],'tag-code':['Code','CodeXml','#c27712'],'tag-conclusion':['Conclusion','MessageSquareText','#b14886'],
  'tag-sim':['Simulation','Activity','#2b6fdb'],'tag-pvt':['PVT','ListChecks','#c45a28'],'tag-script':['Script','FileCode2','#7551c2'],
  'tag-file':['Path','Folder','#9c7522'],'tag-spec':['Spec','SlidersHorizontal','#0e8a81'],'tag-debug':['Debug','Bug','#c94366'],
  'tag-layout':['Layout','Layout','#7650c8']
};

export function toolColor(b:HTMLElement,color:string,apply:(value:string)=>void){
  if(isBrowseMode()||isDocReadOnly())return;
  showPaintOptions(b,color,value=>{if(value)apply(value)});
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
  groupLabel.textContent=t('Tag groups');box.append(groupLabel);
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
      popup(e.clientX,e.clientY,[[pick('Color','颜色'),()=>toolColor(tag,group.color,value=>{
        if(persist('groups',groups.map(g=>g===group?{...g,color:value}:g)))renderTools();
      })],[t('Edit'),()=>groupEditor(groups,i)],[t('Duplicate'),()=>groupEditor(groups,-1,{...group,name:group.name+' copy'})],
        [t('Delete'),()=>{deleteGroup(groups,group)}]]);
    };
    tag.onkeydown=e=>{if(plainDelete(e)&&!isBrowseMode()){e.stopPropagation();deleteGroup(groups,group)}};
    tag.title=t('Click to insert · Right-click to edit, duplicate or delete');
  });
  if(toolState.removedGroups){
    const undoGroupBtn=button(box,t('Undo deletion'),()=>{
      if(isBrowseMode())return;
      if(persist('groups',toolState.removedGroups)){toolState.removedGroups=undefined;renderTools()}
    },'outline');
    undoGroupBtn.disabled=isBrowseMode();
  }
}

export const schema:Record<string,string[]>={
  sim:['Module','Library','Test','View','Config','Corner','Supply','Temperature','Comment','Variables','Analysis 1','Run Options 1','Outputs 1'],
  pvt:['Test','History','Planned','Results','Notes'],script:['Path','Version','Language','Purpose','Parameters','Notes'],
  math:['TeX'],table:['Headers'],code:['Language','Code'],
  file:['Name','Path','Notes'],spec:['Test','Parameter','Expression','Unit','Typical','Minimum','Maximum','Conditions','Notes'],
  debug:['Issue','Status','Symptoms','Cause','Fix','Verification'],paragraph:['Text'],conclusion:['Text'],custom:[]
};

export const labelFor=(key:string)=>t(tags['tag-'+key]?.[0]??(key==='custom'?'Custom fields':key));

export const tagType=(block:ViewBlock)=>block.record?.type??block.kind;

export function tagName(block:ViewBlock){
  return block.link?pick('Tag Reference','标签引用'):block.record?.extensionStyle?.name??block.record?.extensionName??labelFor(tagType(block));
}
