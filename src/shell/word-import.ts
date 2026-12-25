import * as path from 'node:path';
import {wordImages} from './word-images';
import {randomUUID} from 'node:crypto';
import type {Project,Section,SectionId,SectionLevel,DocumentId,Block,BlockId,FileId,InlineNode,InlineTextMark,CellSpan,CellStyle,MediaAlignment} from '../contracts';
import {mathInput,render,serialize} from '../math';
import {importWaveformImage} from '../media';
import {wordParts,xml,child,all,val,WordError,type Xml} from './word-package';

const enabled=(n?:Xml)=>!!n&&!['0','false','off','none'].includes(val(n)??'');
function marks(r?:Xml){
  const out:InlineTextMark[]=[];
  for(const [key,mark] of [['b','bold'],['i','italic'],['u','underline'],['strike','strike']] as const)
    if(enabled(child(r,'w:'+key)))out.push(mark);
  const vert=val(child(r,'w:vertAlign'));
  if(vert==='superscript'||vert==='subscript')out.push(vert);
  const color=val(child(r,'w:color'));
  if(color&&/^[0-9a-f]{6}$/i.test(color))out.push(`color:#${color}`);
  const highlight=val(child(r,'w:highlight'));
  const palette:Record<string,string>={yellow:'ffff00',green:'00ff00',cyan:'00ffff',magenta:'ff00ff',red:'ff0000',blue:'0000ff',lightGray:'c0c0c0'};
  if(highlight&&Object.hasOwn(palette,highlight))out.push(`background:#${palette[highlight]}`);
  return out;
}

