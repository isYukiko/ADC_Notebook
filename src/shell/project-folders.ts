import * as fs from 'node:fs';
import * as path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {AdcNotebookApp} from '../app';
import type {Block,Document,DocumentId,Project,ProjectId} from '../contracts';
import {LocalLibraryStorage,LIBRARY_SCHEMA_VERSION} from '../storage';
import {DuplicateProjectNameError,WorkspaceController} from '../workspace';
import {ProjectBin} from './project-bin';

type Location={id:ProjectId;folder:string};
const validId=/^proj-[a-z0-9_-]+$/i;
const same=(a:string,b:string)=>path.relative(a,b)==='';

// Undo history and open tabs use document IDs across the workspace. Keep
// local section, block and attachment IDs intact so their references still work.
function independentCopy(source:Project,taken:Set<string>):Project{
  const id=('proj-'+randomUUID()) as ProjectId;
  const ids=new Map<DocumentId,DocumentId>();
  for(const doc of [...Object.values(source.documents),...(source.deletedDocuments??[])])
    ids.set(doc.id,('doc-'+randomUUID()) as DocumentId);
  function remap(block:Block):Block{
    if(block.kind!=='reference')return block;
    return {...block,targetDocumentId:ids.get(block.targetDocumentId)??block.targetDocumentId,
      frozenSnapshot:block.frozenSnapshot&&remap(block.frozenSnapshot)};
  }
  function copy(doc:Document):Document{
    const documentId=ids.get(doc.id)!;
    return {...doc,id:documentId,projectId:id,
      sections:Object.fromEntries(Object.values(doc.sections).map(sec=>[sec.id,{...sec,documentId}])),
      blocks:Object.fromEntries(Object.values(doc.blocks).map(b=>[b.id,remap(b)]))};
  }
  const base=source.name.trim();
  let name=base;
  for(let i=1;taken.has(name.toLowerCase());i++){
    const suffix=i===1?' - Copy':' - Copy '+i;
    name=base.slice(0,120-suffix.length).trimEnd()+suffix;
  }
  return {...source,id,name,documentOrder:source.documentOrder.map(key=>ids.get(key)!),
    documents:Object.fromEntries(Object.values(source.documents).map(doc=>[ids.get(doc.id)!,copy(doc)])),
    deletedDocuments:source.deletedDocuments?.map(copy)};
}

