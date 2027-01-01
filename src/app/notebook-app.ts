import {linkedDrafts, RecoveryStore} from './recovery-store';
import type {
  Block,
  BlockId,
  ConclusionBlock,
  Document,
  DocumentId,
  DocumentPatch,
  FileRecord,
  InlineNode,
  InlinePoint,
  ParagraphBlock,
  Project,
  ProjectId,
  SectionId,
  SectionLevel,
  StorageError,
  TransactionId,
  TransactionRecord,
} from '../contracts';
import { insertInlineMathAtPoint } from '../editor';
import {
  applyDocumentPatch,
  buildOutlineItems,
  deleteSectionWithTx,
  insertSectionWithTx,
  TransactionUndoStack,
  type OutlineItem,
} from '../outline';
import { AutosaveCoordinator, LocalLibraryStorage, type SaveStateSnapshot } from '../storage';
import { createTableBlockFromTsv } from '../tables';
import { DuplicateProjectNameError, WorkspaceController } from '../workspace';

export type AppCommandResult<T extends object = object> =
  | ({ readonly ok: true } & T)
  | { readonly ok: false; readonly code: string; readonly message: string };

export interface CloseResult {
  readonly ok: boolean;
  readonly savedProjectIds: readonly ProjectId[];
  readonly failedProjects: readonly {
    readonly projectId: ProjectId;
    readonly error: StorageError;
  }[];
}

function resolveTitleInlinePoint(
  sectionId: SectionId,
  nodes: readonly InlineNode[],
  globalUtf16Offset: number,
): InlinePoint {
  if (!Number.isInteger(globalUtf16Offset) || globalUtf16Offset < 0 || nodes.length === 0) {
    return {
      hostId: sectionId,
      field: 'title',
      nodeIndex: 0,
      utf16Offset: globalUtf16Offset,
    };
  }

  let cursor = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i]!;
    const span = node.kind === 'text' ? node.text.length : 1;
    const nextCursor = cursor + span;

    if (globalUtf16Offset < nextCursor) {
      return {
        hostId: sectionId,
        field: 'title',
        nodeIndex: i,
        utf16Offset: globalUtf16Offset - cursor,
      };
    }

    if (globalUtf16Offset === nextCursor) {
      const nextNode = nodes[i + 1];
      if (node.kind === 'math' && nextNode && nextNode.kind === 'text') {
        return {
          hostId: sectionId,
          field: 'title',
          nodeIndex: i + 1,
          utf16Offset: 0,
        };
      }
      return {
        hostId: sectionId,
        field: 'title',
        nodeIndex: i,
        utf16Offset: span,
      };
    }

    cursor = nextCursor;
  }

  const lastIdx = nodes.length - 1;
  const lastSpan = nodes[lastIdx]!.kind === 'text' ? nodes[lastIdx]!.text.length : 1;
  return {
    hostId: sectionId,
    field: 'title',
    nodeIndex: lastIdx,
    utf16Offset: globalUtf16Offset - (cursor - lastSpan),
  };
}

/**
 * Integrated ADC Notebook application controller (ADC-009).
 * Coordinates workspace navigation, storage autosave, inline math editing,
 * outline transactions, undo/redo, and table paste commands.
 */
export class AdcNotebookApp {
  public onSaveStatus?: (projectId:string,status:SaveStateSnapshot['status'],message?:string)=>void;
  public readonly workspace: WorkspaceController;
  public readonly storage: LocalLibraryStorage;
  private readonly projectStores=new Map<ProjectId,LocalLibraryStorage>();

  public storageFor(id:ProjectId){
    return this.projectStores.get(id)??this.storage;
  }

  public mountProject(id:ProjectId,store:LocalLibraryStorage,project?:Project){
    this.projectStores.set(id,store);
    if(project)this.attachSavedProject(project);
  }

  public unmountArchived(id:ProjectId){
    this.projectStores.get(id)?.releaseLock();
    this.projectStores.delete(id);
  }

  private releaseStores(){
    for(const store of this.projectStores.values())store.releaseLock();
    this.storage.releaseLock();
  }
  private readonly autosaves = new Map<ProjectId, AutosaveCoordinator>();
  private readonly persistedRevisions = new Map<ProjectId, number>();
  private readonly undoStacks = new Map<ProjectId, Map<DocumentId, TransactionUndoStack>>();
  // A save can drop files referenced only by history. Keep their metadata with the
  // immutable image snapshots, never the image bytes or an entire project.
  private readonly historyImages=new WeakMap<Block,FileRecord>();

