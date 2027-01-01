import {annotation} from '../tags/identity';
import type {Block,BlockId,Document,InlineNode,ParagraphBlock} from '../contracts';

// Export the visible field name, never the input hint or a synthesized value.
export function exportParagraphNodes(block:ParagraphBlock):readonly InlineNode[]{
  const name=annotation(block)?.name.trim();
  if(!name)return block.nodes;
  return [{kind:'text',text:name+(block.nodes.length?': ':'')},...block.nodes];
}

export type AnnotationRow={block:ParagraphBlock;name:string;span:number}[];
// Twelfths encode thirds, halves and the legacy quarter widths exactly.
export function* printGroups(doc:Document,ids:readonly BlockId[]):Generator<Block|AnnotationRow[]>{
  let rows:AnnotationRow[]=[],used=0;
  for(const id of ids){
    const block=doc.blocks[id];
    if(!block)continue;
    const field=annotation(block);
    if(block.kind==='paragraph'&&field){
      const span=Math.round(field.width*12/100);
      if(!rows.length||used+span>12){rows.push([]);used=0}
      rows.at(-1)!.push({block,span,name:field.name});
      used+=span;
    }else{
      if(rows.length){yield rows;rows=[]}
      yield block;
    }
  }
  if(rows.length)yield rows;
}
