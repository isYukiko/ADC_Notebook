import type {DesktopViewStateLike as Snapshot} from './contracts.js';

export type CellDelta={block:string;keys:string[];checkResults:boolean};
export type InsertionFocus={draftKey:string;caret:number|'select'};
type Render=(next:Snapshot, publish:()=>void, delta?:CellDelta, focus?:InsertionFocus)=>void;
type Request={readonly scope:number;readonly sequence:number};
type View=Readonly<Omit<Snapshot,'layout'|'statusBar'> & {
  layout:Readonly<Snapshot['layout']>;
  statusBar:Readonly<Snapshot['statusBar']>;
}>;

// No DOM or IPC dependencies. Only the entry point connects the synchronous renderer.
export class EditorStore {
  #current:Snapshot|null=null;
  #browse=true;
  #note='';
  #scope=0;
  #issued=0;
  #accepted=0;
  #render?:Render;

  get currentState():View|null{return this.#current}
  get generation(){return this.#scope}
  get browseMode(){return this.#browse}
  get extraStatusNote(){return this.#note}
  setBrowseMode(value:boolean){this.#browse=value}
  setStatusNote(value:string){this.#note=value}
  setZoom(zoomPercent:number){
    const state=this.#current;
    if(state&&state.layout.zoomPercent!==zoomPercent)
      this.#publish({...state,layout:{...state.layout,zoomPercent}});
  }
  setSaveStatus(project:string,status:string){
    const state=this.#current;
    if(!state||state.activeProjectId!==project)return;
    if(state.statusBar.saveStatus!==status)
      this.#publish({...state,statusBar:{...state.statusBar,saveStatus:status}});
    return this.#current!;
  }

  sameView(next:Snapshot){
    const current=this.#current;
    return !!current && next.activeProjectId===current.activeProjectId &&
      next.activeDocumentId===current.activeDocumentId && next.layout.activeView===current.layout.activeView;
  }

  begin():Request{return {scope:this.#scope,sequence:++this.#issued}}

  // Check before applying history, focus or DOM effects, including an A -> B -> A tab round trip.
  // Authoritative navigation/recovery may intentionally restore an earlier revision.
  accept(request:Request,next:Snapshot,mode:'local'|'transition'='local'){
    if(request.sequence<=this.#accepted)return false;
    if(mode==='local'){
      if(request.scope!==this.#scope||!this.sameView(next))return false;
      if(next.activeDocumentId){
        const revision=(s:Snapshot)=>s.documents.find(d=>d.id===s.activeDocumentId)?.revision;
        if((revision(next)??-1)<(revision(this.#current!)??-1))return false;
      }
    }
    this.#accepted=request.sequence;
    return true;
  }

  #publish(next:Snapshot){
    if(!this.sameView(next))this.#scope++;
    this.#current=next;
  }

  // Existing nodes (IME input, table cells, image sizing) are patched in place.
  patch(next:Snapshot){
    if(!this.sameView(next))throw new Error('A local patch cannot switch editor views');
    this.#publish(next);
  }

  attach(render:Render){
    if(this.#render)throw new Error('Renderer already attached');
    this.#render=render;
  }

  present(next:Snapshot,delta?:CellDelta,focus?:InsertionFocus){
    if(!this.#render)throw new Error('Renderer is not attached');
    // Tab capture still needs the previous snapshot. Publish after capture and before mounting.
    let published=false;
    this.#render(next,()=>{
      if(published)throw new Error('Duplicate editor snapshot');
      this.#publish(next);
      published=true;
    },delta,focus);
    if(!published)throw new Error('Missing editor snapshot');
  }
}

export const editorStore=new EditorStore();
export const renderState=(next:Snapshot,delta?:CellDelta,focus?:InsertionFocus)=>editorStore.present(next,delta,focus);
