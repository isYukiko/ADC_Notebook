import {createTableBlockFromTsv} from '../tables';
import {render} from '../math';
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type { Block, BlockId, FileId, Project, ScriptLanguage, TemplateId, FileVersionId } from '../contracts';
import { reading } from '../tables/engineering';
import { evaluatePvtMetric } from '../simulation';
import { registerExternalLinuxText, saveManagedFileVersion } from '../files';
import { createConclusionBlock, createParagraphBlock } from '../app';

export type Fields = Record<string,string>;
type Shot=Pick<import('../contracts').SimulationFileRef,'alignment'|'size'>&{key:string;source:number|Uint8Array;fileId?:FileId};
export type RecordInput = {extensionStyle?:import('../contracts').SimulationBlock['extensionStyle'];extensionName?:string;headings?:import('../contracts').SimulationBlock['headings'];fieldLayout?:import('../contracts').SimulationBlock['fieldLayout'];type:string; fields:Fields; screenshots?:{-readonly [K in keyof Shot]:Shot[K]}[]};
const analysisKeys=(i:number)=>['Analysis '+i,'Run Options '+i,'Outputs '+i];
export type IcCommand =
 | {action:'record';section:string; index?:number; block?:string; input:RecordInput; browse?:boolean}
 | {action:'group';section:string; index?:number; items:RecordInput[]}
 | {action:'startText';documentId:string}
 | {action:'insertHeading';level:1|2|3|4;documentId:string;before:string|null}
 | {action:'dragHeading';copy?:boolean;source:string;before:string|null;folded:boolean}
 | {action:'heading';source:string;target:string;position:'before'|'after'|'inside'};
export const textNodes=(text:string)=>[{kind:'text' as const,text}];

