import type {Block, BlockId, Document, DocumentPatch, Section, SectionId} from '../contracts';

export type Token={heading:Section}|{block:BlockId};
type Gap={before:string|null}|{after:string|null;subtree?:boolean};

export function flattenTags(doc:Document, skip?:ReadonlySet<SectionId>){
  const tags:Token[]=[];
  let intro:Section|undefined;
  function visit(id:SectionId){
    const s=doc.sections[id]!;
    if(s.preamble)intro=s;
    else if(!skip?.has(id))tags.push({heading:s});
    for(const block of s.blockIds)tags.push({block});
    s.childSectionIds.forEach(visit);
  }
  doc.rootSectionIds.forEach(visit);
  return {tags,intro};
}

function branchEnd(tags:readonly Token[],start:number){
  const first=tags[start]!;
  let end=start+1;
  if('heading' in first)while(end<tags.length){
    const next=tags[end]!;
    if('heading' in next&&next.heading.level<=first.heading.level)break;
    end++;
  }
  return end;
}

// The pointer identifies the next tag. Clipboard anchors identify the preceding
// surviving tag, even when cutting removed other items before the destination.
function gapIndex(tags:readonly Token[],gap:Gap){
  const id='before' in gap?gap.before:gap.after;
  if(id===null)return 'before' in gap?tags.length:0;
  const i=tags.findIndex(t=>('heading' in t?t.heading.id:t.block)===id);
  if(i<0)throw Error('The insertion point is no longer available.');
  return 'before' in gap?i:gap.subtree?branchEnd(tags,i):i+1;
}

export function insertTagSequence(doc:Document,gap:Gap,items:readonly Token[],added:ReadonlyMap<BlockId,Block>,newId:()=>SectionId){
  const {tags,intro}=flattenTags(doc);
  const at=gapIndex(tags,gap);
  const next=rebuild(doc,tags.slice(0,at).concat(items,tags.slice(at)),intro,newId);
  // Replay ownership first, then the new blocks. Undo in reverse order.
  const sections={...next.sections};
  const operations:DocumentPatch[]=[],inverseOperations:DocumentPatch[]=[];
  if(added.size)for(const section of Object.values(next.sections)){
    const kept=section.blockIds.filter((id,index)=>{
      const block=added.get(id);
      if(!block)return true;
      operations.push({op:'insert_block',sectionId:section.id,index,block});
      inverseOperations.push({op:'delete_block',sectionId:section.id,index,blockId:id,removedBlock:block});
      return false;
    });
    if(kept.length!==section.blockIds.length)sections[section.id]={...section,blockIds:kept};
  }
  operations.unshift({op:'reorder_headings',sections,rootSectionIds:next.rootSectionIds});
  inverseOperations.reverse().push({op:'reorder_headings',sections:doc.sections,rootSectionIds:doc.rootSectionIds});
  const document=added.size?{...next,blocks:{...doc.blocks,...Object.fromEntries(added)}}:next;
  return {document,operations,inverseOperations};
}

export function withoutHeadings(doc:Document,ids:ReadonlySet<SectionId>,newId:()=>SectionId){
  const {tags,intro}=flattenTags(doc,ids);
  return rebuild(doc,tags,intro,newId);
}

// Split at the source paragraph, before any following body or nested heading.
// The caller replaces the source with its prefix and puts the suffix in the new section.
export function splitAtParagraph(doc:Document,source:BlockId,heading:Section,newId:()=>SectionId){
  const {tags,intro}=flattenTags(doc);
  const at=tags.findIndex(token=>'block' in token&&token.block===source);
  if(at<0)throw new Error('Unknown paragraph');
  tags.splice(at+1,0,{heading});
  return rebuild(doc,tags,intro,newId);
}

// The drop boundary is the next tag, or null at the end of the document.
// Flatten first so a heading can split the block list of any other section.
export function dragHeading(doc:Document,source:SectionId,before:string|null,folded:boolean,newId:()=>SectionId, normalize=false){
  const {tags,intro}=flattenTags(doc);
  const start=tags.findIndex(t=>'heading' in t&&t.heading.id===source);
  const at=gapIndex(tags,{before});
  if(start<0)throw new Error('Unknown heading or drop target');
  const end=folded?branchEnd(tags,start):start+1;
  if(at>=start&&at<=end&&!normalize)return doc;
  const moved=tags.splice(start,end-start);
  const cut=at<start?at:at-moved.length;
  const ordered=tags.slice(0,cut).concat(moved,tags.slice(cut));
  return rebuild(doc,ordered,intro,newId);
}

function rebuild(doc:Document,ordered:Token[],intro:Section|undefined,newId:()=>SectionId){
  type Row=Section & {blockIds:BlockId[];childSectionIds:SectionId[]};
  const sections:Record<SectionId,Row>={},rootSectionIds:SectionId[]=[],stack:Row[]=[];
  let current:Row|undefined;
  function append(s:Section,parent?:Row){
    const row:Row={...s,parentSectionId:parent?.id??null,blockIds:[],childSectionIds:[]};
    (parent?.childSectionIds??rootSectionIds).push(s.id);
    sections[s.id]=row;
    return row;
  }
  for(const token of ordered){
    if('heading' in token){
      const s=token.heading;
      while(stack.length&&stack.at(-1)!.level>=s.level)stack.pop();
      current=append(s,stack.at(-1));
      stack.push(current);
    }else{
      current??=append(intro??{id:newId(),documentId:doc.id,level:1,title:[],preamble:true,
        parentSectionId:null,blockIds:[],childSectionIds:[],revision:0,tags:{labels: []}});
      current.blockIds.push(token.block);
    }
  }
  return {...doc,sections,rootSectionIds,revision:doc.revision+1,updatedAt:new Date().toISOString()};
}
