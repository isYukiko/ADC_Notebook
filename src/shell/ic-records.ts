import {createTableBlockFromTsv} from '../tables';
import {render} from '../math';
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type { Block, BlockId, FileId, Project, ScriptLanguage, TemplateId, FileVersionId } from '../contracts';
import { evaluatePvtMetric } from '../simulation';
import { registerExternalLinuxText, saveManagedFileVersion } from '../files';
import { createConclusionBlock, createParagraphBlock } from '../app';

export type Fields = Record<string,string>;
export type RecordInput = {type:string; fields:Fields};
export type IcCommand =
 | {action:'record';section:string; index?:number; block?:string; input:RecordInput; browse?:boolean}
 | {action:'group';section:string; index?:number; items:RecordInput[]}
 | {action:'dragHeading';copy?:boolean;source:string;before:string|null;folded:boolean}
 | {action:'heading';source:string;target:string;position:'before'|'after'|'inside'};
export const textNodes=(text:string)=>[{kind:'text' as const,text}];

export function createRecord(input:RecordInput,project:Project,folder:string,old?:Block,source?:string) {
  const f=input.fields;
  const stamp=new Date().toISOString();
  const base={id:old?.id??randomUUID() as BlockId,revision:(old?.revision??0)+1,
    tags:old?.tags??{labels: []},createdAt:old?.createdAt??stamp,updatedAt:stamp};
  let block:Block;
  const note=textNodes(f.Notes??'');
  switch(input.type){
    case 'math': {
      const tex=f.TeX||'x';
      if(!render(tex,true).ok)throw Error('Invalid equation in group.');
      block={...base,kind:'math',tex};break;
    }
    case 'table': {
      const headers=(f.Headers||'Parameter,Value').split(',').map(x=>x.trim());
      const table=createTableBlockFromTsv(headers.join('\t')+'\n'+headers.map(()=>' ').join('\t'),{blockId:base.id});
      if(!table.ok)throw Error('Invalid group table.');
      block=table.block;break;
    }
    case 'code':block={...base,kind:'code',language:(f.Language||'text') as ScriptLanguage,code:f.Code??''};break;
    case 'paragraph': block=createParagraphBlock(base.id,f.Text??'');break;
    case 'conclusion': block=createConclusionBlock(base.id,f.Text??'');break;
    case 'sim': {
      let fileRefs=old?.kind==='simulation'?old.fileRefs:[];
      if(!f.Result)fileRefs=[];
      else if(fileRefs.length!==1||project.files[fileRefs[0]!.fileId]?.originalPath!==f.Result){
        const fileId=randomUUID() as FileId;
        project=registerExternalLinuxText(project,{fileId,displayName:path.basename(f.Result),linuxPath:f.Result,blockId:base.id});
        fileRefs=[{fileId}];
      }
      block={...base,kind:'simulation',name:f.Module||'Simulation',circuitRevision:f.Revision??'',library:f.Library,
        cell:f.Cell,view:f.View,test:f.Test,run:f.Run,history:f.History,corner:f.Corner,temperature:f.Temperature,
        supply:f.Supply,fileRefs,conclusion:textNodes(f.Conclusion??'')};break;
    }
    case 'pvt': {
      const rows=(f.Results??'').split(/\r?\n/).filter(line=>line.trim());
      if(rows.length && /^parameter\t/i.test(rows[0]!))rows.shift();
      const records=rows.map(row=>{
        const values=row.split('\t').map(s=>s.trim());
        if(values.length!==6||!values[0])throw Error('Use six tab-separated columns per row: Parameter, Unit, Min, Max, Value, Corner.');
        const [parameter='',unit='',lowerLimit='',upperLimit='',rawValue='',corner='']=values;
        const metric=evaluatePvtMetric({parameter,unit,lowerLimit,upperLimit,rawValue,corner});
        return {...metric,reason:metric.status==='unchecked'?'Missing result':metric.status==='ERROR'?'Invalid result or bounds':undefined};
      });
      const plannedPoints=Number(f.Planned||records.length);
      if(!Number.isSafeInteger(plannedPoints)||plannedPoints<0)throw Error('Enter a non-negative planned count.');
      block={...base,kind:'pvt',plannedPoints,validPoints:records.filter(r=>r.status==='PASS'||r.status==='FAIL').length,records,note};break;
    }
    case 'script': {
      const prev=old?.kind==='script'?old:undefined;
      const language=(f.Language||'text') as ScriptLanguage;
      let fileId=prev?.fileId||randomUUID() as FileId;
      let versionId=prev?.versionId||'' as FileVersionId;
      if(source){
        if(project.files[fileId]?.kind!=='copy')fileId=randomUUID() as FileId;
        const saved=saveManagedFileVersion(project,folder,{sourcePath:source,displayName:project.files[fileId]?.displayName||path.basename(source),
          versionLabel:f.Version&&f.Version!==project.files[fileId]?.versions.at(-1)?.versionLabel?f.Version:stamp,language,fileId,blockId:base.id});
        versionId=saved.version.versionId;project=saved.project;
      }else if(f.Path && f.Path!==project.files[fileId]?.originalPath){
        fileId=randomUUID() as FileId;
        project=registerExternalLinuxText(project,{fileId,displayName:path.basename(f.Path),linuxPath:f.Path,blockId:base.id});
        versionId=(f.Version||'external') as FileVersionId;
      }else if(project.files[fileId]?.kind==='externalText')versionId=(f.Version||'external') as FileVersionId;
      if(!project.files[fileId])fileId='' as FileId;
      block={...base,kind:'script',fileId,versionId,language,purpose:f.Purpose??'',parameters:f.Parameters,note};break;
    }
    case 'file': {
      const fileId=old?.kind==='file'&&project.files[old.fileId]?.originalPath===f.Path&&project.files[old.fileId]?.displayName===f.Name?old.fileId:randomUUID() as FileId;
      project=registerExternalLinuxText(project,{fileId,displayName:f.Name||path.basename(f.Path||'Path'),linuxPath:f.Path||'',blockId:base.id});
      block={...base,kind:'file',fileId,note};break;
    }
    case 'debug':case 'spec':case 'custom':
      block={...base,kind:'custom',templateId:input.type as TemplateId,fields:{...f}};break;
    default:throw Error('Unsupported record.');
  }
  return {block,project};
}

