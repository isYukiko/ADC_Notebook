import type {
  Document,
  DocumentId,
  Project,
  ProjectId,
  Revision,
  SectionId,
  Selection,
} from '../contracts';
import { CONTRACT_SCHEMA_VERSION } from '../contracts';
import type { SaveStatus } from '../storage';

export interface DocumentViewSession {
  documentId: DocumentId;
  scrollTop: number;
  selection: Selection | null;
  collapsedSectionIds: readonly SectionId[];
}

export interface WorkspaceStatusBar {
  projectName: string;
  documentName: string | null;
  revision: Revision;
  saveStatus: SaveStatus;
  sectionCount: number;
  blockCount: number;
}

export interface WorkspaceLayoutState {
  leftOutlineOpen: boolean;
  rightToolboxOpen: boolean;
  rightPanelTab: 'tags' | 'templates' | 'properties';
  zoomPercent: number;
  activeView: 'home' | 'document';
}

export type WorkspaceActionResult<T = Record<string, never>> =
  | ({ readonly ok: true } & T)
  | { readonly ok: false; readonly code: string; readonly message: string };

export class DuplicateProjectNameError extends Error {
  readonly code = 'DUPLICATE_PROJECT_NAME';
  constructor() {
    super('A project with this name already exists.');
  }
}

const TAG_ACCENT_COLORS = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#dc2626'] as const;

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Pure state controller for Project Home, Level-1 Document Tags,
 * and 3-pane desktop layout slots (outline / editor / toolbox).
 * Does not persist directly; emits updated Project objects to the caller/storage layer.
 */
export class WorkspaceController {
  private projects = new Map<ProjectId, Project>();
  private projectOrder: ProjectId[] = [];
  private displayNames?: Map<ProjectId, string>;
  private activeProjectId: ProjectId | null = null;
  private activeDocumentId: DocumentId | null = null;
  private docSessions = new Map<string, DocumentViewSession>();
  private docTagColors = new Map<DocumentId, string>();
  private saveStatus: SaveStatus = 'idle';
  private onProjectMutated?: (project: Project) => void;
  private layout: WorkspaceLayoutState = {
    leftOutlineOpen: true,
    rightToolboxOpen: true,
    rightPanelTab: 'tags',
    zoomPercent: 100,
    activeView: 'home',
  };

  constructor(initialProjects: readonly Project[] = []) {
    for (const proj of initialProjects) {
      this.projects.set(proj.id, proj);
      this.projectOrder.push(proj.id);
    }
    if (this.projectOrder.length > 0) {
      this.activeProjectId = this.projectOrder[0]!;
    }
  }

  public getProjects(): Project[] {
    return this.projectOrder
      .map((id) => this.projects.get(id))
      .filter((p): p is Project => Boolean(p));
  }

  // Independent folders and older libraries can contain identical names.
  // Only label them in the workspace so saving a document never renames its project.
  public projectDisplayName(project: Project): string {
    if (!this.displayNames) {
      const names = new Map<ProjectId, string>();
      const taken = new Set<string>();
      for (const p of this.getProjects()) {
        const base = p.name.trim() || 'Untitled';
        let name = base;
        for (let i = 2; taken.has(name.toLowerCase()); i++) {
          const suffix = ` (${i})`;
          name = base.slice(0, 120 - suffix.length).trimEnd() + suffix;
        }
        taken.add(name.toLowerCase());
        names.set(p.id, name);
      }
      this.displayNames = names;
    }
    return this.displayNames.get(project.id) ?? project.name;
  }

  public projectNameTaken(name: string, except?: ProjectId): boolean {
    const key = name.trim().toLowerCase();
    return this.getProjects().some(p => p.id !== except && this.projectDisplayName(p).toLowerCase() === key);
  }

  public getActiveProject(): Project | null {
    return this.activeProjectId ? (this.projects.get(this.activeProjectId) ?? null) : null;
  }

  public getActiveDocument(): Document | null {
    const proj = this.getActiveProject();
    if (!proj || !this.activeDocumentId) {
      return null;
    }
    return proj.documents[this.activeDocumentId] ?? null;
  }

  public getLayoutState(): WorkspaceLayoutState {
    return { ...this.layout };
  }

  public setSaveStatus(status: SaveStatus): void {
    this.saveStatus = status;
  }

  public setOnProjectMutated(listener: ((project: Project) => void) | undefined): void {
    this.onProjectMutated = listener;
  }

