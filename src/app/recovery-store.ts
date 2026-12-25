import {isDeepStrictEqual} from 'node:util';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {validateProject,type Document,type DocumentId,type Project,type ProjectId} from '../contracts';

type Draft={base:Project;work:Project;ids:DocumentId[];timer?:NodeJS.Timeout;error?:string};
export type RecoveryChoice={project:string;documents:string[];time:string;file:string;conflict:boolean;damaged?:boolean};

// A moved tag keeps its project-wide ID. Saving or discarding only one of its
// two owners would duplicate or lose it. Derive the links from the documents
// so they remain valid after history eviction, recovery and subsequent moves.
export function linkedDrafts({base, work, ids}: Draft, selected: readonly DocumentId[]): DocumentId[] {
  if (!selected.length || selected.length === ids.length) return [...selected];
  const links = new Map(ids.map(id => [id, new Set<DocumentId>()]));
  for (const kind of ['sections', 'blocks'] as const) {
    const removed = new Map<string, DocumentId>();
    for (const id of ids) {
      const saved = base.documents[id]?.[kind], live = work.documents[id]![kind];
      if (!saved || saved === live) continue;
      for (const key of Object.keys(saved)) if (!Object.hasOwn(live, key)) removed.set(key, id);
    }
    if (!removed.size) continue;
    for (const id of ids) {
      const live = work.documents[id]![kind];
      if (live === base.documents[id]?.[kind]) continue;
      for (const key of Object.keys(live)) {
        const from = removed.get(key);
        if (!from) continue;
        links.get(from)!.add(id);
        links.get(id)!.add(from);
      }
    }
  }
  const linked = new Set(selected);
  for (const id of linked) for (const peer of links.get(id)!) linked.add(peer);
  return ids.filter(id => linked.has(id));
}

// Replaying a transaction increments revisions even when the saved content is
// restored. Compare only persisted content, never the history depth or timestamp.
type Versioned={revision:number;updatedAt?:string};
function sameEntry(a:Versioned|undefined,b:Versioned|undefined){
  if(a===b)return true;
  if(!a||!b)return false;
  const {revision:ar,updatedAt:at,...left}=a;
  const {revision:br,updatedAt:bt,...right}=b;
  return isDeepStrictEqual(left,right);
}

class SaveCheckpoint {
  private last?:WeakRef<Document>;
  private clean=false;
  private different?:{kind:'sections'|'blocks';key:string};
  constructor(private saved:Document){}
  matches(doc:Document){
    if(doc===this.saved)return true;
    if(this.last?.deref()===doc)return this.clean;
    this.clean=this.compare(doc);
    this.last=new WeakRef(doc);
    return this.clean;
  }
  private compare(doc:Document){
    // Repeated typing in an already dirty block normally stops here.
    if(this.different){
      const {kind,key}=this.different;
      const a:Readonly<Record<string,Versioned>>=this.saved[kind],b:Readonly<Record<string,Versioned>>=doc[kind];
      if(!sameEntry(a[key],b[key]))return false;
      this.different=undefined;
    }
    const {sections:sa,blocks:ba,...left}=this.saved;
    const {sections:sb,blocks:bb,...right}=doc;
    if(!sameEntry(left,right))return false;
    for(const kind of ['sections','blocks'] as const){
      const a:Readonly<Record<string,Versioned>>=this.saved[kind],b:Readonly<Record<string,Versioned>>=doc[kind];
      if(a===b)continue;
      const keys=Object.keys(a);
      if(keys.length!==Object.keys(b).length)return false;
      for(const key of keys){
        if(!sameEntry(a[key],b[key])){
          this.different={kind,key};
          return false;
        }
      }
    }
    return true;
  }
}