export function readRecord(b:Block,p:Project):RecordInput|undefined{
  const Notes='note' in b?b.note?.map(n=>n.kind==='text'?n.text:n.tex).join('')??'':'';
  if(b.kind==='simulation')return {type:'sim',fields:{Module:b.name,Revision:b.circuitRevision,Library:b.library??'',Cell:b.cell??'',View:b.view??'',Test:b.test??'',Run:b.run??'',History:b.history??'',Corner:b.corner??'',Temperature:b.temperature??'',Supply:b.supply??'',Result:b.fileRefs[0]?p.files[b.fileRefs[0].fileId]?.originalPath??'':'',Conclusion:b.conclusion.map(n=>n.kind==='text'?n.text:n.tex).join('')}};
  if(b.kind==='pvt')return {type:'pvt',fields:{Planned:String(b.plannedPoints),Results:b.records.map(x=>[x.parameter,x.unit,x.lowerLimit,x.upperLimit,x.rawValue,x.corner].join('\t')).join('\n'),Notes}};
  if(b.kind==='file'||b.kind==='script'){
    const rec=p.files[b.fileId];
    const Path=rec?.originalPath??'';
    if(b.kind==='file')return {type:'file',fields:{Name:rec?.displayName??'',Path,Notes}};
    return {type:'script',fields:{Path,Version:rec?.versions.find(x=>x.versionId===b.versionId)?.versionLabel??b.versionId,Language:b.language,Purpose:b.purpose,Parameters:b.parameters??'',Notes}};
  }
  if(b.kind==='custom'&&['debug','spec','custom'].includes(b.templateId))return {type:b.templateId,fields:Object.fromEntries(Object.entries(b.fields).map(([k,v])=>[k,String(v)]))};
}