  private imageInPatch(op:DocumentPatch){
    const block=op.op==='insert_block'?op.block:op.op==='update_block'?op.nextBlock:undefined;
    if(block?.kind!=='image'||!block.fileId)return;
    if(op.op==='update_block'&&op.previousBlock.kind==='image'&&op.previousBlock.fileId===block.fileId)return;
    return block;
  }

  private rememberImages(ops:readonly DocumentPatch[],files:Project['files']){
    for(const op of ops){
      const block=this.imageInPatch(op);
      if(!block)continue;
      const file=files[block.fileId];
      if(file)this.historyImages.set(block,file);
    }
  }

  private replayImages(doc:Document,tx:TransactionRecord,direction:'undo'|'redo',files:Project['files']){
    let restored:Record<FileRecord['id'],FileRecord>|undefined;
    for(const op of direction==='undo'?tx.inverseOperations:tx.operations){
      const block=this.imageInPatch(op);
      if(!block||doc.blocks[block.id]!==block)continue;
      const current=files[block.fileId];
      if(current?.referencedByBlockIds.includes(block.id))continue;
      const file=current??this.historyImages.get(block);
      if(file)(restored??={...files})[file.id]=file;
    }
    return restored;
  }

  constructor(libraryRoot: string, initialProjects: readonly Project[] = [],private readonly persistence:'normal'|'scratch'='normal') {
    this.storage = new LocalLibraryStorage(libraryRoot);
    this.workspace = new WorkspaceController(initialProjects);
    for (const proj of initialProjects) {
      this.persistedRevisions.set(proj.id, proj.revision);
      this.getOrCreateAutosave(proj, proj.revision);
    }
    this.workspace.setOnProjectMutated((project) => {
      this.scheduleAutosave(project);
    });
  }

  public static async openLibrary(libraryRoot: string): Promise<AdcNotebookApp> {
    const app=new AdcNotebookApp(libraryRoot);
    let first=true;
    for(const id of app.storage.listProjectIds()){
      const result=first?await app.storage.load(id):app.storage.loadForHome(libraryRoot,id);
      if(!result.ok||result.value.id!==id)continue;
      app.attachSavedProject(result.value);
      if(first){app.workspace.switchProject(id);first=false}
    }
    return app;
  }

  private getUndoStack(doc: Document): TransactionUndoStack {
    let project = this.undoStacks.get(doc.projectId);
    if (!project) {
      project = new Map();
      this.undoStacks.set(doc.projectId, project);
    }
    let stack = project.get(doc.id);
    if (!stack) {
      stack = new TransactionUndoStack();
      project.set(doc.id, stack);
    }
    return stack;
  }

  private lastBlock?:{before:WeakRef<Document>;after:WeakRef<Document>;id:BlockId};
  public changedBlock(before:Document,after:Document){
    const edit=this.lastBlock;
    return edit?.before.deref()===before&&edit.after.deref()===after?edit.id:undefined;
  }
  private noteBlock(before:Document,after:Document,tx?:TransactionRecord){
    const op=tx?.operations.length===1?tx.operations[0]:undefined;
    const id=op?.op==='update_block'?op.blockId:op?.op==='update_inline'?op.hostId as BlockId:undefined;
    this.lastBlock=id&&before.blocks[id]&&after.blocks[id]?
      {before:new WeakRef(before),after:new WeakRef(after),id}:undefined;
  }

  public endHistoryGroup(): void {
    const doc = this.workspace.getActiveDocument();
    if (doc) this.undoStacks.get(doc.projectId)?.get(doc.id)?.endGroup();
  }

  // When a cut expires on one side, its counterpart becomes an unreachable
  // boundary. Trim through it, including any earlier linked cuts in other tabs.
  private forgetPairs(direction: 'undo' | 'redo', removed: TransactionRecord[]): void {
    for (const tx of removed) {
      if (!tx.pairedDocumentId) continue;
      const peer = this.undoStacks.get(tx.projectId)?.get(tx.pairedDocumentId);
      if (peer) removed.push(...peer.forgetThrough(direction, tx));
    }
  }

