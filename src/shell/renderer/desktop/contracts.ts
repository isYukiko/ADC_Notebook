export type FormatRuns=[number,number,readonly string[]][];

export type Command = import('../../desktop-session').EditCommand;
type CommandScope=import('../../desktop-session').CommandScope;

type Alignment=import('../../../contracts').MediaAlignment;

export type MediaSize=import('../../desktop-session').MediaSize;

export type Metadata = import('../../../contracts').TagMetadata;

export type Input=import('../../ic-records').RecordInput;

export type ViewBlock=DesktopViewStateLike['sections'][number]['blocks'][number];

export type ArchiveAction=import('../../archive-service').ArchiveAction;

export interface RendererApi {
  resetExtension:()=>Promise<DesktopCommandResultLike>;
  restoreExtension:()=>Promise<void>;
  onTemplateDock:(notify:(name:string)=>void)=>void;
  editExtension:(key:string,name:string,creating:boolean)=>Promise<boolean>;
  finishExtension:(save:boolean)=>Promise<string>;
  insertExtension:(id:string,key:string,before:string|null,fieldColor?:string)=>Promise<DesktopCommandResultLike>;
  changes?:Record<string,(base:import('../../view-change').Base,...args:unknown[])=>Promise<DesktopCommandResultLike|import('../../view-change').Change|null>>;
  archive(action:ArchiveAction,id:string):Promise<import('../../archive-service').ArchiveResult|null>;
  ic(command:import('../../ic-records').IcCommand):Promise<DesktopCommandResultLike>;
  previewScript(id:string,index:number,diff:boolean):Promise<string>;
  paste():Promise<void>;
  tagClipboardCurrent():Promise<boolean>;
  edit(command:Command):Promise<DesktopCommandResultLike>;
  bin():Promise<{id:string;name:string}[]>;
  reorderDocuments(ids:string[]):Promise<DesktopCommandResultLike>;
  saveTemplate(name:string):Promise<DesktopCommandResultLike>;
  listTemplates():Promise<Array<{name:string;id:string}>>;
  fromTemplate(id:string,name:string):Promise<DesktopCommandResultLike>;
  search(q:string):Promise<Array<{id:string;section?:string;label:string}>>;
  onSaveStatus:(notify:(project:string,status:string,message?:string)=>void)=>void;
  getState: () => Promise<DesktopViewStateLike>;
  resaveEquations:(id:string)=>Promise<DesktopCommandResultLike & {saved?:number;skipped?:number}>;
  chooseStorage():Promise<string|{error:string}|null>;
  changeLocation(id:string):Promise<DesktopCommandResultLike|null>;
  openProject(reconnect?:string):Promise<DesktopCommandResultLike|null>;
  openExport(file:string):Promise<string>;
  showFolder(id:string):Promise<string>;
  createProject: (name: string,folder:string) => Promise<DesktopCommandResultLike>;
  switchProject: (id: string,homeOnly?:boolean,resume?:string) => Promise<DesktopCommandResultLike>;
  importWord: (file?:File)=>Promise<DesktopCommandResultLike|null>;
  importMarkdown: (file?:File)=>Promise<DesktopCommandResultLike|null>;
  createDocument: (name: string) => Promise<DesktopCommandResultLike>;
  openDocument: (docId: string) => Promise<DesktopCommandResultLike>;
  returnToHome: () => Promise<DesktopCommandResultLike>;
  insertSection: (input: {
    parentSectionId: string | null;
    level: 1 | 2 | 3 | 4;
    titleText: string;
  }) => Promise<DesktopCommandResultLike>;
  updateSectionTitle: (sectionId: string, rawTitle: string, group?:string) => Promise<DesktopCommandResultLike>;
  insertInlineMathInHost: (
    hostId: string,
    field: 'title' | 'body' | 'conclusion',
    textUtf16Offset: number,
    tex: string,
  ) => Promise<DesktopCommandResultLike>;
  insertInlineMathAtSerializedOffset: (
    hostId: string,
    field: 'title' | 'body' | 'conclusion',
    serializedOffset: number,
    tex: string,
  ) => Promise<DesktopCommandResultLike>;
  reeditInlineMath: (
    hostId: string,
    field: 'title' | 'body' | 'conclusion',
    mathNodeIndex: number,
    newTex: string,
  ) => Promise<DesktopCommandResultLike>;
  insertParagraph: (sectionId: string, text: string, index?: number) => Promise<DesktopCommandResultLike>;
  insertConclusion: (sectionId: string, text: string, index?: number) => Promise<DesktopCommandResultLike>;
  insertMathBlock: (sectionId: string, tex: string, index?: number,numbered?:boolean,wrapEquation?:boolean) => Promise<DesktopCommandResultLike>;
  commitDraft:(doc:string,revision:number,section:string,id:string,field:'body'|'conclusion',value:string,group?:string,project?:string|null)=>
    Promise<DesktopCommandResultLike|{ok:true;block:ViewBlock;token?:number;revision:number;updatedAt:string;projectRevision:number;projectUpdatedAt:string;canUndo:boolean;historyCursor?:DesktopViewStateLike['historyCursor'];statusBar:DesktopViewStateLike['statusBar']}>;
  closeDocument:(id:string,scope:CommandScope)=>Promise<DesktopCommandResultLike|null>;
  idleSave:()=>Promise<DesktopCommandResultLike|null>;
  updateBlockInlineText: (
    blockId: string,
    field: 'body' | 'conclusion',
    rawText: string,
  ) => Promise<DesktopCommandResultLike>;
  saveImageAs(doc:string,block?:string):Promise<{outputPath?:string;canceled?:boolean;error?:string}>;
  copyImage: (doc:string,id:string,preview?:Uint8Array,cropped?:boolean)=>Promise<boolean>;
  readImage: (doc: string, block?: string) => Promise<string | null>;

