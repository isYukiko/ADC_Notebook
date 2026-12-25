import type {DesktopBlockView as Block,DesktopCommandResult as Reply,DesktopViewState as State} from './desktop-session';
import type {DocumentFrames} from './document-frames';
import type {GridResult} from '../tables/engineering';

export type Base={project:string;document:string;revision:number};
type Frame=NonNullable<DocumentFrames['current']>;
type MapPatch<T>=[string,T|null][];
type TablePatch={
  rows:[number,NonNullable<Block['rows']>[number]][];
  numbers:MapPatch<GridResult['numbers'][string]>;
  display:MapPatch<string>;fills:MapPatch<string>;math:MapPatch<string>;
  styles?:MapPatch<NonNullable<Block['cellStyles']>[string]>;
};
type Single={section:number;index:number;block:Block;token?:number;table?:TablePatch};
type Section=State['sections'][number];
type Structure={sections:(Omit<Section,'blocks'>&{blocks:(Block|string)[]})[];outline:State['outline'];
  files:State['files'];renderTokens:State['renderTokens']};
export type Change=Omit<Reply,'state'>&{
  base:Base;
  meta:Omit<State,'sections'|'outline'|'files'|'renderTokens'|'toolboxTags'>;
  patch:Single|Structure;
};

function changed<T>(from:Record<string,T>,to:Record<string,T>,only?:string):MapPatch<T>{
  if(from===to)return [];
  if(only!==undefined)return from[only]===to[only]?[]:[[only,to[only]??null]];
  const out:MapPatch<T>=[];
  for(const key in to)if(from[key]!==to[key])out.push([key,to[key]!]);
  for(const key in from)if(!Object.hasOwn(to,key))out.push([key,null]);
  return out;
}

// Same-size grids can share unchanged rows. Deletions must be explicit,
// including a formula output, fill or rendered equation that has disappeared.
function single(section:number,index:number,prior:Block,next:Block,token?:number,cell?:string):Single{
  const a=prior.computed,b=next.computed;
  if(!a||!b||!prior.rows||!next.rows||prior.rows.length!==next.rows.length||
      prior.headers?.length!==next.headers?.length)return {section,index,block:next,token};
  const {rows,computed,cellMath,cellStyles,...block}=next;
  const table:TablePatch={
    rows:[],math:changed(prior.cellMath??{},cellMath??{}),
    styles:cellStyles&&changed(prior.cellStyles??{},cellStyles),
    numbers:changed(a.numbers,b.numbers,a.display===b.display&&a.fills===b.fills?cell:undefined),
    display:changed(a.display,b.display),fills:changed(a.fills,b.fills)
  };
  for(let i=0;i<rows.length;i++){
    const prev=prior.rows[i]!,row=rows[i]!;
    if(prev===row||prev.length===row.length&&row.every((c,j)=>c.id===prev[j]!.id&&c.text===prev[j]!.text))continue;
    table.rows.push([i,row]);
  }
  return {section,index,block,table,token};
}

export function packChange(base:Base,prior:Frame,current:Frame|undefined,result:Reply,cell?:string):Reply|Change{
  const {state,...flags}=result;
  if(!result.ok||!current||current.sections!==state.sections||state.layout.activeView!=='document'||
    base.document!==prior.doc.id||base.revision!==prior.doc.revision||base.project!==prior.doc.projectId||
    state.activeProjectId!==base.project||state.activeDocumentId!==base.document||
    current.doc.revision!==base.revision+1)return result;
  const {sections,outline,files,renderTokens,toolboxTags,...meta}=state;
  const change=current.change;
  if(change&&change.from.deref()===prior.doc){
    const {section,index}=change;
    const next=sections[section]!.blocks[index]!;
    const prev=prior.sections[section]!.blocks[index]!;
    if(prev.id!==next.id)return result;
    return {...flags,base,meta,patch:single(section,index,prev,next,renderTokens?.[next.id],cell)};
  }
  // Keep order, captions, references and moved blocks authoritative. Only
  // reuse views proven unchanged by identity, never by a matching ID alone.
  const order=sections.map(({blocks,...heading})=>({...heading,blocks:blocks.map(block=>{
    const at=prior.locations.get(block.id);
    return at&&prior.sections[at.section]!.blocks[at.index]===block?block.id:block;
  })}));
  return {...flags,base,meta,patch:{sections:order,outline,files,renderTokens}};
}