  private discardHistory(projectId: ProjectId, docId: DocumentId): void {
    const project = this.undoStacks.get(projectId);
    const stack = project?.get(docId);
    if (!project || !stack) return;
    project.delete(docId);
    this.forgetPairs('undo', stack.paired('undo'));
    this.forgetPairs('redo', stack.paired('redo'));
  }

  // Validate every participant before advancing either history. A transfer
  // publishes both documents and schedules exactly one project save.
  public commitEdit(document:Document, transaction:TransactionRecord, files?:Project['files'], historyGroup?:string){
    if(transaction.pairedDocumentId)throw new Error('Missing paired transaction');
    this.publishEdit({document,transaction,historyGroup},files);
  }

  public commitTagTransfer(primary:{document:Document;transaction:TransactionRecord},pair?:{document:Document;transaction:TransactionRecord},files?:Project['files']){
    if (primary.transaction.pairedDocumentId !== pair?.document.id || pair && (
      pair.document.id === primary.document.id || pair.transaction.pairedDocumentId !== primary.document.id ||
      pair.transaction.id !== primary.transaction.id)) throw new Error('Invalid paired transaction');
    this.publishEdit(primary,files,pair,true);
  }

  // Imports and new templates establish an initial document, not an undo step.
  public initializeDocument(document:Document, files?:Project['files']){
    this.publishEdit({document},files);
  }

  private publishEdit(primary:{document:Document;transaction?:TransactionRecord;historyGroup?:string},files?:Project['files'],
    pair?:{document:Document;transaction?:TransactionRecord},reindex=false):void{
    const proj=this.workspace.getActiveProject();
    if(!proj)throw new Error('No active project');
    const nextDoc=primary.document,paired=pair?.document;
    const changes=pair?[primary,pair]:[primary];
    for(const {document,transaction:tx} of changes){
      const prior=proj.documents[document.id];
      if(!prior||document.projectId!==proj.id||tx&&(
        tx.documentId!==document.id||tx.projectId!==proj.id||tx.baseRevision!==prior.revision||
        tx.resultRevision!==document.revision||!tx.operations.length||!tx.inverseOperations.length))
        throw new Error('Invalid or stale document transaction');
    }
    const documents={...proj.documents,[nextDoc.id]:nextDoc};
    if(paired)documents[paired.id]=paired;
    if(reindex)files=this.indexFiles(files?{...proj,files}:proj,documents);
    for(const {document,transaction} of changes){
      if(!transaction)continue;
      this.rememberImages(transaction.operations,files??proj.files);
      this.rememberImages(transaction.inverseOperations,proj.files);
      const {restore,evicted,invalidated}=this.getUndoStack(document).push(transaction,primary.historyGroup);
      if(restore)documents[document.id]=applyDocumentPatch(document,restore);
      this.forgetPairs('undo',evicted);
      this.forgetPairs('redo',invalidated);
    }
    const nextProj: Project = {
      ...proj,
      files: files ?? proj.files,
      documents,
      updatedAt: new Date().toISOString(),
    };
    if(primary.transaction&&!pair)this.noteBlock(proj.documents[nextDoc.id]!,documents[nextDoc.id]!,primary.transaction);
    this.workspace.replaceProject(nextProj);
    this.scheduleAutosave(nextProj);
  }

  private getOrCreateAutosave(project: Project, initialRevision?: number): AutosaveCoordinator {
    let coordinator = this.autosaves.get(project.id);
    if (!coordinator) {
      const baseRevision =
        initialRevision ?? this.persistedRevisions.get(project.id) ?? 0;
      coordinator = new AutosaveCoordinator(this.storageFor(project.id), baseRevision, {
        debounceMs: 500,
        onStatusChange: (s) => {
          if (this.workspace.getActiveProject()?.id === project.id) {
            this.workspace.setSaveStatus(s.status);
            this.onSaveStatus?.(project.id,s.status,s.lastError?.message);
          }
        },
      });
      this.autosaves.set(project.id, coordinator);
    }
    return coordinator;
  }

  public recovery?:RecoveryStore;
  public enableManualSave(){
    const store=this.recovery=new RecoveryStore(this.storage.libraryRoot,(id,message)=>{
      if(this.workspace.getActiveProject()?.id===id)this.onSaveStatus?.(id,message?'error':'dirty',message);
    });
    for(const project of this.workspace.getProjects())store.remember(project);
    return store;
  }

