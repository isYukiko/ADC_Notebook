import * as fs from 'node:fs';
import * as path from 'node:path';
import {createHash} from 'node:crypto';
import {isUnboundAttachment,validateProject,type Project,type Block,type FileRecord} from '../contracts';
import {versionStoragePath} from '../files/file-manager';
import {LIBRARY_SCHEMA_VERSION} from '../storage/repository';

export function digest(file:string){
  const hash=createHash('sha256'),buf=Buffer.allocUnsafe(256*1024),fd=fs.openSync(file,'r');
  try{
    let size:number;
    while((size=fs.readSync(fd,buf,0,buf.length,null))>0)hash.update(buf.subarray(0,size));
    return hash.digest('hex');
  }finally{fs.closeSync(fd)}
}
export function regular(root:string,relative:string){
  const parts=relative.split('/');
  let current=root;
  for(const [i,part] of parts.entries()){
    if(!part||/[<>:"\\|?*\x00-\x1f]/.test(part)||/[. ]$/.test(part))throw Error('Invalid path: '+relative);
    current=path.join(current,part);
    const stat=fs.lstatSync(current);
    if(!(i===parts.length-1?stat.isFile():stat.isDirectory()))throw Error('Linked or invalid file: '+relative);
  }
  return current;
}
export function managedPath(record:FileRecord,version=record.currentVersionId){
  if(!version||!/^[-\w]+$/.test(version)||!/^[-\w]+$/.test(record.id))throw Error('Invalid file or version ID.');
  return versionStoragePath('files',record.id,version,record.displayName).split(path.sep).join('/');
}
export function associated(block:Block){
  if(isUnboundAttachment(block))return [];
  return block.kind==='simulation'?block.fileRefs:'fileId' in block?
    [{fileId:block.fileId,versionId:'versionId' in block?block.versionId:undefined}]:[];
}
export interface Audit {
  documents:number; versions:number; external:number; references:number; errors:string[]; warnings:string[];
}
export function auditProject(root:string,id:string){
  if(!/^[-\w]+$/.test(id))throw Error('Invalid project ID.');
  const meta=JSON.parse(fs.readFileSync(regular(root,'library.meta.json'),'utf8'));
  if(meta.schemaVersion!==LIBRARY_SCHEMA_VERSION)throw Error('Unsupported library version.');
  const source=regular(root,'projects/'+id+'.json');
  const json=fs.readFileSync(source,'utf8');
  const project=JSON.parse(json) as Project;
  if(project.id!==id)throw Error('Project ID does not match the filename.');
  const result=validateProject(project);
  if(!result.valid)throw Error(result.issues.slice(0,8).map(i=>i.path+' '+i.message).join('\n'));
  const audit:Audit={documents:project.documentOrder.length,versions:0,external:0,references:0,errors:[],warnings:[]};
  const files=new Map<string,string>();
  if(fs.existsSync(source+'.sha256')){
    const baseline=JSON.parse(fs.readFileSync(regular(root,'projects/'+id+'.json.sha256'),'utf8'));
    if(baseline.revision!==project.revision)audit.warnings.push('Checksum is from a different revision. Repeat the check after saving.');
    else if(createHash('sha256').update(json).digest('hex')!==baseline.sha256)
      audit.errors.push('Project JSON checksum mismatch. Verify a backup before making changes.');
  }else audit.warnings.push('No stored project checksum. A new baseline is written on the next save.');
  for(const [key,record] of Object.entries(project.files)){
    if(record.id!==key)audit.errors.push('File ID mismatch: '+key);
    if(record.kind!=='copy'){audit.external++;continue}
    if(!record.versions.some(v=>v.versionId===record.currentVersionId))
      audit.errors.push('Current version missing: '+record.displayName);
    for(const version of record.versions){
      audit.versions++;
      try{
        const rel=managedPath(record,version.versionId);
        if(version.fileId!==record.id||files.has(rel))throw Error('Invalid version ID');
        const file=regular(root,rel);
        if(fs.statSync(file).size!==version.byteSize||digest(file)!==version.sha256)throw Error('Size or SHA-256 mismatch');
        files.set(rel,version.sha256);
      }catch(e){audit.errors.push(record.displayName+' / '+version.versionLabel+': '+(e as Error).message)}
    }
  }
  for(const doc of [...Object.values(project.documents),...project.deletedDocuments??[]]){
    for(const b of Object.values(doc.blocks)){
      const label=doc.name+' / '+b.id;
      for(const ref of associated(b)){
        const record=project.files[ref.fileId];
        if(!record||(b.kind==='image'&&record.kind!=='copy')||(record.kind==='copy'&&ref.versionId&&!record.versions.some(v=>v.versionId===ref.versionId)))
          audit.errors.push('Missing file record or version: '+label);
      }
      if(b.kind==='reference'){
        audit.references++;
        const target=b.mode==='frozen'?b.frozenSnapshot:project.documents[b.targetDocumentId]?.blocks[b.targetBlockId];
        if(!target||target.kind==='reference')audit.warnings.push('Unresolved tag reference: '+label);
      }
    }
  }
  if(audit.external)audit.warnings.push('External paths not read or copied: '+audit.external);
  return {project,json,files,audit};
}