// Translate common Office Math objects, preserving literal text for unsupported constructs.
function escapeTexText(value:string,keepAlign=false){
  const re=keepAlign?/[{}%#_$]/g:/[{}%#&_$]/g;
  return value.replace(re,'\\$&').replace(/−/g,'-');
}
function splitAlignCells(row:string){
  const cells:string[]=[];
  let start=0;
  for(let i=0;i<row.length;i++){
    if(row[i]==='\\'){i++;continue}
    if(row[i]==='&'){cells.push(row.slice(start,i));start=i+1}
  }
  cells.push(row.slice(start));
  return cells;
}
function formatEqArr(rows:string[],kind:'cases'|'rcases'|'aligned'){
  const grid=rows.map(splitAlignCells);
  const stripLeading=grid.length>0&&grid.every(r=>r.length>1&&r[0]!.trim()==='');
  const trimmed=stripLeading?grid.map(r=>r.slice(1)):grid;
  const maxCols=Math.max(1,...trimmed.map(r=>r.length));
  if(kind==='cases'||kind==='rcases'){
    if(maxCols<=2){
      const body=trimmed.map(r=>r.map(c=>c.trim()).join('&')).join('\\\\');
      return `\\begin{${kind}}${body}\\end{${kind}}`;
    }
    const spec='l'.repeat(maxCols);
    const body=trimmed.map(r=>r.map(c=>c.trim()).join('&')).join('\\\\');
    return kind==='cases'
      ?`\\left\\{\\begin{array}{${spec}}${body}\\end{array}\\right.`
      :`\\left.\\begin{array}{${spec}}${body}\\end{array}\\right\\}`;
  }
  if(stripLeading&&maxCols>1){
    const spec='l'.repeat(maxCols);
    const body=trimmed.map(r=>r.map(c=>c.trim()).join('&')).join('\\\\');
    return `\\begin{array}{${spec}}${body}\\end{array}`;
  }
  return '\\begin{aligned}'+rows.map(r=>r.trim()).join('\\\\')+'\\end{aligned}';
}
function formula(n?:Xml,inAlign=false):string{
  if(!n)return '';
  const part=(key:string)=>formula(child(n,'m:'+key),false);
  const group=(key:string)=>'{'+part(key)+'}';
  const base=(key:string)=>{
    const value=part(key).trim();
    return /^(?:[^\\{}^_\s]|\\[A-Za-z]+)$/u.test(value)?value:'{'+value+'}';
  };
  const eqArrRows=(node:Xml)=>node.children.filter(c=>c.tag==='m:e').map(row=>formula(row,true));
  const singleEqArr=(node:Xml):Xml|undefined=>{
    const meaningful=node.children.filter(c=>c.tag!=='m:ctrlPr'&&!(c.tag==='m:r'&&!c.children.some(x=>x.tag==='m:t'&&x.text.trim())));
    return meaningful.length===1&&meaningful[0]!.tag==='m:eqArr'?meaningful[0]:undefined;
  };
  switch(n.tag){
    case 'm:oMathPara':{
      const maths=n.children.filter(c=>c.tag==='m:oMath');
      if(maths.length>1)return formatEqArr(maths.map(m=>formula(m,true)),'aligned');
      return maths.map(m=>formula(m,false)).join('');
    }
    case 'm:r':{
      const props=child(n,'m:rPr');
      const aln=inAlign&&!!child(props,'m:aln');
      const nor=!!child(props,'m:nor');
      const rawText=n.children.filter(c=>c.tag==='m:t').map(c=>c.text).join('');
      const prefix=aln&&!rawText.startsWith('&')?'&':'';
      if(nor){
        if(inAlign&&rawText.includes('&')){
          const segs=rawText.split('&').map(s=>s?`\\text{${escapeTexText(s,false)}}`:'');
          return prefix+segs.join('&');
        }
        return prefix+(rawText?`\\text{${escapeTexText(rawText,false)}}`:'');
      }
      return prefix+n.children.map(c=>formula(c,inAlign)).join('');
    }
    case 'm:t':return escapeTexText(n.text,inAlign);
    case 'm:f':return '\\frac'+group('num')+group('den');
    case 'm:rad':{const d=part('deg');return '\\sqrt'+(d?'['+d+']':'')+group('e')}
    case 'm:sSup':return base('e')+'^'+group('sup');
    case 'm:sSub':return base('e')+'_'+group('sub');
    case 'm:sSubSup':return base('e')+'_'+group('sub')+'^'+group('sup');
    case 'm:d':{
      const props=child(n,'m:dPr');
      const l=val(child(props,'m:begChr'))??'(',r=val(child(props,'m:endChr'))??')';
      const elems=n.children.filter(c=>c.tag==='m:e');
      if(elems.length===1){
        const arr=singleEqArr(elems[0]!);
        if(arr){
          if(l==='{'&&r==='')return formatEqArr(eqArrRows(arr),'cases');
          if(l===''&&r==='}')return formatEqArr(eqArrRows(arr),'rcases');
          const ld=l===''?'.':l==='{'?'\\{':l;
          const rd=r===''?'.':r==='}'?'\\}':r;
          return `\\left${ld}${formatEqArr(eqArrRows(arr),'aligned')}\\right${rd}`;
        }
        const meaningful=elems[0]!.children.filter(c=>c.tag!=='m:ctrlPr'&&!(c.tag==='m:r'&&!c.children.some(x=>x.tag==='m:t'&&x.text.trim())));
        if(meaningful.length===1&&meaningful[0]!.tag==='m:m'){
          const ld=l===''?'.':l==='{'?'\\{':l;
          const rd=r===''?'.':r==='}'?'\\}':r;
          return `\\left${ld}${formula(meaningful[0],false)}\\right${rd}`;
        }
      }
      const sep=val(child(props,'m:sepChr'))??'|';
      return (l==='{'?'\\{':l)+elems.map(e=>formula(e,false)).join(sep)+(r==='}'?'\\}':r);
    }
    case 'm:eqArr':return formatEqArr(eqArrRows(n),'aligned');
    case 'm:nary':{
      const op=val(child(child(n,'m:naryPr'),'m:chr'))??'∫';
      const ops:Record<string,string>={
        '∑':'\\sum','∏':'\\prod','∐':'\\coprod','∫':'\\int','∬':'\\iint','∭':'\\iiint',
        '∮':'\\oint','∯':'\\oiint','∰':'\\oiiint','⋂':'\\bigcap','⋃':'\\bigcup',
      };
      const sub=part('sub').trim(),sup=part('sup').trim();
      return (ops[op]??op)+(sub?'_{'+sub+'}':'')+(sup?'^{'+sup+'}':'')+group('e');
    }
    case 'm:bar':return '\\overline'+group('e');
    case 'm:m':return '\\begin{matrix}'+n.children.filter(c=>c.tag==='m:mr').map(row=>row.children.filter(c=>c.tag==='m:e').map(c=>formula(c,false)).join('&')).join('\\\\')+'\\end{matrix}';
    default:return n.children.map(c=>formula(c,inAlign)).join('');
  }
}

export async function readWord(file:string){
  const parts=await wordParts(file);
  const body=child(xml(parts.get('word/document.xml')),'w:body');
  if(!body)throw Error('Missing document body');
  const styles=new Map(all(xml(parts.get('word/styles.xml')),'w:style').map(s=>[s.attr['w:styleId'],s]));
  const numbering=xml(parts.get('word/numbering.xml'));
  const definitions=new Map(all(numbering,'w:abstractNum').map(n=>[n.attr['w:abstractNumId'],n]));
  const lists=new Map(all(numbering,'w:num').map(n=>[n.attr['w:numId'],definitions.get(val(child(n,'w:abstractNumId')))]));
  const counters=new Map<string,number>();
  const pictures=await wordImages(parts,xml(parts.get('word/_rels/document.xml.rels')),body);
  const createdAt=new Date().toISOString(),blocks:Record<BlockId,Block>={},rootSectionIds:SectionId[]=[];
  type Row=Section&{childSectionIds:SectionId[];blockIds:BlockId[]};
  const sections:Record<SectionId,Row>={},stack:Row[]=[];
  const pending:{id:BlockId;data:Buffer;widthPx?:number;heightPx?:number;alignment?:MediaAlignment}[]=[];
  let current:Row|undefined,missing=0,imageBytes=0;
  function section(requested:number,title:InlineNode[],preamble=false){
    const level=Math.min(requested,4,stack.length+1) as SectionLevel;
    while(stack.length>=level)stack.pop();
    const parent=stack.at(-1),id=randomUUID() as SectionId;
    const row:Row={id,documentId:'preview' as DocumentId,level,title,revision:1,tags:{labels:[]},
      childSectionIds:[],blockIds:[],parentSectionId:parent?.id??null,...(preamble?{preamble:true}:{})};
    (parent?.childSectionIds??rootSectionIds).push(id);
    sections[id]=row;
    if(!preamble)stack.push(row);
    current=row;
  }
  function base(){return {id:randomUUID() as BlockId,revision:1,createdAt,updatedAt:createdAt,tags:{labels:[]}}}
  function reserve(id:BlockId){
    if(!current)section(1,[],true);
    current!.blockIds.push(id);
  }
  function add(b:Block){reserve(b.id);blocks[b.id]=b}
  function heading(props?:Xml){
    let key=val(child(props,'w:pStyle'));
    for(let i=0;i<12;i++){
      const outline=val(child(props,'w:outlineLvl'));
      if(outline!==undefined)return /^[0-8]$/.test(outline)?Number(outline)+1:0;
      if(!key)break;
      const style=styles.get(key);
      const match=/^(?:heading|标题)\s*([1-9])$/i.exec(val(child(style,'w:name'))??key);
      if(match)return Number(match[1]);
      props=child(style,'w:pPr');key=val(child(style,'w:basedOn'));
    }
    return 0;
  }
  function paragraph(p:Xml,inTable=false){
    const props=child(p,'w:pPr'),align=val(child(props,'w:jc'));
    let level=inTable?0:heading(props),nodes:InlineNode[]=[];
    function text(value:string,style:InlineTextMark[]=[]){
      if(value)nodes.push({kind:'text',text:value,...(style.length?{marks:style}:{})});
    }
    const styleId=val(child(props,'w:pStyle'));
    const paragraphStyle=styles.get(styleId);
    const num=child(props,'w:numPr')??child(child(paragraphStyle,'w:pPr'),'w:numPr');
    const id=val(child(num,'w:numId'));
    if(!level&&id&&id!=='0'){
      const depth=val(child(num,'w:ilvl'))??'0';
      const def=lists.get(id)?.children.find(n=>n.tag==='w:lvl'&&n.attr['w:ilvl']===depth);
      const key=id+':'+depth;
      const start=Number(val(child(def,'w:start'))??1);
      const index=counters.get(key)??(Number.isSafeInteger(start)?start:1);
      counters.set(key,index+1);
      text(val(child(def,'w:numFmt'))==='bullet'?'• ':index+'. ');
    }
    function flush(){
      if(!nodes.length)return;
      if(level){section(level,nodes);level=0}
      else if(nodes.length===1&&nodes[0]?.kind==='math'&&nodes[0].display)add({...base(),kind:'math',tex:nodes[0].tex});
      else add({...base(),kind:'paragraph',nodes,alignment:align==='center'||align==='right'?align:undefined});
      nodes=[];
    }
    function visit(n:Xml,style:InlineTextMark[]=[]){
      switch(n.tag){
        case 'w:del':case 'w:moveFrom':case 'w:pPr':case 'w:rPr':return;
        case 'w:t':text(n.text,style);return;
        case 'w:br':case 'w:cr':text('\n');return;
        case 'w:tab':text('\t');return;
        case 'm:oMath':case 'm:oMathPara':{
          const tex=mathInput.tex(formula(n)).trim(),display=n.tag==='m:oMathPara'&&!level&&!inTable;
          if(tex&&render(tex,display).ok)nodes.push({kind:'math',tex,display});
          else text(tex||'[Equation]');
          return;
        }
        case 'w:drawing':case 'w:pict':case 'w:object':{
          const sources=pictures(n);
          if(!sources.length){missing++;text('[Image]');return}
          if(!inTable)flush();
          const clampPx=(v:number)=>Number.isFinite(v)&&v>0?Math.min(10000,Math.max(1,Math.round(v))):undefined;
          const emuPx=(v?:string)=>v&&Number(v)>0?clampPx(Number(v)/9525):undefined;
          const twipPx=(v?:string)=>v&&Number(v)>0?clampPx(Number(v)/15):undefined;
          const cssPx=(styleText:string|undefined,prop:'width'|'height')=>{
            if(!styleText)return undefined;
            const match=new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)(pt|in|cm|mm|pc|px)?\\b`,'i').exec(styleText);
            if(!match)return undefined;
            const num=Number(match[1]);
            const unit=(match[2]??'pt').toLowerCase();
            const factor=unit==='px'?1:unit==='in'?96:unit==='cm'?96/2.54:unit==='mm'?96/25.4:unit==='pc'?16:96/72;
            return clampPx(num*factor);
          };
          const extent=all(n,'wp:extent')[0]?.attr;
          const shapeStyle=(all(n,'v:shape')[0]??all(n,'v:rect')[0]??all(n,'v:group')[0]??all(n,'shape')[0])?.attr.style;
          const widthPx=emuPx(extent?.cx)??cssPx(shapeStyle,'width')??twipPx(n.attr['w:dxaOrig']);
          const heightPx=emuPx(extent?.cy)??cssPx(shapeStyle,'height')??twipPx(n.attr['w:dyaOrig']);
          const alignment:MediaAlignment|undefined=align==='left'||align==='center'||align==='right'?align:undefined;
          for(const data of sources){
            if((imageBytes+=data.length)>128*1024*1024)throw new WordError('Word document exceeds import limits.');
            const id=randomUUID() as BlockId;
            if(!inTable)reserve(id);
            pending.push({id,data,widthPx,heightPx,alignment});
          }
          return;
        }
        case 'w:r':style=marks(child(n,'w:rPr'));break;
      }
      for(const item of n.children)visit(item,style);
    }
    visit(p);
    if(inTable)return serialize(nodes);
    flush();
    return '';
  }
  function table(n:Xml){
    const firstImage=pending.length;
    const rows:string[][]=[],spans:Record<string,CellSpan>={},cellStyles:Record<string,CellStyle>={};
    const vertical=new Map<number,string>();
    let width=0;
    for(const tr of n.children.filter(c=>c.tag==='w:tr')){
      const row:string[]=[];
      for(const cell of tr.children.filter(c=>c.tag==='w:tc')){
        const props=child(cell,'w:tcPr'),col=row.length,key=(rows.length-1)+':'+col;
        const count=Number(val(child(props,'w:gridSpan'))??1);
        if(!Number.isSafeInteger(count)||count<1||count+col>1024||(rows.length+1)*Math.max(width,count+col)>200000)
          throw new WordError('Word document exceeds import limits.');
        const paras=cell.children.filter(c=>c.tag==='w:p');
        const before=pending.length;
        const cellText=paras.map(p=>paragraph(p,true)).join('\n');
        const labels=pending.slice(before).map((_,i)=>'[Image '+(before+i-firstImage+1)+']');
        const content=[cellText,...labels].filter(Boolean).join('\n');
        const merge=child(props,'w:vMerge'),above=vertical.get(col);
        if(merge&&val(merge)!=='restart'&&above&&spans[above]?.cols===count&&!content){
          spans[above]!.rows++;
        }else{
          vertical.delete(col);
          if(count>1||val(merge)==='restart')spans[key]={cols:count,rows:1};
          if(val(merge)==='restart')vertical.set(col,key);
        }
        const fill=child(props,'w:shd')?.attr['w:fill'];
        const align=val(child(child(paras[0],'w:pPr'),'w:jc'));
        const style:CellStyle={};
        if(fill&&/^[0-9a-f]{6}$/i.test(fill))style.fill='#'+fill;
        if(align==='left'||align==='center'||align==='right')style.align=align;
        if(Object.keys(style).length)cellStyles[key]=style;
        row.push(content,...Array<string>(count-1).fill(''));
      }
      width=Math.max(width,row.length);
      rows.push(row);
    }
    if(!width)return;
    for(const row of rows)while(row.length<width)row.push('');
    for(const [key,s] of Object.entries(spans))if(s.rows*s.cols===1)delete spans[key];
    const b=base();
    add({...b,kind:'table',headers:rows[0]!,spans,cellStyles,
      rows:rows.slice(1).map((row,r)=>row.map((text,c)=>({text,id:b.id+'-r'+r+'-c'+c})))});
    for(let i=firstImage;i<pending.length;i++)reserve(pending[i]!.id);
  }
  function visitBody(n:Xml){
    if(n.tag==='w:p')paragraph(n);
    else if(n.tag==='w:tbl')table(n);
    else if(['w:body','w:sdt','w:sdtContent','w:ins','w:customXml'].includes(n.tag))n.children.forEach(visitBody);
  }
  visitBody(body);
  if(!rootSectionIds.length)throw new WordError('No supported content found in this Word document.');
  const name=path.parse(file).name.trim()||'Word document';
  return (project:Project,filesDir:string)=>{
    for(const {id,data,widthPx,heightPx,alignment} of pending){
      const saved=importWaveformImage(project,filesDir,{sourcePath:'',bytes:data,displayName:data[0]===137?'image.png':'image.jpg',
        fileId:randomUUID() as FileId,blockId:id,widthPx,heightPx});
      project=saved.project;blocks[id]=alignment?{...saved.block,alignment}:saved.block;
    }
    return {name,sections,rootSectionIds,blocks,files:project.files,missing};
  };
}
