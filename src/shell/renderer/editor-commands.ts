// Classic script shared by the document and Extension editors.
namespace EditorCommands {
  export type Direction = 'undo' | 'redo';
  export type Change = () => void | boolean;
  type Step = { undo: Change; redo: Change; target?: HTMLElement };

  export function resolve(key: string, binding: (id: string) => string) {
    if (key === binding('Ctrl+Z')) return 'undo';
    if (key === binding('Ctrl+Y') || key === binding('Ctrl+Shift+Z')) return 'redo';
    if (key === binding('Ctrl+S')) return 'save';
    return undefined;
  }

  // Only capture the affected property or node position, including the final
  // state of a continuous drag, when the change is first undone.
  export function swap<T>(read: () => T, write: (value: T) => void): Change {
    let saved = read();
    return () => {
      const current = read();
      write(saved);
      saved = current;
    };
  }

  export function history(refresh: (canUndo: boolean, canRedo: boolean) => void) {
    type Cost = { group?: string; beforeBytes?: number; afterBytes?: number };
    type Entry = Step & Cost;
    const undo: Entry[] = [], redo: Entry[] = [];
    const size = (step: Entry) => (step.beforeBytes ?? 0) + (step.afterBytes ?? 0);
    let bytes = 0;
    let lastInput = -Infinity;
    const separate = () => { lastInput = -Infinity; };
    function remember(reverse: Change, forward: Change = reverse, target?: HTMLElement, cost: Cost = {}) {
      const now = performance.now(), last = undo.at(-1);
      for (const discarded of redo) bytes -= size(discarded);
      redo.length = 0;
      if (target && last?.target === target && last.group === cost.group && now - lastInput < 1000) {
        bytes -= size(last);
        last.redo = forward;
        last.afterBytes = cost.afterBytes;
      } else {
        undo.push({ undo: reverse, redo: forward, target, ...cost });
      }
      // Both stacks retain the same closures across replay. Budget the large
      // text and screenshot payloads, keeping even an oversized last edit usable.
      bytes += size(undo.at(-1)!);
      while (undo.length > 1 && (undo.length > 100 || bytes > 16 * 1024 * 1024))
        bytes -= size(undo.shift()!);
      lastInput = now;
      refresh(true, false);
    }
    function replay(direction: Direction) {
      const [from, to] = direction === 'undo' ? [undo, redo] : [redo, undo];
      const step = from.at(-1);
      if (!step || step[direction]() === false) return false;
      to.push(from.pop()!);
      separate();
      refresh(!!undo.length, !!redo.length);
      return true;
    }
    return { remember, replay, separate };
  }

  // Acquire before reading pending attachments. Always unlock after a rejected write.
  export function saveGate() {
    let busy = false;
    async function run<T>(commit: () => Promise<T>) {
      if (busy) return;
      busy = true;
      try { return await commit(); }
      finally { busy = false; }
    }
    return { run, get busy() { return busy; } };
  }

  // Toolbar and keyboard share a FIFO. Never replay a queued command in
  // a document that became active while another command was flushing drafts.
  export function documentQueue(current:()=>string|null|undefined){
    let tail=Promise.resolve();
    return (action:()=>Promise<void>)=>{
      const id=current();
      const pending=tail.then(()=>{if(id&&current()===id)return action()});
      tail=pending.catch(()=>{});
      return pending;
    };
  }

  export type Mode='Idle'|'Selected'|'Editing';
  // Document IDs survive rendering. Nested fields live for one modal session.
  type Target<F> =
    | {kind:'draft'|'crop';field:F}
    | {kind:'cell';owner:F;field?:F};