  pasteImage: (section:string,index:number,data?:Uint8Array,replaceId?:string)=>Promise<DesktopCommandResultLike>;
  insertImage: (section: string, index?: number, replaceId?:string) => Promise<DesktopCommandResultLike>;
  pasteExcelTable: (sectionId: string, rawTsv: string, index?: number, spans?:import('../../../contracts').TableBlock['spans'], styles?:import('../../../contracts').TableBlock['cellStyles']) => Promise<DesktopCommandResultLike>;
  updateTableCellText: (
    blockId: string,
    rowIndex: number,
    colIndex: number,
    nextText: string,
    group?:string,
  ) => Promise<DesktopCommandResultLike>;
  dropTagOnSection: (
    tagId: string,
    targetSectionId: string | null,
    targetKind: 'block_gap' | 'inline',
    textUtf16Offset?: number,
  ) => Promise<DesktopCommandResultLike>;
  deleteSection: (sectionId: string, isEditingText?: boolean) => Promise<DesktopCommandResultLike>;
  deleteBlock: (
    sectionId: string,
    blockId: string,
    isEditingText?: boolean,
  ) => Promise<DesktopCommandResultLike>;
  redo: (scope:CommandScope) => Promise<DesktopCommandResultLike>;
  undo: (expected:{documentId:string;revision:number}|undefined,scope:CommandScope) => Promise<DesktopCommandResultLike>;
  saveNow: (homeProject:string|undefined,scope:CommandScope) => Promise<DesktopCommandResultLike>;
  reopenLibrary: () => Promise<DesktopCommandResultLike>;
  toggleSidebar: (side: 'left' | 'right') => Promise<DesktopCommandResultLike>;
  setZoom: (percent: number) => Promise<number>;
  editMathBlock: (id:string,tex:string,numbered?:boolean,wrapEquation?:boolean) => Promise<DesktopCommandResultLike>;
  exportWord: RendererApi['exportPdf'];
  exportMarkdown: RendererApi['exportPdf'];
  exportPdf: (wrap?:boolean) => Promise<{ ok: boolean; canceled?: boolean; outputPath?: string; error?: string }>;
}

export interface DesktopViewStateLike {
  extensionEditor?:{key:string;name:string;creating:boolean;preferencesRoot:string};
  commandScope:CommandScope;
  windowed:boolean;
  renderTokens?:Readonly<Record<string,number>>;
  libraryRoot:string;
  offlineOnly: boolean;
  readOnly: boolean;
  canUndo: boolean;
  canRedo: boolean;
  historyCursor?:{undo?:string;redo?:string;ids?:string[]};
  deletedDocuments:{id:string;name:string}[];
  unavailableFolders:string[];
  projects: Array<{ missing:boolean;folder:string; id: string; name: string; revision: number; createdAt:string;updatedAt:string;documentCount: number }>;
  tagClipboard?:import('../../desktop-session').DesktopViewState['tagClipboard'];
  activeProjectId: string | null;
  activeProjectFile?: string;
  dirtyDocuments?:readonly string[];
  activeDocumentId: string | null;
  files:{block:string;kind:string;name:string}[];
  documents: Array<{ createdAt:string;updatedAt:string;starred:boolean;tags:Metadata;count:number;first:string; id: string; name: string; tagColor: string; revision: number }>;
  outline: Array<{
    sectionId: string;
    level: number;
    number: string;
    titleText: string;
    titleHtml: string;
  }>;
  sections: Array<{
    id: string;
    level: number;
    number: string;
    titleText: string;
    titleHtml: string;
    formatRuns?:FormatRuns;
    tags:Metadata;
    blocks: Array<{
      record?:Input; versions?:string[];
      imagePlaceholder?:boolean;
      alignment?:Alignment;
      size?:MediaSize;
      metrics?:import('../../../contracts').PvtBlock['records'];
      tags:Metadata;
      link?:import('../../desktop-session').DesktopBlockView['link'];
      language?:import('../../../contracts').ScriptLanguage;
      id: string;
      kind: string;
      text: string;
      html: string;
      formatRuns?:FormatRuns;
      equationNumber?:string;
      figurePrefix?:string;
      tablePrefix?:string;
      tex?: string;
      spans?:import('../../../contracts').TableBlock['spans'];
      cellStyles?:import('../../../contracts').TableBlock['cellStyles'];
      computed?:import('../../../tables/engineering').GridResult;
      cellMath?:Record<string,string>;
      headers?: string[];
      rows?: Array<Array<{ id: string; text: string }>>;
    }>;
  }>;
  toolboxTags: Array<{
    id: string;
    level: number | string;
    labelZh: string;
    labelEn: string;
  }>;
  layout: {
    leftOutlineOpen: boolean;
    rightToolboxOpen: boolean;
    zoomPercent: number;
    activeView: 'home' | 'document';
  };
  statusBar: {
    projectName: string;
    documentName: string | null;
    revision: number;
    saveStatus: string;
    sectionCount: number;
    blockCount: number;
  };
  lastError: string | null;
  errorId:number;
  errorFolder?:string;
}

export interface DesktopCommandResultLike {
  dirtyCells?:string[];
  insertedTags?:string[];
  insertedFolded?:string[];
  code?:string;
  ok: boolean;
  message?: string;
  state: DesktopViewStateLike;
}

export interface WindowWithNotebook extends Window {
  adcNotebook?: RendererApi;
  __adcnRenderFromMain?: () => Promise<void>;
  __adcnFlushDrafts?: () => Promise<boolean>;
}