// Project objects are immutable. Keep references, not a deep copy on every keystroke.
export class RecoveryStore {
  // A successful save installs a new immutable baseline for that document only.
  private checkpoints=new WeakMap<Document,SaveCheckpoint>();
  private saved=new Map<ProjectId,Project>();
  private drafts=new Map<ProjectId,Draft>();
  constructor(private root:string,private notify:(id:ProjectId,message?:string)=>void){}
  remember(project:Project){this.saved.set(project.id,project)}
  baseline(id:ProjectId){return this.saved.get(id)}
  pending(){return [...this.drafts.values()]}
  get(id:ProjectId){return this.drafts.get(id)}
  private file(p:Project){
    return path.join(this.root,'recovery',createHash('sha256').update(p.id).digest('hex')+'.json');
  }
  private write(d:Draft){
    clearTimeout(d.timer);d.timer=undefined;
    const file=this.file(d.base);
    const tmp=file+'.'+randomUUID()+'.tmp';
    try{
      fs.mkdirSync(path.dirname(file),{recursive:true});
      const data=JSON.stringify({base:d.base.revision,ids:d.ids,work:d.work});
      const fd=fs.openSync(tmp,'wx',0o600);
      try{fs.writeFileSync(fd,data);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
      fs.renameSync(tmp,file);
      if(d.error){d.error=undefined;this.notify(d.base.id)}
    }catch{
      try{fs.unlinkSync(tmp)}catch{}
      d.error='Recovery copy failed. Save the document manually.';
      this.notify(d.base.id,d.error);
    }
  }
  track(work:Project){
    const base=this.saved.get(work.id);
    if(!base)throw Error('Missing saved project.');
    const ids=work.documentOrder.filter(id=>{
      const saved=base.documents[id],open=work.documents[id]!;
      if(!saved)return true;
      if(saved===open)return false;
      let checkpoint=this.checkpoints.get(saved);
      if(!checkpoint){checkpoint=new SaveCheckpoint(saved);this.checkpoints.set(saved,checkpoint)}
      return !checkpoint.matches(open);
    });
    let d=this.get(work.id);
    if(!ids.length){if(d)this.clear(work.id);return}
    if(!d){d={base,work,ids};this.drafts.set(work.id,d)}
    const removed=d.ids.some(id=>!ids.includes(id));
    d.work=work;d.ids=ids;
    if(removed){this.write(d);return}
    if(!d.timer)d.timer=setTimeout(()=>this.write(d!),600);
  }
  flush(){
    for(const d of this.drafts.values())if(d.timer||d.error)this.write(d);
  }
  clear(id:ProjectId){
    const d=this.get(id);
    if(!d)return;
    fs.rmSync(this.file(d.base),{force:true});
    clearTimeout(d.timer);this.drafts.delete(id);
  }
  // Rebase any other open drafts after saving or discarding one document.
  rebase(base:Project,work:Project){
    this.remember(base);
    const d=this.get(base.id);
    if(d)d.base=base;
    this.track(work);
    if(this.get(base.id))this.flush();
  }
  async recover(project:Project,choose:(info:RecoveryChoice)=>Promise<boolean>,apply:(work:Project)=>void){
    const file=this.file(project);
    if(!fs.existsSync(file))return;
    const stat=fs.statSync(file);
    const time=stat.mtime.toLocaleString();
    let restored:Project,ids:DocumentId[],conflict:boolean;
    try{
      const data=JSON.parse(fs.readFileSync(file,'utf8')) as {base:number;ids:DocumentId[];work:Project};
      const {work}=data;
      ids=data.ids;
      if(work.id!==project.id||!validateProject(work).valid||!Array.isArray(ids)||!ids.length||
        ids.some(id=>!Object.hasOwn(work.documents,id)))throw Error('Invalid recovery data');
      conflict=data.base!==project.revision;
      const documents={...project.documents};
      for(const id of ids)documents[id]=work.documents[id]!;
      restored={...work,documents};
      if(!conflict&&!validateProject(restored).valid)throw Error('Incompatible recovery data');
    }catch{
      const damaged=file+'.invalid-'+randomUUID();
      fs.renameSync(file,damaged);
      await choose({project:project.name,documents:[],time,file:damaged,conflict:true,damaged:true});
      return;
    }
    const target=conflict?file+'.conflict-'+randomUUID():file;
    if(conflict)fs.renameSync(file,target);
    const use=await choose({project:project.name,documents:ids.map(id=>restored.documents[id]!.name),
      time,file:target,conflict});
    if(conflict)return;
    if(!use){fs.unlinkSync(file);return}
    apply(restored);
    this.track(restored);
    if(!this.get(project.id))fs.rmSync(file,{force:true});
  }
}

