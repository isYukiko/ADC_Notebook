import type {Change,Base} from '../../view-change';
import type {DesktopCommandResultLike as Result,DesktopViewStateLike as State,ViewBlock} from './contracts.js';

type Snapshot=Readonly<Omit<State,'layout'|'statusBar'>> & Pick<State,'layout'|'statusBar'>;
export const localChanges=new WeakMap<State,{before:State["sections"];block:ViewBlock;previous:ViewBlock}>();

export function revision(state?:Snapshot|null):Base|undefined{
  const project=state?.activeProjectId,document=state?.activeDocumentId;
  if(!state||!project||!document||state.layout.activeView!=='document')return;
  const revision=state.documents.find(d=>d.id===document)?.revision;
  if(revision!==undefined)return {project,document,revision};
}

function apply<T>(source:Record<string,T>|undefined,entries:[string,T|null][]){
  if(!entries.length)return source;
  const map={...source};
  for(const [key,value] of entries)if(value===null)delete map[key];else map[key]=value;
  return map;
}

// Materialize a regular command response before it reaches the ownership
// check. Never mutate the snapshot while its DOM or caret is still live.
export function materialize(current:Snapshot,wire:Change):Result|undefined{
  // The bridge clones readonly controller arrays into renderer-owned arrays.
  const {base,meta,patch,...result}=wire;
  const owner=revision(current);
  if(!owner||owner.document!==base.document||owner.project!==base.project||owner.revision!==base.revision)return;
  if('sections' in patch){
    const byId=new Map(current.sections.flatMap(s=>s.blocks.map(b=>[b.id,b] as const)));
    const sections=[];
    for(const section of patch.sections){
      const blocks=[];
      for(const value of section.blocks){
        const block=typeof value==='string'?byId.get(value):value;
        if(!block)return;
        blocks.push(block);
      }
      sections.push({...section,blocks});
    }
    return {...result,state:{...current,...meta,...patch,sections} as unknown as State};
  }
  const {section,index,table}=patch;
  const old=current.sections[section],previous=old?.blocks[index];
  if(!old||!previous||previous.id!==patch.block.id)return;
  let block=patch.block as ViewBlock;
  if(table){
    const a=previous.computed;
    if(!a||!previous.rows||previous.kind!=='table')return;
    const rows=table.rows.length?previous.rows.slice():previous.rows;
    for(const [i,row] of table.rows)rows[i]=row as typeof rows[number];
    block={...block,rows,computed:{numbers:apply(a.numbers,table.numbers)!,
      display:apply(a.display,table.display)!,fills:apply(a.fills,table.fills)!},
      cellMath:apply(previous.cellMath,table.math),cellStyles:table.styles&&apply(previous.cellStyles??{},table.styles)};
  }
  const sections=current.sections.slice(),blocks=old.blocks.slice();
  blocks[index]=block;
  sections[section]={...old,blocks};
  const renderTokens={...current.renderTokens};
  if(patch.token===undefined)delete renderTokens[block.id];else renderTokens[block.id]=patch.token;
  const state={...current,...meta,sections,renderTokens} as unknown as State;
  localChanges.set(state,{before:current.sections,block,previous});
  return {...result,state};
}