  private writeProject(project:Project){
    const result=this.storageFor(project.id).commitSync(project,this.storedRevision(project));
    if(!result.ok)throw Error(result.error.message);
    const next={...project,revision:result.value.committedRevision,updatedAt:result.value.savedAt};
    this.storageFor(project.id).cacheSummary(this.storage.libraryRoot,next);
    this.persistedRevisions.set(next.id,next.revision);
    const coordinator=this.autosaves.get(next.id);
    coordinator?.dispose();this.autosaves.delete(next.id);
    return next;
  }

  public linkedDraftIds(projectId: ProjectId, docId: DocumentId): DocumentId[] {
    const draft = this.recovery?.get(projectId);
    return draft?.ids.includes(docId) ? linkedDrafts(draft, [docId]) : [];
  }

  // A project is a single JSON file. Overlay only the selected documents on its saved version.
  public resolveDraft(id:ProjectId,save:boolean,only?:DocumentId | readonly DocumentId[]){
    const store=this.recovery,d=store?.get(id);
    if(!d||!store)return;
    const {base,work,ids}=d;
    const requested=typeof only==='string'?[only]:only;
    const selected=requested?ids.filter(key=>requested.includes(key)):ids;
    if(!selected.length)return;
    if(requested && selected.length!==requested.length)
      throw Error('The unsaved documents changed. Please try again.');
    if(linkedDrafts(d, selected).length!==selected.length)
      throw Error('Save or discard both documents involved in the move together.');
    const documents={...base.documents};
    if(save)for(const key of selected)documents[key]=work.documents[key]!;
    const order=work.documentOrder.filter(key=>documents[key]);
    const files={...base.files};
    if(save)for(const file of Object.values(work.files)){
      if(file.referencedByBlockIds.some(key=>selected.some(doc=>work.documents[doc]!.blocks[key])))files[file.id]=file;
    }
    const saved=save?this.writeProject({...base,documents,documentOrder:order,files:this.indexFiles({...base,files},documents)}):base;
    const remaining=ids.filter(key=>!selected.includes(key));
    // Other tabs may be clean at a newer in-memory revision after Undo.
    // Keep those revision tokens valid when saving or discarding a sibling.
    const open={...work.documents};
    if(!save)for(const key of selected){
      const original=saved.documents[key];
      if(original)open[key]=original;else delete open[key];
    }
    const live={...saved,documents:open,documentOrder:work.documentOrder.filter(key=>open[key]),
      files:remaining.length?this.indexFiles(work,open):saved.files};
    store.rebase(saved,live);
    this.workspace.replaceProject(live);
    for(const key of selected){
      if(save)this.undoStacks.get(id)?.get(key)?.endGroup();
      else this.discardHistory(id,key);
    }
    if(this.workspace.getActiveProject()?.id===id){
      const status=remaining.includes(this.workspace.getActiveDocument()?.id as DocumentId)?'dirty':'saved';
      this.workspace.setSaveStatus(status);this.onSaveStatus?.(id,status);
    }
  }

  private scheduleAutosave(project: Project): void {
    // Temporary template drafts must never reach project or recovery files.
    if(this.persistence==='scratch')return;
    if(this.recovery){
      if(!this.recovery.baseline(project.id)){
        this.adoptSaved(this.writeProject(project));
        return;
      }
      this.recovery.track(project);
      const draft=this.recovery.get(project.id);
      const active=this.workspace.getActiveDocument();
      this.workspace.setSaveStatus(draft?.error?'error':
        draft&&(!active||draft.ids.includes(active.id))?'dirty':'saved');
      return;
    }
    this.getOrCreateAutosave(project).markDirty(project);
  }

  private indexFiles(proj:Project,documents:Project['documents']){
      const refs=new Map<string,Set<BlockId>>();
      for(const doc of Object.values(documents))for(const b of Object.values(doc.blocks)){
        const ids=b.kind==='simulation'?b.fileRefs.map(f=>f.fileId):'fileId' in b?[b.fileId]:[];
        for(const id of ids){
          if(!refs.has(id))refs.set(id,new Set());
          refs.get(id)!.add(b.id);
        }
      }
      return Object.fromEntries(Object.entries(proj.files).map(([id,file])=>[id,{...file,referencedByBlockIds:Array.from(refs.get(id)??[])}]));
  }

  public storedRevision(project:Project){
    return this.autosaves.get(project.id)?.getState().lastSavedRevision??this.persistedRevisions.get(project.id)??0;
  }

