import {randomUUID} from 'node:crypto';
import type {Block,BlockId,Document,DocumentId,DocumentPatch,Project,Section,SectionId,SectionLevel,TransactionRecord} from '../contracts';
import {applyDocumentPatch} from '../outline/transaction-undo';
import {remapEquations} from '../editor/equation-refs';

type Entry={section:Section;block?:Block};
export interface TagClip {
  source:Document;
  entries:Entry[];
  cut:boolean;
  ids:string[];
}

// Normalize to reading order and include a selected heading's whole subtree exactly once.
export function collectTags(source:Document,ids:string[],cut:boolean):TagClip {
  const wanted=new Set(ids),entries:Entry[]=[];
  function visit(id:SectionId,inherited=false){
    const section=source.sections[id]!;
    const include=wanted.delete(id)||inherited;
    if(include)entries.push({section});
    for(const key of section.blockIds){
      if(wanted.delete(key)||include){
        const block=source.blocks[key]!;
        entries.push({section,block});
      }
    }
    section.childSectionIds.forEach(child=>visit(child,include));
  }
  source.rootSectionIds.forEach(id=>visit(id));
  if(wanted.size||!entries.length)throw Error('Select tags in the current document.');
  return {source,entries,cut,ids};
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
  // Remove children first. Inverse operations recreate parents before their contents.
  for(const {section,block} of entries.slice().reverse()){
    const sectionId=section.id;
    if(block){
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
}

/** Delete the exact set shown in the confirmation, in one undoable operation. */
export function deleteTags(doc:Document,ids:string[]){
  const {entries}=collectTags(doc,ids,false);
  if(entries.length!==new Set(ids).size)
    throw Error('The selected section changed. Select the tags again.');
  const change=new Change(doc);
  remove(change,entries);
  return change.finish(randomUUID() as TransactionRecord['id'],'Delete tags');
}

export function pasteTags(project:Project,target:Document,clip:TagClip,at?:string,after?:string,drop?:{index:number}|{heading:true}){
  const {source,cut,entries}=clip;
  const same=source.id===target.id&&source.projectId===project.id;
  if(cut&&source.projectId!==project.id)throw Error('Cut and paste within the same project. The original tags are unchanged.');
  if(cut&&project.documents[source.id]!==source)
    throw Error('The source document changed. Select and cut the tags again.');
  const change=new Change(target);
  const origin=cut?(same?change:new Change(source)):undefined;
  if(origin)remove(origin,entries);
  const root=at?change.doc.sections[at as SectionId]:undefined;
  if(at&&!root)throw Error('Choose a destination outside the cut selection.');
  if(after&&!root?.blockIds.includes(after as BlockId))throw Error('Choose a destination outside the cut selection.');
  const blockIds=new Map<BlockId,BlockId>(),sectionIds=new Map<SectionId,SectionId>();
  for(const {section,block} of entries){
    if(block){
      const files=block.kind==='simulation'?block.fileRefs.map(r=>r.fileId):'fileId' in block?[block.fileId]:[];
      if(files.some(id=>!(block.kind==='script'&&!id)&&!project.files[id]))throw Error('Paste file-backed tags within the original project.');
      blockIds.set(block.id,cut?block.id:randomUUID() as BlockId);
    }else sectionIds.set(section.id,cut?section.id:randomUUID() as SectionId);
  }
  const depths=new Map<SectionId,number>();
  let maxDepth=1;
  for(const {section,block} of entries)if(!block){
    const depth=1+(section.parentSectionId?depths.get(section.parentSectionId)??0:0);
    depths.set(section.id,depth);maxDepth=Math.max(maxDepth,depth);
  }
  let anchor=root;
  while(anchor&&anchor.level+maxDepth-1>4)anchor=change.doc.sections[anchor.parentSectionId!];
  const parent=anchor?.parentSectionId??null;
  const siblings=parent?change.doc.sections[parent]!.childSectionIds:change.doc.rootSectionIds;
  let next=anchor?siblings.indexOf(anchor.id)+1:siblings.length;
  let dest=root?.id,position=after?root!.blockIds.indexOf(after as BlockId)+1:root?.blockIds.length??0;
  if (drop && 'index' in drop) position=drop.index;
  const inserted:string[]=[];
  for(const {section,block} of entries){
    if(!block){
      const nested=section.parentSectionId&&sectionIds.get(section.parentSectionId);
      const parentSectionId=nested||parent;
      const level=drop && 'heading' in drop ? section.level : (parentSectionId?change.doc.sections[parentSectionId]!.level+1:1) as SectionLevel;
      dest=sectionIds.get(section.id)!;
      change.insertSection({...section,id:dest,documentId:target.id,level,parentSectionId,blockIds:[],childSectionIds:[]},
        nested?change.doc.sections[nested]!.childSectionIds.length:next++);
      if(!nested)inserted.push(dest);
      position=0;
      continue;
    }
    if(!dest){
      dest=randomUUID() as SectionId;
      change.insertSection({id:dest,documentId:target.id,parentSectionId:null,level:1,title:[{kind:'text',text:'Notes'}],
        blockIds:[],childSectionIds:[],revision:1,tags:{labels: []}},next++);
    }
    const id=blockIds.get(block.id)!;
    let copy:Block={...remapEquations(block,blockIds),id};
    if(!cut){
      copy={...copy,revision:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
      if(copy.kind==='table')copy={...copy,rows:copy.rows.map(row=>row.map(cell=>({...cell,id:randomUUID()})))};
    }
    if(copy.kind==='reference'&&copy.targetDocumentId===source.id&&blockIds.has(copy.targetBlockId))
      copy={...copy,targetDocumentId:target.id,targetBlockId:blockIds.get(copy.targetBlockId)!};
    change.apply({op:'insert_block',sectionId:dest,index:position,block:copy},
      {op:'delete_block',sectionId:dest,index:position,blockId:id,removedBlock:copy});
    if(!sectionIds.has(section.id))inserted.push(id);
    position++;
  }
  const tx=randomUUID() as TransactionRecord['id'];
  const pair=origin&&origin!==change?origin.finish(tx,'Move tags',target.id):undefined;
  return {result:change.finish(tx,cut?'Move tags':'Paste tags',pair?.document.id),pair,inserted};
}

/** A drag uses a private selection, leaving any existing clipboard intact. */
export function dragBlocks(project:Project, doc:Document, ids:string[], section:string, index:number, copy:boolean) {
  const target=doc.sections[section as SectionId];
  if (!target || !Number.isInteger(index) || index<0 || index>target.blockIds.length)
    throw Error('Drop on a valid section.');
  const clip=collectTags(doc,ids,!copy);
  const selected=new Set(ids);
  if (clip.entries.some(e=>!e.block))
    throw Error('Select only content blocks.');
  // The pointer describes a gap in the original list, before removal.
  if (!copy) {
    const kept=target.blockIds.filter(id=>!selected.has(id));
    index-=target.blockIds.slice(0,index).filter(id=>selected.has(id)).length;
    const order=[...kept.slice(0,index),...clip.entries.map(e=>e.block!.id),...kept.slice(index)];
    if (order.length===target.blockIds.length && order.every((id,i)=>id===target.blockIds[i])) return;
  }
  return pasteTags(project,doc,clip,section,undefined,{index});
}
