import {annotation,canConvert,convertible,tagKind} from '../tags/identity';
import {paragraphAlignment} from '../contracts/model';
import {packChange,type Base} from './view-change';
import {DocumentFrames} from './document-frames';
import {EditorProjection,formatRuns,serializeNodes} from './editor-projection';
import type {readWord} from './word-import';
import type {readMarkdown} from './markdown-import';
import {ProjectFolders} from './project-folders';
import {cloneDocument,copyToProject,withCopiedAttachments} from './document-copy';
import {collectTags,pasteTags,dragBlocks,deleteTags,reshapeText,type TagClip} from './tag-clipboard';
import {splitsReference} from '../editor/equation-refs';
import {formatRange,retainStyles,sliceNodes,type Format} from '../editor/text-format';
import {createRecord,readRecord,type IcCommand,type RecordInput} from './ic-records';
import {moveSectionWithTx} from '../outline';
import {previewManagedVersion,diffManagedScriptVersions} from '../files';
import { ProjectBin } from './project-bin';
import { dragHeading, splitAtParagraph } from '../outline/drag-heading';
import { applyDocumentPatch } from '../outline/transaction-undo';
import type { MediaAlignment, DocumentPatch, TagMetadata, ScriptLanguage } from '../contracts';
export type BodyContent =
  | {kind:'heading'; level:SectionLevel; title:string}
  | {kind:'image'; data:Uint8Array;format?:'png'|'jpg'|'svg'|'emf'}
  | {kind:'math'; tex:string;numbered?:boolean}
  | {kind:'table'; tsv:string;spans?:TableBlock['spans'];styles?:TableBlock['cellStyles']}
  | {kind:'code'; language:ScriptLanguage; code:string};
import {planReplacement, type TextHit} from '../editor/replace-text';
export type {TextHit} from '../editor/replace-text';
export type MediaSize =
  | {kind:'image';widthPx:number;heightPx:number;lockAspect:boolean;crop?:import('../contracts').ImageBlock['crop']}
  | {kind:'table';fitMode?:'both'|'col'|'row';columnWidthsPx?:readonly number[];rowHeightsPx:readonly number[]};
type DocumentAction={action:'documentAction';id:string;operation:'duplicate'|'delete'|'restore'|'star'|'unstar'};
export type EditCommand =
  | {action:'copyDocument';id:string;source:string;target:string}
  | DocumentAction
  | {action:'forgetLocation';folder:string}
  | {action:'centerText';section:string;block:string}
  | {action:'alignText';section:string;block:string;alignment:MediaAlignment}
  | {action:'alignMedia';section:string;block:string;alignment:MediaAlignment}
  | {action:'resize';section:string;block:string;size:MediaSize|null}
  | {action:'deleteTags';documentId:string;ids:string[];headingOnly?:string[]}
  | {action:'mergeText'|'splitText';documentId:string;ids:string[]}
  | {action:'dragBlocks';ids:string[];section:string;index:number;copy:boolean}
  | {action:'cells';section:string;block:string;keys:string[];change:CellAction}
  | {action:'convert';section:string;block:string;kind:'paragraph'|'conclusion'|'code'|'field';fieldColor?:string}
  | {action:'collectTags';ids:string[];cut:boolean;headingOnly?:string[];folded?:string[]}

  | {action:'pasteTags';at?:string;after?:string|null}
  | {action:'cancelCut'}
  | ({action:'format';source:string;start:number;end:number;format:Format;color?:string;size?:number}&({block:string}|{heading:string}))
  | {action:'replace';hits:TextHit[];replacement:string}
  | {action:'body'; section:string; block:string; start:number; end:number; source:string; content:BodyContent}
  | { action:'rename'|'archive'|'restore'; id:string; name?:string }
  | { action:'empty'|'reset' }
  | { action:'document'; id:string; name:string; tags:TagMetadata }
  | { action:'move'; block:string; section:string; index:number }
  | { action:'properties'; section:string; block?:string; tags:TagMetadata; level?:SectionLevel }
  | { action:'code'; section:string; block?:string; index?:number; code:string; language:ScriptLanguage; group?:string };
import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import {extractSectionSubtreeTemplate,instantiateDocumentFromTemplate, type NotebookTemplate} from '../templates';
import { computeDocumentCaptions, importWaveformImage, resolveManagedImagePath } from '../media';
import type { FileId, TemplateId } from '../contracts';
import type {
  Block,
  BlockId,
  Document,
  DocumentId,
  InlineNode,
  MathBlock,
  Project,
  ProjectId,
  RichTextFieldKind,
  SectionId,
  SectionLevel,
  TableBlock,
  TransactionRecord,
} from '../contracts';
import {
  AdcNotebookApp,
  createConclusionBlock,
  createParagraphBlock,
} from '../app';
import {
  insertInlineMathInHostWithTx,
  openFormulaEditor,
  parseRichTextInput, normalizeFormulaInput,
  reeditMathInHostWithTx,
  updateInlineFieldWithTx,
} from '../editor';
import { mathInput, render, serialize, type InlineNode as MathInlineNode } from '../math';
import { deleteBlockWithTx, type OutlineItem } from '../outline';
import { BUILTIN_TOOLBOX_TAGS, resolveTagDropAction, type ToolboxTagItem } from '../tags';
import {type GridResult} from '../tables/engineering';
import { createTableBlockFromTsv, editTableCells, changeCells, type CellAction } from '../tables';
import { DuplicateProjectNameError, type WorkspaceLayoutState, type WorkspaceStatusBar } from '../workspace';

export interface DesktopProjectSummary {
  readonly missing:boolean;
  readonly folder:string;
  readonly createdAt:string; readonly updatedAt:string;
  readonly id: ProjectId;
  readonly name: string;
  readonly revision: number;
  readonly documentCount: number;
}

export interface DesktopDocumentTab {
  readonly starred:boolean;
  readonly tags: TagMetadata;
  readonly count:number;
  readonly first:string;
  readonly createdAt:string;
  readonly updatedAt:string;
  readonly id: DocumentId;
  readonly name: string;
  readonly tagColor: string;
  readonly revision: number;
}

export interface DesktopBlockView {
  readonly imagePlaceholder?:boolean;
  readonly link?:{document:string;block:string;name:string;kind?:string;tex?:string};
  readonly formatRuns?:ReturnType<typeof formatRuns>;
  readonly alignment?: MediaAlignment;
  readonly size?: MediaSize;
  readonly record?: RecordInput;
  readonly metrics?: import('../contracts').PvtBlock['records'];
  readonly versions?: string[];
  readonly tags:TagMetadata;
  readonly language?:ScriptLanguage;
  readonly id: BlockId;
  readonly kind: Block['kind'];
  readonly text: string;
  readonly equationNumber?: string;
  readonly figurePrefix?: string;
  readonly tablePrefix?: string;
  readonly html: string;
  readonly tex?: string;
  readonly spans?:TableBlock['spans'];
  readonly cellStyles?:TableBlock['cellStyles'];
  readonly computed?:GridResult;
  readonly cellMath?:Readonly<Record<string,string>>;
  readonly headers?: readonly string[];
  readonly rows?: readonly (readonly { readonly id: string; readonly text: string }[])[];
}

export interface DesktopSectionView {
  readonly formatRuns?:ReturnType<typeof formatRuns>;
  readonly tags:TagMetadata;
  readonly id: SectionId;
  readonly level: SectionLevel;
  readonly number: string;
  readonly titleText: string;
  readonly titleHtml: string;
  readonly collapsed: boolean;
  readonly blocks: readonly DesktopBlockView[];
}

export type CommandScope={projectId:string|null;documentId:string|null;session:number};
export interface DesktopViewState {
  readonly extensionEditor?:{key:string;name:string;creating:boolean;preferencesRoot:string};
  readonly commandScope: CommandScope;
  readonly windowed:boolean;
  readonly renderTokens?:Readonly<Record<string,number>>;
  readonly deletedDocuments:readonly {id:string;name:string}[];
  readonly unavailableFolders:readonly string[];
  readonly tagClipboard?:{count:number;cut:boolean;source:string;ids:string[]};
  readonly files:{block:string;kind:string;name:string}[];
  readonly libraryRoot: string;
  readonly offlineOnly: boolean;
  readonly readOnly: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly historyCursor?:{undo?:string;redo?:string;ids?:string[]};
  readonly projects: readonly DesktopProjectSummary[];
  readonly activeProjectId: ProjectId | null;
  readonly activeProjectFile?: string;
  readonly dirtyDocuments?:readonly string[];
  readonly activeDocumentId: DocumentId | null;
  readonly documents: readonly DesktopDocumentTab[];
  readonly outline: readonly OutlineItem[];
  readonly sections: readonly DesktopSectionView[];
  readonly toolboxTags: readonly ToolboxTagItem[];
  readonly layout: WorkspaceLayoutState;
  readonly statusBar: WorkspaceStatusBar;
  readonly lastError: string | null;
  readonly errorId:number;
  readonly errorFolder?:string;
}

export interface DesktopCommandResult {
  /** Transient renderer hint for an unchanged grid, never part of project data. */
  readonly dirtyCells?:string[];
  readonly insertedTags?:string[];
  readonly insertedFolded?:string[];
  readonly ok: boolean;
  readonly code?: string;
  readonly message?: string;
  readonly state: DesktopViewState;
}

/**
 * Bridges Electron IPC / renderer actions to AdcNotebookApp and domain modules
 * (editor, outline, tables, tags, print).
 * Desktop navigation checkpoints drafts. Explicit saves commit selected documents.
 */
