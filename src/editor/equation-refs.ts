import type {Block,BlockId} from '../contracts';
import type {CaptionEntry} from '../media';

export type Captions=ReadonlyMap<BlockId,CaptionEntry>;
// Source tokens carry identity, never the mutable number shown to the reader.
const reference=/\[\[eq:([A-Za-z0-9_-]+)\]\]/g;

export function splitsReference(source:string,...positions:number[]){
  return Array.from(source.matchAll(reference)).some(m=>positions.some(p=>p>m.index!&&p<m.index!+m[0].length));
}

export function renderReferences(text:string,plain:(s:string)=>string,captions?:Captions,markdown=false){
  if(!captions||!text.includes('[[eq:'))return plain(text);
  let html='',offset=0;
  for(const match of text.matchAll(reference)){
    const id=match[1] as BlockId;
    const cap=captions.get(id);
    if(match.index!==offset)html+=plain(text.slice(offset,match.index));
    const data=' data-equation="'+id+'"';
    if(cap?.kind==='equation'){
      const n=cap.number;
      html+=markdown?'[('+n+')](#eq-'+n+')':
        '<a class="eq-ref"'+data+' href="#eq-'+n+'" title="Go to equation ('+n+')">('+n+')</a>';
    }else html+=markdown?'[Broken reference]':'<span class="eq-broken"'+data+'>[Broken reference]</span>';
    offset=match.index!+match[0].length;
  }
  return offset===text.length?html:html+plain(text.slice(offset));
}

export function remapEquations(block:Block,ids:ReadonlyMap<BlockId,BlockId>):Block{
  if(block.kind!=='paragraph'&&block.kind!=='conclusion')return block;
  return {...block,nodes:block.nodes.map(n=>n.kind!=='text'?n:{...n,
    text:n.text.replace(reference,(token,id:BlockId)=>ids.has(id)?'[[eq:'+ids.get(id)+']]':token)})};
}