  public adoptSaved(project:Project,store?:LocalLibraryStorage){
    this.autosaves.get(project.id)?.dispose();
    this.autosaves.delete(project.id);
    if(store){
      this.unmountArchived(project.id);
      this.mountProject(project.id,store);
    }
    this.storageFor(project.id).cacheSummary(this.storage.libraryRoot,project);
    this.attachSavedProject(project);
    if(this.workspace.getActiveProject()?.id===project.id)this.workspace.setSaveStatus('saved');
  }

  public saveDocumentList(project:Project){
    const next={...project,files:this.indexFiles(project,project.documents)};
    const draft=this.recovery?.get(project.id);
    if(draft&&this.recovery){
      // Persist explicit list actions without committing other tabs' content.
      const documents={...next.documents};
      for(const id of draft.ids){
        const original=draft.base.documents[id],edited=documents[id];
        if(!edited)return false;
        if(!original)delete documents[id];
        else documents[id]={...original,order:edited.order,starred:edited.starred};
      }
      const order=next.documentOrder.filter(id=>documents[id]);
      const base=this.writeProject({...next,documents,documentOrder:order,files:this.indexFiles(next,documents)});
      const live={...next,revision:base.revision};
      this.recovery.rebase(base,live);this.workspace.replaceProject(live);
      return true;
    }
    const result=this.storageFor(project.id).commitSync(next,this.storedRevision(project));
    if(!result.ok)return false;
    this.adoptSaved({...next,revision:result.value.committedRevision,updatedAt:result.value.savedAt});
    return true;
  }

  public attachSavedProject(project: Project): void {
    this.recovery?.remember(project);
    this.persistedRevisions.set(project.id, project.revision);
    this.workspace.replaceProject(project);
  }

  public detachSavedProject(project: Project): void {
    this.autosaves.delete(project.id);
    this.persistedRevisions.delete(project.id);
    this.undoStacks.delete(project.id);
    this.workspace.removeProject(project.id);
  }

  public renameProject(project: Project, name: string): void {
    name = name.trim();
    if (this.workspace.projectNameTaken(name, project.id)) throw new DuplicateProjectNameError();
    const next = { ...project, name, updatedAt: new Date().toISOString() };
    if(this.recovery){
      const base=this.writeProject({...this.recovery.baseline(project.id)!,name});
      const live={...next,revision:base.revision};
      this.recovery.rebase(base,live);this.workspace.replaceProject(live);
      return;
    }
    this.workspace.replaceProject(next);
    this.scheduleAutosave(next);
  }

  public getAutosaveState(projectId: ProjectId): SaveStateSnapshot | null {
    return this.autosaves.get(projectId)?.getState() ?? null;
  }

  public createProject(name: string): AppCommandResult<{ project: Project }> {
    const res = this.workspace.createProject(name);
    if (!res.ok) {
      return res;
    }
    if(!this.recovery)this.persistedRevisions.set(res.project.id, 0);
    return { ok: true, project: res.project };
  }

  public createDocument(name: string): AppCommandResult<{ document: Document }> {
    const res = this.workspace.createDocument(name);
    if (!res.ok) {
      return res;
    }
    return { ok: true, document: res.document };
  }

  public renameDocument(
    docId: DocumentId,
    newName: string,
  ): AppCommandResult<{ document: Document }> {
    const res = this.workspace.renameDocument(docId, newName);
    if (!res.ok) {
      return res;
    }
    return { ok: true, document: res.document };
  }

  public reorderDocuments(
    orderedIds: readonly DocumentId[],
  ): AppCommandResult<{ project: Project }> {
    return this.workspace.reorderDocuments(orderedIds);
  }

  public insertSection(input: {
    rootLevel?:1|2;
    sectionId: SectionId;
    parentSectionId: SectionId | null;
    index: number;
    level: SectionLevel;
    titleText: string;
  }): AppCommandResult<{ document: Document; outline: OutlineItem[] }> {
    const proj = this.workspace.getActiveProject();
    const doc = this.workspace.getActiveDocument();
    if (!proj || !doc) {
      return { ok: false, code: 'NO_ACTIVE_DOCUMENT', message: '无活动文档' };
    }
    const res = insertSectionWithTx(doc, proj.id, {
      rootLevel: input.rootLevel,
      sectionId: input.sectionId,
      parentSectionId: input.parentSectionId,
      index: input.index,
      level: input.level,
      title: [{ kind: 'text', text: input.titleText }],
    });
    if (!res.ok) {
      return res;
    }
    this.commitEdit(res.document,res.transaction);
    return { ok: true, document: res.document, outline: buildOutlineItems(res.document) };
  }