  public createProject(name: string): WorkspaceActionResult<{ project: Project }> {
    const trimmed = name.trim();
    if (!trimmed) {
      return { ok: false, code: 'EMPTY_NAME', message: 'Enter a project name.' };
    }
    if (this.projectNameTaken(trimmed)) {
      const { code, message } = new DuplicateProjectNameError();
      return { ok: false, code, message };
    }

    const ts = nowIso();
    const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` as ProjectId;
    const project: Project = {
      id,
      name: trimmed,
      schemaVersion: CONTRACT_SCHEMA_VERSION,
      revision: 0,
      documentOrder: [],
      documents: {},
      files: {},
      createdAt: ts,
      updatedAt: ts,
    };

    this.replaceProject(project);
    this.activeProjectId = id;
    this.activeDocumentId = null;
    this.layout = { ...this.layout, activeView: 'home' };
    this.onProjectMutated?.(project);
    return { ok: true, project };
  }

  public switchProject(projectId: ProjectId): WorkspaceActionResult<{ project: Project }> {
    const project = this.projects.get(projectId);
    if (!project) {
      return { ok: false, code: 'NOT_FOUND', message: `Project "${projectId}"  not found.` };
    }
    this.activeProjectId = projectId;
    this.activeDocumentId = null;
    this.layout = { ...this.layout, activeView: 'home' };
    return { ok: true, project };
  }

  public createDocument(name: string): WorkspaceActionResult<{ document: Document; project: Project }> {
    const proj = this.getActiveProject();
    if (!proj) {
      return { ok: false, code: 'NO_ACTIVE_PROJECT', message: 'Select or create a project.' };
    }
    const trimmed = name.trim();
    if (!trimmed) {
      return { ok: false, code: 'EMPTY_NAME', message: 'Enter a document name.' };
    }

    const exists = Object.values(proj.documents).some(
      (d) => d.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exists) {
      return {
        ok: false,
        code: 'DUPLICATE_DOCUMENT_NAME',
        message: `Duplicate document name "${trimmed}". Choose another name.`,
      };
    }

    const ts = nowIso();
    const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` as DocumentId;
    const color = TAG_ACCENT_COLORS[proj.documentOrder.length % TAG_ACCENT_COLORS.length]!;
    const doc: Document = {
      id: docId,
      projectId: proj.id,
      name: trimmed,
      order: proj.documentOrder.length,
      revision: 1,
      rootSectionIds: [],
      sections: {},
      blocks: {},
      tags: { labels: [] },
      createdAt: ts,
      updatedAt: ts,
    };
    this.docTagColors.set(docId, color);

    const nextProj: Project = {
      ...proj,
      revision: proj.revision + 1,
      documentOrder: [...proj.documentOrder, docId],
      documents: { ...proj.documents, [docId]: doc },
      updatedAt: ts,
    };
    this.projects.set(proj.id, nextProj);
    this.activeDocumentId = docId;
    this.layout = { ...this.layout, activeView: 'document' };
    this.onProjectMutated?.(nextProj);
    return { ok: true, document: doc, project: nextProj };
  }

  public renameDocument(
    docId: DocumentId,
    newName: string,
    tags?: Document["tags"],
  ): WorkspaceActionResult<{ document: Document; project: Project }> {
    const proj = this.getActiveProject();
    if (!proj || !proj.documents[docId]) {
      return { ok: false, code: 'NOT_FOUND', message: 'Document not found.' };
    }
    const trimmed = newName.trim();
    if (!trimmed) {
      return { ok: false, code: 'EMPTY_NAME', message: 'Enter a document name.' };
    }
    const duplicate = Object.values(proj.documents).some(
      (d) => d.id !== docId && d.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      return { ok: false, code: 'DUPLICATE_DOCUMENT_NAME', message: `Document "${trimmed}"  already exists.` };
    }

    const ts = nowIso();
    const nextDoc: Document = {
      ...proj.documents[docId]!,
      name: trimmed,
      tags: tags ?? proj.documents[docId]!.tags,
      revision: proj.documents[docId]!.revision + 1,
      updatedAt: ts,
    };
    const nextProj: Project = {
      ...proj,
      revision: proj.revision + 1,
      documents: { ...proj.documents, [docId]: nextDoc },
      updatedAt: ts,
    };
    this.projects.set(proj.id, nextProj);
    this.onProjectMutated?.(nextProj);
    return { ok: true, document: nextDoc, project: nextProj };
  }

  public reorderDocuments(
    orderedIds: readonly DocumentId[],
  ): WorkspaceActionResult<{ project: Project }> {
    const proj = this.getActiveProject();
    if (!proj) {
      return { ok: false, code: 'NO_ACTIVE_PROJECT', message: 'No active project.' };
    }
    if (
      orderedIds.length !== proj.documentOrder.length ||
      new Set(orderedIds).size !== proj.documentOrder.length ||
      orderedIds.some((id) => !proj.documents[id])
    ) {
      return { ok: false, code: 'INVALID_ORDER', message: 'Invalid document order.' };
    }
    const nextProj: Project = {
      ...proj,
      revision: proj.revision + 1,
      documentOrder: [...orderedIds],
      updatedAt: nowIso(),
    };
    this.projects.set(proj.id, nextProj);
    this.onProjectMutated?.(nextProj);
    return { ok: true, project: nextProj };
  }

