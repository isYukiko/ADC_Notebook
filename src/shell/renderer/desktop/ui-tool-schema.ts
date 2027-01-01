import {tagKind} from '../../../tags/identity.js';
import type {ViewBlock} from './contracts.js';
import {el, editorPolicy, pick, t} from './runtime.js';
export const headingTones=['#c00000','#0070c0','#00897b','#f97316'] as const;

export const tagTone=(id:string,color:string)=>'var(--tool-'+id+','+color+')';

export const annotationColor=()=>el('adcn').style.getPropertyValue('--tool-tag-field').trim()||content['tag-field']![2];
export const headingLevels=()=>editorPolicy().levels;
export const headingLevel=(tag:string)=>/^sec-h[1-4]$/.test(tag)?Number(tag.at(-1)) as 1|2|3|4:undefined;

type Tool=[name:string,icon:string,color:string];
const content:Record<string,Tool>={
  'tag-paragraph':['Text','Type','#d9d9d9'],'tag-math':['Math','Sigma','#ea91a1'],'tag-image':['Image','Image','#00b0f0'],
  'tag-table':['Table','Table2','#92d050'],'tag-code':['Code','CodeXml','#ffc000'],'tag-field':['Annotation','FileText','#ff0000']
};
const builtins:Record<string,Tool>={
  'tag-spec':['Spec','SlidersHorizontal','#00b0f0'],'tag-meeting':['Meeting','Meeting','#ffc000'],
  'tag-sim':['Simulation','Activity','#0070c0'],'tag-layout':['Layout','Layout','#7030a0'],'tag-debug':['Debug','Bug','#ff0000']
};
export const tags:Record<string,Tool>={
  'sec-h1':['H1','Heading1',headingTones[0]!],'sec-h2':['H2','Heading2',headingTones[1]!],'sec-h3':['H3','Heading3',headingTones[2]!],'sec-h4':['H4','Type',headingTones[3]!],
  ...content,...builtins,
  // Display metadata only, never offered as creation tools.
  'tag-conclusion':['Annotation','MessageSquareText','#b14886'],'tag-pvt':['PVT','ListChecks','#c45a28'],
  'tag-script':['Script','FileCode2','#7551c2'],'tag-file':['Path','Folder','#9c7522']
};
export const contentTools=Object.keys(content);
export const builtinTools=Object.keys(builtins);
export const builtinId=(name:string)=>builtinTools.find(id=>builtins[id]![0]===name);
export const toolName=(id:string)=>t(tags[id]![0]);
export const headingTools=()=>headingLevels().map(n=>'sec-h'+n);
export function supportsTool(id:string){
  const level=headingLevel(id);
  if(level)return level>=headingLevels()[0];
  if(Object.hasOwn(content,id))return true;
  return editorPolicy().extensions&&(Object.hasOwn(builtins,id)||/^extension-[0-9]+$/.test(id));
}
export const templateSlot=(id:string)=>editorPolicy().placeholders&&(id==='tag-image'||id==='tag-math');

export const schema:Record<string,string[]>={
  sim:['Module','Library','Test','View','Config','Corner','Supply','Temperature','Comment','Variables','Analysis 1','Run Options 1','Outputs 1'],
  pvt:['Test','History','Planned','Results','Notes'],script:['Path','Version','Language','Purpose','Parameters','Notes'],
  math:['TeX'],table:['Headers'],code:['Language','Code'],
  file:['Name','Path','Notes'],spec:['Test','Parameter','Expression','Unit','Typical','Minimum','Maximum','Conditions','Notes'],
  debug:['Issue','Status','Symptoms','Cause','Fix','Verification'],paragraph:['Text'],conclusion:['Text'],custom:[]
};

export const labelFor=(key:string)=>t(tags['tag-'+key]?.[0]??(key==='custom'?'Custom fields':key));

// The DOM kind selects the editor. Tools and filters use the logical kind.
export const editorKind=(block:ViewBlock)=>block.record?.type??block.kind;
export const tagType=(block:ViewBlock)=>block.record?.type??tagKind(block);

// Legacy named records keep their own filter key.
const extensionPrefix='extension:';
export function filterKey(block:ViewBlock){
  const record=block.record;
  if(record?.type==='sim'){
    const name=record.extensionStyle?.name?.trim()||record.extensionName?.trim();
    if(name&&name!=='Simulation')return extensionPrefix+name;
  }
  return tagType(block);
}

export function filterLabel(key:string){
  if(!key.startsWith(extensionPrefix))return labelFor(key);
  const name=key.slice(extensionPrefix.length);
  // An extension may have the same name as a built-in content tag.
  return ['math','image','table','code','conclusion','field'].some(kind=>labelFor(kind)===name)
    ?name+' ('+t('Extension')+')':name;
}

export function tagName(block:ViewBlock){
  return block.link?pick('Tag Reference','标签引用'):block.record?.extensionStyle?.name??block.record?.extensionName??labelFor(tagType(block));
}
