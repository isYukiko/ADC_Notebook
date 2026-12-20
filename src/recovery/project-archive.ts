import * as fs from 'node:fs';
import * as path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {DocumentId,BlockId,Project} from '../contracts';
import {LIBRARY_SCHEMA_VERSION} from '../storage/repository';
import {associated,auditProject,digest,managedPath,regular,type Audit} from './project-audit';

type Entry={path:string;size:number;sha256:string};
interface Manifest {format:'ADC Notebook';version:1;schema:string;id:string;revision:number;created:string;files:Entry[]}
export interface ProjectJob {action:'audit'|'archive'|'verify'|'recover';root:string;id:string;parent?:string}
export interface Report {audit:Audit;folder?:string}
const manifestFile='manifest.json';
const policy='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:">';
function inventory(root:string){
  const files:Entry[]=[];
  function visit(dir:string,prefix:string){
    for(const item of fs.readdirSync(dir,{withFileTypes:true})){
      const file=path.join(dir,item.name),rel=prefix+item.name;
      if(item.isDirectory())visit(file,rel+'/');
      else if(!item.isFile())throw Error('Unexpected link in archive: '+rel);
      else if(rel!==manifestFile)files.push({path:rel,size:fs.statSync(file).size,sha256:digest(file)});
    }
  }
  visit(root,'');
  return files;
}
export function verifyArchive(root:string){
  const manifest=JSON.parse(fs.readFileSync(regular(root,manifestFile),'utf8')) as Manifest;
  if(manifest.format!=='ADC Notebook'||manifest.version!==1||!Array.isArray(manifest.files))
    throw Error('Unsupported archive format.');
  const expected=new Map(manifest.files.map(e=>[e.path,e]));
  const files=inventory(root);
  if(files.length!==manifest.files.length||expected.size!==files.length)throw Error('Missing or unexpected files in archive.');
  for(const file of files){
    const original=expected.get(file.path);
    if(original?.sha256!==file.sha256||original.size!==file.size)throw Error('Checksum mismatch: '+file.path);
  }
  const data=auditProject(path.join(root,'Native'),manifest.id);
  if(data.project.revision!==manifest.revision||data.project.schemaVersion!==manifest.schema)
    throw Error('Project version does not match manifest.');
  return data;
}

function readable(root:string,p:Project){
  // Load the print engine only on explicit export, never during startup or autosave.
  const {writeMarkdown}=require('../print/markdown') as typeof import('../print/markdown');
  const {renderDocumentForPrint}=require('../print/pdf-export') as typeof import('../print/pdf-export');
  const {escapeHtml}=require('../math') as typeof import('../math');
  const md=path.join(root,'Markdown'),html=path.join(root,'HTML');
  fs.mkdirSync(md);fs.mkdirSync(html);
  const names=new Map(p.documentOrder.map((id,i)=>[id,String(i+1).padStart(3,'0')+'-'+
    (p.documents[id]!.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,52)||'document')]));
  const link=(key:string)=>encodeURIComponent(key).replace(/\(/g,'%28').replace(/\)/g,'%29');
  const anchor=(key:string)=>'tag-'+Buffer.from(key).toString('hex');
  const index=['<!doctype html><html><head><meta charset="utf-8">'+policy+'<title>'+escapeHtml(p.name)+'</title>',
    '<style>body{font:16px/1.7 system-ui;color:#18365c;max-width:900px;margin:5vh auto;padding:20px}a{color:#165ec1}li{padding:6px;border-bottom:1px solid #dfebfb}</style></head><body>',
    '<h1>'+escapeHtml(p.name)+'</h1><ol>'];
  const contents=['# '+escapeHtml(p.name)];
  for(const [id,base] of names){
    const doc=p.documents[id]!;
    const attachment=(key:BlockId)=>associated(doc.blocks[key]!).flatMap(ref=>{
      const file=p.files[ref.fileId];
      if(file?.kind!=='copy')return [];
      return ['../Native/'+managedPath(file,ref.versionId).split('/').map(link).join('/')];
    });
    writeMarkdown(doc,p,path.join(md,base+'.md'),key=>attachment(key)[0]??null,{
      anchor,attachment,reference:(docId,key)=>{
        const name=names.get(docId as DocumentId);
        return name&&p.documents[docId as DocumentId]?.blocks[key as BlockId]?link(name)+'.md#'+anchor(key):undefined;
      }
    });
    const page=renderDocumentForPrint(doc,p,undefined,path.join(root,'Native','files')).html;
    fs.writeFileSync(path.join(html,base+'.html'),page.replace('<head>','<head>'+policy)
      .replace('<body>','<body><a href="../index.html">← Index</a>'));
    index.push('<li><a href="HTML/'+link(base)+'.html">'+escapeHtml(doc.name)+'</a> · <a href="Markdown/'+link(base)+'.md">Markdown</a></li>');
    contents.push('- ['+escapeHtml(doc.name).replace(/[[\]]/g,'')+'](Markdown/'+link(base)+'.md)');
  }
  index.push('</ol>');
  const managed=Object.values(p.files).filter(f=>f.kind==='copy');
  if(managed.length){
    contents.push('','## Managed attachments','');
    index.push('<h2>Managed attachments</h2><ul>');
    for(const file of managed)for(const v of file.versions){
      const url='Native/'+managedPath(file,v.versionId).split('/').map(link).join('/');
      const label=escapeHtml(file.displayName+' · '+v.versionLabel);
      contents.push('- ['+label.replace(/[[\]]/g,'')+']('+url+')');
      index.push('<li><a download href="'+url+'">'+label+'</a></li>');
    }
    index.push('</ul>');
  }
  index.push('</body></html>');
  fs.writeFileSync(path.join(root,'index.html'),index.join('\n'));
  fs.writeFileSync(path.join(root,'README.md'),contents.join('\n')+
    '\n\nOpen index.html offline. Keep Markdown, HTML and Native together. Native contains the full project including recycled documents and managed file versions. External paths are metadata only. Verify the original archive before restoring a working copy. See manifest.json for format version and SHA-256 checksums.\n');
}