// Bare numbers use the declared unit. Convert explicit SI units before comparison.
function inUnit(value:string,unit:string):string{
  if(!value)return '';
  const raw=reading(value);
  if(!raw)return 'NaN';
  if(!raw.unit||raw.unit===unit)return String(raw.n);
  const actual=reading(value,true),base=reading('1'+unit,true);
  if(!actual||!base||actual.unit!==base.unit)return 'NaN';
  return String(Number((actual.n/base.n).toPrecision(14)));
}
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
      const previous=old?.kind==='simulation'?old.fileRefs:[];
      const previousShots=new Map(previous.filter(r=>r.screenshot).map(r=>[r.fileId,r]));
      let fileRefs=previous.filter(r=>!r.screenshot);
      const images:typeof fileRefs=[];
      const slots=new Set<string>();
      for(const entry of input.fieldLayout??[])if(entry.allowImages||entry.custom&&entry.key.startsWith('custom-'))slots.add(entry.key);
      function setup(prefix:string){
        const get=(key:string)=>f[prefix+key]??'';
        slots.add(prefix+'Variables');
        const analyses=[];
        for(let i=1;Object.hasOwn(f,prefix+'Analysis '+i);i++){
          analyses.push({analysis:get('Analysis '+i),options:get('Run Options '+i),outputs:get('Outputs '+i)});
          slots.add(prefix+'Analysis '+i);slots.add(prefix+'Outputs '+i);
        }
        return {process:get('Corner'),vdd:get('Supply'),temperature:get('Temperature'),variables:get('Variables'),comment:get('Comment'),analyses};
      }
      const {analyses,comment}=setup('');
      const additionalInteractives=[];
      for(let n=2;Object.hasOwn(f,'Interactive '+n+' · Corner');n++)additionalInteractives.push(setup('Interactive '+n+' · '));
      for(const {key,source,alignment,size,fileId:stableId} of input.screenshots??[]){
        if(size&&![size.widthPx,size.heightPx].every(n=>Number.isInteger(n)&&n>=1&&n<=32768))throw Error('Invalid image size.');
        if(alignment&&!['left','center','right'].includes(alignment))throw Error('Invalid alignment.');
        if(!slots.has(key)&&typeof source!=='number')throw Error('Invalid screenshot location.');
        if(typeof source==='number'){
          // source is a transient preview index. Undo may restore a reference
          // that is no longer in the latest revision of this block.
          const ref=stableId?previousShots.get(stableId):previous[source];
          if(ref?.screenshot){
            images.push({...ref,screenshot:key,size,alignment});
          }else{
            const file=stableId&&project.files[stableId];
            if(!old||!stableId||!file||file.kind!=='copy'||!file.currentVersionId||
              !/^Simulation-.*[.]png$/i.test(file.displayName))throw Error('Missing screenshot.');
            images.push({fileId:stableId,screenshot:key,size,alignment});
          }
        }else{
          const bytes=Buffer.from(source);
          if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Use a PNG screenshot.');
          const fileId=randomUUID() as FileId;
          const saved=saveManagedFileVersion(project,folder,{fileId,blockId:base.id,sourcePath:'',bytes,displayName:'Simulation-'+fileId+'.png',versionLabel:'img-v1'});
          project=saved.project;
          images.push({fileId,screenshot:key,size,alignment});
        }
      }
      if(!f.Result)fileRefs=[];
      else if(fileRefs.length!==1||project.files[fileRefs[0]!.fileId]?.originalPath!==f.Result){
        const fileId=randomUUID() as FileId;
        project=registerExternalLinuxText(project,{fileId,displayName:path.basename(f.Result),linuxPath:f.Result,blockId:base.id});
        fileRefs=[{fileId}];
      }
      block={...base,kind:'simulation',extensionStyle:input.extensionStyle,extensionName:input.extensionName?.trim()||undefined,headings:input.headings,fieldLayout:input.fieldLayout,name:f.Module??'Simulation',circuitRevision:f.Revision??'',library:f.Library,
        setup:Object.fromEntries(['Config','Environment','Simulator','Analyses','Variables','Outputs','Options'].filter(k=>f[k]).map(k=>[k,f[k]])),
        cell:f.Cell,view:f.View??'maestro',test:f.Test,run:f.Run,history:f.History,corner:f.Corner,temperature:f.Temperature,
        supply:f.Supply,comment,additionalInteractives,fileRefs:[...fileRefs,...images],analyses,conclusion:textNodes(f.Conclusion??'')};break;
    }
    case 'pvt': {
      const rows=(f.Results??'').split(/\r?\n/).filter(line=>line.trim());
      if(rows.length && /^parameter\tunit\tmin\tmax\tvalue\tcorner$/i.test(rows[0]!))rows.shift();
      const records=rows.map(row=>{
        const values=row.split('\t').map(s=>s.trim());
        if(values.length!==6||!values[0])throw Error('Use six tab-separated columns per row: Parameter, Unit, Min, Max, Value, Corner.');
        const [parameter='',unit='',lowerLimit='',upperLimit='',rawValue='',corner='']=values;
        const metric=evaluatePvtMetric({parameter,unit,lowerLimit:inUnit(lowerLimit,unit),upperLimit:inUnit(upperLimit,unit),rawValue:inUnit(rawValue,unit),corner});
        return {...metric,rawValue,lowerLimit,upperLimit,reason:metric.status==='unchecked'?'Missing result':metric.status==='ERROR'?'Invalid result or bounds':undefined};
      });
      const plannedPoints=Number(f.Planned||records.length);
      if(!Number.isSafeInteger(plannedPoints)||plannedPoints<0)throw Error('Enter a non-negative planned count.');
      block={...base,kind:'pvt',test:f.Test,history:f.History,plannedPoints,validPoints:records.filter(r=>r.status==='PASS'||r.status==='FAIL').length,records,note};break;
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
    case 'spec': {
      const bounds=['Minimum','Typical','Maximum'].map(k=>f[k]?.trim()).filter((v):v is string=>!!v)
        .map(v=>Number(inUnit(v,f.Unit?.trim()??'')));
      if(bounds.some((v,i)=>!Number.isFinite(v)||i>0&&v<bounds[i-1]!))
        throw Error('Check the units and order of Min, Typ and Max.');
      block={...base,kind:'custom',templateId:input.type as TemplateId,fields:{...f}};break;
    }
    case 'debug':case 'custom':
      block={...base,kind:'custom',templateId:input.type as TemplateId,fields:{...f}};break;
    default:throw Error('Unsupported record.');
  }
  return {block,project};
}

