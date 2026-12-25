import type {Input} from './contracts.js';
import {stored} from './core-preferences.js';
import {circuitPaths, officePaths} from './ui-icons.js';
import {tags} from './ui-tool-schema.js';

export const extensionNames=()=>stored<string[]>('extension-names',[]);

export const extensionKey=(key:string,name?:string)=>name?key+':'+name:key;

type ExtensionStyle=NonNullable<Input['extensionStyle']>;

export const icIcons=['Activity','SlidersHorizontal','Bug',...Object.keys(circuitPaths)];

export const officeIcons=[...Object.keys(officePaths),'FileText','FolderOpen','ListChecks','MessageSquareText','Pencil','Table2'];

const extensionIcons=[...icIcons,...officeIcons];

export function defaultStyle(key:string):ExtensionStyle{
  const base=tags[key==='Debug'?'tag-debug':key==='Spec'?'tag-spec':key==='Layout'?'tag-layout':'tag-sim']!;
  return {name:key,icon:base[1],color:base[2]};
}

export function extensionStyle(key:string,style=stored<ExtensionStyle>('extension-style:'+key,defaultStyle(key))){
  return style&&extensionIcons.includes(style.icon)&&/^#[a-f0-9]{6}$/i.test(style.color)&&typeof style.name==='string'
    ?style:defaultStyle(key);
}