export function runProjectJob(job:ProjectJob):Report{
  const root=fs.realpathSync.native(job.root);
  const restoring=job.action==='recover'||job.action==='verify';
  const data=restoring?verifyArchive(root):auditProject(root,job.id);
  const {project:p,audit}=data;
  if(job.action==='audit'||job.action==='verify'||audit.errors.length)return {audit};
  const parent=fs.realpathSync.native(job.parent!);
  const rel=path.relative(root,parent);
  if(!rel||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep)))
    throw Error('Choose a destination outside the source folder.');
  const stamp=new Date().toISOString();
  const base='ADC-'+(restoring?'Recovered-':'Archive-')+stamp.replace(/\D/g,'');
  const destination=path.join(parent,base);
  if(fs.existsSync(destination))throw Error('Destination already exists.');
  const temp=fs.mkdtempSync(path.join(parent,'.adc-writing-'));
  try{
    const native=restoring?temp:path.join(temp,'Native');
    fs.mkdirSync(path.join(native,'projects'),{recursive:true});
    fs.mkdirSync(path.join(native,'files'));
    fs.writeFileSync(path.join(native,'library.meta.json'),JSON.stringify({
      schemaVersion:LIBRARY_SCHEMA_VERSION,createdAt:stamp,updatedAt:stamp,instanceId:randomUUID()}));
    const projectFile=path.join(native,'projects',p.id+'.json');
    fs.writeFileSync(projectFile,data.json);
    fs.writeFileSync(projectFile+'.sha256',JSON.stringify({revision:p.revision,sha256:digest(projectFile)}));
    for(const [relative,hash] of data.files){
      const src=regular(restoring?path.join(root,'Native'):root,relative);
      const dst=path.join(native,relative);
      fs.mkdirSync(path.dirname(dst),{recursive:true});
      fs.copyFileSync(src,dst,fs.constants.COPYFILE_EXCL);
      if(digest(dst)!==hash)throw Error('Failed to verify copy: '+relative);
    }
    if(!restoring){
      readable(temp,p);
      const manifest:Manifest={format:'ADC Notebook',version:1,schema:p.schemaVersion,id:p.id,
        revision:p.revision,created:stamp,files:inventory(temp)};
      fs.writeFileSync(path.join(temp,manifestFile),JSON.stringify(manifest,null,2));
    }
    fs.renameSync(temp,destination);
    return {audit,folder:destination};
  }catch(e){
    // Only the unpublished directory uniquely allocated by this job is disposable.
    fs.rmSync(temp,{recursive:true,force:true});
    throw e;
  }
}