export function readRecord(b:Block,p:Project):RecordInput|undefined{
  const Notes='note' in b?b.note?.map(n=>n.kind==='text'?n.text:n.tex).join('')??'':'';
  if(b.kind==='simulation'){
    const extra:Fields={};
    for(const entry of b.fieldLayout??[])if(entry.custom&&entry.key.startsWith('custom-'))extra[entry.key]=entry.custom.value;
    b.additionalInteractives?.forEach((group,i)=>{
      const prefix='Interactive '+(i+2)+' · ';
      const values:Fields={Corner:group.process,Supply:group.vdd,Temperature:group.temperature,Variables:group.variables,Comment:group.comment};
      group.analyses.forEach((a,j)=>analysisKeys(j+1).forEach((k,n)=>values[k]=[a.analysis,a.options,a.outputs][n]!));
      for(const [k,v] of Object.entries(values))extra[prefix+k]=v;
    });
    return {type:'sim',extensionStyle:b.extensionStyle,extensionName:b.extensionName,headings:b.headings,fieldLayout:b.fieldLayout,
    screenshots:b.fileRefs.flatMap((ref,i)=>ref.screenshot?[{key:ref.screenshot,source:i,fileId:ref.fileId,size:ref.size,alignment:ref.alignment}]:[]),
    fields:{...b.setup,Comment:b.comment??'',...Object.fromEntries((b.analyses??[]).flatMap((a,i)=>analysisKeys(i+1).map((key,j)=>[key,[a.analysis,a.options,a.outputs][j]??'']))),...extra,Module:b.name,Revision:b.circuitRevision,Library:b.library??'',Cell:b.cell??'',View:b.view??'',Test:b.test??'',Run:b.run??'',History:b.history??'',Corner:b.corner??'',Temperature:b.temperature??'',Supply:b.supply??'',Result:b.fileRefs[0]&&!b.fileRefs[0].screenshot?p.files[b.fileRefs[0].fileId]?.originalPath??'':'',Conclusion:b.conclusion.map(n=>n.kind==='text'?n.text:n.tex).join('')}};
  }
  if(b.kind==='pvt')return {type:'pvt',fields:{...(b.test?{Test:b.test}:{}),...(b.history?{History:b.history}:{}),Planned:String(b.plannedPoints),Results:b.records.map(x=>[x.parameter,x.unit,x.lowerLimit,x.upperLimit,x.rawValue,x.corner].join('\t')).join('\n'),Notes}};
  if(b.kind==='file'||b.kind==='script'){
    const rec=p.files[b.fileId];
    const Path=rec?.originalPath??'';
    if(b.kind==='file')return {type:'file',fields:{Name:rec?.displayName??'',Path,Notes}};
    return {type:'script',fields:{Path,Version:rec?.versions.find(x=>x.versionId===b.versionId)?.versionLabel??b.versionId,Language:b.language,Purpose:b.purpose,Parameters:b.parameters??'',Notes}};
  }
  if(b.kind==='custom'&&['debug','spec','custom'].includes(b.templateId)){
    const entries=Object.entries(b.fields);
    if(b.templateId==='custom')return {type:'custom',fields:Object.fromEntries(entries.map(([k,v])=>[k,String(v)]))};
    // Project old records without mutating the document. Stable keys survive partial saves.
    const extensionName=b.templateId==='spec'?'Spec':'Debug';
    const fields:Fields={View:''};
    const fieldLayout=entries.map(([label,raw],i)=>{
      const key='custom-legacy-'+i,value=String(raw??'');
      fields[key]=value;
      return {key,label,collapsed:false,removed:false,allowImages:true,custom:{owner:'Module',value}};
    });
    return {type:'sim',extensionName,fields,fieldLayout};
  }
}

export function exportRecord(b:Block,p:Project){
  const record=readRecord(b,p);
  if(!record||record.type!=='sim')return record;
  const f=record.fields;
  const names:Fields={Test:'Testbench Path',View:'Cellview',Corner:'Process',Supply:'VDD',Variables:'Design Variable'};
  const fields:Fields=Object.create(null);
  const layout=new Map(record.fieldLayout?.map(x=>[x.key,x]));
  const label=(key:string)=>{
    const pref=layout.get(key);
    const [,prefix='',name='']=/^(Interactive \d+ · )?(.*)$/.exec(pref?.custom?.owner??key)!;
    const analysis=/^(Analysis|Run Options|Outputs) (\d+)$/.exec(name);
    const group=prefix||/^(Corner|Temperature|Supply|Variables|Comment)$/.test(name)||analysis;
    const parts:string[]=[];
    if(group){
      const title=layout.get(prefix+'Corner')?.title||record.headings?.Interactive?.title||'Interactive';
      const multiple=Object.hasOwn(record.fields,'Interactive 2 · Corner');
      if(!record.headings?.Interactive?.removed)parts.push(multiple&&!layout.get(prefix+'Corner')?.title?title+' '+(prefix.split(' ')[1]||'1'):title);
      if(analysis){
        const title=record.headings?.[prefix+'Analyses']?.title;
        if(title&&title!=='Analyses'&&!record.headings?.[prefix+'Analyses']?.removed)parts.push(title);
        if(pref?.title)parts.push(pref.title);
        else if(Object.hasOwn(record.fields,prefix+'Analysis 2'))parts.push('Analysis '+analysis[2]);
      }
    }else if(pref?.title&&!record.headings?.Testpath?.removed)parts.push(pref.title);
    parts.push(pref?.label||names[name]||analysis?.[1]||name);
    return parts.join(' · ');
  };
  for(const key of new Set([...(record.fieldLayout??[]).map(x=>x.key),'Module','Library','Test','View','Config','Corner','Supply','Temperature','Variables','Comment',...Object.keys(f)])){
    if(!f[key]||key==='History'||key==='Run'||layout.get(key)?.removed)continue;
    const title=label(key);
    let unique=title;
    for(let n=2;Object.hasOwn(fields,unique);n++)unique=title+' ('+n+')';
    fields[unique]=f[key]!;
  }
  return {type:record.extensionStyle?.name||record.extensionName||'Simulation',fields,screenshots:record.screenshots?.map(x=>({...x,key:label(x.key)}))};
}