  public insertInlineMathInTitle(
    sectionId: SectionId,
    utf16Offset: number,
    tex: string,
    options?: { nodeIndex?: number },
  ): AppCommandResult<{ document: Document }> {
    const proj = this.workspace.getActiveProject();
    const doc = this.workspace.getActiveDocument();
    const sec = doc?.sections[sectionId];
    if (!proj || !doc || !sec) {
      return { ok: false, code: 'NOT_FOUND', message: '目标章节不存在' };
    }
    const point: InlinePoint =
      options?.nodeIndex !== undefined
        ? {
            hostId: sectionId,
            field: 'title',
            nodeIndex: options.nodeIndex,
            utf16Offset,
          }
        : resolveTitleInlinePoint(sectionId, sec.title, utf16Offset);
    const inserted = insertInlineMathAtPoint(sec.title, point, tex);
    if (!inserted.ok) {
      return { ok: false, code: inserted.code, message: inserted.message };
    }
    const nextDoc: Document = {
      ...doc,
      revision: doc.revision + 1,
      sections: {
        ...doc.sections,
        [sectionId]: { ...sec, title: inserted.nodes, revision: sec.revision + 1 },
      },
      updatedAt: new Date().toISOString(),
    };
    const tx: TransactionRecord = {
      id: ('tx-'+crypto.randomUUID()) as TransactionId,
      projectId: proj.id,
      documentId: doc.id,
      targetId: sectionId,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: [
        { op: 'update_inline', hostId: sectionId, field: 'title', previousNodes: sec.title, nextNodes: inserted.nodes },
      ],
      inverseOperations: [
        { op: 'update_inline', hostId: sectionId, field: 'title', previousNodes: inserted.nodes, nextNodes: sec.title },
      ],
      timestamp: new Date().toISOString(),
      label: '标题插入公式',
    };
    this.commitEdit(nextDoc,tx);
    return { ok: true, document: nextDoc };
  }

  public insertBlock(
    sectionId: SectionId,
    block: Block,
    index?: number,
    files?: Project["files"],
  ): AppCommandResult<{ document: Document }> {
    const proj = this.workspace.getActiveProject();
    const doc = this.workspace.getActiveDocument();
    const sec = doc?.sections[sectionId];
    if (!proj || !doc || !sec) {
      return { ok: false, code: 'NOT_FOUND', message: '目标章节不存在' };
    }
    const insertIdx = index ?? sec.blockIds.length;
    if (!Number.isInteger(insertIdx) || insertIdx < 0 || insertIdx > sec.blockIds.length) {
      return { ok: false, code: 'INVALID_DROP', message: '插入位置已失效' };
    }
    const nextBlockIds = [...sec.blockIds];
    nextBlockIds.splice(insertIdx, 0, block.id);
    const nextDoc: Document = {
      ...doc,
      revision: doc.revision + 1,
      sections: { ...doc.sections, [sectionId]: { ...sec, blockIds: nextBlockIds } },
      blocks: { ...doc.blocks, [block.id]: block },
      updatedAt: new Date().toISOString(),
    };
    const tx: TransactionRecord = {
      id: ('tx-'+crypto.randomUUID()) as TransactionId,
      projectId: proj.id,
      documentId: doc.id,
      targetId: block.id,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: [{ op: 'insert_block', block, sectionId, index: insertIdx }],
      inverseOperations: [{ op: 'delete_block', blockId: block.id, sectionId, index: insertIdx, removedBlock: block }],
      timestamp: new Date().toISOString(),
      label: '插入内容块',
    };
    this.commitEdit(nextDoc,tx,files);
    return { ok: true, document: nextDoc };
  }

