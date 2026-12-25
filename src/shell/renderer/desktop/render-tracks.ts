import type {ViewBlock} from './contracts.js';

// Remove stale tracks first so deleting a row never detaches its surviving neighbours.
export function syncTracks(parent:HTMLElement,nodes:HTMLElement[]){
  const keep=new Set<Element>(nodes);
  for(const node of Array.from(parent.children))if(!keep.has(node))node.remove();
  let cursor=parent.firstElementChild;
  for(const node of nodes){
    if(node!==cursor)parent.insertBefore(node,cursor);
    cursor=node.nextElementSibling;
  }
}

// The unchanged axis provides a stable cell ID for each surviving track.
// Headers are strings and follow the corresponding column in the first body row.
export function priorTracks(previous:ViewBlock,next:ViewBlock){
  const rows=previous.rows!,cols=previous.headers!;
  const vertical=rows.length!==next.rows!.length;
  const horizontal=cols.length!==next.headers!.length;
  if(vertical===horizontal)return;
  const ids=(body:NonNullable<ViewBlock['rows']>)=>vertical
    ?body.map(row=>row[0]!.id):body[0]?.map(cell=>cell.id)??[];
  const before=ids(rows),after=ids(next.rows!);
  const index=new Map(before.map((id,i)=>[id,i]));
  if(index.size!==before.length||new Set(after).size!==after.length)return;
  const tracks=after.map(id=>index.get(id));
  return {
    row:(i:number)=>vertical&&i>=0?tracks[i]:i,
    col:(i:number)=>horizontal&&after.length?tracks[i]:i,
  };
}
