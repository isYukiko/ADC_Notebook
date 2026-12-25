// Replay keystrokes made while a field was waiting for an undo/redo reply.
// Each draft burst replaces a range in the previous string. Translate its
// endpoints across the history edit before applying it to the new base.
type Point=EditorFocus.Point;
type Chunk={value:string;before?:Point;after?:Point};

function difference(from:string,to:string,limit=from.length){
  let start=0,end=from.length,tail=to.length;
  while(start<limit&&start<tail&&from[start]===to[start])start++;
  while(end>start&&tail>start&&from[end-1]===to[tail-1]){end--;tail--}
  return {start,end,tail};
}

function offsets(from:string,to:string){
  const {start,end,tail}=difference(from,to);
  return (i:number)=>i<start?i:i>=end?i+tail-end:Math.min(i,tail);
}

function move(point:Point|undefined,map:(i:number)=>number){
  if(point?.mode==='Editing'){
    point.start=map(point.start);
    point.end=map(point.end);
  }
}

export function rebaseDraft(from:string,to:string,queue:Chunk[],live:{start:number;end:number}){
  let map=offsets(from,to);
  for(const step of queue){
    const next=step.value;
    const {start,end,tail}=difference(from,next,step.before?.mode==='Editing'?step.before.start:undefined);
    move(step.before,map);
    step.value=to.slice(0,map(start))+next.slice(start,tail)+to.slice(map(end));
    from=next;
    to=step.value;
    map=offsets(from,to);
    move(step.after,map);
  }
  return {value:to,start:map(live.start),end:map(live.end)};
}
