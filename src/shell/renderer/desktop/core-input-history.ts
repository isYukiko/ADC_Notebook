import type {DraftField} from './core-history-log.js';

type Range={start:number;end:number;direction:'forward'|'backward'|'none'};
type Sample=Range & {value:string};
type Step={id:string;before:Sample;after:Sample};

export function sample(el:DraftField):Sample{
  return {value:el.value,start:el.selectionStart??0,end:el.selectionEnd??0,direction:el.selectionDirection??'none'};
}

// A renderer burst can outlive a background draft flush. Its ID is local to
// this field and never used as a document ID or stored in the file.
let epoch=0;
export function breakInput(){epoch++}

export class InputGroups {
  private last?:{epoch:number;type:string;end:number;time:number;id:string};
  next(type:string,before:Range,after:Range,time=performance.now()){
    const last=this.last;
    const continuous=type==='insertText'||type==='deleteContentBackward'||type==='deleteContentForward';
    const id=continuous&&last?.type===type&&last.epoch===epoch&&time-last.time<1000&&
      last.end===before.start&&before.start===before.end?last.id:crypto.randomUUID();
    this.last={epoch,type,end:after.end,time,id};
    return id;
  }
}

// Keep only one fine-grained cell history, for the lifetime of its editor.
// The document sees a single replace operation for that editing session.
class CellSession {
  readonly id=crypto.randomUUID();
  private readonly past:Step[]=[];
  private readonly future:Step[]=[];
  private bytes=0;
  constructor(readonly field:DraftField,readonly canUndoBefore:boolean){}
  private size(step:Step){return 2*(step.before.value.length+step.after.value.length)}
  push(id:string,before:Sample,after:Sample){
    this.future.length=0;
    const last=this.past.at(-1);
    if(last?.id===id){
      this.bytes-=this.size(last);
      before=last.before;
      this.past.pop();
    }
    if(before.value===after.value)return;
    const step={id,before,after};
    this.bytes+=this.size(step);
    this.past.push(step);
    while(this.past.length>1&&(this.past.length>200||this.bytes>4*1024*1024))
      this.bytes-=this.size(this.past.shift()!);
  }
  get canUndo(){return this.past.length>0}
  get canRedo(){return this.future.length>0}
  replay(direction:EditorCommands.Direction){
    const undo=direction==='undo';
    const step=(undo?this.past:this.future).pop();
    if(!step)return false;
    const point=undo?step.before:step.after;
    (undo?this.future:this.past).push(step);
    this.bytes+=(undo?-1:1)*this.size(step);
    const el=this.field;
    el.value=point.value;
    el.setSelectionRange(point.start,point.end,point.direction);
    el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:undo?'historyUndo':'historyRedo'}));
    return true;
  }
}

let session:CellSession|undefined;
export function cellSession(field:DraftField,canUndoBefore:boolean){
  if(session?.field!==field)session=new CellSession(field,canUndoBefore);
  return session;
}
export function leaveCell(field:DraftField){
  if(session?.field===field)session=undefined;
}
export function activeCellHistory(){
  if(session?.field===document.activeElement)return session;
}

// Invalid inline math cannot enter the document history. Keep its correction
// local to the live editor so Undo never reaches a preceding valid Tag.
const rejected=new WeakMap<DraftField,()=>void>();
const retry=new WeakMap<DraftField,()=>void>();
export function invalidateDraft(field:DraftField){
  rejected.delete(field);
  retry.delete(field);
}
export function rejectDraft(field:DraftField,prior:Sample){
  const bad=sample(field);
  const restore=(to:Sample)=>{
    invalidateDraft(field);
    field.value=to.value;
    field.setSelectionRange(to.start,to.end,to.direction);
    field.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertReplacementText'}));
  };
  rejected.set(field,()=>{
    restore(prior);
    retry.set(field,()=>restore(bad));
  });
}
export function draftReplay(direction:EditorCommands.Direction){
  const active=document.activeElement;
  if(active instanceof HTMLInputElement||active instanceof HTMLTextAreaElement)
    return (direction==='undo'?rejected:retry).get(active);
}
