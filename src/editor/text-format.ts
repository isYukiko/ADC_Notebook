import type {InlineNode,InlineTextMark} from '../contracts';
import {serialize,escapeHtml} from '../math';

type Nodes=readonly InlineNode[];
export type Format='italic'|'strike'|'superscript'|'subscript'|'bold'|'underline'|'color'|'background'|'font-size';
export function styledText(text:string,marks:readonly InlineTextMark[]=[],markdown=false){
  let html=escapeHtml(text);
  const styles=marks.filter(m=>/^(?:(color|background):#[a-f0-9]{6}|font-size:(?:[89]|[1-6]\d|7[0-2])px)$/i.test(m));
  if(marks.includes('bold'))html=markdown?'**'+html+'**':'<strong>'+html+'</strong>';
  if(marks.includes('italic'))html=markdown?'*'+html+'*':'<em>'+html+'</em>';
  if(marks.includes('strike'))html=markdown?'~~'+html+'~~':'<s>'+html+'</s>';
  if(marks.includes('superscript'))html='<sup>'+html+'</sup>';
  if(marks.includes('subscript'))html='<sub>'+html+'</sub>';
  if(marks.includes('underline'))html='<u>'+html+'</u>';
  if(styles.length)html='<span style="'+styles.join(';')+'">'+html+'</span>';
  return html;
}

// Editor offsets count the TeX source. Search treats each rendered equation as one opaque object.
export function sliceNodes(nodes:Nodes,start:number,end:number,visual=false){
  const result:InlineNode[]=[];
  let pos=0;
  for(const n of nodes){
    if(pos>=end)break;
    const len=n.kind==='text'?n.text.length:visual?1:serialize([n]).length;
    const a=Math.max(0,start-pos),b=Math.min(len,end-pos);
    if(a<b){
      if(n.kind==='math'){
        if(a||b<len)throw new Error('Select the whole equation or leave it outside the selection.');
        result.push(n);
      }else result.push({...n,text:n.text.slice(a,b)});
    }
    pos+=len;
  }
  return result;
}
export function joinNodes(nodes:Nodes){
  const result:InlineNode[]=[];
  for(const n of nodes){
    const prev=result.at(-1);
    if(n.kind==='text'&&prev?.kind==='text'&&String(n.marks??[])===String(prev.marks??[]))
      result[result.length-1]={...prev,text:prev.text+n.text};
    else result.push(n);
  }
  return result;
}
export function formatRange(nodes:Nodes,start:number,end:number,format:Format,color?:string,size?:number){
  const mid=sliceNodes(nodes,start,end);
  const text=mid.filter(n=>n.kind==='text');
  if(!text.length)throw new Error('Select some text first.');
  const paint=format==='background'||format==='color';
  if(paint&&color&&!/^#[a-f0-9]{6}$/i.test(color))throw new Error('Invalid color.');
  const sizing=format==='font-size';
  if(sizing&&size!==undefined&&(!Number.isInteger(size)||size<8||size>72))throw new Error('Invalid font size.');
  const mark=(sizing?'font-size:'+size+'px':paint?format+':'+color:format) as InlineTextMark;
  const remove=sizing?size===undefined:paint?!color:text.every(n=>n.marks?.includes(mark));
  const changed=mid.map(n=>{
    if(n.kind!=='text')return n;
    const opposite=format==='superscript'?'subscript':format==='subscript'?'superscript':null;
    const marks=(n.marks??[]).filter(m=>m!==opposite&&m.split(':')[0]!==format);
    if(!remove)marks.push(mark);
    return {...n,marks};
  });
  return joinNodes([...sliceNodes(nodes,0,start),...changed,...sliceNodes(nodes,end,Infinity)]);
}

// Keep unchanged runs and inherit the local style for text typed inside a run.
export function retainStyles(old:Nodes,next:Nodes):Nodes{
  if(!old.some(n=>n.kind==='text'&&n.marks?.length))return next;
  const a=serialize(old),b=serialize(next);
  if(a===b)return old;
  let l=0,r=0;
  while(l<a.length&&a[l]===b[l])l++;
  while(r<Math.min(a.length,b.length)-l&&a[a.length-r-1]===b[b.length-r-1])r++;
  for(const nodes of [old,next]){
    let pos=0;
    const size=serialize(nodes).length;
    for(const node of nodes){
      const end=pos+serialize([node]).length;
      if(node.kind==='math'){
        if(pos<l&&l<end)l=pos;
        if(pos<size-r&&size-r<end)r=size-end;
      }
      pos=end;
    }
  }
  const prefix=sliceNodes(old,0,l),tail=sliceNodes(old,a.length-r,Infinity);
  const sample=sliceNodes(old,l,a.length-r)[0]??prefix.at(-1)??tail[0];
  const mid=sliceNodes(next,l,b.length-r).map(n=>n.kind==='text'&&sample?.kind==='text'&&sample.marks?{...n,marks:sample.marks}:n);
  return joinNodes([...prefix,...mid,...tail]);
}
