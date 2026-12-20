import type {Block, BlockId, Document, DocumentPatch, InlineNode, SectionId} from '../contracts';
import {cellText, editTableCells, type CellEdit} from '../tables';
import {serialize, tokenize, type InlineNode as MathInlineNode} from '../math';
import {parseRichTextInput} from './inline-host';
import {joinNodes, sliceNodes} from './text-format';

export interface TextHit {id:string; start:number; value:string; row?:number; col?:number}

function searchableCell(source: string) {
  if (!source.includes('$')) return source;
  return tokenize(source, 'body').nodes.map(node => node.kind === 'text'
    ? node.text : '\uFFFC'.repeat(serialize([node]).length)).join('');
}

/** Validate every hit against one snapshot before committing any changes. */
export function planReplacement(doc: Document, hits: readonly TextHit[], replacement: string, timestamp: string):
  {error: string} | {operations: DocumentPatch[]; inverseOperations: DocumentPatch[]} {
  const stale = () => ({error: 'Text changed. Find again before replacing.'} as const);
  const operations:DocumentPatch[]=[],inverseOperations:DocumentPatch[]=[];
  const groups=new Map<string,TextHit[]>();
  for(const hit of hits){
    if (!Number.isSafeInteger(hit.start) || hit.start < 0 || typeof hit.value !== 'string') return stale();
    if (hit.row !== undefined || hit.col !== undefined) {
      if (!Number.isInteger(hit.row) || !Number.isInteger(hit.col) ||
          doc.blocks[hit.id as BlockId]?.kind !== 'table') return stale();
    }
    const key=JSON.stringify([hit.id,hit.row,hit.col]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(hit);
  }
  const tables = new Map<BlockId, CellEdit[]>();
  const changed=new Map<BlockId,Block>();
  for(const group of groups.values()){
    const {id,row,col}=group[0]!;
    const sec=doc.sections[id as SectionId];
    const block=doc.blocks[id as BlockId];
    const nodes=sec?.title??(block?.kind==='paragraph'||block?.kind==='conclusion'?block.nodes:undefined);
    const source=nodes?nodes.map(n=>n.kind==='text'?n.text:'\uFFFC').join(''):
      block?.kind==='code'?block.code:block?.kind==='table'&&row!==undefined&&col!==undefined?
        cellText(block,row,col):undefined;
    if(source===undefined)return stale();
    const searchable = block?.kind === 'table' ? searchableCell(source) : source;
    let cursor=0,text='';
    const parts:InlineNode[]=[];
    for(const {start,value} of group.sort((a,b)=>a.start-b.start)){
      if(start<cursor||!value||!searchable.startsWith(value,start)||value.includes('\uFFFC'))return stale();
      text+=source.slice(cursor,start)+replacement;
      if(nodes){
        parts.push(...sliceNodes(nodes,cursor,start,true));
        const sample=sliceNodes(nodes,start,start+value.length,true)[0];
        if(replacement&&sample?.kind==='text')parts.push({...sample,text:replacement});
      }
      cursor=start+value.length;
    }
    text+=source.slice(cursor);
    if (text === source) continue;
    if(nodes){
      const nextNodes=joinNodes([...parts,...sliceNodes(nodes,cursor,Infinity,true)]);
      const field=sec?'title':block?.kind==='conclusion'?'conclusion':'body';
      if(parseRichTextInput(serialize(nextNodes as unknown as MathInlineNode[]),field).hasErrors||replacement.includes('$'))
        return {error: 'Replacement must be plain text without math delimiters.'} as const;
      const op={op:'update_inline' as const,hostId:(sec?.id??block!.id),field,previousNodes:nodes,nextNodes} as const;
      operations.push(op);
      inverseOperations.push({...op,previousNodes:nextNodes,nextNodes:nodes});
    }else if(block?.kind==='code')changed.set(block.id,{...block,code:text});
    else if(block?.kind==='table'&&row!==undefined&&col!==undefined) {
      const edits = tables.get(block.id) ?? [];
      edits.push({row, col, text});
      tables.set(block.id, edits);
    } else return stale();
  }
  for (const [id, edits] of tables) {
    const block = doc.blocks[id];
    if (block?.kind !== 'table') return stale();
    const updated = editTableCells(block, edits);
    if (!updated) return stale();
    changed.set(id, updated);
  }
  for(const [blockId,block] of changed){
    const previousBlock=doc.blocks[blockId]!;
    const nextBlock={...block,updatedAt:timestamp,revision:previousBlock.revision+1};
    operations.push({op:'update_block',blockId,previousBlock,nextBlock});
    inverseOperations.push({op:'update_block',blockId,previousBlock:nextBlock,nextBlock:previousBlock});
  }
  return {operations, inverseOperations};
}
