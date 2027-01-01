import {createHash,randomUUID} from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {Document} from '../contracts';
import {captureExtension,defaultExtension,type ExtensionStructure} from './extension-structure';

// The stable Tools key survives display-name, icon and colour changes.
function templateFile(root:string,key:string){
  if(typeof key!=='string'||!key.trim()||key.length>256)throw Error('Invalid extension key.');
  return path.join(root,'extension-templates',createHash('sha256').update(key).digest('hex')+'.json');
}

export function readExtension(root:string,key:string):ExtensionStructure{
  const file=templateFile(root,key);
  let raw:string;
  try{raw=fs.readFileSync(file,'utf8')}
  catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return defaultExtension(key);throw e}
  const data=JSON.parse(raw);
  if(data.version!==1||data.key!==key||!Array.isArray(data.tags)||!data.tags.length)
    throw Error('Invalid extension template.');
  return data.tags;
}

// Remove only the built-in override. Future inserts follow the shipped template.
export function resetExtension(root:string,key:string){
  if(!defaultExtension(key).length)return false;
  fs.rmSync(templateFile(root,key),{force:true});
  return true;
}

export function writeExtension(root:string,key:string,document:Document){
  const tags=captureExtension(document);
  if(!tags.length)return false;
  if(JSON.stringify(tags)===JSON.stringify(defaultExtension(key)))return resetExtension(root,key);
  const file=templateFile(root,key),tmp=file+'.'+randomUUID()+'.tmp';
  fs.mkdirSync(path.dirname(file),{recursive:true});
  try{
    fs.writeFileSync(tmp,JSON.stringify({version:1,key,tags}),{encoding:'utf8',flag:'wx'});
    fs.renameSync(tmp,file);
  }finally{fs.rmSync(tmp,{force:true})}
  return true;
}
