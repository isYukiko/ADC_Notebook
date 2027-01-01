import * as fs from 'node:fs';
import * as path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Block,Document,DocumentId,FileId,FileVersionId,Project} from '../contracts';
import {isUnboundAttachment} from '../contracts/model';
import {versionStoragePath} from '../files/file-manager';
import {collectTags,pasteTags} from './tag-clipboard';

function copyName(project:Project,name:string,duplicate=false){
  const taken=new Set(Object.values(project.documents).map(d=>d.name.toLowerCase()));
  for(let i=duplicate?1:0;;i++){
    const suffix=i===0?'':i===1?' - Copy':' - Copy '+i;
    const candidate=name.slice(0,120-suffix.length)+suffix;
    if(!taken.has(candidate.toLowerCase()))return candidate;
  }
}

export function cloneDocument(source:Project,doc:Document,target:Project){
  const id=('doc-'+randomUUID()) as DocumentId,now=new Date().toISOString();
  const blank:Document={...doc,id,projectId:target.id,name:copyName(target,doc.name,source.id===target.id),
    order:target.documentOrder.length,starred:false,createdAt:now,updatedAt:now,
    sections:{},blocks:{},rootSectionIds:[],revision:1};
  if(!doc.rootSectionIds.length)return blank;
  const clip=collectTags(doc,[...doc.rootSectionIds],false);
  return structuredClone(pasteTags(source,blank,clip).result.document);
}

// Only copy versions referenced through this document's file records. Never
// resolve a Linux path or read an external link as a managed attachment.
export function copyToProject(source:Project,doc:Document,target:Project,srcRoot:string,dstRoot:string,
  commit:(next:Project)=>boolean){
  const clone=cloneDocument(source,doc,target);
  const blocks={...clone.blocks};
  return withCopiedAttachments(source,target,srcRoot,dstRoot,(remapBlock,files)=>{
    for(const block of Object.values(blocks))blocks[block.id]=remapBlock(block);
    const next={...target,files,documents:{...target.documents,[clone.id]:{...clone,blocks}},
      documentOrder:[...target.documentOrder,clone.id]};
    if(!commit(next))throw Error('Could not save the destination project. Check its location and permissions.');
    return clone.name;
  });
}

export function withCopiedAttachments<T>(source:Project,target:Project,srcRoot:string,dstRoot:string,
  commit:(remap:(block:Block)=>Block,files:Project['files'])=>T):T{
  const files={...target.files};
  const mapped=new Map<FileId,FileId>(),versions=new Map<FileVersionId,FileVersionId>();
  const created:string[]=[],folders:string[]=[];
  const src=path.join(srcRoot,'files'),dst=path.join(dstRoot,'files');
  const invalid=()=>new Error('Missing or damaged attachment. Check the original project and retry.');
  function copyRecord(old:FileId){
    const existing=mapped.get(old);
    if(existing)return existing;
    const rec=source.files[old];
    if(!rec||!/^[-\w]+$/.test(old))throw invalid();
    const id=randomUUID() as FileId;
    mapped.set(old,id);
    if(rec.kind==='copy'){
      if(!rec.versions.length||![srcRoot,dstRoot,src,dst,path.join(src,old)].every(dir=>fs.lstatSync(dir).isDirectory()))
        throw invalid();
      const folder=path.join(dst,id);
      fs.mkdirSync(folder);
      folders.push(folder);
    }
    const history=rec.versions.map(v=>{
      const versionId=randomUUID() as FileVersionId;
      versions.set(v.versionId,versionId);
      if(rec.kind==='copy'){
        if(!/^[-\w]+$/.test(v.versionId))throw invalid();
        const from=versionStoragePath(src,old,v.versionId,rec.displayName);
        const to=versionStoragePath(dst,id,versionId,rec.displayName);
        const info=fs.lstatSync(from);
        if(!info.isFile()||info.size!==v.byteSize)throw invalid();
        fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);
        created.push(to);
        const hash=createHash('sha256'),fd=fs.openSync(to,'r');
        try{
          const buf=Buffer.allocUnsafe(256*1024);
          let n:number;
          while((n=fs.readSync(fd,buf,0,buf.length,null))>0)hash.update(buf.subarray(0,n));
        }finally{fs.closeSync(fd)}
        if(hash.digest('hex')!==v.sha256)throw invalid();
      }
      return {...v,fileId:id,versionId};
    });
    const currentVersionId=rec.currentVersionId?versions.get(rec.currentVersionId):undefined;
    if(rec.kind==='copy'&&rec.currentVersionId&&!currentVersionId)throw invalid();
    files[id]={...rec,id,currentVersionId,versions:history,referencedByBlockIds:[]};
    return id;
  }
  function remap<T extends {fileId:FileId;versionId?:FileVersionId}>(ref:T):T{
    const fileId=copyRecord(ref.fileId);
    if(!ref.versionId)return {...ref,fileId};
    const versionId=versions.get(ref.versionId);
    if(!versionId&&source.files[ref.fileId]?.kind==='copy')throw invalid();
    return {...ref,fileId,versionId:versionId??ref.versionId};
  }
  function remapBlock(block:Block):Block{
    if(isUnboundAttachment(block))return block;
    if('fileId' in block)return remap(block);
    if(block.kind==='simulation')return {...block,fileRefs:block.fileRefs.map(remap)};
    if(block.kind==='reference'&&block.frozenSnapshot)return {...block,frozenSnapshot:remapBlock(block.frozenSnapshot)};
    return block;
  }
  try{
    return commit(remapBlock,files);
  }catch(err){
    // Only remove the new, exclusive files from this attempt.
    for(const file of created)try{fs.unlinkSync(file)}catch{}
    for(const dir of folders)try{fs.rmdirSync(dir)}catch{}
    throw err;
  }
}