  export class SelectionMachine<T,F=HTMLElement> {
    constructor(private readonly locked:()=>boolean=()=>false){}
    get readOnly(){return this.locked()}
    private current?:Target<F>;
    get target():Readonly<Target<F>>|undefined{return this.current}
    get mode():Mode{
      if(this.current?.field!==undefined)return 'Editing';
      return this.current||this.members.size?'Selected':'Idle';
    }
    // Keep the owning Tag for Extension fields and crop handles. A table
    // range is exclusive with a Tag selection, even without native focus.
    edit(kind:'draft'|'crop',field:F){
      if(!this.readOnly)this.current={kind,field};
    }
    cells(owner:F,field?:F){
      this.clear();
      this.current={kind:'cell',owner,field:this.readOnly?undefined:field};
    }
    blur(field:F){
      const target=this.current;
      if(!target||target.field!==field)return;
      this.current=target.kind==='cell'?{kind:'cell',owner:target.owner}:undefined;
    }
    releaseCells(owner:F){
      if(this.current?.kind==='cell'&&this.current.owner===owner)this.current=undefined;
    }
    protected readonly members=new Set<T>();
    get ids():ReadonlySet<T>{return this.members}
    protected origin:T|null=null;
    get anchor(){return this.origin}
    setAnchor(value:T|null){this.origin=value}

    pressed:T|null=null;
    get single():T|undefined{return this.members.size===1?this.members.values().next().value:undefined}
    clear(){
      this.current=undefined;
      this.members.clear();this.origin=null;this.pressed=null;
    }
    replace(ids:readonly T[]){
      this.clear();
      for(const id of ids)this.members.add(id);
      this.origin=ids[0]??null;
    }
    // Escape from an input selects its owner. Escape from selection returns to idle.
    escape(owner?:T){
      if(owner!==undefined)this.replace([owner]);
      else this.clear();
    }
    selectAll(visible:readonly T[]){
      if(this.mode!=='Selected'||!this.members.size||!visible.length)return false;
      this.replace(visible);
      return true;
    }
    adjacent(visible:readonly T[],down:boolean){
      const step=down?1:-1;
      for(let i=down?visible.length-1:0;i>=0&&i<visible.length;i-=step){
        const item=visible[i]!;
        if(this.members.has(item))return visible[i+step]??(this.members.size>1?item:undefined);
      }
    }
    select(id:T,shift:boolean,toggle:boolean,range:(start:T)=>readonly T[]){
      this.current=undefined;
      const start=this.pressed??(this.anchor&&this.members.has(this.anchor)?this.anchor:this.members.values().next().value);
      const editing=this.pressed;
      this.pressed=null;
      if(shift&&start!=null){
        const span=range(start);
        if(!span.length){this.replace([id]);return}
        if(!toggle)this.clear();
        for(const key of span)this.members.add(key);
        this.origin=start;
      }else if(toggle){
        if(editing!=null&&editing!==id)this.members.add(editing);
        if(!this.members.delete(id))this.members.add(id);
        this.origin=id;
      }else this.replace([id]);
    }
    snapshot(){return {ids:[...this.members],anchor:this.anchor}}
    restore(snapshot:{ids:readonly T[];anchor:T|null},live:ReadonlySet<T>){
      this.replace(snapshot.ids.filter(id=>live.has(id)));
      if(snapshot.anchor!==null&&this.members.has(snapshot.anchor))this.origin=snapshot.anchor;
    }
  }

  export class Interaction extends SelectionMachine<string> {
    section:string|null=null;
    block:string|null=null;
    host:HTMLTextAreaElement|HTMLInputElement|null=null;
    reset(){
      this.clear();this.host=null;this.block=null;this.section=null;
    }
    retain(live:ReadonlySet<string>){
      for(const id of this.members)if(!live.has(id))this.members.delete(id);
      if(this.anchor&&!this.members.has(this.anchor))this.origin=null;
      if(this.block&&!live.has(this.block))this.block=null;
    }

  }

  // Layout supplies geometry lazily. Model order and IDs determine the insertion.
  export function dropSlot<T>(rows:readonly T[],page:number,y:number,
    measure:(row:T)=>{page:number;middle:number}){
    let lo=0,hi=rows.length;
    while(lo<hi){
      const mid=(lo+hi)>>1,box=measure(rows[mid]!);
      if(box.page<page||(box.page===page&&box.middle<=y))lo=mid+1;
      else hi=mid;
    }
    return {before:rows[lo],after:rows[lo-1]};
  }
  export function insertionIndex(blocks:readonly {id:string}[],before:string|null){
    return before===null?blocks.length:blocks.findIndex(b=>b.id===before);
  }
}
