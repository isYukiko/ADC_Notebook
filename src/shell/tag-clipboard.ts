import {mergeableText} from '../tags/identity';
import {insertTagSequence, type Token, withoutHeadings} from '../outline/drag-heading';
import {randomUUID} from 'node:crypto';
import {isUnboundAttachment} from '../contracts/model';
import type {InlineNode,ParagraphBlock,Block,BlockId,Document,DocumentId,DocumentPatch,Project,Section,SectionId,TransactionRecord} from '../contracts';
import {applyDocumentPatch} from '../outline/transaction-undo';
import {remapEquations} from '../editor/equation-refs';

type Entry={section:Section;block?:Block;headingOnly?:true};
export interface TagClip {
  source:Document;
  entries:Entry[];
  cut:boolean;
  ids:string[];
  folded?:SectionId[];
}

// Freeze the selection in reading order. Folded headings include their entire
// subtree, while expanded headings leave their descendants selectable individually.
export function collectTags(source:Document,ids:string[],cut:boolean,headingOnly:readonly string[]=[],folded:readonly string[]=[]):TagClip {
  const wanted=new Set(ids),titles=new Set(headingOnly),entries:Entry[]=[];
  function visit(id:SectionId,inherited=false){
    const section=source.sections[id]!;
    const selected=wanted.delete(id);
    const title=selected&&!section.preamble&&titles.delete(id);
    const include=inherited||(selected&&!title);
    if(include)entries.push({section});
    else if(title)entries.push({section,headingOnly:true});
    for(const key of section.blockIds){
      if(wanted.delete(key)||include){
        const block=source.blocks[key]!;
        entries.push({section,block});
      }
    }
    section.childSectionIds.forEach(child=>visit(child,include));
  }
  source.rootSectionIds.forEach(id=>visit(id));
  if(titles.size)throw Error('The selected heading changed. Select the tags again.');
  if(wanted.size||!entries.length)throw Error('Select tags in the current document.');
  const closed=new Set(folded);
  return {source,entries,cut,ids,folded:entries.flatMap(e=>
    !e.block&&!e.headingOnly&&closed.has(e.section.id)?[e.section.id]:[])};
}

class Change {
  operations:DocumentPatch[]=[];
  inverse:DocumentPatch[]=[];
  doc:Document;
  constructor(readonly base:Document){this.doc=base}
  apply(op:DocumentPatch,undo:DocumentPatch){
    this.doc=applyDocumentPatch(this.doc,op);
    this.operations.push(op);this.inverse.push(undo);
  }
  insertSection(section:Section,index:number){
    const {id:sectionId,parentSectionId}=section;
    this.apply({op:'insert_section',section,parentSectionId,index},{op:'delete_section',sectionId,parentSectionId,index});
  }
  finish(id:TransactionRecord['id'],label:string,pairedDocumentId?:DocumentId){
    const timestamp=new Date().toISOString();
    const document={...this.doc,revision:this.base.revision+1,updatedAt:timestamp};
    const transaction:TransactionRecord={id,projectId:document.projectId,documentId:document.id,targetId:document.id,
      baseRevision:this.base.revision,resultRevision:document.revision,operations:this.operations,
      inverseOperations:this.inverse.reverse(),timestamp,label,pairedDocumentId,tagTransfer:true};
    return {document,transaction};
  }
}

function remove(change:Change,entries:Entry[]){
  const titles=new Set<SectionId>();
  // Remove children first. Inverse operations recreate parents before their contents.
  for(const {section,block,headingOnly} of entries.slice().reverse()){
    const sectionId=section.id;
    if(headingOnly){
      titles.add(sectionId);
    }else if(block){
      const index=section.blockIds.indexOf(block.id);
      change.apply({op:'delete_block',blockId:block.id,sectionId,index,removedBlock:block},
        {op:'insert_block',sectionId,index,block});
    }else{
      const parentSectionId=section.parentSectionId;
      const siblings=parentSectionId?change.base.sections[parentSectionId]!.childSectionIds:change.base.rootSectionIds;
      const index=siblings.indexOf(sectionId);
      change.apply({op:'delete_section',sectionId,parentSectionId,index},
        {op:'insert_section',section:{...section,blockIds:[],childSectionIds:[]},parentSectionId,index});
    }
  }
  // Reparent the remaining contents only after removing explicitly selected
  // blocks and branches at their original indices.
  if(titles.size){
    const next=withoutHeadings(change.doc,titles,()=>randomUUID() as SectionId);
    const order=(value:Document):DocumentPatch=>({op:'reorder_headings',sections:value.sections,rootSectionIds:value.rootSectionIds});
    change.apply(order(next),order(change.doc));
  }
}

