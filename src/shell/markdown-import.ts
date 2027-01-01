import * as fs from 'node:fs';
import * as path from 'node:path';
import {randomUUID} from 'node:crypto';
import type {Block,BlockId,DocumentId,FileId,InlineNode,InlineTextMark,Project,ScriptLanguage,Section,SectionId,SectionLevel} from '../contracts';
import {parseRichTextInput} from '../editor';
import {mathInput,render} from '../math';
import type {CellStyle,CellSpan} from '../contracts';
import {cleanCellStyle} from '../tables';
import {importWaveformImage} from '../media';

const decode=(s:string)=>s.replace(/&(?:amp|lt|gt|quot|#39|#x27);/gi,m=>
  ({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"'}[m.toLowerCase()]??"'"));
const languages=['systemverilog','verilog','bash','tcl','spectre','matlab','python','veriloga','verilogams','skill','ocean','shell','text'];
function language(info:string):ScriptLanguage{
  const key=info.trim().split(/\s+/)[0]!.toLowerCase().replace(/[-_]/g,'');
  const alias:Record<string,string>={py:'python',sv:'systemverilog',v:'verilog',va:'veriloga',vams:'verilogams',sh:'shell',m:'matlab'};
  const name=alias[key]??key;
  return languages.includes(name)?name as ScriptLanguage:'text';
}

// Recognize notebook formatting only. Never evaluate HTML from a Markdown file.
function inline(source:string,field:'title'|'body'|'conclusion'):InlineNode[]{
  const nodes:InlineNode[]=[];
  const marks:Record<string,InlineTextMark[]>={'***':['bold','italic'],'**':['bold'],'__':['bold'],'*':['italic'],'_':['italic'],
    '~~':['strike'],'<u>':['underline'],'<sup>':['superscript'],'<sub>':['subscript']};
  function scan(s:string,style:InlineTextMark[],depth:number){
    const push=(text:string)=>{
      if(text)nodes.push({kind:'text',text:decode(text),...(style.length?{marks:style}:{})});
    };
    if(depth>10){push(s);return}
    const token=/\\[\\*_~`]|\$[^$\n]+\$|`[^`\n]+`|<span style="(?:(?:color|background):#[a-fA-F0-9]{6}|font-size:(?:[89]|[1-6]\d|7[0-2])px)(?:;(?:(?:color|background):#[a-fA-F0-9]{6}|font-size:(?:[89]|[1-6]\d|7[0-2])px)){0,2}">|<(?:u|sup|sub)>|\*{1,3}|(?<!\w)_{1,2}|~~/g;
    let cursor=0;
    for(let m=token.exec(s);m;m=token.exec(s)){
      const open=m[0],start=token.lastIndex;
      if(open.startsWith('$')||open.startsWith('`')||open.startsWith('\\')){
        push(s.slice(cursor,m.index));
        if(open.startsWith('$')){
          const parsed=parseRichTextInput(open,field);
          if(!parsed.hasErrors)nodes.push(...parsed.nodes);else push(open);
        }else push(open.startsWith('`')?open:open.slice(1));
        cursor=start;continue;
      }
      const span=open.startsWith('<span');
      const close=span?'</span>':open.replace('<','</');
      const end=s.indexOf(close,start);
      if(end<=start||/^\s/.test(s[start]!)||/\s/.test(s[end-1]!))continue;
      const extra=span?open.slice(13,-2).split(';') as InlineTextMark[]:marks[open]!;
      push(s.slice(cursor,m.index));
      scan(s.slice(start,end),style.concat(extra),depth+1);
      token.lastIndex=cursor=end+close.length;
    }
    push(s.slice(cursor));
  }
  scan(source,[],0);
  return nodes;
}
const cells=(s:string)=>s.trim().replace(/^\||(?<!\\)\|$/g,'').split(/(?<!\\)\|/).map(x=>
  decode(x.trim().replace(/\\\|/g,'|').replace(/<br\s*\/?>/gi,'\n')));
const heading=/^ {0,3}(#{1,6})[ \t]+(.+)$/;
const fence=/^ {0,3}(`{3,}|~{3,})(.*)$/;
const imageLine=/^!\[([^\]]*)\]\((.+)\)$/;
const htmlImage=/^(?:<p align="(left|center|right)">)?<img src="([^"]+)" alt="([^"]*)"(?: width="(\d+)" height="(\d+)")?>(?:<\/p>)?$/;
function localImage(root:string,uri:string){
  const name=decodeURIComponent(decode(uri).replace(/^<(.+)>$/,'$1'));
  if(/[:\0]/.test(name)||path.isAbsolute(name)||!/\.(png|jpe?g|gif|webp)$/i.test(name))return;
  const candidate=path.resolve(root,name);
  const within=(file:string)=>!path.relative(root,file).startsWith('..')&&!path.isAbsolute(path.relative(root,file));
  if(!within(candidate))return;
  const file=fs.realpathSync(candidate);
  if(!within(file))return;
  const stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>32*1024*1024)return;
  const bytes=fs.readFileSync(file);
  if(!/^(?:\x89PNG\r\n\x1a\n|\xff\xd8\xff|GIF8[79]a|RIFF....WEBP)/s.test(bytes.subarray(0,12).toString('latin1')))return;
  return {bytes,displayName:path.basename(name)};
}

export function readMarkdown(file:string,project:Project,filesDir:string){
  if(!/\.(md|markdown)$/i.test(file))throw Error('Choose a Markdown file (.md or .markdown).');
  const stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>16*1024*1024)throw Error('Choose a Markdown file up to 16 MB.');
  const data=fs.readFileSync(file);
  const encoding=data[0]===255&&data[1]===254?'utf-16le':data[0]===254&&data[1]===255?'utf-16be':'utf-8';
  const text=new TextDecoder(encoding,{fatal:true}).decode(data).replace(/\r\n?/g,'\n');
  if(!text.trim()||text.includes('\0'))throw Error('Choose a non-empty Markdown text file.');
  const lines=text.split('\n'),root=fs.realpathSync(path.dirname(file));
  const createdAt=new Date().toISOString(),blocks:Record<BlockId,Block>={},rootSectionIds:SectionId[]=[];
  type Row=Section&{childSectionIds:SectionId[];blockIds:BlockId[]};
  const sections:Record<SectionId,Row>={},stack:Row[]=[];
  let current:Row|undefined,missing=0;
  function section(level:SectionLevel,title:string,preamble=false){
    while(stack.length&&stack.at(-1)!.level>=level)stack.pop();
    const parent=stack.at(-1),id=randomUUID() as SectionId;
    const row:Row={id,documentId:'preview' as DocumentId,level,title:inline(title,'title'),revision:1,
      tags:{labels: []},blockIds:[],childSectionIds:[],parentSectionId:parent?.id??null,
      ...(preamble?{preamble:true}:{})};
    (parent?.childSectionIds??rootSectionIds).push(id);
    sections[id]=row;
    if(!preamble)stack.push(row);
    return row;
  }
  function base(){
    return {id:randomUUID() as BlockId,revision:1,createdAt,updatedAt:createdAt,tags:{labels: []}};
  }
  function add(b:Block){
    current??=section(1,'',true);
    current.blockIds.push(b.id);blocks[b.id]=b;
  }
  let tableLabel:{labels:string[];numberTable:boolean;showLabels:boolean}|undefined;
  function table(rows:string[][],cellStyles?:Record<string,CellStyle>,spans?:Record<string,CellSpan>){
    const b=base(),width=rows.reduce((n,r)=>Math.max(n,r.length),0);
    if(!width||width*rows.length>200000)return false;
    const pad=(r:string[])=>Array.from({length:width},(_,i)=>r[i]??'');
    add({...b,tags:tableLabel??b.tags,kind:'table',cellStyles,spans,headers:pad(rows[0]!),rows:rows.slice(1).map((r,j)=>pad(r).map((text,i)=>({id:b.id+'-r'+j+'-c'+i,text})))});
    tableLabel=undefined;
    return true;
  }
  // A single leading H1 is the document title in ADC Notebook exports.
  let i=lines.findIndex(line=>line.trim());
  const first=lines[i]!.match(/^#\s+(.+)$/);
  let boundary='',another=false;
  if(first)for(const line of lines.slice(i+1)){
    if(boundary){
      if(line.trim().startsWith(boundary))boundary='';
    }else if(fence.test(line))boundary=line.match(fence)![1]!;
    else if(/^#\s/.test(line)){another=true;break}
  }
  const offset=first&&!another?1:0;
  const name=(offset?decode(first![1]!.trim()):path.parse(file).name).trim()||'Imported document';
  i+=offset;
  let paragraph:string[]=[];
  function flush(){
    if(paragraph.length)add({...base(),kind:'paragraph',nodes:inline(paragraph.join('\n'),'body')});
    paragraph=[];
  }
  while(i<lines.length){
    const raw=lines[i++]!,line=raw.trim(),h=raw.match(heading),f=raw.match(fence);
    if(!line){flush();continue}
    if(f){
      flush();
      const close=new RegExp('^ {0,3}'+f[1]![0]+'{'+f[1]!.length+',}\\s*$');
      const start=i;
      while(i<lines.length&&!close.test(lines[i]!))i++;
      add({...base(),kind:'code',language:language(f[2]!),code:lines.slice(start,i).join('\n')});i++;continue;
    }
    if(h){
      flush();
      current=section(Math.min(4,Math.max(1,h[1]!.length-offset)) as SectionLevel,h[2]!.replace(/\s+#+\s*$/,'').trim());
      continue;
    }
    if(/^<a id="eq-\d+(?:\.\d+)?"><\/a>$/.test(line)&&lines[i+1]?.trim().startsWith('$$'))continue;
    if(line.startsWith('$$')&&!line.slice(2,-2).includes('$$')){
      flush();
      let end=i;
      if(line.length<4||!line.endsWith('$$')){
        while(end<lines.length&&!lines[end]!.trim().endsWith('$$'))end++;
        if(end===lines.length){paragraph.push(raw);continue}
        end++;
      }
      const original=lines.slice(i-1,end).join('\n').trim();
      const formula=mathInput.tex(original.slice(2,-2)).trim(),tex=formula.replace(/\\tag\{\d+(?:\.\d+)?\}$/,'');
      if(tex&&render(tex,true).ok){
        const b=base();add({...b,kind:'math',tex,tags:{...b.tags,numberEquation:formula!==tex}});
      }else add({...base(),kind:'paragraph',nodes:[{kind:'text',text:original}]});
      i=end;continue;
    }
    if(/^>\s*\*\*(?:Annotation|Conclusion)\*\*$/.test(line)){
      flush();const parts:string[]=[];
      while(i<lines.length&&/^>/.test(lines[i]!))parts.push(lines[i++]!.replace(/^> ?/,'').trimEnd());
      add({...base(),kind:'conclusion',nodes:inline(parts.join('\n'),'conclusion')});continue;
    }
    if(raw.includes('|')&&lines[i]?.includes('|')&&cells(lines[i]!).every(c=>/^:?-{3,}:?$/.test(c))){
      flush();const rows=[cells(raw)],start=i-1;i++;
      while(i<lines.length&&lines[i]!.includes('|')&&!fence.test(lines[i]!)&&!heading.test(lines[i]!))rows.push(cells(lines[i++]!));
      if(!table(rows))paragraph=lines.slice(start,i);
      continue;
    }
    if(line.startsWith('<table class="adcn-table"')&&line.endsWith('</table>')){
      flush();
      const parsed=readHtmlGrid(line);
      if(parsed&&table(parsed.rows,parsed.styles,parsed.spans))continue;
    }
    const caption=line.match(/^<div align="center"><small data-table="(numbered|plain)">(.*?)<\/small><\/div>$/);
    if(caption){
      flush();
      const numberTable=caption[1]==='numbered',text=decode(caption[2]!);
      tableLabel={numberTable,showLabels:true,labels:(numberTable?text.replace(/^(?:TABLE|Table) [IVXLCDM]+\.(?: |$)/,''):text).split(' · ').filter(Boolean)};
      continue;
    }
    const labels=line.match(/^<div align="center"><small( data-figure="true")?>(.*?)<\/small><\/div>$/);
    if(labels){
      flush();const last=current?.blockIds.at(-1),b=last&&blocks[last];
      if(b&&['table','code','image'].includes(b.kind)){
        const numbered=b.kind==='image'&&!!labels[1];
        const text=decode(labels[2]!);
        blocks[b.id]={...b,tags:{...b.tags,showLabels:true,...(numbered?{numberFigure:true}:{}),
          labels:(numbered?text.replace(/^Fig\. \d+\.(?: |$)/,''):text).split(' · ').filter(Boolean)}};
        continue;
      }
    }
    const img=line.match(imageLine),html=line.match(htmlImage);
    if(img||html){
      flush();
      try{
        const source=localImage(root,img?img[2]!.replace(/\s+"[^"]*"$/,''):html![2]!);
        if(source){
          const saved=importWaveformImage(project,filesDir,{...source,sourcePath:'',fileId:randomUUID() as FileId,
            blockId:randomUUID() as BlockId,widthPx:Number(html?.[4])||undefined,heightPx:Number(html?.[5])||undefined});
          project=saved.project;
          add({...saved.block,alignment:html?.[1] as 'left'|'right'|'center'|undefined});continue;
        }
      }catch{/* Retain the original reference when the file is missing or inaccessible. */}
      missing++;
      add({...base(),kind:'paragraph',nodes:[{kind:'text',text:raw}]});continue;
    }
    // Match our exported text wrapper only after handling aligned images.
    const aligned=line.match(/^<p align="(center|right)">(.*)<\/p>$/);
    if(aligned){
      flush();
      add({...base(),kind:'paragraph',alignment:aligned[1] as "right"|"center",nodes:inline(aligned[2]!.replace(/<br\s*\/?>/gi,'\n'),'body')});
      continue;
    }
    paragraph.push(raw.trimEnd());
  }
  flush();
  return {name,sections,rootSectionIds,blocks,files:project.files,missing};
}

// Read only our table dialect. Never evaluate HTML or import arbitrary CSS.
function readHtmlGrid(source:string){
  const lines=Array.from(source.matchAll(/<tr[^>]*>(.*?)<\/tr>/g));
  const rows:string[][]=lines.map(()=>[]);
  const styles:Record<string,CellStyle>={},spans:Record<string,CellSpan>={};
  for(const [r,line] of lines.entries()){
    let c=0;
    for(const [,attrs='',body=''] of line[1]!.matchAll(/<t[hd]([^>]*)>(.*?)<\/t[hd]>/g)){
      while(rows[r]![c]!==undefined)c++;
      const height=Number(/rowspan="(\d+)"/.exec(attrs)?.[1]??1);
      const width=Number(/colspan="(\d+)"/.exec(attrs)?.[1]??1);
      if(!height||!width||r+height>rows.length||height>65534||width>1000||(c+width)*rows.length>200000)return;
      const key=(r-1)+':'+c;
      for(let i=r;i<r+height;i++)for(let j=c;j<c+width;j++){
        if(rows[i]![j]!==undefined)return;
        rows[i]![j]='';
      }
      const text=decode(body.replace(/<br\s*\/?>/g,'\n'));
      rows[r]![c]=text;
      if(height*width>1){
        const lengths=/data-lengths="([\d,]+)"/.exec(attrs)?.[1]?.split(',').map(Number);
        const valid=lengths&&lengths.length===height*width&&
          lengths.reduce((sum,n)=>sum+n,0)+Math.max(0,lengths.filter(Boolean).length-1)===text.length;
        spans[key]={rows:height,cols:width,lengths:valid?lengths:undefined};
      }
      const style=/style="([^"]+)"/.exec(attrs)?.[1];
      const engineering=attrs.includes('data-engineering="1"')||undefined;
      const encoded=/data-rule="([^"]+)"/.exec(attrs)?.[1];
      let rule:CellStyle['rule'];
      if(encoded&&encoded.length<=4096){
        try{rule=JSON.parse(decodeURIComponent(encoded))}catch{/* Ignore invalid optional metadata. */}
      }
      if(style||engineering||rule){
        const css=Object.fromEntries((style??'').split(';').map(d=>d.split(':')));
        const borders=/data-borders="(\d+)"/.exec(attrs);
        styles[key]=cleanCellStyle({engineering,rule,borders:borders?Number(borders[1]):undefined,
          bold:css['font-weight']?css['font-weight']==='700':undefined,
          italic:css['font-style']==='italic'||undefined,
          underline:css['text-decoration']?.includes('underline'),
          strike:css['text-decoration']?.includes('line-through'),
          color:css.color,fill:css['background-color'],align:css['text-align'],size:parseInt(css['font-size'],10)
        });
      }
      c+=width;
    }
  }
  return {rows,styles:Object.keys(styles).length?styles:undefined,spans:Object.keys(spans).length?spans:undefined};
}
