import type {BlockId,Document,Project} from '../contracts';
import type {AdcNotebookApp} from '../app/notebook-app';
import type {DesktopSectionView,DesktopViewState} from './desktop-session';
import type {EditorProjection} from './editor-projection';

type Address={section:number;index:number};
type Frame={
  doc:Document;files:Project['files'];windowed:boolean;
  sections:DesktopSectionView[];outline:DesktopViewState['outline'];
  locations:Map<string,Address>;attachments:DesktopViewState['files'];
  tokens:Record<string,number>;
  change?:Address & {from:WeakRef<Document>};
};

// Keep one indexed immutable projection. A change is usable only when the
// exact document that supplied the old projection is the transaction base.
export class DocumentFrames {
  current?:Frame;
  constructor(private readonly projection:EditorProjection){}
  read(app:AdcNotebookApp,doc:Document,project:Project,windowed:boolean){
    const old=this.current;
    if(old&&old.files===project.files&&old.windowed===windowed){
      if(old.doc===doc)return old;
      const id=app.changedBlock(old.doc,doc);
      if(id){
        const patched=this.patch(old,project,doc,id);
        if(patched)return this.current=patched;
      }
    }
    const tokens:Record<string,number>=Object.create(null);
    const sections=this.projection.sections(doc,project,windowed,tokens);
    const outline=this.projection.outline(doc).filter(item=>item.number);
    const locations=new Map<string,Address>();
    const attachments:DesktopViewState['files']=[];
    let linked=false;
    sections.forEach((s,section)=>s.blocks.forEach((view,index)=>{
      locations.set(view.id,{section,index});
      const block=doc.blocks[view.id];
      if(block?.kind==='reference')linked=true;
      if(!block||!('fileId' in block))return;
      const file=project.files[block.fileId];
      if(file)attachments.push({block:view.id,kind:view.record?.type??view.kind,name:file.displayName});
    }));
    const frame:Frame={doc,files:project.files,windowed,sections,outline,locations,attachments,tokens};
    // Legacy live references can depend on an entirely different document.
    this.current=linked?undefined:frame;
    return frame;
  }

  private patch(old:Frame,project:Project,doc:Document,id:BlockId){
    const slot=old.locations.get(id),block=doc.blocks[id],prior=old.doc.blocks[id];
    if(!slot||!block||!prior||block.kind!==prior.kind||old.doc.sections!==doc.sections||
      old.doc.rootSectionIds!==doc.rootSectionIds)return;
    if(block.kind==='table'){
      if(block.tags!==prior.tags)return; // label changes may renumber subsequent tables
    }else if(block.kind!=='paragraph'&&block.kind!=='conclusion'&&block.kind!=='code')return;
    const sections=old.sections.slice(),section=sections[slot.section]!;
    const blocks=section.blocks.slice(),tokens={...old.tokens};
    delete tokens[id];
    blocks[slot.index]=this.projection.projectChangedBlock(old.doc,doc,project,block,old.windowed,tokens);
    sections[slot.section]={...section,blocks};
    return {...old,doc,sections,tokens,change:{...slot,from:new WeakRef(old.doc)}};
  }
}
