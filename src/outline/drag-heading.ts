import type {BlockId, Document, Section, SectionId} from '../contracts';

type Token={heading:Section}|{block:BlockId};

function flatten(doc:Document, skip?:ReadonlySet<SectionId>){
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

export function withoutHeadings(doc:Document,ids:ReadonlySet<SectionId>,newId:()=>SectionId){
  const {tags,intro}=flatten(doc,ids);
  return rebuild(doc,tags,intro,newId);
}

// Split at the source paragraph, before any following body or nested heading.
// The caller replaces the source with its prefix and puts the suffix in the new section.
export function splitAtParagraph(doc:Document,source:BlockId,heading:Section,newId:()=>SectionId){
  const {tags,intro}=flatten(doc);
  const at=tags.findIndex(token=>'block' in token&&token.block===source);
  if(at<0)throw new Error('Unknown paragraph');
  tags.splice(at+1,0,{heading});
  return rebuild(doc,tags,intro,newId);
}

// The drop boundary is the next tag, or null at the end of the document.
// Flatten first so a heading can split the block list of any other section.
export function dragHeading(doc:Document,source:SectionId,before:string|null,folded:boolean,newId:()=>SectionId, normalize=false){
  const {tags,intro}=flatten(doc);
  const start=tags.findIndex(t=>'heading' in t&&t.heading.id===source);
  const at=before===null?tags.length:tags.findIndex(t=>('heading' in t?t.heading.id:t.block)===before);
  if(start<0||at<0)throw new Error('Unknown heading or drop target');
  let end=start+1;
  if(folded){
    while(end<tags.length){
      const t=tags[end]!;
      if('heading' in t&&t.heading.level<=doc.sections[source]!.level)break;
      end++;
    }
  }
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
