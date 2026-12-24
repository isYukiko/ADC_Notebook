import {Worker} from 'node:worker_threads';
import * as path from 'node:path';
import {dialog,type BrowserWindow} from 'electron';
import type {ProjectJob,Report} from '../recovery/project-archive';
import type {DesktopSessionController} from './desktop-session';

export type ArchiveAction=ProjectJob['action'];
export type ArchiveResult=Partial<Report>&{error?:string};
function run(job:ProjectJob){
  return new Promise<Report>((resolve,reject)=>{
    const worker=new Worker(path.join(__dirname,'archive-worker.js'),{workerData:job});
    worker.once('error',reject);
    worker.once('message',(reply:Report&{error?:string})=>reply.error?reject(Error(reply.error)):resolve(reply));
    worker.once('exit',()=>reject(Error('Archive task stopped before completion.')));
  });
}

export class ArchiveService {
  private busy=false;
  constructor(private controller:DesktopSessionController){}
  async request(win:BrowserWindow,action:ArchiveAction,id:string,selectedArchive?:string):Promise<ArchiveResult|null>{
    if(this.busy)return {error:'Another archive task is running.'};
    this.busy=true;
    try{
      const pick=async(title:string)=>{
        const result=await dialog.showOpenDialog(win,{title,properties:['openDirectory']});
        return result.canceled?undefined:result.filePaths[0];
      };
      if(action==='verify'||action==='recover'){
        const root=selectedArchive??await pick('Choose an archive or dated backup containing manifest.json');
        if(!root)return null;
        const verified=await run({root,id:'',action:'verify'});
        if(action==='verify'||verified.audit.errors.length)return verified;
        const parent=await pick('Archive verified. Choose where to create the editable project copy');
        if(!parent)return null;
        // The source may change while the folder picker is open. Recheck before copying.
        return await run({root,id:'',action,parent});
      }
      const root=this.controller.projectFolder(id);
      if(!root||!/^[-\w]+$/.test(id))throw Error('Project folder not found.');
      if(action!=='audit'&&action!=='archive')throw Error('Unknown archive action.');
      const parent=action==='archive'?await pick('Choose a folder for the complete project archive'):undefined;
      if(action==='archive'){
        if(!parent)return null;
        if(this.controller.pendingDocuments().some(doc=>doc.project===id))
          throw Error('Save or discard unsaved changes before exporting this project.');
      }
      return await run({root,id,action,parent});
    }catch(e){return {error:(e as Error).message}}
    finally{this.busy=false}
  }
}