  public openDocument(
    docId: DocumentId,
    currentSessionPatch?: Partial<Omit<DocumentViewSession, 'documentId'>>,
  ): WorkspaceActionResult<{ document: Document; restoredSession: DocumentViewSession }> {
    const proj = this.getActiveProject();
    if (!proj || !proj.documents[docId]) {
      return { ok: false, code: 'NOT_FOUND', message: 'Document not found.' };
    }

    if (this.activeDocumentId && currentSessionPatch) {
      this.saveDocumentSession(this.activeDocumentId, currentSessionPatch);
    }

    this.activeDocumentId = docId;
    this.layout = { ...this.layout, activeView: 'document' };

    const key = `${proj.id}:${docId}`;
    const existing = this.docSessions.get(key) ?? {
      documentId: docId,
      scrollTop: 0,
      selection: null,
      collapsedSectionIds: [],
    };
    return { ok: true, document: proj.documents[docId]!, restoredSession: existing };
  }

  public saveDocumentSession(
    docId: DocumentId,
    patch: Partial<Omit<DocumentViewSession, 'documentId'>>,
  ): void {
    const proj = this.getActiveProject();
    if (!proj) {
      return;
    }
    const key = `${proj.id}:${docId}`;
    const prev = this.docSessions.get(key) ?? {
      documentId: docId,
      scrollTop: 0,
      selection: null,
      collapsedSectionIds: [],
    };
    this.docSessions.set(key, {
      ...prev,
      ...patch,
      documentId: docId,
    });
  }

  public returnToProjectHome(): void {
    this.activeDocumentId = null;
    this.layout = { ...this.layout, activeView: 'home' };
  }

  public toggleSidebar(side: 'left' | 'right', open?: boolean): WorkspaceLayoutState {
    if (side === 'left') {
      this.layout = { ...this.layout, leftOutlineOpen: open ?? !this.layout.leftOutlineOpen };
    } else {
      this.layout = { ...this.layout, rightToolboxOpen: open ?? !this.layout.rightToolboxOpen };
    }
    return this.getLayoutState();
  }

  public setZoomPercent(percent: number): WorkspaceLayoutState {
    const clamped = Number.isFinite(percent)?Math.max(20, Math.min(300, Math.round(percent))):100;
    this.layout = { ...this.layout, zoomPercent: clamped };
    return this.getLayoutState();
  }

  public setRightPanelTab(tab: 'tags' | 'templates' | 'properties'): WorkspaceLayoutState {
    this.layout = { ...this.layout, rightPanelTab: tab };
    return this.getLayoutState();
  }

  public getDocumentTagColor(docId: DocumentId, orderIndex = 0): string {
    const existing = this.docTagColors.get(docId);
    if (existing) {
      return existing;
    }
    const color = TAG_ACCENT_COLORS[Math.abs(orderIndex) % TAG_ACCENT_COLORS.length]!;
    this.docTagColors.set(docId, color);
    return color;
  }

  public removeProject(id: ProjectId): void {
    this.projects.delete(id);
    this.displayNames = undefined;
    this.projectOrder = this.projectOrder.filter(item => item !== id);
    if (this.activeProjectId === id) {
      this.activeProjectId = this.projectOrder[0] ?? null;
      this.returnToProjectHome();
    }
  }

  public resetLayout(): void {
    this.layout = { ...this.layout, leftOutlineOpen: true, rightToolboxOpen: true,
      rightPanelTab: 'tags', zoomPercent: 100 };
  }

  public replaceProject(project: Project): void {
    if (this.projects.get(project.id)?.name !== project.name) this.displayNames = undefined;
    this.projects.set(project.id, project);
    if (!this.projectOrder.includes(project.id)) {
      this.projectOrder.push(project.id);
    }
  }

  public getStatusBar(): WorkspaceStatusBar {
    const proj = this.getActiveProject();
    const doc = this.getActiveDocument();
    return {
      projectName: proj ? this.projectDisplayName(proj) : 'No project selected',
      documentName: doc?.name ?? null,
      revision: doc?.revision ?? proj?.revision ?? 0,
      saveStatus: this.saveStatus,
      sectionCount: doc ? Object.values(doc.sections).filter(s=>!s.preamble).length : 0,
      blockCount: doc ? Object.keys(doc.blocks).length : 0,
    };
  }
}