  public updateConclusionText(
    blockId: BlockId,
    text: string,
  ): AppCommandResult<{ document: Document }> {
    const proj = this.workspace.getActiveProject();
    const doc = this.workspace.getActiveDocument();
    const blk = doc?.blocks[blockId];
    if (!proj || !doc || !blk || blk.kind !== 'conclusion') {
      return { ok: false, code: 'NOT_FOUND', message: '目标注释块不存在' };
    }
    const nextNodes = [{ kind: 'text' as const, text }];
    const nextBlk: ConclusionBlock = {
      ...blk,
      nodes: nextNodes,
      revision: blk.revision + 1,
      updatedAt: new Date().toISOString(),
    };
    const nextDoc: Document = {
      ...doc,
      revision: doc.revision + 1,
      blocks: { ...doc.blocks, [blockId]: nextBlk },
      updatedAt: new Date().toISOString(),
    };
    this.commitEdit(nextDoc,{
      id:('tx-'+crypto.randomUUID()) as TransactionId,projectId:proj.id,documentId:doc.id,targetId:blockId,
      baseRevision:doc.revision,resultRevision:nextDoc.revision,timestamp:nextDoc.updatedAt,label:'Edit conclusion',
      operations:[{op:'update_block',blockId,previousBlock:blk,nextBlock:nextBlk}],
      inverseOperations:[{op:'update_block',blockId,previousBlock:nextBlk,nextBlock:blk}],
    });
    return { ok: true, document: nextDoc };
  }

  public pasteExcelIntoSection(
    sectionId: SectionId,
    blockId: BlockId,
    rawTsv: string,
    index?: number,
    spans?:import('../contracts').TableBlock['spans'],
  ): AppCommandResult<{ document: Document }> {
    const tbl = createTableBlockFromTsv(rawTsv, { blockId, spans });
    if (!tbl.ok) {
      return { ok: false, code: 'INVALID_TABLE', message: tbl.message };
    }
    return this.insertBlock(sectionId, tbl.block, index);
  }

  public deleteSection(
    sectionId: SectionId,
    isEditingText = false,
  ): AppCommandResult<{ document: Document }> {
    const proj = this.workspace.getActiveProject();
    const doc = this.workspace.getActiveDocument();
    if (!proj || !doc) {
      return { ok: false, code: 'NO_ACTIVE_DOCUMENT', message: '无活动文档' };
    }
    const res = deleteSectionWithTx(doc, proj.id, sectionId, { isEditingText });
    if (!res.ok) {
      return res;
    }
    this.commitEdit(res.document,res.transaction);
    return { ok: true, document: res.document };
  }

  // Transient transaction cursors for restoring the corresponding editor view.
  public historyCursor(){
    const doc=this.workspace.getActiveDocument();
    const stack=doc&&this.undoStacks.get(doc.projectId)?.get(doc.id);
    return {undo:stack?.peekUndo()?.id,redo:stack?.peekRedo()?.id,ids:stack?.ids()??[]};
  }

  public canUndo(): boolean {return this.canReplay('peekUndo')}
  public canRedo(): boolean {return this.canReplay('peekRedo')}

  private canReplay(peek:'peekUndo'|'peekRedo'): boolean {
    const doc=this.workspace.getActiveDocument();
    const stacks=doc&&this.undoStacks.get(doc.projectId);
    const tx=doc&&stacks?.get(doc.id)?.[peek]();
    if(!tx)return false;
    if(!tx.pairedDocumentId)return true;
    const peer=stacks?.get(tx.pairedDocumentId)?.[peek]();
    return !!this.workspace.getActiveProject()?.documents[tx.pairedDocumentId] &&
      peer?.id===tx.id && peer.pairedDocumentId===tx.documentId;
  }

  public undo(){return this.applyHistory('undo')}
  public redo(){return this.applyHistory('redo')}

  private applyHistory(direction:'undo'|'redo'): AppCommandResult<{ document: Document }> {
    const doc=this.workspace.getActiveDocument();
    if(!doc)return {ok:false,code:'NO_ACTIVE_DOCUMENT',message:'Open a document first.'};
    const stack=this.getUndoStack(doc);
    const peek=direction==='undo'?'peekUndo':'peekRedo';
    const tx=stack[peek]();
    const pairedRedoError={ok:false as const,code:'PAIRED_REDO',message:'The other document is no longer at the matching redo step.'};
    if(direction==='redo'&&stack.atExpiredRedo())return pairedRedoError;
    if(!tx)return {ok:false,code:direction==='undo'?'NOTHING_TO_UNDO':'NOTHING_TO_REDO',
      message:'Nothing to '+direction+'.'};
    // Check both stacks before changing either half of a cross-document cut.
    const partner=tx.pairedDocumentId;
    const other=partner?this.workspace.getActiveProject()?.documents[partner]:undefined;
    const peer=other&&this.getUndoStack(other)[peek]();
    if(partner&&(!other||peer?.id!==tx.id||peer.pairedDocumentId!==doc.id))
      return direction==='undo'
        ?{ok:false,code:'PAIRED_UNDO',message:'Undo newer edits in the other document first.'}
        :pairedRedoError;
    const paired=other?this.getUndoStack(other)[direction](other).document:undefined;
    const next=stack[direction](doc).document;
    if(!partner)this.noteBlock(doc,next,tx);
    const active=this.workspace.getActiveProject()!;
    let files=this.replayImages(next,tx,direction,active.files);
    if(paired&&peer)files=this.replayImages(paired,peer,direction,files??active.files)??files;
    this.publishEdit({document:next},files,paired?{document:paired}:undefined,!!tx.tagTransfer||!!files);
    return {ok:true,document:next};
  }