// Only the directory index belongs to the application profile. Each selected
// folder is independently readable with its project, files and revision data.
export class ProjectFolders{
  private readonly index:string;
  private locations:Location[]=[];
  private invalidIndex=false;
  readonly mounted=new Map<ProjectId,string>();
  constructor(private app:AdcNotebookApp){
    this.index=path.join(app.storage.libraryRoot,'project-folders.json');
  }
  get unavailable(){
    return [...(this.invalidIndex?[this.index]:[]),...this.locations.filter(l=>!this.mounted.has(l.id)).map(l=>l.folder)];
  }
  get roots(){return [this.app.storage.libraryRoot,...this.mounted.values()]}
  private writable(){
    if(this.invalidIndex)throw Error('The project folder index is damaged. It was not overwritten.');
    if(this.app.storage.isReadOnly())throw Error('This library is read-only. Close other instances first.');
  }
  private persist(next:Location[]){
    this.writable();
    const tmp=this.index+'.'+randomUUID()+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(next,null,2),{flag:'wx'});
    fs.renameSync(tmp,this.index);
    this.locations=next;
  }
  async restore(){
    if(!fs.existsSync(this.index))return;
    try{
      const data=JSON.parse(fs.readFileSync(this.index,'utf8'));
      if(!Array.isArray(data)||!data.every(l=>l&&validId.test(l.id)&&typeof l.folder==='string'&&path.isAbsolute(l.folder)))throw Error();
      this.locations=data;
    }catch{this.invalidIndex=true;return}
    for(const {id,folder} of this.locations){
      try{await this.mount(folder,id)}catch{/* Retain the link when a drive is offline or the folder is busy. */}
    }
  }
  private attach(store:LocalLibraryStorage,id:ProjectId,remember:boolean,project?:import('../contracts').Project){
    const folder=store.libraryRoot;
    if(remember){
      if(this.locations.some(l=>same(l.folder,folder)&&l.id!==id))
        throw Error('Another project was registered at this location. Choose its original folder.');
      try{this.persist([...this.locations.filter(l=>l.id!==id),{id,folder}])}
      catch{throw Error('The project is on disk but its location could not be saved. Check profile permissions and use Open Project.')}
    }
    this.app.mountProject(id,store,project);
    this.mounted.set(id,folder);
    return id;
  }
  async mount(input:string,expected?:ProjectId,reconnect?:string){
    const previous=reconnect===undefined?undefined:this.locations.find(l=>same(l.folder,reconnect));
    if(reconnect!==undefined&&(!previous||this.mounted.has(previous.id)))throw Error('Choose an unavailable location.');
    if(!expected)this.writable();
    const folder=fs.realpathSync.native(input);
    // Guard every mount path, including startup and reconnect, before taking a writer lock.
    if(path.basename(folder).toLowerCase()==='native'&&fs.existsSync(path.join(path.dirname(folder),'manifest.json')))
      throw Error('Native is part of an archive. Use Open Project and select its parent folder to restore a copy.');
    const existing=[...this.mounted].find(([,dir])=>same(dir,folder));
    if(existing){
      if(previous)throw Error("Choose the original project folder.");
      if(!this.app.workspace.getProjects().some(p=>p.id===existing[0]))throw Error('Restore this project from the Recycle Bin.');
      return existing[0];
    }
    if(same(folder,this.app.storage.libraryRoot))throw Error('This is the current library. Choose an individual project folder.');
    for(const name of ['projects','files','snapshots','trash','library.meta.json','.writer.lock']){
      const file=path.join(folder,name);
      if(fs.existsSync(file)&&fs.lstatSync(file).isSymbolicLink())throw Error('Linked project storage is not supported.');
    }
    const meta=JSON.parse(fs.readFileSync(path.join(folder,'library.meta.json'),'utf8'));
    if(meta.schemaVersion!==LIBRARY_SCHEMA_VERSION)throw Error('Unsupported project storage version.');
    const reader=new LocalLibraryStorage(folder,{readOnly:true});
    const ids=reader.listProjectIds();
    const archived=new ProjectBin(folder).list();
    const id=ids[0]??archived[0]?.id;
    if(previous&&id!==previous.id)throw Error('The selected folder belongs to a different project.');
    if(ids.length+archived.length!==1||!id||!validId.test(id)||expected&&id!==expected)
      throw Error('Choose a folder containing one ADC Notebook project.');
    const projects=this.app.workspace.getProjects();
    const registered=this.locations.find(l=>l.id===id);
    const otherFolder=registered&&!previous&&!expected&&!same(registered.folder,folder)&&
      fs.existsSync(path.join(registered.folder,'projects',id+'.json'));
    const duplicate=otherFolder||this.mounted.has(id)||projects.some(p=>p.id===id)||
      new ProjectBin(this.app.storage.libraryRoot).list().some(p=>p.id===id);
    if(duplicate&&(expected||previous))throw Error('A different folder for this project is already open.');
    if(ids.length&&!fs.lstatSync(path.join(folder,'projects',id+'.json')).isFile())
      throw Error('Choose a regular project file, not a linked file.');
    if(!expected&&this.locations.some(l=>same(l.folder,folder)&&l.id!==id))
      throw Error('Another project was registered at this location.');
    if(!expected&&archived.length)throw Error('This project is in the Recycle Bin.');
    const store=new LocalLibraryStorage(folder,{readOnly:this.app.storage.isReadOnly()});
    try{
      if(store.isReadOnly()&&!this.app.storage.isReadOnly())throw Error('Folder is not writable or is open in another instance.');
      if(archived.length)return this.attach(store,id,false);
      const profile=this.app.storage.libraryRoot;
      const deferred=!!expected&&projects.length>0;
      const loaded=deferred?store.loadForHome(profile,id):await store.load(id);
      if(!loaded.ok||loaded.value.id!==id)throw Error('Project validation failed. No data was replaced.');
      if(duplicate){
        // Only a user-selected second directory may be forked. A startup
        // restore or reconnect must never rewrite project identity.
        const copy=independentCopy(loaded.value,new Set(projects.map(p=>this.app.workspace.projectDisplayName(p).toLowerCase())));
        const dir=path.join(folder,'projects'),original=path.join(dir,id+'.json');
        const backup=original+'.'+randomUUID()+'.bak';
        const saved=store.commitSync(copy,copy.revision);
        if(!saved.ok)throw Error('Cannot save an independent copy. Check available space and permissions.');
        try{
          const verified=await store.load(copy.id);
          if(!verified.ok||verified.value.id!==copy.id)throw Error('Copy verification failed.');
          fs.renameSync(original,backup);
          try{return this.attach(store,copy.id,true,verified.value)}
          catch(err){fs.renameSync(backup,original);throw err}
        }catch(err){
          if(fs.existsSync(original))fs.unlinkSync(path.join(dir,copy.id+'.json'));
          throw err;
        }
      }
      if(!expected)store.cacheSummary(profile,loaded.value);
      return this.attach(store,id,!expected,loaded.value);
    }catch(err){store.releaseLock();throw err}
  }
  create(name:string,parent:string){
    this.writable();
    name=name.trim();
    if(!name||name.length>120||/[<>:"/\\|?*\x00-\x1F]|[. ]$/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name))
      throw Error('Use a valid Windows folder name (1–120 characters).');
    if(this.app.workspace.projectNameTaken(name))throw new DuplicateProjectNameError();
    if(!path.isAbsolute(parent))throw Error('Select a storage folder first.');
    const folder=path.join(fs.realpathSync.native(parent),name);
    if(this.locations.some(l=>{
      const relative=path.relative(l.folder,folder);
      return !path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep);
    }))throw Error('Choose a location outside other project folders.');
    if(fs.existsSync(folder))throw Error('This folder already exists or is registered. Choose another name or use Open Project.');
    const result=new WorkspaceController().createProject(name);
    if(!result.ok)throw Error(result.message);
    fs.mkdirSync(folder);
    const store=new LocalLibraryStorage(folder);
    try{
      const saved=store.commitSync(result.project,0);
      if(!saved.ok)throw Error('Cannot save the new project. Check folder permissions and disk space.');
      const project={...result.project,revision:saved.value.committedRevision,updatedAt:saved.value.savedAt};
      return this.attach(store,project.id,true,project);
    }catch(err){store.releaseLock();throw err}
  }
  forgetUnavailable(folder:string){
    const link=this.locations.find(l=>same(l.folder,folder));
    if(!link||this.mounted.has(link.id))throw Error('Location is active.');
    this.persist(this.locations.filter(l=>l!==link));
  }

  missing(project:Project){
    const root=this.app.storageFor(project.id).libraryRoot;
    if(!this.mounted.has(project.id)&&!this.app.storedRevision(project))return false;
    return !fs.existsSync(path.join(root,'library.meta.json'))||
      !fs.existsSync(path.join(root,'projects',project.id+'.json'));
  }

  // Copy only managed files owned by this project. External links stay links.
  relocate(project:Project,parent:string,allowMissing:boolean){
    this.writable();
    const id=project.id,source=this.app.storageFor(id).libraryRoot;
    const legacy=!this.mounted.has(id);
    const lost=this.missing(project);
    if(lost&&!allowMissing)throw Error('The old location is unavailable. Confirm recovery before saving a new copy.');
    const name=legacy?project.name:path.basename(source);
    const safe=/^[^<>:"/\\|?*\x00-\x1F]+$/.test(name)&&!/[. ]$/.test(name)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name);
    const dest=path.join(fs.realpathSync.native(parent),safe?name:id);
    for(const root of [this.app.storage.libraryRoot,...this.locations.map(l=>l.folder)]){
      const rel=path.relative(root,dest);
      if(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep))
        throw Error('Choose a location outside existing projects and the library.');
    }
    if(fs.existsSync(dest))throw Error('The destination folder already exists. Choose a different parent folder.');
    const sourceFile=path.join(source,'projects',id+'.json');
    if(!lost){
      if(!fs.lstatSync(sourceFile).isFile())throw Error('Invalid project file.');
      const disk=JSON.parse(fs.readFileSync(sourceFile,'utf8'));
      if(disk.id!==id||disk.revision!==this.app.storedRevision(project))
        throw Error('The original project changed on disk. Reopen it before moving.');
    }
    const files=Object.values(project.files).filter(file=>file.kind==='copy');
    const checkFolder=(folder:string)=>{
      if(!fs.lstatSync(folder).isDirectory())throw Error('Linked storage is not supported.');
    };
    const digest=(file:string)=>{
      const hash=createHash('sha256'),buf=Buffer.allocUnsafe(256*1024);
      const fd=fs.openSync(file,'r');
      try{
        let count:number;
        while((count=fs.readSync(fd,buf,0,buf.length,null))>0)hash.update(buf.subarray(0,count));
        return hash.digest('hex');
      }finally{fs.closeSync(fd)}
    };
    const copy=(from:string,to:string)=>{
      if(!fs.lstatSync(from).isFile())throw Error('Only regular managed files can be copied.');
      fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);
      if(digest(from)!==digest(to))throw Error('File copy verification failed.');
    };
    if(fs.existsSync(source))checkFolder(source);
    const fileRoot=path.join(source,'files'),snapshots=path.join(source,'snapshots');
    if(fs.existsSync(fileRoot))checkFolder(fileRoot);
    if(fs.existsSync(snapshots))checkFolder(snapshots);
    for(const file of files){
      if(!/^[-\w]+$/.test(file.id))throw Error('Invalid managed file ID.');
      const dir=path.join(fileRoot,file.id);
      if(!fs.existsSync(dir)&&lost)continue;
      checkFolder(dir);
    }
    fs.mkdirSync(dest);
    const store=new LocalLibraryStorage(dest);
    try{
      if(store.isReadOnly())throw Error('Destination is not writable.');
      for(const file of files){
        const from=path.join(fileRoot,file.id),to=path.join(dest,'files',file.id);
        if(lost&&!fs.existsSync(from))continue;
        fs.mkdirSync(to);
        for(const filename of fs.readdirSync(from))copy(path.join(from,filename),path.join(to,filename));
      }
      if(fs.existsSync(snapshots))for(const file of fs.readdirSync(snapshots)){
        if(!file.endsWith('.json'))continue;
        const from=path.join(snapshots,file);
        if(!fs.lstatSync(from).isFile())throw Error('Invalid snapshot.');
        if(JSON.parse(fs.readFileSync(from,'utf8')).projectId===id)copy(from,path.join(dest,'snapshots',file));
      }
      const saved=store.commitSync(project,project.revision);
      if(!saved.ok)throw Error('Unable to save to the new location.');
      const next={...project,revision:saved.value.committedRevision,updatedAt:saved.value.savedAt};
      if(JSON.stringify(JSON.parse(fs.readFileSync(path.join(dest,'projects',id+'.json'),'utf8')))!==JSON.stringify(next))
        throw Error('Project verification failed.');
      // Legacy projects share the default library. Keep a backup outside its live JSON list.
      const backup=sourceFile+'.'+randomUUID()+'.bak';
      if(legacy&&!lost)fs.renameSync(sourceFile,backup);
      try{this.persist([...this.locations.filter(l=>l.id!==id),{id,folder:dest}])}
      catch(err){if(legacy&&!lost)fs.renameSync(backup,sourceFile);throw err}
      this.app.adoptSaved(next,store);
      this.mounted.set(id,dest);
    }catch(err){store.releaseLock();throw err}
  }

  forgetArchived(id:ProjectId){
    if(!this.mounted.has(id))return;
    this.persist(this.locations.filter(l=>l.id!==id));
    this.app.unmountArchived(id);this.mounted.delete(id);
  }
}