/** Delete the exact set shown in the confirmation, in one undoable operation. */
export function deleteTags(doc:Document,ids:string[],headingOnly:readonly string[]=[]){
  const {entries}=collectTags(doc,ids,false,headingOnly);
  if(entries.length!==new Set(ids).size||entries.filter(e=>e.headingOnly).length!==headingOnly.length)
    throw Error('The selected section changed. Select the tags again.');
  const change=new Change(doc);
  remove(change,entries);
  return change.finish(randomUUID() as TransactionRecord['id'],'Delete tags');
}

// Split only text nodes. Delimiters, equations and formatting stay intact.
function paragraphs(nodes:readonly InlineNode[]){
  const parts:InlineNode[][]=[];
  let line:InlineNode[]=[];
  const finish=()=>{
    if(line.some(n=>n.kind==='math'||n.text.trim()))parts.push(line);
    line=[];
  };
  for(const node of nodes){
    if(node.kind==='math'){line.push(node);continue}
    node.text.split(/\r\n?|\n/).forEach((text,i)=>{
      if(i)finish();
      if(text)line.push({...node,text});
    });
  }
  finish();
  return parts;
}

export function reshapeText(doc:Document,ids:string[],action:'mergeText'|'splitText'){
  const {entries}=collectTags(doc,ids,false);
  const blocks=entries.map(({block})=>{
    if(block?.kind!=='paragraph')throw Error('Select only Text tags.');
    if(action==='mergeText'&&!mergeableText(block))throw Error('Annotation tags cannot be merged.');
    return block;
  });
  const first=blocks[0]!,section=entries[0]!.section;
  const merge=action==='mergeText';
  if(merge?blocks.length<2:blocks.length!==1)throw Error('Select the Text tags again.');
  const change=new Change(doc);
  const now=new Date().toISOString();
  const parts=merge?[blocks.flatMap((b,i):InlineNode[]=>i?[{kind:'text',text:'\n'},...b.nodes]:[...b.nodes])]:paragraphs(first.nodes);
  if(!merge&&parts.length<2)throw Error('Select a Text tag with multiple paragraphs.');
  const labels=merge?[...new Set(blocks.flatMap(b=>b.tags.labels))]:first.tags.labels;
  const next:ParagraphBlock={...first,nodes:parts[0]!,tags:{...first.tags,labels},revision:first.revision+1,updatedAt:now};
  const blockId=first.id;
  change.apply({op:'update_block',blockId,previousBlock:first,nextBlock:next},
    {op:'update_block',blockId,previousBlock:next,nextBlock:first});
  if(merge)remove(change,entries.slice(1));
  const index=section.blockIds.indexOf(blockId),sectionId=section.id;
  for(let i=1;i<parts.length;i++){
    const id=randomUUID() as BlockId;
    const block:ParagraphBlock={...first,id,nodes:parts[i]!,revision:1,createdAt:now,updatedAt:now};
    change.apply({op:'insert_block',sectionId,index:index+i,block},
      {op:'delete_block',sectionId,index:index+i,blockId:id,removedBlock:block});
  }
  return change.finish(randomUUID() as TransactionRecord['id'],merge?'Merge Text Tags':'Split by Paragraph');
}