  public async saveNow(): Promise<SaveStateSnapshot | null> {
    if (this.autosaves.size === 0) {
      return null;
    }

    const activeId = this.workspace.getActiveProject()?.id;
    let activeSnapshot: SaveStateSnapshot | null = null;
    let firstSnapshot: SaveStateSnapshot | null = null;
    let firstErrorSnapshot: SaveStateSnapshot | null = null;

    for (const [projectId, coordinator] of this.autosaves.entries()) {
      const state = coordinator.getState();
      const snapshot =
        state.pendingDirty || coordinator.isInFlight() ? await coordinator.flush() : state;
      if (firstSnapshot === null) {
        firstSnapshot = snapshot;
      }
      if (projectId === activeId) {
        activeSnapshot = snapshot;
      }
      if (snapshot.status === 'error' && firstErrorSnapshot === null) {
        firstErrorSnapshot = snapshot;
      }
    }

    if (activeSnapshot?.status === 'error') {
      return activeSnapshot;
    }
    if (firstErrorSnapshot !== null) {
      return firstErrorSnapshot;
    }
    return activeSnapshot ?? firstSnapshot;
  }

  public close(): Promise<CloseResult> {
    for (const coordinator of this.autosaves.values()) {
      coordinator.dispose();
    }

    const anyInFlight = Array.from(this.autosaves.values()).some((c) => c.isInFlight());
    if (!anyInFlight) {
      const savedProjectIds: ProjectId[] = [];
      const failedProjects: { projectId: ProjectId; error: StorageError }[] = [];

      for (const [projectId, coordinator] of this.autosaves.entries()) {
        if (!coordinator.getState().pendingDirty) {
          continue;
        }
        const snap = coordinator.flushSync((p, rev) => this.storageFor(p.id).commitSync(p, rev));
        if (snap.status === 'saved') {
          savedProjectIds.push(projectId);
        } else if (snap.lastError) {
          failedProjects.push({ projectId, error: snap.lastError });
        }
      }

      this.releaseStores();
      return Promise.resolve({
        ok: failedProjects.length === 0,
        savedProjectIds,
        failedProjects,
      });
    }

    return (async () => {
      const savedProjectIds: ProjectId[] = [];
      const failedProjects: { projectId: ProjectId; error: StorageError }[] = [];

      for (const [projectId, coordinator] of this.autosaves.entries()) {
        const state = coordinator.getState();
        if (!state.pendingDirty && !coordinator.isInFlight()) {
          continue;
        }
        const snap = await coordinator.flush();
        if (snap.status === 'saved') {
          savedProjectIds.push(projectId);
        } else if (snap.lastError) {
          failedProjects.push({ projectId, error: snap.lastError });
        }
      }

      this.releaseStores();
      return {
        ok: failedProjects.length === 0,
        savedProjectIds,
        failedProjects,
      };
    })();
  }
}

export function createParagraphBlock(blockId: BlockId, text: string): ParagraphBlock {
  const ts = new Date().toISOString();
  return {
    id: blockId,
    kind: 'paragraph',
    revision: 1,
    tags: { labels: [] },
    nodes: [{ kind: 'text', text }],
    createdAt: ts,
    updatedAt: ts,
  };
}

export function createConclusionBlock(blockId: BlockId, text: string): ConclusionBlock {
  const ts = new Date().toISOString();
  return {
    id: blockId,
    kind: 'conclusion',
    revision: 1,
    tags: { labels: [] },
    nodes: [{ kind: 'text', text }],
    createdAt: ts,
    updatedAt: ts,
  };
}