export class DesktopSessionController {
  static newField(color?:string):NonNullable<TagMetadata['field']>{
    return {name:'Annotation',width:50,color:typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)?color:'#ff0000',defaultValue:''};
  }
  public extensionEditor?:DesktopViewState['extensionEditor'];
  private get rootLevel():1|2{return this.extensionEditor?2:1}

  // The template window has its own workspace, command scope, clipboard and history.
  public static async openExtension(scratch:string,info:NonNullable<DesktopViewState['extensionEditor']>,structure:import('./extension-structure').ExtensionStructure){
    const session=new DesktopSessionController(scratch,new AdcNotebookApp(scratch,[],'scratch'));
    session.extensionEditor=info;
    if(!(await session.createProject('Extension')).ok||!session.createDocument(info.name).ok)
      throw Error('Unable to create the template editor.');
    const {project,document}=session.getActiveDocumentAndProject()!;
    if(structure.length){
      const {insertExtension}=await import('./extension-structure');
      const initial=insertExtension(project,document,structure,null).document;
      session.app.workspace.replaceProject({...project,documents:{...project.documents,[document.id]:initial}});
    }
    return session;
  }

  public async resetTemplateDraft(){
    const {defaultExtension,insertExtension}=await import('./extension-structure');
    const editor=this.extensionEditor,ctx=this.getActiveDocumentAndProject();
    const structure=editor&&!editor.creating?defaultExtension(editor.key):[];
    if(!ctx||!structure.length)return this.failResult('INVALID_DROP','No default template.');
    const doc=ctx.document;
    const {document,transaction}=insertExtension(ctx.project,{...doc,sections:{},rootSectionIds:[],blocks:{}},structure,null);
    // Remove the previous blocks before replacing the outline. Undo reverses both steps.
    const remove:DocumentPatch[]=[],restore:DocumentPatch[]=[];
    const sections={...doc.sections};
    for(const section of Object.values(doc.sections)){
      sections[section.id]={...section,blockIds:[]};
      section.blockIds.forEach((blockId,index)=>{
        const block=doc.blocks[blockId]!;
        remove.push({op:'delete_block',sectionId:section.id,index,blockId,removedBlock:block});
        restore.push({op:'insert_block',sectionId:section.id,index,block});
      });
    }
    this.app.commitEdit(document,{...transaction,label:'Reset template',
      operations:[...remove.reverse(),...transaction.operations],
      inverseOperations:[...transaction.inverseOperations,{op:'reorder_headings',sections,rootSectionIds:doc.rootSectionIds},...restore]});
    return this.okResult();
  }

  public async insertStructure(docId:string,before:string|null,structure:import('./extension-structure').ExtensionStructure){
    const {insertExtension}=await import('./extension-structure');
    const ctx=this.getActiveDocumentAndProject();
    if(!ctx||ctx.document.id!==docId||this.app.storage.isReadOnly())return this.failResult('INVALID_DROP','Open a writable document.');
    try{
      const {document,transaction,inserted}=insertExtension(ctx.project,ctx.document,structure,before);
      this.app.commitEdit(document,transaction);
      return {...this.okResult(),insertedTags:inserted};
    }catch{return this.failResult('INVALID_DROP','Unable to insert this template. Check the insertion point and template.')}
  }
  private app: AdcNotebookApp;
  public set onSaveStatus(listener:AdcNotebookApp['onSaveStatus']){
    this.app.onSaveStatus=listener;
  }
  private folders:ProjectFolders;
  public get projectRoot(){
    const id=this.app.workspace.getActiveProject()?.id;
    return id?this.app.storageFor(id).libraryRoot:this.libraryRoot;
  }
  public projectFolder(id:string){
    const project=this.app.workspace.getProjects().find(p=>p.id===id);
    return project?this.app.storageFor(project.id).libraryRoot:undefined;
  }
  private lastError: string | null = null;
  private errorId=0;
  private errorFolder?:string;
  private idCounter = 0;
  private tagClip?:TagClip;

  private constructor(
    public readonly libraryRoot: string,
    app: AdcNotebookApp,
  ) {
    this.app = app;
    this.folders=new ProjectFolders(app);
  }

  public static async open(libraryRoot: string): Promise<DesktopSessionController> {
    const app = await AdcNotebookApp.openLibrary(libraryRoot);
    const controller=new DesktopSessionController(libraryRoot,app);
    await controller.folders.restore();
    const projects = app.workspace.getProjects();
    if (projects.length > 0) {
      const firstProj = projects[0]!;
      app.workspace.switchProject(firstProj.id);
      app.workspace.returnToProjectHome();
    }
    return controller;
  }

  private chooseRecovery?:(info:import('../app/recovery-store').RecoveryChoice)=>Promise<boolean>;
  public async manualSaving(choose:(info:import('../app/recovery-store').RecoveryChoice)=>Promise<boolean>){
    this.chooseRecovery=choose;
    const store=this.app.enableManualSave();
    if(this.app.storage.isReadOnly())return;
    for(const project of this.app.workspace.getProjects()){
      if(this.app.storageFor(project.id).isReadOnly())continue;
      await store.recover(project,choose,work=>{
        this.app.workspace.replaceProject(work);
        this.app.workspace.switchProject(work.id);
        this.app.workspace.returnToProjectHome();
      });
    }
  }
  public pendingDocuments(){
    return (this.app.recovery?.pending()??[]).flatMap(d=>d.ids.map(id=>({
      project:d.work.id,id,name:this.app.workspace.projectDisplayName(d.work)+' / '+d.work.documents[id]!.name
    })));
  }
  public linkedDraftIds(id:string){
    const project=this.app.workspace.getActiveProject();
    return project?this.app.linkedDraftIds(project.id,id as DocumentId):[];
  }
  public resolveChanges(save:boolean,only?:string|readonly DocumentId[]){
    this.app.endHistoryGroup();
    const ids=typeof only==='string'?[only as DocumentId]:only;
    try{
      for(const item of this.app.recovery?.pending()??[]){
        if(ids&&(item.work.id!==this.app.workspace.getActiveProject()?.id||!ids.some(id=>item.ids.includes(id))))continue;
        if(save&&this.folders.missing(item.work))throw Error('Project folder unavailable. Change its storage location first.');
        this.app.resolveDraft(item.work.id,save,ids);
      }
      return this.okResult();
    }catch(err){return this.failResult('SAVE_FAILED',(err as Error).message)}
  }

  private nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}-${Date.now().toString(36)}-${this.idCounter}`;
  }

  public getActiveDocumentAndProject(): { project: Project; document: Document } | null {
    const project = this.app.workspace.getActiveProject();
    const document = this.app.workspace.getActiveDocument();
    if (!project || !document) {
      return null;
    }
    return { project, document };
  }

  // Apply the display preference only to the export snapshot, including legacy documents.
  public getExportSnapshot(wrap:boolean){
    const active=this.getActiveDocumentAndProject();
    if(!active)return null;
    const blocks={...active.document.blocks};
    for(const entry of Object.values(blocks)){
      let block=entry;
      if(entry.kind==='reference'){
        const target=entry.mode==='frozen'?entry.frozenSnapshot:
          active.project.documents[entry.targetDocumentId]?.blocks[entry.targetBlockId];
        if(target&&target.kind!=='reference')blocks[entry.id]=block={...target,id:entry.id};
      }
      // The output surface determines its line width. Keep the original TeX intact.
      if((block.kind==='math'||((block.kind==='paragraph'||block.kind==='conclusion')&&
        block.nodes.some(n=>n.kind==='math'&&n.display)))&&wrap!==(block.tags.wrapEquation!==false))
        blocks[block.id]={...block,tags:{...block.tags,wrapEquation:wrap}};
    }
    return {...active,document:{...active.document,blocks}};
  }

  // Figure numbering follows section order, including collapsed descendants.
  public imagePath(docId: DocumentId, blockId?: BlockId): string | null {
    return this.imageSource(docId,blockId)?.file??null;
  }

  private imageSource(docId: DocumentId, blockId?: BlockId) {
    const project = this.app.workspace.getActiveProject();
    const doc = project?.documents[docId];
    if (!project || !doc) return null;
    const id = blockId ?? Array.from(computeDocumentCaptions(doc).values())
      .find(entry => {
        const image=doc.blocks[entry.blockId];
        return entry.kind==='figure'&&image?.kind==='image'&&!!image.fileId;
      })?.blockId;
    const shot=id&&/^(.*)~shot(\d+)$/.exec(id);
    let block = id && doc.blocks[shot?shot[1] as BlockId:id];
    if(block&&block.kind==='reference')block=block.mode==='frozen'?block.frozenSnapshot:
      project.documents[block.targetDocumentId]?.blocks[block.targetBlockId];
    const ref=shot&&block&&block.kind==='simulation'?block.fileRefs[Number(shot[2])]:undefined;
    const fileId=ref?.screenshot?ref.fileId:block&&block.kind==='image'?block.fileId:undefined;
    if(!fileId)return null;
    const root = path.join(this.projectRoot, 'files');
    const file = resolveManagedImagePath(root, project, fileId);
    if (!file || !/\.(png|jpe?g|svg|emf)$/i.test(file.displayName)) return null;
    try {
      const real = fs.realpathSync.native(file.expectedPath);
      const managedRoot=fs.realpathSync.native(root);
      const relative = path.relative(managedRoot, real);
      return relative.startsWith('..') || path.isAbsolute(relative) ? null :
        {file:real,managedRoot,name:path.basename(file.displayName)};
    } catch { return null; }
  }

  // The renderer supplies IDs only. The desktop save dialog chooses the destination.
  public async saveImageAs(docId:DocumentId,blockId:BlockId|undefined,
    choose:(name:string,extensions:string[])=>Promise<string|undefined>){
    const source=this.imageSource(docId,blockId);
    if(!source)return {error:'The original image is unavailable.'};
    try{
      const ext=path.extname(source.name).slice(1).toLowerCase();
      const extensions=ext==='jpeg'?['jpeg','jpg']:ext==='jpg'?['jpg','jpeg']:[ext];
      const chosen=await choose(source.name,extensions);
      if(!chosen)return {canceled:true};
      const suffix=path.extname(chosen).slice(1).toLowerCase();
      if(suffix&&!extensions.includes(suffix))return {error:'Use the original image format (.'+ext+').'};
      const target=suffix?chosen:chosen+'.'+ext;
      const parent=await fs.promises.realpath(path.dirname(target));
      const relative=path.relative(source.managedRoot,parent);
      if(!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep))
        return {error:'Choose a location outside the managed files folder.'};
      const existing=fs.lstatSync(target,{throwIfNoEntry:false});
      if(existing&&(!existing.isFile()||existing.nlink>1))return {error:'Choose a regular image file.'};
      // If an extension was added here, the dialog did not confirm overwriting that filename.
      await fs.promises.copyFile(source.file,target,suffix?0:fs.constants.COPYFILE_EXCL);
      return {outputPath:target};
    }catch(err){
      return {error:(err as NodeJS.ErrnoException).code==='EEXIST'?'File already exists. Choose another name.':
        'Could not save the image. Check the original file and destination permissions.'};
    }
  }

  // A blank sheet has no stored section. Use a document-scoped destination for
  // open dialogs and create the unnumbered preamble only with the first blocks.
  private insertionTarget(doc:Document,id:SectionId){
    if(doc.sections[id]||id!=='intro-'+doc.id)return doc.sections[id];
    const first=doc.rootSectionIds[0];
    if(first&&doc.sections[first]?.preamble)return undefined;
    return {id,documentId:doc.id,level:1 as const,parentSectionId:null,preamble:true,title:[],
      childSectionIds:[],blockIds:[] as BlockId[],revision:1,tags:{labels:[]}};
  }

  private insertContent(sectionId:SectionId,block:Block,index?:number,files?:Project['files']):DesktopCommandResult{
    const ctx=this.getActiveDocumentAndProject();
    if(!ctx||this.app.storage.isReadOnly())return this.failResult('READ_ONLY','Open a writable document.');
    const {document:doc,project}=ctx;
    const section=this.insertionTarget(doc,sectionId);
    if(!section)return this.failResult('INVALID_DROP','Invalid position.');
    if(doc.sections[sectionId]){
      const result=this.app.insertBlock(sectionId,block,index,files);
      return result.ok?this.okResult():this.failResult(result.code,result.message);
    }
    if(index!==undefined&&index!==0)return this.failResult('INVALID_DROP','Invalid position.');
    const operations:DocumentPatch[]=[
      {op:'insert_section',section,parentSectionId:null,index:0},
      {op:'insert_block',sectionId,index:0,block}
    ];
    const inverseOperations:DocumentPatch[]=[
      {op:'delete_block',sectionId,index:0,blockId:block.id},
      {op:'delete_section',sectionId,parentSectionId:null,index:0}
    ];
    const timestamp=new Date().toISOString();
    const next={...operations.reduce(applyDocumentPatch,doc),revision:doc.revision+1,updatedAt:timestamp};
    this.app.commitEdit(next,{id:this.nextId('tx') as TransactionRecord['id'],projectId:project.id,
      documentId:doc.id,targetId:block.id,baseRevision:doc.revision,resultRevision:next.revision,
      operations,inverseOperations,timestamp,label:'Insert content'},files);
    return this.okResult();
  }

  public insertImage(sectionId: SectionId, sourcePath?: string, index?: number, bytes?: Buffer,replaceId?:BlockId): DesktopCommandResult {
    if (this.app.storage.isReadOnly()) return this.failResult('READ_ONLY', 'Library is read-only.');
    if (!sourcePath) return this.okResult();
    const ctx = this.getActiveDocumentAndProject();
    const section = ctx&&this.insertionTarget(ctx.document,sectionId);
    if (!ctx || !section) return this.failResult('NOT_FOUND', 'Section not found.');
    if (index !== undefined && (!Number.isInteger(index) || index < 0 || index > section.blockIds.length))
      return this.failResult('INVALID_DROP', 'Invalid position.');
    try {
      if(this.folders.missing(ctx.project))return this.failResult('STORAGE','Change storage location before importing images.');
      const old=replaceId&&ctx.document.blocks[replaceId];
      if(replaceId&&(!old||old.kind!=='image'||old.fileId!==''||!section.blockIds.includes(replaceId)))
        return this.failResult('INVALID_DROP','The image placeholder changed.');
      const saved = importWaveformImage(ctx.project, path.join(this.projectRoot, 'files'), {
        fileId: randomUUID() as FileId, blockId: replaceId??this.nextId('blk-img') as BlockId,
        sourcePath: bytes ? '' : sourcePath, bytes, displayName: path.basename(sourcePath),
      });
      if(old&&old.kind==='image'){
        return this.replaceBlock({...ctx,project:saved.project},old,{...old,fileId:saved.block.fileId,
          revision:old.revision+1,updatedAt:new Date().toISOString()},'Fill image placeholder');
      }
      return this.insertContent(sectionId,saved.block,index,saved.project.files);
    } catch { return this.failResult('IMAGE_IMPORT', 'Import failed. Check file and library permissions.'); }
  }

  private readonly projection=new EditorProjection();
  private readonly frames=new DocumentFrames(this.projection);
  public captureChange(base:Base,cell?:string){
    const before=this.frames.current;
    return (reply:DesktopCommandResult)=>before?packChange(base,before,this.frames.current,reply,cell):reply;
  }
  // A second visit to the same project and document must reject first-visit commands.
  private scope:CommandScope={projectId:null,documentId:null,session:0};
  private currentScope():CommandScope{
    const projectId=this.app.workspace.getActiveProject()?.id??null;
    const documentId=this.app.workspace.getActiveDocument()?.id??null;
    if(projectId!==this.scope.projectId||documentId!==this.scope.documentId)
      this.scope={projectId,documentId,session:this.scope.session+1};
    return this.scope;
  }

  public checkScope(expected?:CommandScope):DesktopCommandResult|undefined{
    if(!expected)return;
    const current=this.currentScope();
    if(current.session!==expected.session||current.projectId!==expected.projectId||current.documentId!==expected.documentId)
      return {ok:false,code:'STALE_COMMAND',state:this.getState()};
  }

  public getState(): DesktopViewState {
    const ws = this.app.workspace;
    const activeProj = ws.getActiveProject();
    const activeDoc = ws.getActiveDocument();
    const layout = ws.getLayoutState();
    const statusBar = ws.getStatusBar();
    const draft=activeProj&&this.app.recovery?.get(activeProj.id);
    if(this.app.recovery)statusBar.saveStatus=draft?.error?'error':
      draft&&(!activeDoc||draft.ids.includes(activeDoc.id))?'dirty':'saved';
    const windowed=statusBar.blockCount>80;

    const projects: DesktopProjectSummary[] = ws.getProjects().map((p) => ({
      id: p.id,
      name: ws.projectDisplayName(p),
      revision: p.revision,
      folder:this.app.storageFor(p.id).libraryRoot,missing:this.folders.missing(p),
      createdAt:p.createdAt,updatedAt:p.updatedAt,documentCount: p.documentOrder.length,
    }));

    const documents: DesktopDocumentTab[] = activeProj
      ? activeProj.documentOrder
          .map((docId, idx) => {
            const d = activeProj.documents[docId];
            if (!d) return null;
            return {
              starred:!!d.starred,createdAt:d.createdAt,updatedAt:d.updatedAt,tags:d.tags, count:Object.keys(d.sections).length,
              first:d.rootSectionIds[0]?serializeNodes(d.sections[d.rootSectionIds[0]]?.title??[]):'',
              id: d.id,
              name: d.name,
              tagColor: ws.getDocumentTagColor(d.id, idx),
              revision: d.revision,
            };
          })
          .filter((d): d is DesktopDocumentTab => d !== null)
      : [];

    const frame=activeDoc&&activeProj?this.frames.read(this.app,activeDoc,activeProj,windowed):undefined;
    if(!frame)this.frames.current=undefined;
    return {
      files:frame?.attachments??[],
      deletedDocuments:(activeProj?.deletedDocuments??[]).map(({id,name})=>({id,name})),
      unavailableFolders:this.folders.unavailable,
      libraryRoot: this.libraryRoot,
      ...(this.extensionEditor&&{extensionEditor:this.extensionEditor}),
      offlineOnly: true,
      readOnly: this.app.storage.isReadOnly(),
      historyCursor:this.app.historyCursor(),
      canUndo: !this.app.storage.isReadOnly() && this.app.canUndo(),
      canRedo: !this.app.storage.isReadOnly() && this.app.canRedo(),
      projects,
      tagClipboard:this.tagClip&&(!this.tagClip.cut||this.tagClip.source.projectId===activeProj?.id)
        ?{count:this.tagClip.ids.length,cut:this.tagClip.cut,source:this.tagClip.source.id,ids:this.tagClip.ids}:undefined,
      activeProjectId: activeProj?.id ?? null,
      commandScope:this.currentScope(),
      activeProjectFile: activeProj ? this.app.storageFor(activeProj.id).projectPath(activeProj.id) : undefined,
      activeDocumentId: activeDoc?.id ?? null,
      documents,
      outline:frame?.outline??[],
      sections:frame?.sections??[],renderTokens:frame?.tokens??{},
      toolboxTags: BUILTIN_TOOLBOX_TAGS,
      layout,
      statusBar,windowed,dirtyDocuments:draft?.ids??[],
      lastError: this.lastError,errorId:this.errorId,errorFolder:this.lastError?this.errorFolder:undefined,
    };
  }

  private okResult(): DesktopCommandResult {
    this.lastError = null;
    return { ok: true, state: this.getState() };
  }

  private failResult(code: string, message: string): DesktopCommandResult {
    this.errorId++;
    this.errorFolder=undefined;
    if(code==='READ_ONLY'){
      const failed=this.app.workspace.getProjects().find(p=>this.app.getAutosaveState(p.id)?.lastError?.code==='READ_ONLY');
      const project=failed??this.app.workspace.getActiveProject();
      const global=this.app.storage.isReadOnly()||!project;
      const store=global?this.app.storage:this.app.storageFor(project.id);
      if(store.isReadOnly()||failed||/[\u4e00-\u9fff]/.test(message)){
        this.errorFolder=global?'':project.id;
        const name=global?'Library':'Project';
        message=store.readOnlyReason==='locked'?name+' opened read-only. Another instance held the write lock.':
          store.readOnlyReason==='initialization'?name+' opened read-only. Storage initialization failed.':
          name+' is read-only. Check folder write permissions.';
      }
    }
    if (/[\u4e00-\u9fff]/.test(message)) message = 'Could not complete this action ('+code+').';
    this.lastError = message;
    return { ok: false, code, message, state: this.getState() };
  }

  private missingMessage(){
    const p=this.app.workspace.getProjects().find(p=>this.folders.missing(p)&&this.app.getAutosaveState(p.id)?.pendingDirty);
    return p?'Storage unavailable for '+this.app.workspace.projectDisplayName(p)+'. Choose Change storage location to save the open project.':undefined;
  }

  private async ensureSavedBeforeContextSwitch(): Promise<
    { ok: true } | { ok: false; code: string; message: string }
  > {
    if(this.app.recovery){
      this.app.recovery.flush();
      return {ok:true};
    }
    const saveState = await this.app.saveNow();
    if (saveState && (saveState.status === 'error' || saveState.pendingDirty)) {
      return {
        ok: false,
        code: saveState.lastError?.code ?? 'SAVE_FAILED',
        message: this.missingMessage() ?? saveState.lastError?.message ?? 'Save failed. The current library is still open.',
      };
    }
    return { ok: true };
  }

  public binItems() {
    return this.folders.roots.flatMap(root=>new ProjectBin(root).list().map(({id,name}) => ({id,name})));
  }

  public previewScript(id:BlockId,index:number,diff:boolean){
    const ctx=this.getActiveDocumentAndProject();
    const block=ctx?.document.blocks[id];
    const rec=block?.kind==='script'?ctx?.project.files[block.fileId]:undefined;
    const version=rec?.versions[index];
    const root=path.join(this.projectRoot,'files');
    if(!rec||rec.kind!=='copy'||!version||!/^[-\w]+$/.test(rec.id)||rec.versions.some(v=>!/^[-\w]+$/.test(v.versionId)))return 'Version unavailable.';
    try{
      if(diff&&index>0){
        if(version.byteSize>1048576||rec.versions[index-1]!.byteSize>1048576)return 'Too large to compare.';
        const result=diffManagedScriptVersions(root,rec,rec.versions[index-1]!.versionId,version.versionId);
        return result.ok?result.lines.map(l=>(l.type==='added'?'+ ':l.type==='removed'?'- ':'  ')+l.line).join('\n'):'Comparison unavailable.';
      }
      const result=previewManagedVersion(root,rec,version.versionId);
      return result.ok?result.content+(result.truncated?'\n[Truncated]':''):'Preview unavailable.';
    }catch{return 'Unable to read version.'}
  }

  public ic(c:IcCommand,source?:string):DesktopCommandResult{
    const ctx=this.getActiveDocumentAndProject();
    if(!ctx||this.app.storage.isReadOnly())return this.failResult('READ_ONLY','Open a writable document.');
    const {document:doc,project}=ctx;
    if(c.action==='startText'){
      if(c.documentId!==doc.id||doc.rootSectionIds.length)return this.failResult('INVALID_DROP','The document changed. Try again.');
      return this.insertParagraph(('intro-'+doc.id) as SectionId,'');
    }
    if(c.action==='dragHeading'||c.action==='insertHeading'){
      const order=(value:Document)=>({op:'reorder_headings' as const,sections:value.sections,rootSectionIds:value.rootSectionIds});
      try{
        const inserting=c.action==='insertHeading';
        if(inserting&&c.documentId!==doc.id)return this.failResult('INVALID_DROP','The active document changed.');
        let source=(inserting?this.nextId('sec'):c.source) as SectionId, base=doc;
        if(inserting){
          if(c.level<this.rootLevel||![1,2,3,4].includes(c.level))return this.failResult('INVALID_DROP','Invalid heading level.');
          // Stage the empty heading in memory. Only the final reading order enters history.
          const heading={id:source,documentId:doc.id,parentSectionId:null,level:c.level,
            title:[{kind:'text' as const,text:'New section'}],revision:1,blockIds:[],childSectionIds:[],tags:{labels:[]}};
          base={...doc,sections:{...doc.sections,[source]:heading},rootSectionIds:[...doc.rootSectionIds,source]};
        }else if(c.copy){
          const clip=collectTags(doc,[source],false,c.folded?[]:[source],c.foldedIds??(c.folded?[source]:[]));
          if(clip.entries[0]?.block)throw Error('Expected heading');
          const cloned=pasteTags(project,doc,clip,undefined,undefined,{before:c.before},this.rootLevel);
          this.app.commitTagTransfer(cloned.result);
          return {...this.okResult(),insertedTags:cloned.inserted,insertedFolded:cloned.insertedFolded};
        }
        const next=dragHeading(base,source,c.before,!inserting&&c.folded,()=>this.nextId('section') as SectionId,inserting);
        if(next===doc)return this.okResult();
        const document={...next,revision:doc.revision+1};
        const transaction:TransactionRecord={id:this.nextId('tx') as TransactionRecord['id'],projectId:project.id,
          documentId:doc.id,targetId:doc.id,baseRevision:doc.revision,resultRevision:document.revision,
          operations:[order(next)],inverseOperations:[order(doc)],
          timestamp:next.updatedAt,label:inserting?'Insert H'+c.level:'Move heading'};
        this.app.commitEdit(document,transaction);
        return {...this.okResult(),insertedTags:[source],insertedFolded:!inserting&&c.folded?[source]:undefined};
      }catch{return this.failResult('INVALID_DROP','The drop target is no longer available.')}
    }
    if(c.action==='heading'){
      const src=doc.sections[c.source as SectionId],dst=doc.sections[c.target as SectionId];
      if(!src||!dst||src===dst)return this.okResult();
      const parent=c.position==='inside'?dst.id:dst.parentSectionId;
      const list=parent?doc.sections[parent]!.childSectionIds:doc.rootSectionIds;
      const ids=list.filter(id=>id!==src.id);
      const at=c.position==='inside'?ids.length:ids.indexOf(dst.id)+Number(c.position==='after');
      if(parent===src.parentSectionId&&list.indexOf(src.id)===at)return this.okResult();
      const res=moveSectionWithTx(doc,project.id,src.id,parent,at,this.rootLevel);
      if(!res.ok)return this.failResult(res.code,'Cannot move a heading into its own subtree or below H4.');
      this.app.commitEdit(res.document,res.transaction);
      return this.okResult();
    }
    if(c.action!=='record')return this.failResult('INVALID','Unsupported command.');
    const sec=this.insertionTarget(doc,c.section as SectionId);
    if(!sec||c.index!==undefined&&(!Number.isInteger(c.index)||c.index<0||c.index>sec.blockIds.length))return this.failResult('INVALID_DROP','Invalid position.');
    if(this.folders.missing(project))return this.failResult('STORAGE','Change storage location before importing files.');
    const folder=path.join(this.projectRoot,'files');
    try{
      if(c.browse&&!source)return {...this.okResult(),code:'CANCELED'};
      const old=c.block?doc.blocks[c.block as BlockId]:undefined;
      if(c.block&&(!old||!sec.blockIds.includes(old.id)||readRecord(old,project)?.type!==c.input.type))return this.failResult('INVALID','Record not found.');
      const saved=createRecord(c.input,project,folder,old,source);
      if(old)return this.replaceBlock({...ctx,project:saved.project},old,saved.block,'Edit IC record');
      return this.insertContent(sec.id,saved.block,c.index,saved.project.files);
    }catch(err){return this.failResult('INVALID',err instanceof Error?err.message:'Unable to save record.')}
  }

  private busy = false;
  private async documentAction(c:DocumentAction|Extract<EditCommand,{action:'copyDocument'}>):Promise<DesktopCommandResult>{
    if(this.busy)return this.failResult('BUSY','A project operation is in progress.');
    this.busy=true;
    try{
      const ws=this.app.workspace;
      const saved=await this.ensureSavedBeforeContextSwitch();
      if(!saved.ok)return this.failResult(saved.code,saved.message);
      const project=ws.getActiveProject(),id=c.id as DocumentId;
      if(!project)return this.failResult('NOT_FOUND','Select a project.');
      if(this.folders.missing(project))return this.failResult('STORAGE','Change storage location first.');
      if(c.action==='copyDocument'){
        const target=ws.getProjects().find(p=>p.id===c.target),doc=project.documents[id];
        if(!doc||project.id!==c.source||doc.projectId!==project.id||!target||target.id===project.id)
          return this.failResult('INVALID','Drag a document to another project.');
        if(this.folders.missing(target))return this.failResult('STORAGE','Destination unavailable. Check the project folder.');
        try{
          const name=copyToProject(project,doc,target,this.app.storageFor(project.id).libraryRoot,
            this.app.storageFor(target.id).libraryRoot,next=>this.app.saveDocumentList(next));
          return {...this.okResult(),message:'Copied “'+name+'” to '+ws.projectDisplayName(target)+'.'};
        }catch(err){
          const error=err as NodeJS.ErrnoException;
          return this.failResult('COPY_FAILED',error.code?'Unable to copy attachments. Check the files and destination permissions.':error.message);
        }
      }
      const documents={...project.documents},order=[...project.documentOrder];
      let trash=[...project.deletedDocuments??[]];
      const source=c.operation==='restore'?trash.find(doc=>doc.id===id):documents[id];
      if(!source||source.projectId!==project.id)return this.failResult('NOT_FOUND','Document not found.');
      if(c.operation==='delete'&&this.app.recovery?.get(project.id)?.ids.includes(id))
        return this.failResult('DIRTY','Save or discard the changes in this document before deleting it.');
      const now=new Date().toISOString();
      const unique=(suffix:string)=>{
        const taken=new Set(Object.values(documents).map(doc=>doc.name.toLowerCase()));
        for(let i=1;;i++){
          const tail=suffix+(i===1?'':' '+i);
          const name=source.name.slice(0,120-tail.length)+tail;
          if(!taken.has(name.toLowerCase()))return name;
        }
      };
      switch(c.operation){
        case 'duplicate':{
          const copy=cloneDocument(project,source,project),key=copy.id;
          documents[key]=copy;
          order.splice(order.indexOf(id)+1,0,key);
          break;
        }
        case 'delete':
          trash.push({...source,order:order.indexOf(id)});
          delete documents[id];order.splice(order.indexOf(id),1);break;
        case 'restore':
          if(documents[id])return this.failResult('EXISTS','Document already exists.');
          documents[id]={...source,name:unique('')};order.splice(source.order,0,id);
          trash=trash.filter(doc=>doc.id!==id);break;
        case 'star':case 'unstar':
          documents[id]={...source,starred:c.operation==='star',updatedAt:now};break;
        default:return this.failResult('INVALID','Unknown document action.');
      }
      order.forEach((key,index)=>{const doc=documents[key]!;if(doc.order!==index)documents[key]={...doc,order:index}});
      const close=c.operation==='delete'&&ws.getActiveDocument()?.id===id;
      if(!this.app.saveDocumentList({...project,documents,documentOrder:order,deletedDocuments:trash}))
        return this.failResult('STORAGE','Document unchanged. Check the project location and permissions.');
      if(close)ws.returnToProjectHome();
      if(c.operation==='delete'&&this.tagClip?.source.id===id&&this.tagClip.source.projectId===project.id)this.tagClip=undefined;
      return this.okResult();
    }catch{return this.failResult('STORAGE','Could not update documents. Check the project folder.')}
    finally{this.busy=false}
  }

  public async edit(c: EditCommand, recycle?: (dir:string)=>Promise<void>): Promise<DesktopCommandResult> {
    const ws = this.app.workspace;
    if (c.action === 'reset') {
      ws.resetLayout();
      return this.okResult();
    }
    if (this.app.storage.isReadOnly()) return this.failResult('READ_ONLY','Library is read-only.');
    if(c.action==='copyDocument'||c.action==='documentAction')return this.documentAction(c);
    if(c.action==='forgetLocation'){
      if(this.busy)return this.failResult('BUSY','A project operation is in progress.');
      try{this.folders.forgetUnavailable(c.folder);return this.okResult()}
      catch{return this.failResult('STORAGE','Cannot remove this location. Retry or check profile permissions.')}
    }
    if(c.action==='cancelCut'){
      if(this.tagClip?.cut)this.tagClip=undefined;
      return this.okResult();
    }
    if(c.action==='deleteTags'||c.action==='mergeText'||c.action==='splitText'){
      const ctx=this.getActiveDocumentAndProject();
      if(!ctx||ctx.document.id!==c.documentId)return this.failResult('INVALID','Select tags in the active document.');
      try{
        const result=c.action==='deleteTags'?deleteTags(ctx.document,c.ids,c.headingOnly):reshapeText(ctx.document,c.ids,c.action);
        this.app.commitTagTransfer(result);
        if(this.tagClip?.cut&&this.tagClip.source.id===ctx.document.id&&this.tagClip.source.projectId===ctx.project.id)this.tagClip=undefined;
        return this.okResult();
      }catch(err){return this.failResult('INVALID_SELECTION',(err as Error).message)}
    }
    if(c.action==='dragBlocks'){
      const ctx=this.getActiveDocumentAndProject();
      if(!ctx)return this.failResult('INVALID','Open a document first.');
      try{
        const transfer=dragBlocks(ctx.project,ctx.document,c.ids,c.section,c.index,c.copy);
        if(!transfer)return {...this.okResult(),insertedTags:c.ids};
        this.app.commitTagTransfer(transfer.result);
        return {...this.okResult(),insertedTags:transfer.inserted};
      }catch(err){return this.failResult('INVALID_DROP',(err as Error).message)}
    }
    if(c.action==='collectTags'||c.action==='pasteTags'){
      const ctx=this.getActiveDocumentAndProject();
      if(!ctx)return this.failResult('INVALID','Open a document first.');
      try{
        if(c.action==='collectTags'){
          this.tagClip=collectTags(ctx.document,c.ids,c.cut,c.headingOnly,c.folded);
          return this.okResult();
        }
        if(!this.tagClip)return this.failResult('EMPTY','Copy or cut tags first.');
        const clip=this.tagClip;
        if(!clip.cut&&clip.source.projectId!==ctx.project.id){
          const source=this.app.workspace.getProjects().find(p=>p.id===clip.source.projectId);
          if(!source)return this.failResult('NOT_FOUND','Open the source project and copy the tags again.');
          if(this.folders.missing(ctx.project))return this.failResult('STORAGE','Check the destination project folder.');
          const inserted=withCopiedAttachments(source,ctx.project,this.app.storageFor(source.id).libraryRoot,
            this.app.storageFor(ctx.project.id).libraryRoot,(remap,files)=>{
              const entries=clip.entries.map(entry=>entry.block?{...entry,block:remap(entry.block)}:entry);
              const transfer=pasteTags({...ctx.project,files},ctx.document,{...clip,entries},c.at,c.after,undefined,this.rootLevel);
              this.app.commitTagTransfer(transfer.result,undefined,files);
              return {insertedTags:transfer.inserted,insertedFolded:transfer.insertedFolded};
            });
          return {...this.okResult(),...inserted};
        }
        const {result,pair,inserted,insertedFolded}=pasteTags(ctx.project,ctx.document,clip,c.at,c.after,undefined,this.rootLevel);
        this.app.commitTagTransfer(result,pair);
        if(this.tagClip.cut)this.tagClip=undefined;
        return {...this.okResult(),insertedTags:inserted,insertedFolded};
      }catch(err){return this.failResult('TAG_CLIPBOARD',(err as Error).message);}
    }
    if(c.action==='replace')return this.replaceText(c.hits,c.replacement);
    if(c.action==='format'){
      const ctx=this.getActiveDocumentAndProject();
      if(!ctx||!Number.isInteger(c.start)||!Number.isInteger(c.end)||c.start<0||c.end<=c.start||c.end>c.source.length)
        return this.failResult('INVALID','Select text in a heading, paragraph or conclusion.');
      try{
        if('heading' in c){
          const section=ctx.document.sections[c.heading as SectionId];
          if(!section||serializeNodes(section.title)!==c.source)
            return this.failResult('INVALID','Heading changed. Select the text again.');
          const nodes=formatRange(section.title,c.start,c.end,c.format,c.color,c.size);
          const result=updateInlineFieldWithTx(ctx.document,ctx.project.id,section.id,'title',nodes,'Format heading');
          if(!result.ok)return this.failResult(result.code,result.message);
          this.app.commitEdit(result.document,result.transaction);
          return this.okResult();
        }
        const b=ctx.document.blocks[c.block as BlockId];
        if(!b||(b.kind!=='paragraph'&&b.kind!=='conclusion')||serializeNodes(b.nodes)!==c.source)
          return this.failResult('INVALID','Text changed. Select the text again.');
        if(splitsReference(c.source,c.start,c.end))return this.failResult("INVALID","Select the entire equation reference.");
        const nodes=formatRange(b.nodes,c.start,c.end,c.format,c.color,c.size);
        return this.replaceBlock(ctx,b,{...b,nodes,revision:b.revision+1,updatedAt:new Date().toISOString()},'Format text');
      }catch(err){return this.failResult('INVALID',(err as Error).message);}
    }
    if ('section' in c) return this.editContent(c);
    if (c.action === 'document') {
      const result = ws.renameDocument(c.id as DocumentId,c.name,c.tags);
      if(!result.ok)return this.failResult(result.code,result.message);
      // The in-memory rename is ready for recovery even if storage disappeared.
      if(this.folders.missing(ws.getActiveProject()!))return this.okResult();
      return this.app.recovery?this.okResult():this.saveNow();
    }
    if (this.busy) return this.failResult('BUSY','A project operation is in progress.');
    this.busy = true;
    try {
      const saved = await this.ensureSavedBeforeContextSwitch();
      if (!saved.ok) return this.failResult(saved.code, saved.message);
      const projects = ws.getProjects();
      if (c.action === 'empty' && recycle) {
        for(const root of this.folders.roots){
          const bin=new ProjectBin(root);
          const entries=bin.list();
          await bin.empty(projects,recycle);
          for(const archived of entries)this.folders.forgetArchived(archived.id);
        }
        return this.okResult();
      }
      if (!('id' in c)) return this.failResult('INVALID','Unknown operation.');
      const live=projects.find(p=>p.id===c.id);
      if(live&&this.folders.missing(live))return this.failResult('STORAGE','Change storage location first.');
      const bin=new ProjectBin(this.app.storageFor(c.id as ProjectId).libraryRoot);
      const archived = bin.list();
      const target = (c.action === 'restore' ? archived : projects).find(p => p.id === c.id);
      if (!target) return this.failResult('NOT_FOUND','Project not found.');
      if (c.action === 'archive') {
        if(this.app.recovery?.get(target.id))return this.failResult('DIRTY','Save or discard changes before deleting this project.');
        bin.archive(target.id);
        this.app.detachSavedProject(target);
      } else {
        const previousName = c.action === 'restore' ? target.name : ws.projectDisplayName(target);
        const name = (c.name ?? previousName).trim();
        if (!name || name.length > 120)
          return this.failResult('NAME','Choose a unique project name (1–120 characters).');
        if (c.action === 'restore') {
          if(ws.projectNameTaken(name))throw new DuplicateProjectNameError();
          bin.restore(target);
          this.app.attachSavedProject(target);
          ws.switchProject(target.id);
          ws.returnToProjectHome();
        }
        if (previousName !== name) {
          this.app.renameProject(target,name);
          const result = await this.ensureSavedBeforeContextSwitch();
          if (!result.ok) return this.failResult(result.code,result.message);
        }
      }
      return this.okResult();
    } catch (err) {
      if(err instanceof DuplicateProjectNameError)return this.failResult(err.code,err.message);
      return this.failResult('STORAGE','Operation incomplete. Check permissions and refresh the Recycle Bin.');
    } finally { this.busy = false; }
  }

  private replaceText(hits:TextHit[],replacement:string):DesktopCommandResult {
    const ctx=this.getActiveDocumentAndProject();
    const stale=()=>this.failResult('INVALID','Text changed. Find again before replacing.');
    if(!ctx||!hits.length)return stale();
    const doc=ctx.document,timestamp=new Date().toISOString();
    const plan = planReplacement(doc, hits, replacement, timestamp);
    if ('error' in plan) return this.failResult('INVALID', plan.error);
    const {operations, inverseOperations} = plan;
    if (!operations.length) return this.okResult();
    const next={...operations.reduce(applyDocumentPatch,doc),revision:doc.revision+1,updatedAt:timestamp};
    this.app.commitEdit(next,{id:this.nextId('tx') as TransactionRecord['id'],projectId:ctx.project.id,
      documentId:doc.id,targetId:doc.id,baseRevision:doc.revision,resultRevision:next.revision,
      operations,inverseOperations,timestamp,label:'Replace text'});
    return this.okResult();
  }

  private insertBody(c:Extract<EditCommand,{action:'body'}>):DesktopCommandResult {
    const ctx=this.getActiveDocumentAndProject();
    const doc=ctx?.document;
    const section=doc?.sections[c.section as SectionId];
    const block=doc?.blocks[c.block as BlockId];
    const index=section?.blockIds.indexOf(c.block as BlockId)??-1;
    const {start,end,source,content}=c;
    if(!ctx||!doc||!section||index<0||block?.kind!=='paragraph'||serializeNodes(block.nodes)!==source||
       !Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>source.length)
      return this.failResult('INVALID','The paragraph changed. Please try again.');
    if(splitsReference(source,start,end))return this.failResult('INVALID','Insert outside an equation reference.');
    const heading=content.kind==='heading';
    const left=source.slice(0,start), right=source.slice(end);
    const before=parseRichTextInput(heading?left.replace(/\n$/,''):left,'body');
    const after=parseRichTextInput(heading?right.replace(/^\n/,''):right,'body');
    if(before.hasErrors||after.hasErrors)return this.failResult('INVALID','Insert outside an equation.');
    const timestamp=new Date().toISOString();
    const operations:DocumentPatch[]=[], inverseOperations:DocumentPatch[]=[];
    let destination=section.id, files:Project['files']|undefined, item:Block|undefined;
    const id=this.nextId('blk') as BlockId;
    const base={id,createdAt:timestamp,updatedAt:timestamp,revision:1,tags:createParagraphBlock(id,'').tags};
    switch(content.kind){
      case 'heading': {
        const {level,title}=content;
        const promote=start===0 && end===source.length && title===source;
        if(promote && /[\r\n]/.test(title))return this.failResult('INVALID','Select a single-line paragraph for a heading.');
        if(level>(section.preamble?this.rootLevel:section.level+1)||level<this.rootLevel||![1,2,3,4].includes(level))return this.failResult('LEVEL','Create the parent heading first.');
        const parsed=parseRichTextInput(title,'title');
        if(parsed.hasErrors)return this.failResult('INVALID','Use inline math in headings.');
        destination=this.nextId('sec') as SectionId;
        const ordered=splitAtParagraph(doc,block.id,{
          id:destination,documentId:doc.id,parentSectionId:null,level,
          title:promote?block.nodes:parsed.nodes,revision:1,blockIds:[],childSectionIds:[],
          tags:promote?block.tags:{labels:[]}
        },()=>this.nextId('section') as SectionId);
        operations.push({op:'reorder_headings',sections:ordered.sections,rootSectionIds:ordered.rootSectionIds});
        inverseOperations.push({op:'reorder_headings',sections:doc.sections,rootSectionIds:doc.rootSectionIds});
        break;
      }
      case 'table': {
        const table=createTableBlockFromTsv(content.tsv,{blockId:id,spans:content.spans,styles:content.styles});
        if(!table.ok)return this.failResult('TABLE',table.message);
        item=table.block;
        break;
      }
      case 'math': {
        const tex=mathInput.tex(content.tex);
        const result=render(tex,true);
        if(!result.ok)return this.failResult('MATH',result.error.message);
        item={...base,kind:'math',tex};
        break;
      }
      case 'code': item={...base,...content};break;
      case 'image': {
        try {
          if(this.folders.missing(ctx.project))return this.failResult('STORAGE','Change storage location before importing images.');
          const saved=importWaveformImage(ctx.project,path.join(this.projectRoot,'files'),{
            fileId:randomUUID() as FileId,blockId:id,sourcePath:'',bytes:Buffer.from(content.data),
            displayName:'Clipboard-'+Date.now()+'.'+(content.format??'png')});
          item=saved.block;
          files=saved.project.files;
        } catch {return this.failResult('IMAGE','Could not save the image.');}
        break;
      }
      default:return this.failResult('INVALID','Unsupported content.');
    }
    // Undo the paragraph split before restoring the original outline.
    function insert(sectionId:SectionId,index:number,value:Block){
      operations.push({op:'insert_block',sectionId,index,block:value});
      inverseOperations.unshift({op:'delete_block',sectionId,index,blockId:value.id,removedBlock:value});
    }
    operations.push({op:'delete_block',sectionId:section.id,index,blockId:block.id,removedBlock:block});
    inverseOperations.unshift({op:'insert_block',sectionId:section.id,index,block});
    const prefix=!!serializeNodes(before.nodes);
    const suffix=!!serializeNodes(after.nodes);
    const retained={...block,revision:block.revision+1,updatedAt:timestamp};
    if(prefix)insert(section.id,index,{...retained,nodes:sliceNodes(block.nodes,0,serializeNodes(before.nodes).length)});
    const fromIndex=index+Number(prefix);
    let pos=heading?0:fromIndex;
    if(item){
      const tags=prefix||suffix?item.tags:block.tags;
      insert(destination,pos++,{...item,tags:content.kind==='math'&&content.numbered!==undefined
        ?{...tags,numberEquation:content.numbered}:tags});
    }
    if(suffix)insert(destination,pos++,{...(prefix?createParagraphBlock(this.nextId('blk-p') as BlockId,''):retained),nodes:sliceNodes(block.nodes,source.length-serializeNodes(after.nodes).length,Infinity)});
    const next={...operations.reduce(applyDocumentPatch,doc),revision:doc.revision+1,updatedAt:timestamp};
    this.app.commitEdit(next,{id:this.nextId('tx') as TransactionRecord['id'],projectId:ctx.project.id,
      documentId:doc.id,targetId:destination,baseRevision:doc.revision,resultRevision:next.revision,
      operations,inverseOperations,timestamp,label:'Insert '+content.kind},files);
    return this.okResult();
  }

  private editContent(c: Exclude<Extract<EditCommand,{section:string}>,{action:'dragBlocks'}>): DesktopCommandResult {
    const ctx = this.getActiveDocumentAndProject();
    if(c.action==='body')return this.insertBody(c);
    const section = ctx&&c.action==='code'&&!c.block?this.insertionTarget(ctx.document,c.section as SectionId):ctx?.document.sections[c.section as SectionId];
    if (!ctx || !section) return this.failResult('NOT_FOUND','Section not found.');
    const doc = ctx.document;
    const block = c.block ? doc.blocks[c.block as BlockId] : undefined;
    if (c.block && (!block || (c.action !== 'move' && !section.blockIds.includes(block.id))))
      return this.failResult('NOT_FOUND','Block not found.');
    const timestamp = new Date().toISOString();
    const patch = (op:DocumentPatch, inverse:DocumentPatch) => {
      const next = {...applyDocumentPatch(doc,op),revision:doc.revision+1,updatedAt:timestamp};
      this.app.commitEdit(next,{id:this.nextId('tx') as TransactionRecord['id'],projectId:ctx.project.id,
        documentId:doc.id,targetId:block?.id??section.id,baseRevision:doc.revision,resultRevision:next.revision,
        operations:[op],inverseOperations:[inverse],timestamp,label:c.action});
      return this.okResult();
    };
    if(c.action==='cells'){
      if(block?.kind!=='table')return this.failResult('INVALID','Select a table.');
      try{
        const dirty=new Set<string>();
        const next=changeCells(block,c.keys,c.change,dirty);
        const result=this.replaceBlock(ctx,block,next,'Edit table selection');
        return result.ok&&dirty.size&&next.rows.length===block.rows.length&&next.headers.length===block.headers.length
          ?{...result,dirtyCells:[...dirty]}:result;
      }catch(err){return this.failResult('INVALID',(err as Error).message)}
    }
    if(c.action==='convert'){
      if(!block || !canConvert(block) || !convertible(c.kind))
        return this.failResult('INVALID','Choose a compatible text tag.');
      const current=tagKind(block);
      if(current===c.kind)return this.okResult();
      const {id,createdAt,revision}=block;
      const {field,...metadata}=block.tags;
      const tags=c.kind==='field'?{...metadata,field:DesktopSessionController.newField(c.fieldColor)}:metadata;
      const kind=c.kind==='field'?'paragraph':c.kind;
      const base={id,createdAt,tags,revision:revision+1,updatedAt:timestamp};
      if(kind==='code'){
        if(block.kind==='code')return this.okResult();
        if(block.nodes.some(n=>n.kind!=='text'||n.marks?.length))
          return this.failResult('INVALID','Only plain text can become code. Clear formatting and equations first.');
        return this.replaceBlock(ctx,block,{...base,kind:'code',language:'text',code:serializeNodes(block.nodes)},'Change tag type');
      }
      if(block.kind==='code'){
        const parsed=parseRichTextInput(block.code,kind==='paragraph'?'body':'conclusion');
        if(parsed.hasErrors||parsed.nodes.some(n=>n.kind!=='text')||serializeNodes(parsed.nodes)!==block.code)
          return this.failResult('INVALID','Code containing math delimiters cannot be converted safely.');
        return this.replaceBlock(ctx,block,{...base,kind,nodes:parsed.nodes},'Change tag type');
      }
      return this.replaceBlock(ctx,block,{...base,kind,nodes:block.nodes},'Change tag type');
    }
    if(c.action==='centerText'||c.action==='alignText'){
      if(block?.kind!=='paragraph'||!section.blockIds.includes(block.id))
        return this.failResult('INVALID','Select a text block.');
      const value=c.action==='alignText'?c.alignment:paragraphAlignment(block)==='center'?'left':'center';
      if(!['left','center','right'].includes(value))return this.failResult('INVALID','Invalid alignment.');
      return this.replaceBlock(ctx,block,{...block,centered:undefined,alignment:value==='left'?undefined:value,
        revision:block.revision+1,updatedAt:timestamp},'Align text');
    }
    if(c.action==='alignMedia'){
      if(!block||!section.blockIds.includes(block.id)||block.kind!=='image'||
        !['left','center','right'].includes(c.alignment))
        return this.failResult('INVALID_ALIGNMENT','Choose left, center or right alignment for an image.');
      if(block.alignment===c.alignment)return this.okResult();
      return this.replaceBlock(ctx,block,{...block,alignment:c.alignment,revision:block.revision+1,updatedAt:timestamp},
        'Align '+block.kind);
    }
    if(c.action==='resize'){
      const size=c.size;
      const invalid=()=>this.failResult('INVALID_SIZE','Check the image or table dimensions.');
      const pixels=(n:number,min:number)=>Number.isSafeInteger(n)&&n>=min&&n<=32768;
      if(!block||!section.blockIds.includes(block.id))return invalid();
      const revision=block.revision+1,updatedAt=timestamp;
      if(block.kind==='image'){
        if(size!==null&&(size.kind!=='image'||!pixels(size.widthPx,1)||!pixels(size.heightPx,1)||
          typeof size.lockAspect!=='boolean'||(size.crop!==undefined&&(!size.crop||
            ![size.crop.width,size.crop.height].every(v=>Number.isFinite(v)&&v>0&&v<=1)||
            ![size.crop.left??0,size.crop.top??0].every(v=>Number.isFinite(v)&&v>=0)||
            (size.crop.left??0)+size.crop.width>1+1e-10||(size.crop.top??0)+size.crop.height>1+1e-10))))return invalid();
        return this.replaceBlock(ctx,block,{...block,revision,updatedAt,widthPx:size?.widthPx,
          heightPx:size?.heightPx,lockAspect:size?.lockAspect,crop:size?.crop},'Resize image');
      }
      if(block.kind==='table'){
        const valid=(values:readonly number[],count:number,min:number)=>Array.isArray(values)&&
          values.length===count&&Array.from(values).every(n=>pixels(n,min));
        // A height-only edit leaves the latest column layout (including automatic widths) intact.
        if(size!==null&&(size.kind!=='table'||(size.fitMode!==undefined&&!['both','col','row'].includes(size.fitMode))||
          (size.columnWidthsPx===undefined?size.fitMode==='both'||size.fitMode==='col':!valid(size.columnWidthsPx,block.headers.length,32))||
          !valid(size.rowHeightsPx,block.rows.length+1,24)))return invalid();
        return this.replaceBlock(ctx,block,{...block,revision,updatedAt,columnWidthsPx:size?(size.columnWidthsPx??block.columnWidthsPx):undefined,
          rowHeightsPx:size?.rowHeightsPx,fitMode:size?.fitMode},'Resize table');
      }
      return invalid();
    }
    if (c.action === 'properties') {
      const tags = c.tags;
      if ((tags.showCoordinates!==undefined&&typeof tags.showCoordinates!=='boolean') ||
        (tags.numberEquation!==undefined&&typeof tags.numberEquation!=='boolean') ||
        (tags.wrapEquation!==undefined&&typeof tags.wrapEquation!=='boolean') ||
        (tags.numberTable!==undefined&&typeof tags.numberTable!=='boolean') ||
        (tags.numberFigure!==undefined&&typeof tags.numberFigure!=='boolean') ||
        (tags.showLabels!==undefined&&typeof tags.showLabels!=='boolean') ||
        !Array.isArray(tags.labels) || !tags.labels.every(label=>typeof label==='string'))
        return this.failResult('INVALID','Invalid properties.');
      if(c.level!==undefined){
        if(block||c.level<this.rootLevel||![1,2,3,4].includes(c.level))return this.failResult('INVALID','Select a heading level from H'+this.rootLevel+' to H4.');
        if(c.level!==section.level){
          let parent:SectionId|null;
          let index:number;
          if(c.level<section.level){
            // Promote after the enclosing branch, keeping its other children attached.
            let anchor=section;
            while(anchor.parentSectionId&&anchor.level>c.level)anchor=doc.sections[anchor.parentSectionId!]!;
            parent=anchor.parentSectionId;
            const siblings=parent?doc.sections[parent]!.childSectionIds:doc.rootSectionIds;
            index=siblings.indexOf(anchor.id)+1;
          }else{
            // Only the preceding sibling's rightmost branch can accept a demotion in place.
            const siblings=section.parentSectionId?doc.sections[section.parentSectionId]!.childSectionIds:doc.rootSectionIds;
            let candidate=siblings[siblings.indexOf(section.id)-1];
            while(candidate&&doc.sections[candidate]!.level<c.level-1)
              candidate=doc.sections[candidate]!.childSectionIds.at(-1);
            if(!candidate)return this.failResult('LEVEL','Create a preceding H'+(c.level-1)+' heading first.');
            parent=candidate;
            index=doc.sections[parent]!.childSectionIds.length;
          }
          const moved=moveSectionWithTx(doc,ctx.project.id,section.id,parent,index,this.rootLevel);
          if(!moved.ok)return this.failResult(moved.code,'This change would place a subheading below H4.');
          const op:DocumentPatch={op:'section_tags',sectionId:section.id,tags};
          const tx=moved.transaction;
          this.app.commitEdit(applyDocumentPatch(moved.document,op),{...tx,label:'Change heading level',
            operations:[...tx.operations,op],inverseOperations:[{...op,tags:section.tags},...tx.inverseOperations]});
          return this.okResult();
        }
      }
      if(block?.kind==='paragraph'&&tags.numberEquation){
        const formula=block.nodes.filter(n=>n.kind!=='text'||n.text.trim());
        const node=formula[0];
        if(formula.length!==1||node?.kind!=='math'||!node.display||!render(node.tex,true).ok)
          return this.failResult('INVALID','Only a standalone display equation can be numbered.');
        const {id,createdAt,revision}=block;
        return this.replaceBlock(ctx,block,{id,createdAt,kind:'math',tex:node.tex,tags,revision:revision+1,updatedAt:timestamp},'Number equation');
      }
      if (block) return this.replaceBlock(ctx,block,{...block,tags,revision:block.revision+1,updatedAt:timestamp},'Edit properties');
      return patch({op:'section_tags',sectionId:section.id,tags},{op:'section_tags',sectionId:section.id,tags:section.tags});
    }
    if (c.action === 'move') {
      if (!block) return this.failResult('INVALID_DROP','Block not found.');
      const from = Object.values(doc.sections).find(s=>s.blockIds.includes(block.id));
      if (!from || !Number.isInteger(c.index) || c.index<0 || c.index>section.blockIds.length)
        return this.failResult('INVALID_DROP','Invalid drop position.');
      const start = from.blockIds.indexOf(block.id);
      const end = c.index - Number(from===section && start<c.index);
      if (from===section && start===end) return this.okResult();
      return patch({op:'move_block',blockId:block.id,fromSectionId:from.id,fromIndex:start,toSectionId:section.id,toIndex:end},
        {op:'move_block',blockId:block.id,fromSectionId:section.id,fromIndex:end,toSectionId:from.id,toIndex:start});
    }
    const content = {kind:'code' as const,language:c.language,code:c.code,updatedAt:timestamp};
    if (block) {
      if (block.kind!=='paragraph' && block.kind!=='code') return this.failResult('INVALID','Invalid code target.');
      return this.replaceBlock(ctx,block,{...content,id:block.id,tags:block.tags,createdAt:block.createdAt,revision:block.revision+1},'Edit code',c.group);
    }
    return this.insertContent(section.id,{...content,id:this.nextId('code') as BlockId,revision:1,
      createdAt:timestamp,tags:{labels: []}},c.index);
  }

  public async changeLocation(id:string,parent:string,recover=false):Promise<DesktopCommandResult>{
    if(this.busy)return this.failResult('BUSY','A project operation is in progress.');
    this.busy=true;
    try{
      const project=this.app.workspace.getProjects().find(p=>p.id===id);
      if(!project)return this.failResult('NOT_FOUND','Project not found.');
      if(!this.folders.missing(project)){
        if(this.app.recovery?.get(project.id))return this.failResult('DIRTY','Save or discard changes before moving this project.');
        const saved=await this.ensureSavedBeforeContextSwitch();
        if(!saved.ok)return this.failResult(saved.code,saved.message);
      }
      const latest=this.app.workspace.getProjects().find(p=>p.id===id)!;
      this.folders.relocate(latest,parent,recover);
      this.app.recovery?.clear(latest.id);
      return this.okResult();
    }catch(err){
      const error=err as NodeJS.ErrnoException;
      return this.failResult('PROJECT_FOLDER',error.code?'Cannot change storage. Check files and destination permissions.':error.message);
    }finally{this.busy=false}
  }

  public async projectAt(folder:string,name?:string,reconnect?:string):Promise<DesktopCommandResult>{
    if(this.busy)return this.failResult('BUSY','A project operation is in progress.');
    this.busy=true;
    try{
      const saved=await this.ensureSavedBeforeContextSwitch();
      if(!saved.ok)return this.failResult(saved.code,saved.message);
      const known=new Set(this.app.workspace.getProjects().map(p=>p.id));
      const id=name===undefined?await this.folders.mount(folder,undefined,reconnect):this.folders.create(name,folder);
      const base=this.app.recovery?.baseline(id);
      if(base)void base.documents;
      if(base&&!known.has(id)&&this.chooseRecovery&&!this.app.storage.isReadOnly()&&!this.app.storageFor(id).isReadOnly()){
        await this.app.recovery!.recover(base,this.chooseRecovery,work=>this.app.workspace.replaceProject(work));
      }
      this.app.workspace.switchProject(id);
      this.app.workspace.returnToProjectHome();
      return this.okResult();
    }catch(err){
      if(err instanceof DuplicateProjectNameError)return this.failResult(err.code,err.message);
      const error=err as NodeJS.ErrnoException;
      return this.failResult('PROJECT_FOLDER',error.code?'Cannot access the project folder. Check the location and permissions.':error.message);
    }finally{this.busy=false}
  }

  public async createProject(name: string): Promise<DesktopCommandResult> {
    const saved = await this.ensureSavedBeforeContextSwitch();
    if (!saved.ok) {
      return this.failResult(saved.code, saved.message);
    }
    const res = this.app.createProject(name);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public async switchProject(projectId: ProjectId,homeOnly=false,resume?:DocumentId): Promise<DesktopCommandResult> {
    const saved = await this.ensureSavedBeforeContextSwitch();
    if (!saved.ok) {
      return this.failResult(saved.code, saved.message);
    }
    // A project tab must have a valid destination before leaving the editor.
    const target=this.app.workspace.getProjects().find(p=>p.id===projectId);
    try{
      const documents=target?.documents;
      if(!homeOnly&&resume&&this.app.workspace.getActiveDocument()&&
         (!documents?.[resume]||!target?.documentOrder.includes(resume))){
        return this.failResult('STALE_TAB','The destination document is no longer available.');
      }
    }
    catch{return this.failResult('STORAGE','Project changed or is unavailable. Reopen the library.')}
    const res = this.app.workspace.switchProject(projectId);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    // Resolve the remembered tab in this project before returning a single view.
    // An obsolete tab must never redirect to the first document.
    if (!homeOnly) {
      const doc=resume??res.project.documentOrder[0];
      if(doc&&res.project.documentOrder.includes(doc)&&res.project.documents[doc]){
        this.app.workspace.openDocument(doc);
      }
    }
    return this.okResult();
  }

  public search(q:string) {
    const p=this.app.workspace.getActiveProject();
    const matches:{id:string;label:string;section?:string}[]=[];
    if(!p)return matches;
    const key=q.trim().toLowerCase();
    for(const id of p.documentOrder){
      const d=p.documents[id]!;
      if([d.name,...d.tags.labels].some(x=>x.toLowerCase().includes(key)))matches.push({id,label:d.name});
      if(!key)continue;
      for(const sec of Object.values(d.sections)){
        const title=serializeNodes(sec.title);
        const text=sec.blockIds.map(k=>d.blocks[k]).map(b=>b&&'nodes' in b?[annotation(b)?.name,serializeNodes(b.nodes)].filter(Boolean).join(' '):b?.kind==='math'?b.tex:b?.kind==='code'?b.code:b?Object.values(readRecord(b,p)?.fields??{}).join(' '):'');
        if([title,...text,...sec.tags.labels,...sec.blockIds.flatMap(k=>d.blocks[k]?.tags.labels??[])].some(t=>t.toLowerCase().includes(key)))matches.push({id,section:sec.id,label:d.name+' / '+title});
        if(matches.length>=100)return matches;
      }
    }
    return matches;
  }

  private get templateFolder(){return path.join(this.libraryRoot,'templates')}
  private readTemplate(id:string):NotebookTemplate{
    if(!/^tpl-[a-f0-9-]{36}$/.test(id))throw Error('Invalid template ID.');
    return JSON.parse(fs.readFileSync(path.join(this.templateFolder,id+'.json'),'utf8'));
  }
  public listTemplates(){
    if(!fs.existsSync(this.templateFolder))return [];
    return fs.readdirSync(this.templateFolder).filter(n=>n.endsWith('.json')).flatMap(n=>{
      const id=n.slice(0,-5);
      try{return [{id,name:this.readTemplate(id).name}]}catch{return []}
    });
  }
  public saveTemplate(name:string){
    const ctx=this.getActiveDocumentAndProject();
    if(!ctx||this.app.storage.isReadOnly()||!name.trim())return this.failResult('INVALID','Check document and write access.');
    const id='tpl-'+randomUUID();
    const tpl=extractSectionSubtreeTemplate(ctx.document,ctx.document.rootSectionIds,'document',
      {templateId:id as TemplateId,name:name.trim(),preserveFormulas:true});
    try{
      fs.mkdirSync(this.templateFolder,{recursive:true});
      fs.writeFileSync(path.join(this.templateFolder,id+'.json'),JSON.stringify(tpl),{flag:'wx'});
      return this.okResult();
    }catch{return this.failResult('WRITE_FAILED','Could not write template.')}
  }
  public fromTemplate(id:string,name:string){
    const p=this.app.workspace.getActiveProject();
    if(!p||this.app.storage.isReadOnly())return this.failResult('INVALID','No writable project.');
    try{
      const tpl=this.readTemplate(id);
      const doc=instantiateDocumentFromTemplate(tpl,p.id,'preview' as DocumentId,name,p.documentOrder.length);
      const created=this.app.createDocument(name);
      if(!created.ok)return this.failResult(created.code,created.message);
      const real=created.document;
      const sections=Object.fromEntries(Object.entries(doc.sections).map(([k,s])=>[k,{...s,documentId:real.id}]));
      this.app.initializeDocument({...real,sections,blocks:doc.blocks,rootSectionIds:doc.rootSectionIds});
      return this.okResult();
    }catch{return this.failResult('INVALID_TEMPLATE','Could not read template.')}
  }
  public async importWord(file:string):Promise<DesktopCommandResult>{
    const projectId=this.app.workspace.getActiveProject()?.id;
    const docId=this.app.workspace.getActiveDocument()?.id;
    let materialize:Awaited<ReturnType<typeof readWord>>;
    try{materialize=await (await import('./word-import')).readWord(file)}
    catch(error){
      return this.failResult('IMPORT_FAILED',error instanceof (await import('./word-package')).WordError?error.message:
        'Cannot read this Word document. Choose a valid, unencrypted .docx file.');
    }
    if(!projectId||projectId!==this.app.workspace.getActiveProject()?.id||docId!==this.app.workspace.getActiveDocument()?.id)
      return this.failResult('IMPORT_FAILED','Document changed. Please retry the import.');
    return this.importDocument(materialize,true);
  }

  public async importMarkdown(file:string):Promise<DesktopCommandResult>{
    return this.importDocument((project,dir)=>{
      const {readMarkdown}=require('./markdown-import') as typeof import('./markdown-import');
      return readMarkdown(file,project,dir);
    },false);
  }

  private async importDocument(parse:(project:Project,folder:string)=>ReturnType<typeof readMarkdown>,word:boolean):Promise<DesktopCommandResult>{
    const active=this.app.workspace.getActiveProject()?.id;
    const saved=await this.ensureSavedBeforeContextSwitch();
    if(!saved.ok)return this.failResult(saved.code,saved.message);
    const project=this.app.workspace.getActiveProject();
    if(!project||project.id!==active||this.app.storageFor(project.id).isReadOnly()||this.app.storage.isReadOnly()||this.folders.missing(project))
      return this.failResult('STORAGE','Select a writable project with an available storage folder.');
    let parsed:ReturnType<typeof readMarkdown>;
    try{
      parsed=parse(project,path.join(this.projectRoot,'files'));
    }catch(error){
      const reason=word?'Cannot import Word attachments. Check project storage.':
        error instanceof Error&&error.message.startsWith('Choose ')?error.message:
        'Could not read Markdown. Check file access and save the file as UTF-8.';
      return this.failResult('IMPORT_FAILED',reason);
    }
    const names=new Set(Object.values(project.documents).map(doc=>doc.name.toLowerCase()));
    const base=parsed.name.slice(0,120).trim();
    let name=base;
    for(let n=2;names.has(name.toLowerCase());n++){
      const suffix=' ('+n+')';
      name=base.slice(0,120-suffix.length)+suffix;
    }
    const created=this.app.createDocument(name);
    if(!created.ok)return this.failResult(created.code,created.message);
    const doc=created.document;
    const sections=Object.fromEntries(Object.entries(parsed.sections).map(([id,s])=>[id,{...s,documentId:doc.id}]));
    this.app.initializeDocument({...doc,sections,rootSectionIds:parsed.rootSectionIds,blocks:parsed.blocks},parsed.files);
    const result=this.app.recovery?this.okResult():await this.saveNow();
    if(!result.ok)return {...result,message:'Imported but not saved. '+result.message};
    return {...result,message:'Imported '+name+(parsed.missing?(word?' · Image placeholders: ':' · Image references kept as text: ')+parsed.missing:'')};
  }

  public createDocument(name: string): DesktopCommandResult {
    const res = this.app.createDocument(name);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public renameDocument(docId: DocumentId, newName: string): DesktopCommandResult {
    const res = this.app.workspace.renameDocument(docId, newName);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public reorderDocuments(orderedIds: readonly DocumentId[]): DesktopCommandResult {
    const res = this.app.workspace.reorderDocuments(orderedIds);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public openDocument(docId: DocumentId): DesktopCommandResult {
    const res = this.app.workspace.openDocument(docId);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public returnToHome(): DesktopCommandResult {
    this.app.workspace.returnToProjectHome();
    return this.okResult();
  }

  public insertSection(input: {
    parentSectionId: SectionId | null;
    level: SectionLevel;
    titleText: string;
    index?: number;
  }): DesktopCommandResult {
    const doc = this.app.workspace.getActiveDocument();
    if (!doc) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'Open or create a document first.');
    }
    const siblings =
      input.parentSectionId === null
        ? doc.rootSectionIds
        : (doc.sections[input.parentSectionId]?.childSectionIds ?? []);
    if(input.level<this.rootLevel)return this.failResult('LEVEL','Use H2 to H4 in an extension.');
    const res = this.app.insertSection({
      rootLevel:this.rootLevel,
      sectionId: this.nextId('sec') as SectionId,
      parentSectionId: input.parentSectionId,
      index: input.index ?? siblings.length,
      level: input.level,
      titleText: input.titleText,
    });
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public updateSectionTitle(sectionId: SectionId, rawTitle: string, group?:string): DesktopCommandResult {
    const ctx = this.getActiveDocumentAndProject();
    if (!ctx) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'No active document.');
    }
    const parsed = parseRichTextInput(rawTitle, 'title');
    if (parsed.hasErrors) {
      return this.failResult('INVALID_TITLE_MATH', 'Invalid heading. Use inline math only ( $...$)');
    }
    const res = updateInlineFieldWithTx(
      ctx.document,
      ctx.project.id,
      sectionId,
      'title',
      retainStyles(ctx.document.sections[sectionId]?.title??[],parsed.nodes),
      'Edit heading',
    );
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    this.app.commitEdit(res.document,res.transaction,undefined,group);
    return this.okResult();
  }

  public insertInlineMathInHost(
    hostId: SectionId | BlockId,
    field: RichTextFieldKind,
    textUtf16Offset: number,
    tex: string,
  ): DesktopCommandResult {
    const ctx = this.getActiveDocumentAndProject();
    if (!ctx) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'No active document.');
    }
    const res = insertInlineMathInHostWithTx(
      ctx.document,
      ctx.project.id,
      hostId,
      field,
      { textUtf16Offset },
      tex,
    );
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    this.app.commitEdit(res.document, res.transaction);
    return this.okResult();
  }

  public insertInlineMathAtSerializedOffset(
    hostId: SectionId | BlockId,
    field: RichTextFieldKind,
    serializedOffset: number,
    tex: string,
  ): DesktopCommandResult {
    const ctx = this.getActiveDocumentAndProject();
    if (!ctx) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'No active document.');
    }
    const nodes: readonly InlineNode[] | undefined =
      field === 'title'
        ? ctx.document.sections[hostId as SectionId]?.title
        : (() => {
            const blk = ctx.document.blocks[hostId as BlockId];
            if (!blk) return undefined;
            if (blk.kind === 'paragraph' || blk.kind === 'conclusion') return blk.nodes;
            return undefined;
          })();
    if (!nodes) {
      return this.failResult('NOT_FOUND', 'Field not found.');
    }

    let point: { hostId: SectionId | BlockId; field: RichTextFieldKind; nodeIndex: number; utf16Offset: number } | null = null;
    if (nodes.length === 0) {
      point = { hostId, field, nodeIndex: 0, utf16Offset: 0 };
    } else {
      let remaining = Math.max(0, serializedOffset);
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i]!;
        if (node.kind === 'text') {
          if (remaining <= node.text.length) {
            point = { hostId, field, nodeIndex: i, utf16Offset: remaining };
            break;
          }
          remaining -= node.text.length;
        } else {
          const mathLen = serializeNodes([node]).length;
          if (remaining === 0) {
            point = { hostId, field, nodeIndex: i, utf16Offset: 0 };
            break;
          }
          if (remaining < mathLen) {
            return this.failResult('CURSOR_INSIDE_MATH', 'Move the cursor outside the formula first.');
          }
          remaining -= mathLen;
          if (remaining === 0) {
            const nextNode = nodes[i + 1];
            point =
              nextNode && nextNode.kind === 'text'
                ? { hostId, field, nodeIndex: i + 1, utf16Offset: 0 }
                : { hostId, field, nodeIndex: i, utf16Offset: 1 };
            break;
          }
        }
      }
      if (!point) {
        const lastIdx = nodes.length - 1;
        const last = nodes[lastIdx]!;
        point = {
          hostId,
          field,
          nodeIndex: lastIdx,
          utf16Offset: last.kind === 'text' ? last.text.length : 1,
        };
      }
    }

    const res = insertInlineMathInHostWithTx(ctx.document, ctx.project.id, hostId, field, point, tex);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    this.app.commitEdit(res.document, res.transaction);
    return this.okResult();
  }

  public insertInlineMathInTitle(
    sectionId: SectionId,
    utf16Offset: number,
    tex: string,
  ): DesktopCommandResult {
    return this.insertInlineMathInHost(sectionId, 'title', utf16Offset, tex);
  }

  public reeditInlineMath(
    hostId: SectionId | BlockId,
    field: RichTextFieldKind,
    mathNodeIndex: number,
    newTex: string,
  ): DesktopCommandResult {
    const ctx = this.getActiveDocumentAndProject();
    if (!ctx) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'No active document.');
    }
    const bookmark = openFormulaEditor(
      {
        kind: 'inline',
        anchor: { hostId, field, nodeIndex: mathNodeIndex, utf16Offset: 0 },
        focus: { hostId, field, nodeIndex: mathNodeIndex, utf16Offset: 1 },
      },
      ctx.document.revision,
    );
    const res = reeditMathInHostWithTx(ctx.document, ctx.project.id, bookmark, mathNodeIndex, newTex);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    this.app.commitEdit(res.document, res.transaction);
    return this.okResult();
  }

  public insertParagraph(sectionId: SectionId, text: string, index?: number): DesktopCommandResult {
    const parsed = parseRichTextInput(text, 'body');
    const blk = {
      ...createParagraphBlock(this.nextId('blk-p') as BlockId, text),
      nodes: parsed.nodes as readonly InlineNode[],
    };
    return this.insertContent(sectionId,blk,index);
  }

  public insertConclusion(sectionId: SectionId, text: string, index?: number): DesktopCommandResult {
    const parsed = parseRichTextInput(text, 'conclusion');
    const blk = {
      ...createConclusionBlock(this.nextId('blk-c') as BlockId, text),
      nodes: parsed.nodes as readonly InlineNode[],
    };
    return this.insertContent(sectionId,blk,index);
  }

  public insertMathBlock(sectionId: SectionId, tex: string, index?: number, numberEquation=false, wrapEquation=true): DesktopCommandResult {
    const ts = new Date().toISOString();
    tex=mathInput.tex(tex);
    const rendered = render(tex, true);
    if (!rendered.ok) {
      return this.failResult(rendered.error.code, rendered.error.message);
    }
    const blk: MathBlock = {
      id: this.nextId('blk-m') as BlockId,
      kind: 'math',
      revision: 1,
      tex,
      tags: { labels: [], numberEquation, wrapEquation },
      createdAt: ts,
      updatedAt: ts,
    };
    return this.insertContent(sectionId,blk,index);
  }

  private prepareEquation(block:MathBlock,input:string,numbered?:boolean,wrapEquation?:boolean){
    const {tex}=normalizeFormulaInput(input);
    const result=render(tex,true);
    if(!result.ok)return result;
    const tags=(numbered===undefined&&wrapEquation===undefined)
      ?block.tags
      :{
        ...block.tags,
        ...(numbered===undefined?{}:{numberEquation:numbered}),
        ...(wrapEquation===undefined?{}:{wrapEquation}),
      };
    const next:MathBlock={...block,tex,error:undefined,revision:block.revision+1,updatedAt:new Date().toISOString(),tags};
    this.projection.primeMath(next);
    return {ok:true as const,next};
  }

  public editMathBlock(blockId: BlockId, tex: string,numberEquation?:boolean,wrapEquation?:boolean): DesktopCommandResult {
    const ctx=this.getActiveDocumentAndProject(),block=ctx?.document.blocks[blockId];
    if(!ctx||block?.kind!=='math')return this.failResult('NOT_FOUND','Formula not found.');
    const result=this.prepareEquation(block,tex,numberEquation,wrapEquation);
    if(!result.ok)return this.failResult(result.error.code,result.error.message);
    return this.replaceBlock(ctx,block,result.next,'Edit equation');
  }

  public async resaveEquations(id:DocumentId):Promise<DesktopCommandResult & {saved?:number;skipped?:number}>{
    const ctx=this.getActiveDocumentAndProject();
    if(!ctx||ctx.document.id!==id)return this.failResult('STALE','Document changed.');
    const {document:doc,project}=ctx;
    if(this.app.storage.isReadOnly()||this.app.storageFor(project.id).isReadOnly()||this.folders.missing(project))
      return this.failResult('STORAGE','Cannot save equations. Check project storage.');
    const blocks={...doc.blocks},sections={...doc.sections},operations:DocumentPatch[]=[],inverseOperations:DocumentPatch[]=[];
    let saved=0,skipped=0;
    const timestamp=new Date().toISOString();
    const cleanInlineNodes=(nodes:readonly InlineNode[])=>{
      let changed=false;
      const next=nodes.map(n=>{
        if(n.kind!=='math')return n;
        const tex=mathInput.tex(n.tex);
        const raw=n.raw===undefined?undefined:mathInput.tex(n.raw);
        if(tex===n.tex&&raw===n.raw)return n;
        changed=true;
        const delimiter=n.display?'$$':'$';
        return raw!==undefined&&raw!==`${delimiter}${tex}${delimiter}`?{...n,tex,raw}:{kind:'math' as const,tex,display:n.display};
      });
      return {changed,nodes:next};
    };
    for(const section of Object.values(doc.sections)){
      const cleaned=cleanInlineNodes(section.title);
      if(!cleaned.changed)continue;
      sections[section.id]={...section,title:cleaned.nodes,revision:section.revision+1};
      operations.push({op:'update_inline',hostId:section.id,field:'title',previousNodes:section.title,nextNodes:cleaned.nodes});
      inverseOperations.push({op:'update_inline',hostId:section.id,field:'title',previousNodes:cleaned.nodes,nextNodes:section.title});
      saved++;
    }
    for(const block of Object.values(doc.blocks)){
      if(block.kind==='math'){
        if(!block.tex)continue;
        const checked=this.prepareEquation(block,block.tex);
        if(!checked.ok){skipped++;continue}
        const next=checked.next;
        blocks[block.id]=next;
        saved++;
        // A refresh of identical source should not consume an undo step.
        if(block.tex!==next.tex||block.error){
          operations.push({op:'update_block',blockId:block.id,previousBlock:block,nextBlock:next});
          inverseOperations.push({op:'update_block',blockId:block.id,previousBlock:next,nextBlock:block});
        }
        continue;
      }
      if(block.kind==='paragraph'||block.kind==='conclusion'){
        const cleaned=cleanInlineNodes(block.nodes);
        if(!cleaned.changed)continue;
        const next:Block={...block,nodes:cleaned.nodes,revision:block.revision+1,updatedAt:timestamp};
        blocks[block.id]=next;
        operations.push({op:'update_block',blockId:block.id,previousBlock:block,nextBlock:next});
        inverseOperations.push({op:'update_block',blockId:block.id,previousBlock:next,nextBlock:block});
        saved++;
        continue;
      }
      if(block.kind==='table'){
        let tableChanged=false;
        const headers=block.headers.map(h=>{const c=mathInput.inline(h);if(c!==h)tableChanged=true;return c});
        const rows=block.rows.map(r=>r.map(cell=>{const c=mathInput.inline(cell.text);if(c!==cell.text){tableChanged=true;return {...cell,text:c}}return cell}));
        if(!tableChanged)continue;
        const next:Block={...block,headers,rows,revision:block.revision+1,updatedAt:timestamp};
        blocks[block.id]=next;
        operations.push({op:'update_block',blockId:block.id,previousBlock:block,nextBlock:next});
        inverseOperations.push({op:'update_block',blockId:block.id,previousBlock:next,nextBlock:block});
        saved++;
      }
    }
    if(!saved)return {...this.okResult(),saved,skipped};
    const next={...doc,sections,blocks,revision:doc.revision+1,updatedAt:timestamp};
    if(operations.length)this.app.commitEdit(next,{
      id:this.nextId('tx') as TransactionRecord['id'],projectId:project.id,documentId:id,targetId:id,
      baseRevision:doc.revision,resultRevision:next.revision,operations,inverseOperations,timestamp,label:'Re-save equations',
    });
    const result=this.app.recovery?this.okResult():await this.saveNow();
    return {...result,saved:result.ok?saved:0,skipped};
  }

  // Ordinary typing cannot change the outline or sibling blocks. Keep the full
  // command path for errors, structural edits and clients with an older revision.
  public commitDraft(document:string,revision:number,section:string,id:BlockId,
    field:'body'|'conclusion',value:string,group?:string,sourceProject?:string|null){
    const before=this.app.workspace.getActiveDocument();
    if(!before||before.id!==document||(sourceProject!==undefined&&sourceProject!==before.projectId)||
       !before.sections[section as SectionId]?.blockIds.includes(id))
      return this.failResult('STALE_DRAFT','Document changed. Draft not saved.');
    const failure=this.applyInlineText(id,field,value,group);
    if(failure)return failure;
    if(revision!==before.revision||this.app.canRedo())return this.okResult();
    const {project,document:doc}=this.getActiveDocumentAndProject()!;
    this.lastError=null;
    // Keep the IPC base in step with silent drafts without projecting the document again.
    const frame=this.frames.current?.doc===before?this.frames.read(this.app,doc,project,this.frames.current.windowed):undefined;
    const at=frame?.locations.get(id);
    const block=frame&&at?frame.sections[at.section]!.blocks[at.index]!:this.projection.draft(doc,project,doc.blocks[id]!);
    return {ok:true as const,block,token:frame?.tokens[id],revision:doc.revision,updatedAt:doc.updatedAt,
      canUndo:!this.app.storage.isReadOnly()&&this.app.canUndo(),
      historyCursor:this.app.historyCursor(),projectRevision:project.revision,projectUpdatedAt:project.updatedAt,statusBar:this.app.workspace.getStatusBar()};
  }
  public updateBlockInlineText(id:BlockId,field:'body'|'conclusion',value:string):DesktopCommandResult{
    return this.applyInlineText(id,field,value)??this.okResult();
  }
  private applyInlineText(blockId:BlockId,field:'body'|'conclusion',rawText:string,group?:string):DesktopCommandResult|undefined{
    const ctx = this.getActiveDocumentAndProject();
    if (!ctx) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'No active document.');
    }
    const existing=ctx.document.blocks[blockId];
    if(!existing||(existing.kind!=='paragraph'&&existing.kind!=='conclusion'))return this.failResult('INVALID','Invalid text block.');
    const parsed = parseRichTextInput(rawText, field);
    if (parsed.hasErrors) {
      return this.failResult('INVALID_INLINE_MATH', 'Invalid or incomplete math. Original text retained.');
    }
    const res = updateInlineFieldWithTx(
      ctx.document,
      ctx.project.id,
      blockId,
      field,
      retainStyles(existing.nodes,parsed.nodes),
      'Edit block',
    );
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    this.app.commitEdit(res.document,res.transaction,undefined,group);
  }

  public updateConclusion(blockId: BlockId, text: string): DesktopCommandResult {
    return this.updateBlockInlineText(blockId, 'conclusion', text);
  }

  public pasteExcelTable(sectionId: SectionId, rawTsv: string, index?: number, spans?:TableBlock['spans'], styles?:TableBlock['cellStyles']): DesktopCommandResult {
    const table=createTableBlockFromTsv(rawTsv,{blockId:this.nextId('blk-tbl') as BlockId,spans,styles});
    return table.ok?this.insertContent(sectionId,table.block,index):this.failResult('INVALID_TABLE',table.message);
  }

  public updateTableCellText(
    blockId: BlockId,
    rowIndex: number,
    colIndex: number,
    nextText: string,
    group?:string,
  ): DesktopCommandResult {
    const ctx = this.getActiveDocumentAndProject();
    if (!ctx) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'No active document.');
    }
    const blk = ctx.document.blocks[blockId];
    if (!blk || blk.kind !== 'table') {
      return this.failResult('NOT_FOUND', 'Table not found.');
    }
    const updatedTable = editTableCells(blk, [{row: rowIndex, col: colIndex, text: mathInput.inline(nextText)}]);
    if (!updatedTable) return this.failResult('INVALID', 'Invalid table cell.');
    if (updatedTable === blk) return this.okResult();
    this.projection.primeCell(blk,updatedTable,rowIndex,colIndex);
    return this.replaceBlock(ctx, blk, updatedTable, 'Edit table cell',group&&[blockId,rowIndex,colIndex,group].join(':'));
  }

  private replaceBlock(
    ctx: { project: Project; document: Document },
    blk: Block,
    replacement: Block,
    label: string,
    group?:string,
  ): DesktopCommandResult {
    const blockId = blk.id;
    const nextDoc: Document = {
      ...ctx.document,
      revision: ctx.document.revision + 1,
      blocks: { ...ctx.document.blocks, [blockId]: replacement },
      updatedAt: new Date().toISOString(),
    };
    this.app.commitEdit(nextDoc, {
      id: this.nextId('tx') as TransactionRecord['id'],
      projectId: ctx.project.id,
      documentId: ctx.document.id,
      targetId: blockId,
      baseRevision: ctx.document.revision,
      resultRevision: nextDoc.revision,
      operations: [{ op: 'update_block', blockId, previousBlock: blk, nextBlock: replacement }],
      inverseOperations: [{ op: 'update_block', blockId, previousBlock: replacement, nextBlock: blk }],
      timestamp: new Date().toISOString(),
      label,
    },ctx.project.files,group);
    return this.okResult();
  }

  public dropTagOnSection(
    tagId: string,
    targetSectionId: SectionId | null,
    targetKind: 'block_gap' | 'inline',
    textUtf16Offset = 0,
  ): DesktopCommandResult {
    const tag = BUILTIN_TOOLBOX_TAGS.find((t) => t.id === tagId);
    const ctx = this.getActiveDocumentAndProject();
    if (!tag || !ctx) {
      return this.failResult('INVALID_DROP', 'Invalid drop or no active document.');
    }
    const resolved =
      targetKind === 'inline' && targetSectionId
        ? resolveTagDropAction(tag, {
            kind: 'inline',
            point: { hostId: targetSectionId, field: 'title', nodeIndex: 0, utf16Offset: textUtf16Offset },
          })
        : resolveTagDropAction(tag, {
            kind: 'block_gap',
            dropPoint: {
              kind: 'block',
              documentId: ctx.document.id,
              parentSectionId: targetSectionId,
              index: targetSectionId ? (ctx.document.sections[targetSectionId]?.blockIds.length ?? 0) : 0,
            },
          });

    if (!resolved.ok) {
      return this.failResult(resolved.code, resolved.message);
    }

    if (resolved.action === 'insert_section') {
      return this.insertSection({
        parentSectionId: resolved.level === this.rootLevel ? null : targetSectionId,
        level: resolved.level,
        titleText: resolved.level === 1 ? 'New section' : resolved.level === 2 ? 'New subsection' : 'New heading',
      });
    }
    if (resolved.action === 'insert_inline_math' && targetSectionId) {
      return this.insertInlineMathInHost(targetSectionId, 'title', textUtf16Offset, 'A_0');
    }
    if (resolved.action === 'insert_block' && targetSectionId) {
      if (resolved.blockKind === 'paragraph') {
        return this.insertParagraph(targetSectionId, '');
      }
      if (resolved.blockKind === 'conclusion') {
        return this.insertConclusion(targetSectionId, '');
      }
      if (resolved.blockKind === 'math') {
        return this.insertMathBlock(targetSectionId, 'H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}');
      }
      if (resolved.blockKind === 'table') {
        const res = createTableBlockFromTsv('Parameter\tTarget\tNotes\nPM\t60 deg\t', {
          blockId: this.nextId('blk-tbl') as BlockId,
        });
        if (res.ok) {
          const inserted = this.app.insertBlock(targetSectionId, res.block);
          return inserted.ok ? this.okResult() : this.failResult(inserted.code, inserted.message);
        }
      }
    }
    return this.failResult('UNSUPPORTED_TAG', 'This Tag  is unavailable.');
  }

  public deleteSection(sectionId: SectionId, isEditingText = false): DesktopCommandResult {
    const res = this.app.deleteSection(sectionId, isEditingText);
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public deleteBlock(
    sectionId: SectionId,
    blockId: BlockId,
    isEditingText = false,
  ): DesktopCommandResult {
    const ctx = this.getActiveDocumentAndProject();
    if (!ctx) {
      return this.failResult('NO_ACTIVE_DOCUMENT', 'No active document.');
    }
    const res = deleteBlockWithTx(ctx.document, ctx.project.id, sectionId, blockId, {
      isEditingText,
    });
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    this.app.commitEdit(res.document, res.transaction);
    return this.okResult();
  }

  public redo(scope?:CommandScope): DesktopCommandResult {
    const stale=this.checkScope(scope);
    if(stale)return stale;
    if(this.app.storage.isReadOnly())return this.failResult('READ_ONLY','Open a writable document.');
    const result=this.app.redo();
    return result.ok?this.okResult():this.failResult(result.code,result.message);
  }

  public undo(expected?:{documentId:string;revision:number},scope?:CommandScope): DesktopCommandResult {
    const stale=this.checkScope(scope);
    if(stale)return stale;
    if(this.app.storage.isReadOnly())return this.failResult('READ_ONLY','Open a writable document.');
    if(expected){
      const doc=this.getActiveDocumentAndProject()?.document;
      if(!doc||doc.id!==expected.documentId||doc.revision!==expected.revision)
        return this.failResult('STALE_UNDO','The document changed. Undo newer edits first.');
    }
    const res = this.app.undo();
    if (!res.ok) {
      return this.failResult(res.code, res.message);
    }
    return this.okResult();
  }

  public async idleSave(){
    const saved=await this.ensureSavedBeforeContextSwitch();
    return saved.ok?null:this.failResult(saved.code,saved.message);
  }

  public saveProject(homeProject:string,scope?:CommandScope):DesktopCommandResult {
    const stale=this.checkScope(scope);
    if(stale)return stale;
    const project=this.app.workspace.getActiveProject();
    if(!project||project.id!==homeProject||this.app.workspace.getLayoutState().activeView!=='home')
      return {ok:false,code:'STALE_SAVE',message:'The active project or document changed.',state:this.getState()};
    // Passing no selection to resolveChanges would commit every project's drafts on exit.
    const draft=this.app.recovery?.get(project.id);
    return draft?this.resolveChanges(true,draft.ids):this.okResult();
  }

  public async saveNow(scope?:CommandScope): Promise<DesktopCommandResult> {
    const stale=this.checkScope(scope);
    if(stale)return stale;
    this.app.endHistoryGroup();
    if(this.app.recovery){
      const id=this.app.workspace.getActiveDocument()?.id;
      return id?this.resolveChanges(true,id):this.okResult();
    }
    const saveState = await this.app.saveNow();
    if (saveState && saveState.status === 'error') {
      return this.failResult(
        saveState.lastError?.code ?? 'SAVE_FAILED',
        this.missingMessage() ?? saveState.lastError?.message ?? 'Save failed',
      );
    }
    return this.okResult();
  }

  public async reopenLibrary(): Promise<DesktopCommandResult> {
    const manual=!!this.app.recovery;
    if(this.pendingDocuments().length)return this.failResult('DIRTY','Save or discard changes before reopening.');
    const saved = await this.ensureSavedBeforeContextSwitch();
    if (!saved.ok) {
      return this.failResult(saved.code, saved.message);
    }
    const projectId = this.app.workspace.getActiveProject()?.id;
    const documentId = this.app.workspace.getActiveDocument()?.id;
    const closed = await this.app.close();
    if (!closed.ok) return this.failResult('SAVE_FAILED', 'Could not save all projects.');
    const listener=this.app.onSaveStatus;
    this.app = await AdcNotebookApp.openLibrary(this.libraryRoot);
    this.app.onSaveStatus=listener;
    if(manual)this.app.enableManualSave();
    this.folders=new ProjectFolders(this.app);
    await this.folders.restore();
    const projects = this.app.workspace.getProjects();
    const project = projects.find(p => p.id === projectId) ?? projects[0];
    if (project) {
      this.app.workspace.switchProject(project.id);
      if (documentId && project.documents[documentId]) this.app.workspace.openDocument(documentId);
    }
    return this.okResult();
  }

  public toggleSidebar(side: 'left' | 'right'): DesktopCommandResult {
    this.app.workspace.toggleSidebar(side);
    return this.okResult();
  }

  public setZoom(percent: number): number {
    // Zoom changes only workspace layout. Never serialize document contents here.
    return this.app.workspace.setZoomPercent(percent).zoomPercent;
  }

  public async shutdown(force = false): Promise<{ ok: boolean; message?: string }> {
    if(!force&&this.pendingDocuments().length)return {ok:false,message:'Unsaved documents.'};
    const saved = await this.ensureSavedBeforeContextSwitch();
    if (!saved.ok && !force) {
      this.failResult(saved.code,saved.message);
      return { ok: false, message: saved.message };
    }
    const closed = await this.app.close();
    if (!closed.ok && !force) return { ok: false, message: 'Some projects are unsaved.' };
    return { ok: true };
  }
}