export function pasteTags(project:Project,target:Document,clip:TagClip,at?:string,after?:string|null,drop?:{index:number;front?:boolean}|{before:string|null},rootLevel:1|2=1){
  const {source,cut,entries}=clip;
  const same=source.id===target.id&&source.projectId===project.id;
  if(cut&&source.projectId!==project.id)throw Error('Cut and paste within the same project. The original tags are unchanged.');
  if(cut&&project.documents[source.id]!==source)
    throw Error('The source document changed. Select and cut the tags again.');
  const change=new Change(target);
  const origin=cut?(same?change:new Change(source)):undefined;
  if(origin)remove(origin,entries);
  let root=at?change.doc.sections[at as SectionId]:undefined;
  // A surviving body block can acquire a different owner when its heading moves.
  if(origin===change&&at&&!root&&after&&target.sections[at as SectionId]?.blockIds.includes(after as BlockId))
    root=Object.values(change.doc.sections).find(section=>section.blockIds.includes(after as BlockId));
  if(at&&!root)throw Error('Choose a destination outside the cut selection.');
  if(after&&!root?.blockIds.includes(after as BlockId))throw Error('Choose a destination outside the cut selection.');
  const blockIds=new Map<BlockId,BlockId>(),sectionIds=new Map<SectionId,SectionId>();
  for(const {section,block} of entries){
    if(block){
      const files=block.kind==='simulation'?block.fileRefs.map(r=>r.fileId):'fileId' in block?[block.fileId]:[];
      if(!isUnboundAttachment(block)&&files.some(id=>!project.files[id]))throw Error('Paste file-backed tags within the original project.');
      blockIds.set(block.id,cut?block.id:randomUUID() as BlockId);
    }else if(!section.preamble)sectionIds.set(section.id,cut?section.id:randomUUID() as SectionId);
  }
  const selected=new Set(clip.ids),inserted:string[]=[];
  const items:Token[]=[],added=new Map<BlockId,Block>();
  for(const {section,block} of entries){
    if(!block){
      // A preamble represents leading blocks, not a numbered heading.
      if(section.preamble)continue;
      if(section.level<rootLevel||section.level>4)throw Error('Invalid heading level.');
      const id=sectionIds.get(section.id)!;
      items.push({heading:{...section,id,documentId:target.id}});
      if(selected.has(section.id))inserted.push(id);
      continue;
    }
    const id=blockIds.get(block.id)!;
    let copy:Block={...remapEquations(block,blockIds),id};
    if(!cut){
      copy={...copy,revision:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
      if(copy.kind==='table')copy={...copy,rows:copy.rows.map(row=>row.map(cell=>({...cell,id:randomUUID()})))};
    }
    if(copy.kind==='reference'&&copy.targetDocumentId===source.id&&blockIds.has(copy.targetBlockId))
      copy={...copy,targetDocumentId:target.id,targetBlockId:blockIds.get(copy.targetBlockId)!};
    items.push({block:id});
    added.set(id,copy);
    if(selected.has(block.id))inserted.push(id);
  }
  if(sectionIds.size){
    // Only legacy callers omit 'after' for a whole branch. null means immediately
    // below the heading. An actual block ID survives cuts before the destination.
    const gap=drop&&'before' in drop?drop:!root?{before:null}:
      {after:after??(root.preamble?null:root.id),subtree:after===undefined};
    const edit=insertTagSequence(change.doc,gap,items,added,()=>randomUUID() as SectionId);
    change.doc=edit.document;
    change.operations=change.operations.concat(edit.operations);
    change.inverse=change.inverse.concat(edit.inverseOperations.reverse());
  }else if(added.size){
    // Block-only transfers keep the incremental path for large documents.
    const dest=root?.id??randomUUID() as SectionId;
    if(!root)change.insertSection({id:dest,documentId:target.id,parentSectionId:null,level:1,preamble:true,
      title:[],blockIds:[],childSectionIds:[],revision:1,tags:{labels: []}},
      drop&&'index' in drop&&drop.front?0:change.doc.rootSectionIds.length);
    let position=drop&&'index' in drop?drop.index:after===null?0:
      after?root!.blockIds.indexOf(after as BlockId)+1:root?.blockIds.length??0;
    for(const [id,block] of added){
      change.apply({op:'insert_block',sectionId:dest,index:position,block},
        {op:'delete_block',sectionId:dest,index:position,blockId:id,removedBlock:block});
      position++;
    }
  }
  const insertedFolded=clip.folded?.flatMap(id=>sectionIds.get(id)??[]);
  const tx=randomUUID() as TransactionRecord['id'];
  const pair=origin&&origin!==change?origin.finish(tx,'Move tags',target.id):undefined;
  return {result:change.finish(tx,cut?'Move tags':'Paste tags',pair?.document.id),pair,inserted,insertedFolded};
}

/** A drag uses a private selection, leaving any existing clipboard intact. */
export function dragBlocks(project:Project, doc:Document, ids:string[], section:string, index:number, copy:boolean) {
  const target=doc.sections[section as SectionId];
  const first=doc.rootSectionIds[0];
  const front=!target&&section==='intro-'+doc.id&&(!first||!doc.sections[first]?.preamble);
  if ((!target&&!front)||!Number.isInteger(index)||index<0||index>(target?.blockIds.length??0))
    throw Error('Drop on a valid section.');
  const clip=collectTags(doc,ids,!copy);
  const selected=new Set(ids);
  if (clip.entries.some(e=>!e.block))
    throw Error('Select only content blocks.');
  // Create a missing preamble in the same transaction as the move or copy.
  if(!target)return pasteTags(project,doc,clip,undefined,undefined,{index,front:true});
  // The pointer describes a gap in the original list, before removal.
  if (!copy) {
    const kept=target.blockIds.filter(id=>!selected.has(id));
    index-=target.blockIds.slice(0,index).filter(id=>selected.has(id)).length;
    const order=[...kept.slice(0,index),...clip.entries.map(e=>e.block!.id),...kept.slice(index)];
    if (order.length===target.blockIds.length && order.every((id,i)=>id===target.blockIds[i])) return;
  }
  return pasteTags(project,doc,clip,section,undefined,{index});
}
