import {exportParagraphNodes} from './paragraph';
import {isUnboundAttachment,paragraphAlignment} from '../contracts/model';
import {imageHtml} from './image-crop';
import {computeDocumentCaptions} from '../media';
import {renderReferences,type Captions} from '../editor/equation-refs';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {Document,Project,BlockId,InlineNode} from '../contracts';
import {styledText} from '../editor/text-format';
import {serialize,escapeHtml} from '../math';
import {renderTableForPrint} from '../tables';
import {buildOutlineItems} from '../outline';
import {exportRecord} from '../shell/ic-records';

function rich(nodes:readonly InlineNode[],captions?:Captions){
  return nodes.map(n=>n.kind==='math'?serialize([n]):renderReferences(n.text,s=>styledText(s,n.marks,true),captions,true)).join('');
}
function row(values:readonly string[]){
  return '| '+values.map(v=>escapeHtml(v).replace(/\|/g,'\\|').replace(/\r?\n/g,'<br>')).join(' | ')+' |';
}
export function writeMarkdown(doc:Document,project:Project,target:string,imagePath:(id:BlockId)=>string|null,
  links?:{anchor:(id:BlockId)=>string;reference:(doc:string,block:string)=>string|undefined;attachment:(id:BlockId)=>string[]}){

  const captions=computeDocumentCaptions(doc);
  const lines=['# '+escapeHtml(doc.name)];
  let folder='';
  for(const item of buildOutlineItems(doc)){
    const sec=doc.sections[item.sectionId]!;
    if(!sec.preamble)lines.push('#'.repeat(sec.level+1)+' '+rich(sec.title));
    for(const id of sec.blockIds){
      const b=doc.blocks[id]!;
      if(links)lines.push('<a id="'+links.anchor(id)+'"></a>');
      if(b.kind==='table'&&b.tags.showLabels){
        const label=captions.get(id)?.tablePrefix;
        if(label||b.tags.labels.length)lines.push('<div align="center"><small data-table="'+(label?'numbered':'plain')+'">'+escapeHtml((label??'')+b.tags.labels.join(' · '))+'</small></div>');
      }
      switch(b.kind){
        case 'paragraph':{
          const text=rich(exportParagraphNodes(b),captions);
          const alignment=paragraphAlignment(b);
          if(alignment)lines.push('<p align="'+alignment+'">'+text.replace(/\n/g,'<br>')+'</p>');
          else lines.push(/^\d{1,9}\. /m.test(text)?text:text.replace(/\n/g,'  \n'));
          break;
        }
        case 'conclusion':lines.push('> **Annotation**  \n> '+rich(b.nodes,captions).replace(/\n/g,'  \n> '));break;
        case 'math':{
          const n=captions.get(id)?.number;
          if(n)lines.push('<a id="eq-'+n+'"></a>');
          if(!b.tex.trim()){
            if(n)lines.push('<p align="right">('+n+')</p>');
            break;
          }
          lines.push('$$\n'+b.tex+(n?'\\tag{'+n+'}':'')+'\n$$');
          break;
        }
        case 'code':{
          const fence=String.fromCharCode(96).repeat(Math.max(3,...Array.from(b.code.matchAll(/\x60+/g),m=>m[0].length+1)));
          lines.push(fence+b.language+'\n'+b.code+'\n'+fence);
          break;
        }
        case 'table':lines.push(b.cellStyles||b.spans||b.alignment||b.columnWidthsPx||b.rowHeightsPx?renderTableForPrint(b,false):[row(b.headers),row(b.headers.map(()=>'---')),...b.rows.map(r=>row(r.map(c=>c.text)))].join('\n'));break;
        case 'image':{
          if(isUnboundAttachment(b))break;
          const file=imagePath(id);
          if(!file)throw new Error('A linked image is missing. Check the library before exporting.');
          let src=file;
          if(!links){
            if(!folder)folder=fs.mkdtempSync(path.join(path.dirname(target),'images-'));
            const name='figure-'+lines.length+path.extname(file);
            fs.copyFileSync(file,path.join(folder,name),fs.constants.COPYFILE_EXCL);
            src=path.basename(folder)+'/'+name;
          }
          const aligned=b.alignment==='left'||b.alignment==='center'||b.alignment==='right';
          const dimensions=Number.isSafeInteger(b.widthPx)&&Number.isSafeInteger(b.heightPx)
            ?' width="'+b.widthPx+'" height="'+b.heightPx+'"':'';
          const img=imageHtml(b,escapeHtml(src),'Figure')||'<img src="'+escapeHtml(src)+'" alt="Figure"'+dimensions+'>';
          lines.push(aligned?'<p align="'+b.alignment+'">'+img+'</p>':dimensions?img:'![Figure]('+src+')');
          break;
        }
        case 'reference':{
          const source=project.documents[b.targetDocumentId];
          const url=links?.reference(b.targetDocumentId,b.targetBlockId);
          const title=escapeHtml(source?.name??'Missing document').replace(/[[\]]/g,'');
          lines.push(url?'[Reference: '+title+']('+url+')':'Reference: '+title+' / '+escapeHtml(b.targetBlockId));
          break;
        }
        default:{
          const record=exportRecord(b,project);
          const fields={...(record?.fields??(b.kind==='custom'?b.fields:{}))};
          // Keep the linked filename without publishing the workstation directory.
          for(const key of b.kind==='simulation'?['Result']:b.kind==='file'||b.kind==='script'?['Path']:[]){
            if(typeof fields[key]==='string')fields[key]=path.win32.basename(fields[key]);
          }
          if(b.kind==='pvt')delete fields.Results;
          lines.push('**'+(b.kind==='simulation'&&(b.extensionStyle||b.extensionName)?escapeHtml(record!.type).replace(/([*_`[\]])/g,'\\$1'):(record?.type??b.kind).toUpperCase())+'**');
          lines.push([row(['Field','Value']),row(['---','---']),...Object.entries(fields).map(([k,v])=>row([k,String(v??'')]))].join('\n'));
          if(!links)for(const shot of record?.screenshots??[]){
            const file=imagePath((id+'~shot'+shot.source) as BlockId);
            if(!file)throw Error('Missing simulation screenshot.');
            if(!folder)folder=fs.mkdtempSync(path.join(path.dirname(target),'images-'));
            const name='simulation-'+lines.length+'.png';
            fs.copyFileSync(file,path.join(folder,name),fs.constants.COPYFILE_EXCL);
            const src=path.basename(folder)+'/'+name;
            const dims=shot.size?' width="'+shot.size.widthPx+'" height="'+shot.size.heightPx+'"':'';
            lines.push(shot.size||shot.alignment?'<p align="'+(shot.alignment??'center')+'"><img src="'+escapeHtml(src)+'" alt="'+escapeHtml(shot.key)+'"'+dims+'></p>':'!['+shot.key+']('+src+')');
          }
          if(b.kind==='pvt')lines.push([row(['Parameter','Unit','Min','Max','Value','Corner','Margin','Status','Reason']),
            row(Array(9).fill('---')),...b.records.map(x=>row([x.parameter,x.unit,x.lowerLimit??'',x.upperLimit??'',x.rawValue,x.corner,String(x.margin??''),x.status,x.reason??'']))].join('\n'));
        }
      }
      if(links&&b.kind!=='image')for(const url of links.attachment(id))
        lines.push('[Attachment]('+url+')');
      if(b.tags.showLabels&&'caption' in b&&b.caption)lines.push(rich(b.caption));
      const prefix=captions.get(id)?.figurePrefix;
      if(b.tags.showLabels&&(b.tags.labels.length||prefix)&&['image','code'].includes(b.kind)){
        const attr=prefix?' data-figure="true"':'';
        lines.push('<div align="center"><small'+attr+'>'+escapeHtml((prefix??'')+b.tags.labels.join(' · '))+'</small></div>');
      }
    }
  }
  fs.writeFileSync(target,lines.join('\n\n')+'\n','utf8');
}
