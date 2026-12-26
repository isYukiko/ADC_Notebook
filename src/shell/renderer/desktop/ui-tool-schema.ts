import type {ViewBlock} from './contracts.js';
import {pick, t} from './runtime.js';
import {tones} from './ui-icons.js';

export const tagTone=(id:string,color:string)=>'var(--tool-'+id+','+color+')';

export const headingLevel=(tag:string)=>/^sec-h[1-4]$/.test(tag)?Number(tag.at(-1)) as 1|2|3|4:undefined;

export const tags:Record<string,[string,string,string]>={
  'sec-h1':['H1','Heading1',tones[0]!],'sec-h2':['H2','Heading2',tones[1]!],'sec-h3':['H3','Heading3',tones[2]!],'sec-h4':['H4','Type',tones[3]!],
  'tag-paragraph':['Text','Type','#537091'],'tag-math':['Math','Sigma','#7853c7'],'tag-image':['Image','Image','#078c8b'],
  'tag-table':['Table','Table2','#21864e'],'tag-code':['Code','CodeXml','#c27712'],'tag-conclusion':['Conclusion','MessageSquareText','#b14886'],
  'tag-sim':['Simulation','Activity','#2b6fdb'],'tag-pvt':['PVT','ListChecks','#c45a28'],'tag-script':['Script','FileCode2','#7551c2'],
  'tag-file':['Path','Folder','#9c7522'],'tag-spec':['Spec','SlidersHorizontal','#0e8a81'],'tag-debug':['Debug','Bug','#c94366'],
  'tag-layout':['Layout','Layout','#7650c8']
};

export const schema:Record<string,string[]>={
  sim:['Module','Library','Test','View','Config','Corner','Supply','Temperature','Comment','Variables','Analysis 1','Run Options 1','Outputs 1'],
  pvt:['Test','History','Planned','Results','Notes'],script:['Path','Version','Language','Purpose','Parameters','Notes'],
  math:['TeX'],table:['Headers'],code:['Language','Code'],
  file:['Name','Path','Notes'],spec:['Test','Parameter','Expression','Unit','Typical','Minimum','Maximum','Conditions','Notes'],
  debug:['Issue','Status','Symptoms','Cause','Fix','Verification'],paragraph:['Text'],conclusion:['Text'],custom:[]
};

export const labelFor=(key:string)=>t(tags['tag-'+key]?.[0]??(key==='custom'?'Custom fields':key));

export const tagType=(block:ViewBlock)=>block.record?.type??block.kind;

// Named extensions use the Simulation editor, but filter independently of it.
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
  return ['math','image','table','code','conclusion'].some(kind=>labelFor(kind)===name)
    ?name+' ('+t('Extension')+')':name;
}

export function tagName(block:ViewBlock){
  return block.link?pick('Tag Reference','标签引用'):block.record?.extensionStyle?.name??block.record?.extensionName??labelFor(tagType(block));
}
