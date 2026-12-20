import type {
  Block,
  BlockId,
  ConclusionBlock,
  Document,
  DocumentId,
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
  buildOutlineItems,
  deleteSectionWithTx,
  insertSectionWithTx,
  TransactionUndoStack,
  type OutlineItem,
} from '../outline';
import { AutosaveCoordinator, LocalLibraryStorage, type SaveStateSnapshot } from '../storage';
import { createTableBlockFromTsv } from '../tables';
import { WorkspaceController } from '../workspace';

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
  private undoStacks = new Map<DocumentId, TransactionUndoStack>();

  constructor(libraryRoot: string, initialProjects: readonly Project[] = []) {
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
    const tempStorage = new LocalLibraryStorage(libraryRoot, {
      readOnly: true,
      instanceId: 'bootstrap-loader',
    });
    const ids = tempStorage.listProjectIds();
    const projects: Project[] = [];
    for (const id of ids) {
      const res = await tempStorage.load(id);
      if (res.ok) {
        projects.push(res.value);
      }
    }
    return new AdcNotebookApp(libraryRoot, projects);
  }

  private getUndoStack(docId: DocumentId): TransactionUndoStack {
    let stack = this.undoStacks.get(docId);
    if (!stack) {
      stack = new TransactionUndoStack();
      this.undoStacks.set(docId, stack);
    }
    return stack;
  }

  public commitTagTransfer(primary:{document:Document;transaction:TransactionRecord},pair?:{document:Document;transaction:TransactionRecord}){
    this.getUndoStack(primary.document.id).push(primary.transaction);
    if(pair)this.getUndoStack(pair.document.id).push(pair.transaction);
    this.commitDocumentMutation(primary.document,undefined,pair?.document,true);
  }

  private commitDocumentMutation(nextDoc: Document, files?: Project["files"],paired?:Document,reindex=false): void {
    const proj = this.workspace.getActiveProject();
    if (!proj) {
      return;
    }
    const documents={...proj.documents,[nextDoc.id]:nextDoc};
    if(paired)documents[paired.id]=paired;
    if(reindex)files=this.indexFiles(proj,documents);
    const nextProj: Project = {
      ...proj,
      files: files ?? proj.files,
      documents,
      updatedAt: new Date().toISOString(),
    };
    this.workspace['projects'].set(proj.id, nextProj);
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

  private scheduleAutosave(project: Project): void {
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
    this.attachSavedProject(project);
    if(this.workspace.getActiveProject()?.id===project.id)this.workspace.setSaveStatus('saved');
  }

  public saveDocumentList(project:Project){
    const next={...project,files:this.indexFiles(project,project.documents)};
    const result=this.storageFor(project.id).commitSync(next,this.storedRevision(project));
    if(!result.ok)return false;
    this.adoptSaved({...next,revision:result.value.committedRevision,updatedAt:result.value.savedAt});
    return true;
  }

  public attachSavedProject(project: Project): void {
    this.persistedRevisions.set(project.id, project.revision);
    this.workspace.replaceProject(project);
  }

  public detachSavedProject(project: Project): void {
    this.autosaves.delete(project.id);
    this.persistedRevisions.delete(project.id);
    for (const id of project.documentOrder) this.undoStacks.delete(id);
    this.workspace.removeProject(project.id);
  }

  public renameProject(project: Project, name: string): void {
    const next = { ...project, name, updatedAt: new Date().toISOString() };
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
    this.persistedRevisions.set(res.project.id, 0);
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
      sectionId: input.sectionId,
      parentSectionId: input.parentSectionId,
      index: input.index,
      level: input.level,
      title: [{ kind: 'text', text: input.titleText }],
    });
    if (!res.ok) {
      return res;
    }
    this.getUndoStack(doc.id).push(res.transaction);
    this.commitDocumentMutation(res.document);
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
      id: `tx-${Date.now()}` as TransactionId,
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
    this.getUndoStack(doc.id).push(tx);
    this.commitDocumentMutation(nextDoc);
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
      id: `tx-${Date.now()}` as TransactionId,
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
    this.getUndoStack(doc.id).push(tx);
    this.commitDocumentMutation(nextDoc, files);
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
      return { ok: false, code: 'NOT_FOUND', message: '目标结论块不存在' };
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
    this.commitDocumentMutation(nextDoc);
    return { ok: true, document: nextDoc };
  }

  public pasteExcelIntoSection(
    sectionId: SectionId,
    blockId: BlockId,
    rawTsv: string,
    index?: number,
  ): AppCommandResult<{ document: Document }> {
    const tbl = createTableBlockFromTsv(rawTsv, { blockId });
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
    this.getUndoStack(doc.id).push(res.transaction);
    this.commitDocumentMutation(res.document);
    return { ok: true, document: res.document };
  }

  public canRedo(): boolean {
    const doc=this.workspace.getActiveDocument();
    const tx=doc&&this.undoStacks.get(doc.id)?.peekRedo();
    if(!tx)return false;
    return !tx.pairedDocumentId||this.undoStacks.get(tx.pairedDocumentId)?.peekRedo()?.id===tx.id;
  }

  public undo(){return this.applyHistory('undo')}
  public redo(){return this.applyHistory('redo')}

  private applyHistory(direction:'undo'|'redo'): AppCommandResult<{ document: Document }> {
    const doc=this.workspace.getActiveDocument();
    if(!doc)return {ok:false,code:'NO_ACTIVE_DOCUMENT',message:'Open a document first.'};
    const stack=this.getUndoStack(doc.id);
    const peek=direction==='undo'?'peekUndo':'peekRedo';
    const tx=stack[peek]();
    if(!tx)return {ok:false,code:direction==='undo'?'NOTHING_TO_UNDO':'NOTHING_TO_REDO',
      message:'Nothing to '+direction+'.'};
    // Check both stacks before changing either half of a cross-document cut.
    const partner=tx.pairedDocumentId;
    const other=partner?this.workspace.getActiveProject()?.documents[partner]:undefined;
    if(partner&&(!other||this.getUndoStack(partner)[peek]()?.id!==tx.id))
      return direction==='undo'
        ?{ok:false,code:'PAIRED_UNDO',message:'Undo newer edits in the other document first.'}
        :{ok:false,code:'PAIRED_REDO',message:'The other document is no longer at the matching redo step.'};
    const paired=other?this.getUndoStack(other.id)[direction](other).document:undefined;
    const next=stack[direction](doc).document;
    this.commitDocumentMutation(next,undefined,paired,!!tx.tagTransfer);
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
