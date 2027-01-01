import type {Input} from './contracts.js';
import {stored} from './core-preferences.js';
import {circuitPaths, officePaths} from './ui-icons.js';
import {builtinId, tags} from './ui-tool-schema.js';

export const extensionNames=()=>stored<string[]>('extension-names',[]);

export function customTools(){
  return extensionNames().flatMap((key,index)=>builtinId(key)?[]:[{id:'extension-'+index,key}]);
}

export const extensionKey=(key:string,name?:string)=>name?key+':'+name:key;

type ExtensionStyle=NonNullable<Input['extensionStyle']>;

export const icIcons=['Activity','SlidersHorizontal','Bug',...Object.keys(circuitPaths)];

export const officeIcons=[...Object.keys(officePaths),'FileText','FolderOpen','ListChecks','MessageSquareText','Pencil','Table2'];

const extensionIcons=[...icIcons,...officeIcons];

export function defaultStyle(key:string):ExtensionStyle{
  const base=tags[builtinId(key)??'tag-sim']!;
  return {name:key,icon:base[1],color:base[2]};
}

export function extensionStyle(key:string,style=stored<ExtensionStyle>('extension-style:'+key,defaultStyle(key))){
  return style&&extensionIcons.includes(style.icon)&&/^#[a-f0-9]{6}$/i.test(style.color)&&typeof style.name==='string'
    ?style:defaultStyle(key);
}
