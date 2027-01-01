import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {CommandScope} from './desktop-session';

export interface AdcShellBridge {
  appName: string;
  platform: string;
  offlineOnly: boolean;
  mountElementId: string;
  ping: () => string;
}

const shellBridge: AdcShellBridge = {
  appName: 'ADC Notebook',
  platform: process.platform,
  offlineOnly: true,
  mountElementId: 'adcn-app-root',
  ping: () => 'pong',
};

// A fixed set of existing channels supports compact replies. There is no
// arbitrary IPC dispatch from the page.
const changes=Object.fromEntries([
  'undo',
  'redo',
  'edit',
  'updateTableCellText',
  'updateSectionTitle',
  'insertParagraph',
  'insertSection',
  'insertMathBlock',
  'insertConclusion',
  'editMathBlock',
  'pasteExcelTable',
  'insertImage',
  'insertExtension',
  'pasteImage',
  'ic',
  'insertInlineMathInHost',
  'insertInlineMathAtSerializedOffset',
  'insertInlineMathInTitle',
  'reeditInlineMath'
].map(name=>[name,(base:import('./view-change').Base,...args:unknown[])=>
  ipcRenderer.invoke('adc:'+name,{deltaBase:base},...args)]));
const notebookBridge = {
  resetExtension:()=>ipcRenderer.invoke('adc:resetExtension'),
  restoreExtension:()=>ipcRenderer.invoke('adc:restoreExtension'),
  onTemplateDock:(notify:(name:string)=>void)=>ipcRenderer.on('adc:templateDock',(_event,name:string)=>notify(name)),
  editExtension:(key:string,name:string,creating:boolean)=>ipcRenderer.invoke('adc:editExtension',key,name,creating),
  finishExtension:(save:boolean)=>ipcRenderer.invoke('adc:finishExtension',save),
  insertExtension:(id:string,key:string,before:string|null,fieldColor?:string)=>ipcRenderer.invoke('adc:insertExtension',id,key,before,fieldColor),
  changes,
  search:(q:string)=>ipcRenderer.invoke('adc:search',q),
  saveTemplate:(name:string)=>ipcRenderer.invoke('adc:saveTemplate',name),
  listTemplates:()=>ipcRenderer.invoke('adc:listTemplates'),
  fromTemplate:(id:string,name:string)=>ipcRenderer.invoke('adc:fromTemplate',id,name),
  onSaveStatus: (notify:(project:string,status:string,message?:string)=>void)=>{
    ipcRenderer.on('adc:saveStatus',(_event,project,status,message)=>notify(project,status,message));
  },
  archive:(action:string,id:string)=>ipcRenderer.invoke('adc:archive',action,id),
  getState: () => ipcRenderer.invoke('adc:getState'),
  ic:(cmd:import('./ic-records').IcCommand)=>ipcRenderer.invoke('adc:ic',cmd),
  previewScript:(id:string,index:number,diff:boolean)=>ipcRenderer.invoke('adc:previewScript',id,index,diff),
  paste: () => ipcRenderer.invoke('adc:paste'),
  tagClipboardCurrent: () => ipcRenderer.invoke('adc:tagClipboardCurrent'),
  edit: (cmd:import('./desktop-session').EditCommand) => ipcRenderer.invoke('adc:edit',cmd),
  bin: () => ipcRenderer.invoke('adc:bin'),
  chooseStorage:()=>ipcRenderer.invoke('adc:chooseStorage'),
  changeLocation:(id:string)=>ipcRenderer.invoke('adc:changeLocation',id),
  openProject:(reconnect?:string)=>ipcRenderer.invoke('adc:openProject',reconnect),
  openExport:(file:string)=>ipcRenderer.invoke('adc:openExport',file),
  showFolder:(id:string)=>ipcRenderer.invoke('adc:showFolder',id),
  createProject: (name: string,folder?:string) => ipcRenderer.invoke('adc:createProject', name,folder),
  switchProject: (projectId: string,homeOnly=false,resume?:string) => ipcRenderer.invoke('adc:switchProject', projectId,homeOnly,resume),
  importWord: (file?:File) => ipcRenderer.invoke('adc:importWord',file?webUtils.getPathForFile(file):undefined),
  importMarkdown: (file?:File) => ipcRenderer.invoke('adc:importMarkdown',file?webUtils.getPathForFile(file):undefined),
  createDocument: (name: string) => ipcRenderer.invoke('adc:createDocument', name),
  renameDocument: (docId: string, newName: string) =>
    ipcRenderer.invoke('adc:renameDocument', docId, newName),
  reorderDocuments: (orderedIds: string[]) =>
    ipcRenderer.invoke('adc:reorderDocuments', orderedIds),
  openDocument: (docId: string) => ipcRenderer.invoke('adc:openDocument', docId),
  returnToHome: () => ipcRenderer.invoke('adc:returnToHome'),
  insertSection: (input: {
    parentSectionId: string | null;
    level: 1 | 2 | 3 | 4;
    titleText: string;
    index?: number;
  }) => ipcRenderer.invoke('adc:insertSection', input),
  updateSectionTitle: (sectionId: string, rawTitle: string, group?:string) =>
    ipcRenderer.invoke('adc:updateSectionTitle', sectionId, rawTitle,group),
  insertInlineMathInHost: (
    hostId: string,
    field: 'title' | 'body' | 'conclusion',
    textUtf16Offset: number,
    tex: string,
  ) => ipcRenderer.invoke('adc:insertInlineMathInHost', hostId, field, textUtf16Offset, tex),
  insertInlineMathAtSerializedOffset: (
    hostId: string,
    field: 'title' | 'body' | 'conclusion',
    serializedOffset: number,
    tex: string,
  ) => ipcRenderer.invoke('adc:insertInlineMathAtSerializedOffset', hostId, field, serializedOffset, tex),
  insertInlineMathInTitle: (sectionId: string, utf16Offset: number, tex: string) =>
    ipcRenderer.invoke('adc:insertInlineMathInTitle', sectionId, utf16Offset, tex),
  reeditInlineMath: (
    hostId: string,
    field: 'title' | 'body' | 'conclusion',
    mathNodeIndex: number,
    newTex: string,
  ) => ipcRenderer.invoke('adc:reeditInlineMath', hostId, field, mathNodeIndex, newTex),
  insertParagraph: (sectionId: string, text: string, index?: number) =>
    ipcRenderer.invoke('adc:insertParagraph', sectionId, text, index),
  insertConclusion: (sectionId: string, text: string, index?: number) =>
    ipcRenderer.invoke('adc:insertConclusion', sectionId, text, index),
  insertMathBlock: (sectionId: string, tex: string, index?: number, numbered?:boolean, wrapEquation?:boolean) =>
    ipcRenderer.invoke('adc:insertMathBlock', sectionId, tex, index, numbered, wrapEquation),
  updateBlockInlineText: (blockId: string, field: 'body' | 'conclusion', rawText: string) =>
    ipcRenderer.invoke('adc:updateBlockInlineText', blockId, field, rawText),
  updateConclusion: (blockId: string, text: string) =>
    ipcRenderer.invoke('adc:updateConclusion', blockId, text),
  saveImageAs: (doc:string,block?:string)=>ipcRenderer.invoke('adc:saveImageAs',doc,block),
  copyImage: (doc:string,id:string,preview?:Uint8Array,cropped?:boolean)=>ipcRenderer.invoke('adc:copyImage',doc,id,preview,cropped),
  readImage: (doc: string, block?: string) => ipcRenderer.invoke('adc:readImage', doc, block),

  pasteImage: (section:string, index:number, data?:Uint8Array,replaceId?:string) =>
    ipcRenderer.invoke('adc:pasteImage',section,index,data,replaceId),
  insertImage: (section: string, index?: number,replaceId?:string) => ipcRenderer.invoke('adc:insertImage', section, index,replaceId),
  pasteExcelTable: (sectionId: string, rawTsv: string, index?: number, spans?:import('../contracts').TableBlock['spans'], styles?:import('../contracts').TableBlock['cellStyles']) =>
    ipcRenderer.invoke('adc:pasteExcelTable', sectionId, rawTsv, index, spans, styles),
  updateTableCellText: (blockId: string, rowIndex: number, colIndex: number, nextText: string, group?:string) =>
    ipcRenderer.invoke('adc:updateTableCellText', blockId, rowIndex, colIndex, nextText,group),
  dropTagOnSection: (
    tagId: string,
    targetSectionId: string | null,
    targetKind: 'block_gap' | 'inline',
    textUtf16Offset = 0,
  ) => ipcRenderer.invoke('adc:dropTagOnSection', tagId, targetSectionId, targetKind, textUtf16Offset),
  deleteSection: (sectionId: string, isEditingText = false) =>
    ipcRenderer.invoke('adc:deleteSection', sectionId, isEditingText),
  deleteBlock: (sectionId: string, blockId: string, isEditingText = false) =>
    ipcRenderer.invoke('adc:deleteBlock', sectionId, blockId, isEditingText),
  redo: (scope?:CommandScope) => ipcRenderer.invoke('adc:redo',scope),
  undo: (expected?:{documentId:string;revision:number},scope?:CommandScope) => ipcRenderer.invoke('adc:undo',expected,scope),
  commitDraft:(...args:Parameters<import('./desktop-session').DesktopSessionController['commitDraft']>)=>
    ipcRenderer.invoke('adc:commitDraft',...args),
  closeDocument:(id:string,scope?:CommandScope)=>ipcRenderer.invoke('adc:closeDocument',id,scope),
  idleSave:()=>ipcRenderer.invoke('adc:idleSave'),
  saveNow: (homeProject?:string,scope?:CommandScope) => ipcRenderer.invoke('adc:saveNow',homeProject,scope),
  reopenLibrary: () => ipcRenderer.invoke('adc:reopenLibrary'),
  toggleSidebar: (side: 'left' | 'right') => ipcRenderer.invoke('adc:toggleSidebar', side),
  setZoom: (percent: number) => ipcRenderer.invoke('adc:setZoom', percent),
  resaveEquations:(id:string)=>ipcRenderer.invoke('adc:resaveEquations',id),
  editMathBlock: (id:string, tex:string,numbered?:boolean,wrapEquation?:boolean) => ipcRenderer.invoke('adc:editMathBlock', id, tex,numbered,wrapEquation),
  exportWord: (wrap=true) => ipcRenderer.invoke('adc:exportWord',wrap),
  exportMarkdown: () => ipcRenderer.invoke('adc:exportMarkdown'),
  exportPdf: (wrap=true) => ipcRenderer.invoke('adc:exportPdf',wrap),
};

contextBridge.exposeInMainWorld('adcShell', shellBridge);
contextBridge.exposeInMainWorld('adcNotebook', notebookBridge);
