import {ArchiveService,type ArchiveAction} from './archive-service';
import { app, BrowserWindow, clipboard, dialog, shell, Menu, nativeImage, session } from 'electron';
import * as fs from 'node:fs';
import { execFile } from 'node:child_process';
import * as path from 'node:path';
import type {
  BlockId,
  DocumentId,
  ProjectId,
  RichTextFieldKind,
  SectionId,
  SectionLevel,
} from '../contracts';
import { DesktopSessionController, type CommandScope } from './desktop-session';
import { mathWrap, render } from '../math';
import { resolveAssetPaths, verifyOfflineAssets } from './local-assets';
import {
  buildOfflineCspHeader,
  isAllowedLocalUrl,
  isExternalNetworkUrl,
} from './offline-policy';

let mainWindow: BrowserWindow | null = null;
let sessionController: DesktopSessionController | null = null;
let allowWindowClose = false;

function getCliArgValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1] ?? null;
  }
  return null;
}

function enforceOfflineSessionPolicy(): void {
  const defaultSession = session.defaultSession;

  defaultSession.webRequest.onBeforeRequest((details, callback) => {
    if (isExternalNetworkUrl(details.url) || !isAllowedLocalUrl(details.url)) {
      callback({ cancel: true });
      return;
    }
    callback({ cancel: false });
  });

  const cspHeader = buildOfflineCspHeader();
  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = {
      ...(details.responseHeaders ?? {}),
      'Content-Security-Policy': [cspHeader],
    };
    callback({ responseHeaders });
  });
}

async function renderHtmlToPdfBuffer(html: string, pageOptions: { pageSize?: string; printBackground?: boolean }): Promise<Buffer> {
  // Chromium does not decode EMF. Only replace its print representation.
  if(html.includes('data:image/emf;')){
    const parts=html.split(/(<img src="data:image\/emf;base64,[a-zA-Z0-9+/=]+")/g);
    for(let i=1;i<parts.length;i+=2){
      const png=await (await import('./word-images')).emfPreview(Buffer.from(parts[i]!.split(',')[1]!.slice(0,-1),'base64'));
      if(!png)throw Error('Could not render an EMF drawing.');
      parts[i]='<img src="data:image/png;base64,'+png.toString('base64')+'"';
    }
    html=parts.join('');
  }
  const printWin = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  try {
    // Navigation URLs have a size limit. Keep the fixed, isolated print page
    // independent of document size, and never put notes or image bytes in its URL.
    const policy="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'";
    const blank='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">';
    await printWin.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(blank));
    const wc=printWin.webContents;
    const sendParts=async(text:string)=>{
      await wc.executeJavaScript('window.printParts=[];void 0');
      const chunk=512*1024;
      for(let offset=0;offset<text.length;offset+=chunk){
        const data=JSON.stringify(text.slice(offset,offset+chunk));
        await wc.executeJavaScript('window.printParts.push('+data+');void 0');
      }
    };
    await sendParts(html);
    type Overflow={index:number;tex:string;available:number;natural:number;em:number;offsets:number[]};
    const {invalidImage,overflows}:{invalidImage:number;overflows:Overflow[]}=await wc.executeJavaScript(`(async()=>{
      const parsed=new DOMParser().parseFromString(window.printParts.join(''),'text/html');
      delete window.printParts;
      document.head.append(...parsed.head.children);
      document.body.replaceWith(parsed.body);
      // Match the printable sheet width before measuring, independent of the hidden window.
      document.body.style.width='calc('+${pageOptions.pageSize==='Letter'?195.9:190}+'mm - 48px)';
      const images=Array.from(document.images);
      const failed=await Promise.all(images.map(img=>img.decode().then(()=>false,()=>true)));
      document.body.getBoundingClientRect();
      await document.fonts.ready;
      const overflows=[];
      document.querySelectorAll('[data-display-tex]').forEach((host,index)=>{
        if(!host.closest('.adcn-math-block,.adcn-body')||host.closest('[data-wrap-off]'))return;
        const formula=host.querySelector(':scope > .katex-display');
        if(!formula)return;
        const available=host.getBoundingClientRect().width;
        const {width:natural,left}=formula.getBoundingClientRect();
        if(available<=0||natural<=available||formula.querySelector('.mtable'))return;
        const katex=formula.querySelector('.katex');
        const em=parseFloat(getComputedStyle(katex).fontSize);
        const operators=katex.querySelectorAll(':scope > .katex-html > .base > :is(.mrel,.mbin)');
        const offsets=Array.from(operators).filter(op=>/^[=≈≡≃≅+−-]$/.test(op.textContent))
          .map(op=>op.getBoundingClientRect().left-left);
        overflows.push({index,tex:host.dataset.displayTex,available,natural,em,offsets});
      });
      return {invalidImage:failed.indexOf(true),overflows};
    })()`);
    if(invalidImage>=0)throw Error('Cannot decode image '+(invalidImage+1)+'. Replace it and try again.');
    // Run KaTeX in the main process. Only send successful replacements as data
    // to the isolated print window, using the same size limit as the source.
    const replacements:[number,string][]=[];
    for(const {index,tex,available,natural,em,offsets} of overflows){
      const planned=mathWrap.plan(tex,available,natural,em,offsets);
      if(planned===tex)continue;
      const result=render(planned,true);
      if(result.ok)replacements.push([index,result.html]);
    }
    if(replacements.length)await sendParts(JSON.stringify(replacements));
    await wc.executeJavaScript(`(async()=>{
      if(window.printParts){
        const hosts=document.querySelectorAll('[data-display-tex]');
        for(const [index,html] of JSON.parse(window.printParts.join('')))hosts[index].innerHTML=html;
        delete window.printParts;
        document.body.getBoundingClientRect();
        await document.fonts.ready;
      }
      const fits=Array.from(document.querySelectorAll('.katex-display'),formula=>{
        const width=formula.parentElement.getBoundingClientRect().width;
        const natural=formula.getBoundingClientRect().width;
        return [formula,natural>width?(width-1)/natural:1];
      });
      for(const [formula,ratio] of fits)if(ratio>0&&ratio<1)formula.style.zoom=String(ratio);
      // Measure once at the original column widths, then scale only the print copy.
      const pageHeight=${pageOptions.pageSize==='Letter'?259.4:277}*96/25.4-48;
      const tables=Array.from(document.querySelectorAll('.adcn-table-wrap > table'),table=>{
        const wrap=table.parentElement;
        const caption=wrap.querySelector('.block-labels');
        const available=pageHeight-24-(caption?caption.offsetHeight+16:0);
        const width=table.offsetWidth;
        const contentWidth=Math.max(width,table.scrollWidth);
        const ratio=Math.min(contentWidth>wrap.clientWidth?(wrap.clientWidth-2)/contentWidth:1,
          available/Math.max(table.offsetHeight,table.scrollHeight));
        return {table,width,ratio};
      });
      for(const {table,width,ratio} of tables)if(ratio>0&&ratio<1){
        table.style.width=width+'px';
        table.style.zoom=String(ratio);
      }
    })()`);
    const pdfBuf = await printWin.webContents.printToPDF({
      pageSize: (pageOptions.pageSize as 'A4') ?? 'A4',
      printBackground: pageOptions.printBackground ?? true,
    });
    return pdfBuf;
  } finally {
    if (!printWin.isDestroyed()) {
      printWin.close();
    }
  }
}

async function askToSave(win:BrowserWindow,controller:DesktopSessionController,id?:string,saveOnly=false,scope?:CommandScope){
  const active=id?controller.getState().activeProjectId:null;
  const ids=id?controller.linkedDraftIds(id):undefined;
  const docs=controller.pendingDocuments().filter(d=>!ids||(ids.some(value=>value===d.id)&&d.project===active));
  if(!docs.length)return;
  const all=docs.length>1;
  const {response}=await dialog.showMessageBox(win,{
    type:'question',title:'Unsaved Changes',
    message:all?'Save changes to '+docs.length+' documents?':'Save changes to this document?',
    detail:(id&&all?'These documents share a moved Tag and must be saved together.\n':'')+docs.map(d=>d.name).join('\n'),
    buttons:saveOnly?['Save All','Cancel']:[all?'Save All':'Save',all?"Discard All":"Don't Save",'Cancel'],
    defaultId:0,cancelId:saveOnly?1:2,noLink:true
  });
  if(response===(saveOnly?1:2))return null;
  return controller.checkScope(scope)??controller.resolveChanges(response===0,ids);
}

// Tag transfers stay in memory. Check the OS revision without reading images,
// forcing delayed Office formats to render or replacing the user's clipboard.
function clipboardRevision():Promise<string|undefined>{
  if(process.platform!=='win32')return Promise.resolve(undefined);
  return new Promise(resolve=>{
    execFile(path.join(__dirname,'visio-reader.exe'),['sequence'],
      {windowsHide:true,timeout:1500,maxBuffer:128,encoding:'utf8'},(error,output)=>{
        const value=output.trim();
        resolve(!error&&/^[1-9]\d*$/.test(value)?value:undefined);
      });
  });
}

const templateWindows=new WeakMap<BrowserWindow,BrowserWindow>();
function restoreTemplate(parent:BrowserWindow){
  const win=templateWindows.get(parent);
  if(!win||win.isDestroyed())return false;
  if(win.isMinimized())win.restore();
  win.show();
  win.focus();
  return true;
}

function registerIpcHandlers(controller: DesktopSessionController,mainWindow:BrowserWindow): void {
  // Bind each renderer to its own session. The modal editor never dispatches
  // commands, undo, clipboard operations or save events to the parent project.
  const ipcMain=mainWindow.webContents.ipc;
  let tagRevision:string|undefined;
  ipcMain.handle('adc:tagClipboardCurrent',async()=>{
    if(process.platform!=='win32')return true;
    const revision=tagRevision;
    if(!revision)return !clipboard.availableFormats().length;
    const current=await clipboardRevision();
    return current===revision&&tagRevision===revision;
  });
  const editChannel=(channel:string,handler:Parameters<typeof ipcMain.handle>[1])=>{
    ipcMain.handle(channel,async(event,...args)=>{
      const base=args[0]?.deltaBase;
      if(!base)return handler(event,...args);
      args.shift();
      const key=channel==='adc:updateTableCellText'?args[1]+':'+args[2]:undefined;
      const pack=controller.captureChange(base,key);
      const result=await handler(event,...args);
      return result?.state?pack(result):result;
    });
  };
  const archives=new ArchiveService(controller);
  if(!controller.extensionEditor){
    let editing=false;
    const restore=()=>{restoreTemplate(mainWindow)};
    ipcMain.handle('adc:restoreExtension',restore);
    ipcMain.handle('adc:editExtension',async(_e,key:string,name:string,creating:boolean)=>{
      if(editing){restore();return false}
      if(controller.getState().readOnly||!controller.getActiveDocumentAndProject())return false;
      editing=true;
      try{return await editExtension(mainWindow,controller.libraryRoot,{key,name,creating,preferencesRoot:controller.libraryRoot})}
      finally{editing=false}
    });
  }
  if(controller.extensionEditor)editChannel('adc:resetExtension',()=>controller.resetTemplateDraft());
  editChannel('adc:insertExtension',async(_e,id:string,key:string,before:string|null,fieldColor?:string)=>{
    try{
      if(key==='tag-field')return controller.insertStructure(id,before,[{kind:'paragraph',field:DesktopSessionController.newField(fieldColor)}]);
      if(controller.extensionEditor){
        if(key!=='tag-image'&&key!=='tag-math')throw Error('Nested extension');
        return controller.insertStructure(id,before,[{kind:key==='tag-image'?'image':'math'}]);
      }
      const {readExtension}=await import('./extension-templates');
      const tags=readExtension(controller.libraryRoot,key);
      if(!tags.length)return {ok:false,state:controller.getState(),message:'Right-click the extension and choose Edit Template to create its structure.'};
      return controller.insertStructure(id,before,tags);
    }catch{return {ok:false,state:controller.getState(),message:'Unable to open this template.'}}
  });
  ipcMain.handle('adc:archive',(_e,action:ArchiveAction,id:string)=>archives.request(mainWindow!,action,id));
  controller.onSaveStatus=(project,status,message)=>{
    if(mainWindow&&!mainWindow.isDestroyed()&&!mainWindow.webContents.isDestroyed())
      mainWindow.webContents.send('adc:saveStatus',project,status,message);
  };
  ipcMain.handle('adc:search',(_e,q:string)=>controller.search(q));
  ipcMain.handle('adc:saveTemplate',(_e,name:string)=>controller.saveTemplate(name));
  ipcMain.handle('adc:listTemplates',()=>controller.listTemplates());
  ipcMain.handle('adc:fromTemplate',(_e,id:string,name:string)=>controller.fromTemplate(id,name));
  ipcMain.handle('adc:resaveEquations',(_e,id:DocumentId)=>controller.resaveEquations(id));
  editChannel('adc:editMathBlock', (_e, id: BlockId, tex: string,numbered?:boolean,wrapEquation?:boolean) => controller.editMathBlock(id, tex,numbered,wrapEquation));
  ipcMain.handle('adc:getState', () => controller.getState());
  editChannel('adc:ic',async (_event,c:import('./ic-records').IcCommand)=>{
    if(c.action==='record'&&c.block)return {ok:false,message:'Legacy records are read-only.',state:controller.getState()};
    if(c.action==='record'&&c.browse&&c.input.type==='script'){
      const picked=await dialog.showOpenDialog(mainWindow!,{title:'Save a script version',properties:['openFile']});
      return controller.ic(c,picked.canceled?undefined:picked.filePaths[0]);
    }
    return controller.ic(c);
  });
  ipcMain.handle('adc:previewScript',(_event,id:BlockId,index:number,diff:boolean)=>controller.previewScript(id,index,diff));
  ipcMain.handle('adc:paste',event=>event.sender.paste());
  async function pastedDrawing(data?:Uint8Array){
    const {isSvg,clipboardDrawing,officePicture}=await import('./word-images');
    const bytes=data?Buffer.from(data):undefined;
    if(bytes&&bytes[0]!==137&&bytes[0]!==255&&isSvg(bytes))return {format:'svg' as const,data:bytes};
    const image=bytes?nativeImage.createFromBuffer(bytes):clipboard.readImage();
    // Chromium exposes Office drawings as PNG files even when Windows holds the original.
    const sameImage=()=>clipboard.readImage().toPNG().equals(image.toPNG());
    const documentId=controller.getActiveDocumentAndProject()?.document.id;
    if(process.platform==='win32'&&clipboard.has('Art::GVML ClipFormat')&&(!bytes||sameImage())){
      const original=await officePicture(clipboard.readBuffer('Art::GVML ClipFormat')).catch(()=>undefined);
      if(documentId!==controller.getActiveDocumentAndProject()?.document.id)throw Error('Document changed');
      if(original&&sameImage())return original;
    }
    if(clipboard.availableFormats().includes('image/svg+xml')&&(!bytes||sameImage())){
      const svg=clipboard.readBuffer('image/svg+xml');
      if(isSvg(svg))return {format:'svg' as const,data:svg};
    }
    if(process.platform==='win32'){
      const emf=await clipboardDrawing().catch(()=>undefined);
      if(documentId!==controller.getActiveDocumentAndProject()?.document.id)throw Error('Document changed');
      if(emf&&sameImage())return {format:'emf' as const,data:emf};
    }
    if(!image.isEmpty())return {format:'png' as const,data:image.toPNG()};
  }
  editChannel('adc:edit', async (_event, cmd: import('./desktop-session').EditCommand) =>
  {
    if(cmd.action==='body'&&cmd.content.kind==='image'){
      if(controller.extensionEditor)return {ok:false,message:'Use the Image tool to add a placeholder.',state:controller.getState()};
      try {
        const drawing=await pastedDrawing(cmd.content.data);
        if(!drawing)throw new Error();
        Object.assign(cmd.content,drawing);
      } catch {return {ok:false,message:'Invalid clipboard image.',state:controller.getState()};}
    }
    if(cmd.action==='collectTags'){
      const [result,revision]=await Promise.all([controller.edit(cmd, dir=>shell.trashItem(dir)),clipboardRevision()]);
      if(result.ok)tagRevision=revision;
      return result;
    }
    return controller.edit(cmd, dir => shell.trashItem(dir));
  });
  ipcMain.handle('adc:bin', () => controller.binItems());
  let selectedParent:string|undefined;
  const smoke=process.argv.includes('--smoke-real-ui')||process.argv.includes('--smoke-verify');
  ipcMain.handle('adc:chooseStorage',async()=>{
    if(smoke)return selectedParent=controller.libraryRoot;
    const result=await dialog.showOpenDialog(mainWindow!,{
      title:'Choose a location for the new project folder',properties:['openDirectory','createDirectory'],
    });
    if(result.canceled||!result.filePaths[0])return null;
    let dir:string;
    try{dir=fs.realpathSync.native(result.filePaths[0])}
    catch{return {error:'The selected folder is unavailable. Choose another folder.'}}
    const relative=path.relative(path.dirname(process.execPath),dir);
    if(!relative||(!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep)))
      return {error:'Choose a location outside the application folder.'};
    selectedParent=dir;
    return dir;
  });
  ipcMain.handle('adc:createProject',(_e,name:string,folder?:string)=>{
    if(smoke&&!folder)return controller.createProject(name);
    if(!folder||folder!==selectedParent)return {ok:false,message:'Choose a storage folder first.',state:controller.getState()};
    return controller.projectAt(folder,name);
  });
  ipcMain.handle('adc:changeLocation',async(_event,id:string)=>{
    const project=controller.getState().projects.find(p=>p.id===id);
    if(!project)return null;
    const result=await dialog.showOpenDialog(mainWindow!,{
      title:'Choose a new parent folder for '+project.name,properties:['openDirectory','createDirectory']});
    if(result.canceled||!result.filePaths[0])return null;
    try{
      const parent=fs.realpathSync.native(result.filePaths[0]);
      const relative=path.relative(path.dirname(process.execPath),parent);
      if(!relative||(!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep)))
        return {ok:false,message:'Choose a location outside the application folder.',state:controller.getState()};
      const confirm=await dialog.showMessageBox(mainWindow!,{
        type:project.missing?'warning':'question',title:'Change storage location',
        message:'Save '+project.name+' in a new folder under '+parent+'?',
        detail:project.missing?'The original location is unavailable. Save the open documents now. Missing images, scripts and snapshots cannot be recovered from memory.':
          'Existing folders will not be overwritten. The original data will be kept as a backup. Future edits will use the new location.',
        buttons:['Cancel',project.missing?'Recover here':'Change location'],defaultId:0,cancelId:0});
      if(confirm.response!==1)return null;
      return controller.changeLocation(id,parent,project.missing);
    }catch{return {ok:false,message:'Cannot access that folder.',state:controller.getState()}}
  });
  ipcMain.handle('adc:openProject',async(_event,reconnect?:string)=>{
    const result=await dialog.showOpenDialog(mainWindow!,{title:'Open ADC Notebook project folder',properties:['openDirectory']});
    if(result.canceled||!result.filePaths[0])return null;
    const folder=result.filePaths[0];
    const fail=(message:string)=>({ok:false,code:'PROJECT_FOLDER',message,state:controller.getState()});
    if(fs.existsSync(path.join(folder,'library.meta.json')))return controller.projectAt(folder,undefined,reconnect);
    if(!fs.existsSync(path.join(folder,'manifest.json')))
      return fail('Choose a project folder containing library.meta.json or an exported archive containing manifest.json.');
    if(reconnect!==undefined)return fail('Reconnect requires the original project folder. Use Open Project to restore an archive.');
    const restored=await archives.request(mainWindow!,'recover','',folder);
    if(!restored)return null;
    if(!restored.folder)return fail(restored.error||restored.audit?.errors.join(' · ')||'Could not restore the archive.');
    const opened=await controller.projectAt(restored.folder);
    if(!opened.ok)return {...opened,message:'Copy restored to '+restored.folder+'. '+(opened.message||'Cannot open the copy.')};
    return {...opened,message:'Opened an editable copy in '+restored.folder};
  });
  ipcMain.handle('adc:showFolder',async(_event,id:string)=>{
    const folder=id===''?controller.libraryRoot:controller.projectFolder(id);
    try{
      if(!folder||!fs.statSync(folder,{throwIfNoEntry:false})?.isDirectory())return 'Folder unavailable.';
      return await shell.openPath(folder);
    }catch{return 'Folder unavailable.'}
  });
  ipcMain.handle('adc:switchProject', (_e, id: ProjectId,homeOnly?:boolean,resume?:DocumentId) => controller.switchProject(id,homeOnly===true,resume));
  ipcMain.handle('adc:importWord',async(_event,dropped?:string)=>{
    let file=dropped;
    if(!file){
      const choice=await dialog.showOpenDialog(mainWindow!,{title:'Import Word',properties:['openFile'],
        filters:[{name:'Word Document',extensions:['docx']}]});
      if(choice.canceled)return null;
      file=choice.filePaths[0];
    }
    return file?controller.importWord(file):null;
  });
  ipcMain.handle('adc:importMarkdown',async(_event,dropped?:string)=>{
    let file=dropped;
    if(!file){
      const choice=await dialog.showOpenDialog(mainWindow!,{title:'Import Markdown',properties:['openFile'],
        filters:[{name:'Markdown',extensions:['md','markdown']}]});
      if(choice.canceled||!choice.filePaths.length)return null;
      file=choice.filePaths[0];
    }
    return file?controller.importMarkdown(file):null;
  });
  ipcMain.handle('adc:createDocument', (_e, name: string) => controller.createDocument(name));
  ipcMain.handle('adc:renameDocument', (_e, docId: DocumentId, newName: string) =>
    controller.renameDocument(docId, newName),
  );
  ipcMain.handle('adc:reorderDocuments', (_e, orderedIds: DocumentId[]) =>
    controller.reorderDocuments(orderedIds),
  );
  ipcMain.handle('adc:openDocument', (_e, docId: DocumentId) => controller.openDocument(docId));
  ipcMain.handle('adc:returnToHome', () => controller.returnToHome());
  editChannel(
    'adc:insertSection',
    (_e, input: { parentSectionId: SectionId | null; level: SectionLevel; titleText: string; index?: number }) =>
      controller.insertSection(input),
  );
  editChannel('adc:updateSectionTitle', (_e, sectionId: SectionId, rawTitle: string, group?:string) =>
    controller.updateSectionTitle(sectionId, rawTitle,group),
  );
  editChannel(
    'adc:insertInlineMathInHost',
    (_e, hostId: SectionId | BlockId, field: RichTextFieldKind, textUtf16Offset: number, tex: string) =>
      controller.insertInlineMathInHost(hostId, field, textUtf16Offset, tex),
  );
  editChannel(
    'adc:insertInlineMathAtSerializedOffset',
    (_e, hostId: SectionId | BlockId, field: RichTextFieldKind, serializedOffset: number, tex: string) =>
      controller.insertInlineMathAtSerializedOffset(hostId, field, serializedOffset, tex),
  );
  editChannel(
    'adc:insertInlineMathInTitle',
    (_e, sectionId: SectionId, utf16Offset: number, tex: string) =>
      controller.insertInlineMathInTitle(sectionId, utf16Offset, tex),
  );
  editChannel(
    'adc:reeditInlineMath',
    (_e, hostId: SectionId | BlockId, field: RichTextFieldKind, mathNodeIndex: number, newTex: string) =>
      controller.reeditInlineMath(hostId, field, mathNodeIndex, newTex),
  );
  editChannel('adc:insertParagraph', (_e, sectionId: SectionId, text: string, index?: number) =>
    controller.insertParagraph(sectionId, text, index),
  );
  editChannel('adc:insertConclusion', (_e, sectionId: SectionId, text: string, index?: number) =>
    controller.insertConclusion(sectionId, text, index),
  );
  editChannel('adc:insertMathBlock', (_e, sectionId: SectionId, tex: string, index?: number,numbered?:boolean,wrapEquation?:boolean) =>
    controller.insertMathBlock(sectionId, tex, index,numbered,wrapEquation),
  );
  ipcMain.handle(
    'adc:updateBlockInlineText',
    (_e, blockId: BlockId, field: 'body' | 'conclusion', rawText: string) =>
      controller.updateBlockInlineText(blockId, field, rawText),
  );
  ipcMain.handle('adc:updateConclusion', (_e, blockId: BlockId, text: string) =>
    controller.updateConclusion(blockId, text),
  );
  // Extension screenshots and their export paths require PNG. Resolve the
  // original through the same clipboard pipeline as document images first.
  editChannel('adc:pasteImage', async (_event, section: SectionId, index: number, data?: Uint8Array,replaceId?:BlockId) => {
    const failure = (message:string) => ({ok:false, message, state:controller.getState()});
    if(controller.extensionEditor)return failure('Use the Image tool to add a placeholder.');
    try {
      const drawing=await pastedDrawing(data);
      if(!drawing)return failure('Copy an image or screenshot, then press Ctrl+V.');
      return controller.insertImage(section, 'Clipboard-' + Date.now() + '.'+drawing.format, index, drawing.data,replaceId);
    } catch { return failure('Could not read the clipboard image.'); }
  });
  editChannel('adc:insertImage', async (event, sectionId: SectionId, index?: number,replaceId?:BlockId) => {
    if(controller.extensionEditor)return {ok:false,message:'Use the Image tool to add a placeholder.',state:controller.getState()};
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return controller.insertImage(sectionId);
    const choice = await dialog.showOpenDialog(win, {
      title: 'Insert image', properties: ['openFile'],
      filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'svg', 'emf'] }],
    });
    const file = choice.filePaths[0];
    if (choice.canceled || !file) return {...controller.insertImage(sectionId),code:'CANCELED'};
    if(/\.(svg|emf)$/i.test(file)){
      try{
        if((await fs.promises.stat(file)).size<=32*1024*1024){
          const drawing=await import('./word-images');
          const bytes=await fs.promises.readFile(file);
          if(/\.svg$/i.test(file)?drawing.isSvg(bytes):await drawing.emfPreview(bytes))
            return controller.insertImage(sectionId,file,index,bytes,replaceId);
        }
      }catch{/* Invalid or unavailable drawing. */}
      return {ok:false,code:'IMAGE_IMPORT',message:'Choose a valid static SVG or EMF up to 32 MB.',state:controller.getState()};
    }
    if (!/\.(png|jpe?g)$/i.test(file) || nativeImage.createFromPath(file).isEmpty())
      return {ok: false, code: 'IMAGE_IMPORT', message: 'Choose a valid PNG, JPEG, SVG or EMF image.', state: controller.getState()};
    return controller.insertImage(sectionId, file, index,undefined,replaceId);
  });
  ipcMain.handle('adc:saveImageAs',(event,docId:DocumentId,blockId?:BlockId)=>
    controller.saveImageAs(docId,blockId,async(name,extensions)=>{
      const win=BrowserWindow.fromWebContents(event.sender);
      if(!win)return;
      const result=await dialog.showSaveDialog(win,{
        title:'Save image as',defaultPath:name,
        filters:[{name:extensions[0]!.toUpperCase()+' image',extensions}],
      });
      return result.canceled?undefined:result.filePath;
    }));
  ipcMain.handle('adc:copyImage',async (_event,doc:DocumentId,id:BlockId,preview?:Uint8Array,cropped=false)=>{
    try{
      const file=controller.imagePath(doc,id);
      if(!file)return false;
      const original=await fs.promises.readFile(file);
      const vector=/\.svg$/i.test(file)?'svg':/\.emf$/i.test(file)?'emf':undefined;
      const png=preview?Buffer.from(preview):vector==='emf'?await (await import('./word-images')).emfPreview(original):original;
      if(!png)return false;
      const image=nativeImage.createFromBuffer(png);
      if(image.isEmpty())return false;
      if(!cropped&&vector&&process.platform==='win32'){
        const {writeVector,isSvg}=await import('./word-images');
        if((vector==='emf'||isSvg(original))&&await writeVector(vector,original,png)){
          tagRevision=await clipboardRevision();
          return true;
        }
      }
      clipboard.writeImage(image);
      tagRevision=await clipboardRevision();
      return true;
    }catch{return false}
  });
  ipcMain.handle('adc:readImage', async (_event, docId: DocumentId, blockId?: BlockId) => {
    try {
      const file = controller.imagePath(docId, blockId);
      if (!file) return null;
      let bytes=await fs.promises.readFile(file);
      if(/\.svg$/i.test(file))return 'data:image/svg+xml;base64,'+bytes.toString('base64');
      if(/\.emf$/i.test(file)){
        const png=await (await import('./word-images')).emfPreview(bytes);
        if(!png)return null;
        bytes=png;
      }
      // Managed originals need no resize. Decode once in Chromium rather
      // than decoding and re-encoding every image on the main thread.
      if(blockId){
        if(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return 'data:image/png;base64,'+bytes.toString('base64');
        if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'data:image/jpeg;base64,'+bytes.toString('base64');
      }
      const image = nativeImage.createFromBuffer(bytes);
      if (image.isEmpty()) return null;
      const {width, height} = image.getSize();
      const scale = blockId ? 1 : Math.min(1, 640 / width, 300 / height);
      return (scale < 1 ? image.resize({width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale))}) : image).toDataURL();
    } catch { return null; }
  });
  editChannel('adc:pasteExcelTable', (_e, sectionId: SectionId, rawTsv: string, index?: number, spans?:import('../contracts').TableBlock['spans'], styles?:import('../contracts').TableBlock['cellStyles']) =>
    controller.pasteExcelTable(sectionId, rawTsv, index, spans, styles),
  );
  editChannel(
    'adc:updateTableCellText',
    (_e, blockId: BlockId, rowIndex: number, colIndex: number, nextText: string, group?:string) =>
      controller.updateTableCellText(blockId, rowIndex, colIndex, nextText,group),
  );
  ipcMain.handle(
    'adc:dropTagOnSection',
    (_e, tagId: string, targetSectionId: SectionId | null, targetKind: 'block_gap' | 'inline', textUtf16Offset = 0) =>
      controller.dropTagOnSection(tagId, targetSectionId, targetKind, textUtf16Offset),
  );
  ipcMain.handle('adc:deleteSection', (_e, sectionId: SectionId, isEditingText = false) =>
    controller.deleteSection(sectionId, isEditingText),
  );
  ipcMain.handle(
    'adc:deleteBlock',
    (_e, sectionId: SectionId, blockId: BlockId, isEditingText = false) =>
      controller.deleteBlock(sectionId, blockId, isEditingText),
  );
  editChannel('adc:redo', (_event,scope) => controller.redo(scope));
  editChannel('adc:undo', (_event,expected,scope) => controller.undo(expected,scope));
  ipcMain.handle('adc:commitDraft',(_e,...args:Parameters<DesktopSessionController['commitDraft']>)=>
    controller.commitDraft(...args));
  ipcMain.handle('adc:closeDocument',async(_e,id:string,scope?:CommandScope)=>{
    const result=controller.checkScope(scope)??await askToSave(mainWindow!,controller,id,false,scope);
    return result===null?null:result??{ok:true,state:controller.getState()};
  });
  ipcMain.handle('adc:idleSave',()=>controller.idleSave());
  ipcMain.handle('adc:saveNow',async(_event,homeProject?:string,scope?:CommandScope)=>{
    const stale=controller.checkScope(scope);
    if(stale)return stale;
    if(homeProject!==undefined)return controller.saveProject(homeProject,scope);
    const id=controller.getActiveDocumentAndProject()?.document.id;
    if(id&&controller.linkedDraftIds(id).length>1){
      const result=await askToSave(mainWindow!,controller,id,true,scope);
      return result??{ok:true,state:controller.getState()};
    }
    return controller.saveNow(scope);
  });
  ipcMain.handle('adc:reopenLibrary', () => controller.reopenLibrary());
  ipcMain.handle('adc:toggleSidebar', (_e, side: 'left' | 'right') =>
    controller.toggleSidebar(side),
  );
  ipcMain.handle('adc:setZoom', (_e, percent: number) => controller.setZoom(percent));
  let lastExport:string|undefined;
  ipcMain.handle('adc:openExport',async(event,file:string)=>{
    if(event.sender!==mainWindow?.webContents||!lastExport||file!==lastExport||!/\.(pdf|md|docx)$/i.test(file))
      return 'Export unavailable.';
    if(!fs.existsSync(file))return 'The exported file was moved or deleted.';
    shell.showItemInFolder(file);
    return shell.openPath(file);
  });
  ipcMain.handle('adc:exportWord',async(_event,wrap=true)=>{
    const active=controller.getExportSnapshot(wrap!==false);
    if(!active)return {ok:false,error:'Open a document first.'};
    try{
      const name=active.document.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim()||'document';
      const choice=await dialog.showSaveDialog(mainWindow!,{
        title:'Export Word',defaultPath:name+'.docx',filters:[{name:'Word Document',extensions:['docx']}],
      });
      if(choice.canceled||!choice.filePath)return {ok:false,canceled:true};
      const outputPath=/\.docx$/i.test(choice.filePath)?choice.filePath:choice.filePath+'.docx';
      if(outputPath!==choice.filePath&&fs.existsSync(outputPath))return {ok:false,error:'Choose another filename.'};
      // Include an ordinary PNG fallback for Word versions without SVG support.
      const fallbacks=new Map<string,Buffer>();
      for(const block of Object.values(active.document.blocks)){
        if(block.kind!=='image')continue;
        const file=controller.imagePath(active.document.id,block.id);
        if(!file||!/[.]svg$/i.test(file)||fallbacks.has(file))continue;
        const src=(await fs.promises.readFile(file)).toString('base64');
        const png=await _event.sender.executeJavaScript(`(async()=>{
          const img=new Image();img.src="data:image/svg+xml;base64,${src}";await img.decode();
          const w=img.naturalWidth,h=img.naturalHeight,scale=Math.min(3,4096/Math.max(w,h),Math.sqrt(12000000/(w*h)));
          const canvas=document.createElement("canvas");
          canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
          canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
          return canvas.toDataURL().split(",")[1];
        })()`);
        fallbacks.set(file,Buffer.from(png,'base64'));
      }
      const {writeWord}=await import('../print/word');
      writeWord(active.document,active.project,outputPath,id=>controller.imagePath(active.document.id,id),fallbacks);
      lastExport=outputPath;
      return {ok:true,outputPath};
    }catch(err){return {ok:false,error:(err as Error).message};}
  });
  ipcMain.handle('adc:exportMarkdown',async()=>{
    const active=controller.getActiveDocumentAndProject();
    if(!active)return {ok:false,error:'Open a document first.'};
    try{
      const name=active.document.name.replace(/[<>:"/\\|?*]/g,'_')||'document';
      const choice=await dialog.showSaveDialog(mainWindow!,{
        title:'Export Markdown',defaultPath:name+'.md',filters:[{name:'Markdown',extensions:['md']}],
      });
      if(choice.canceled||!choice.filePath)return {ok:false,canceled:true};
      const outputPath=/\.md$/i.test(choice.filePath)?choice.filePath:choice.filePath+'.md';
      if(outputPath!==choice.filePath&&fs.existsSync(outputPath))return {ok:false,error:'Choose another filename.'};
      const {writeMarkdown}=await import('../print/markdown');
      writeMarkdown(active.document,active.project,outputPath,id=>controller.imagePath(active.document.id,id));
      lastExport=outputPath;
      return {ok:true,outputPath};
    }catch(err){return {ok:false,error:(err as Error).message};}
  });
  ipcMain.handle('adc:exportPdf', async (_event,wrap=true) => {
    const active = controller.getExportSnapshot(wrap!==false);
    if (!active) {
      return { ok: false, error: 'Open a document to export a PDF.' };
    }
    try{
      const safeName=active.document.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim()||'document';
      const smoke=process.argv.some(arg=>arg.startsWith('--smoke-'));
      const defaultPath=path.join(controller.libraryRoot,'exports',safeName+'.pdf');
      const libraryFilesDir=path.join(controller.projectRoot,'files');
      const choice=smoke?{filePath:defaultPath,canceled:false}:await dialog.showSaveDialog(mainWindow!,{
        title:'Export PDF',defaultPath:safeName+'.pdf',filters:[{name:'PDF',extensions:['pdf']}],
      });
      if(choice.canceled||!choice.filePath)return {ok:false,canceled:true};
      const targetPath=/\.pdf$/i.test(choice.filePath)?choice.filePath:choice.filePath+'.pdf';
      const {DEFAULT_PRINT_STYLE,exportDocumentToPdf}=await import('../print/pdf-export');
      const result=await exportDocumentToPdf(active.document,active.project,{
        outputPath:targetPath,uniqueName:smoke||targetPath!==choice.filePath,
        style:DEFAULT_PRINT_STYLE,libraryFilesDir,renderPdf:renderHtmlToPdfBuffer,
      });
      // Do not send a second copy of the full print HTML through renderer IPC.
      if(result.ok)lastExport=result.outputPath;
      return {ok:result.ok,outputPath:result.outputPath,error:result.error};
    }catch(err){
      return {ok:false,error:err instanceof Error?err.message.slice(0,240):'Could not prepare the PDF.'};
    }
  });
}

async function runDomSmokeVerification(win: BrowserWindow, screenshotPath: string | null): Promise<void> {
  const result = (await win.webContents.executeJavaScript(`
    (async () => {
      const api = window.adcNotebook;
      if (!api) throw new Error('window.adcNotebook missing');
      const root = document.getElementById('adcn-app-root');
      if (!root) throw new Error('#adcn-app-root missing');

      await api.createProject('ADC_A');
      await api.createDocument('presim');
      await api.insertSection({ parentSectionId: null, level: 1, titleText: 'INT1 仿真' });
      let s = await api.getState();
      const h1 = s.outline[0];
      if (!h1) throw new Error('H1 not created');

      await api.insertSection({ parentSectionId: h1.sectionId, level: 2, titleText: '建立时间 ' });
      s = await api.getState();
      const h2 = s.outline[1];
      if (!h2) throw new Error('H2 not created');

      await api.insertInlineMathInTitle(h2.sectionId, 5, 't_s');
      await api.insertConclusion(h2.sectionId, '初稿结论');
      s = await api.getState();
      const conc = s.sections[1]?.blocks[0];
      if (!conc) throw new Error('Conclusion not created');
      await api.updateConclusion(conc.id, '建立时间满足 12-bit 指标');

      await api.deleteSection(h2.sectionId, false);
      await api.undo();
      await api.saveNow();
      await api.reopenLibrary();

      if (typeof window.__adcnRenderFromMain === 'function') {
        await window.__adcnRenderFromMain();
      }
      await new Promise((r) => setTimeout(r, 150));

      const katexCount = document.querySelectorAll('.katex').length;
      const outlineCount = document.querySelectorAll('.adcn-outline-item').length;
      const hasPersistedConclusion = Array.from(
        document.querySelectorAll('.adcn-block-item.conclusion textarea, .adcn-block-item.conclusion input')
      ).some((el) => el.value.includes('建立时间满足 12-bit 指标'));
      if (katexCount < 1) throw new Error('Expected rendered .katex in DOM');
      if (outlineCount < 2) throw new Error('Expected >= 2 outline items in DOM');
      if (!hasPersistedConclusion) {
        throw new Error('Expected persisted conclusion text after reopen');
      }
      return { ok: true, katexCount, outlineCount };
    })()
  `)) as { ok: boolean; katexCount: number; outlineCount: number };

  if (screenshotPath) {
    const img = await win.webContents.capturePage();
    fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
    fs.writeFileSync(screenshotPath, img.toPNG());
  }

  console.log(JSON.stringify({ smokeVerify: result, screenshotPath }));
}

async function runRealUiRegression(
  win: BrowserWindow,
  libraryRoot: string,
  screenshotPath: string | null,
): Promise<void> {
  const result = (await win.webContents.executeJavaScript(`
    (async () => {
      const waitTick = (ms = 120) => new Promise((r) => setTimeout(r, ms));
      const waitFrames = () =>
        new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const setVal = (el, val) => {
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };

      // A modal's own padding and a drag that ends outside are not backdrop clicks.
      document.getElementById('new-project').click();
      const modalTest=document.getElementById('create-project');
      const bounds=modalTest.getBoundingClientRect();
      const press=(type,x,y)=>modalTest.dispatchEvent(new PointerEvent(type,{
        bubbles:true,cancelable:true,isPrimary:true,button:0,clientX:x,clientY:y
      }));
      press('pointerdown',bounds.left+5,bounds.top+8);
      press('click',bounds.left+5,bounds.top+8);
      if(!modalTest.open)throw Error('Dialog padding dismissed the form');
      press('pointerdown',bounds.left+5,bounds.top+8);
      press('click',1,1);
      if(!modalTest.open)throw Error('Drag dismissed the form');
      press('pointerdown',1,1);
      press('click',1,1);
      if(modalTest.open)throw Error('Backdrop did not dismiss the form');

      const sizes=document.querySelector('#text-size');
      if(sizes.value!=='Normal'||Array.from(sizes.options,o=>o.value).join('|')!=='Larger|Normal|Smaller'||
         document.querySelector('[data-format=clear]'))throw Error('Unexpected formatting toolbar');
      // 1. Real UI click: create project ADC_UI via input + button
      document.getElementById('new-project').click();
      setVal(document.getElementById('input-new-project'), 'ADC_UI');
      document.getElementById('choose-storage').click();
      await waitTick();
      document.getElementById('btn-new-project').click();
      await waitTick(180);

      const projListItems = Array.from(document.querySelectorAll('.adcn-project-item'));
      if (!projListItems.some((el) => el.textContent.includes('ADC_UI'))) {
        throw new Error('Left project list did not render ADC_UI');
      }

      const openDropdown=(id,expected)=>{
        const trigger=document.getElementById(id);
        trigger.click();
        const labels=Array.from(document.querySelectorAll('#adcn-context-menu button'),b=>b.textContent);
        if(labels.join('|')!==expected)throw new Error('Unexpected '+id+' choices: '+labels);
        trigger.click();
        if(!document.getElementById('adcn-context-menu').hidden)throw new Error('Cannot dismiss '+id);
        trigger.click();
        trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
        if(!document.getElementById('adcn-context-menu').hidden||trigger.getAttribute('aria-expanded')!=='false')
          throw Error('Escape did not dismiss '+id);
      };
      openDropdown('settings','Language|Equation Auto Wrap|Restore Default Workspace|Project Recovery|Help');
      openDropdown('new-doc-menu','Blank Document|From Template|Import Markdown|Import Word');
      if(document.querySelector('#btn-home,#close-left,#close-right,#window-menu,#help,#filter-pvt,#save-template'))
        throw new Error('Redundant workspace controls still present');

      // 2. Real UI click: create presim document
      document.getElementById('add-doc').click();
      setVal(document.getElementById('input-new-doc'), 'presim');
      document.getElementById('btn-new-doc').click();
      await waitTick(180);

      if(!document.getElementById('adcn').hasAttribute('data-browse')||document.getElementById('btn-browse')?.getAttribute('aria-pressed')!=='true')
        throw new Error('Documents should open in Browse Mode by default');
      document.getElementById('btn-browse').click();
      await waitTick(120);
      if(document.getElementById('adcn').hasAttribute('data-browse'))
        throw new Error('Could not exit default Browse Mode');

      openDropdown('save-menu','Save|Save as Template…');
      openDropdown('new-tab','Blank Document|From Template|Import Markdown|Import Word');
      document.getElementById('project-home').click();
      await waitTick(200);
      document.getElementById('view-list').click();
      if(document.querySelector('.docs .doc')||!document.querySelector('.recent button.doc-line'))
        throw new Error('List view should render rows without preview cards');
      document.getElementById('view-grid').click();
      if(document.querySelector('.recent button.doc-line'))throw new Error('Grid should not duplicate the list');
      const firstDoc = document.querySelector('.docs .doc');
      firstDoc.click();
      await waitTick(100);
      if(!document.getElementById('adcn').hasAttribute('data-home')||!firstDoc.classList.contains('picked'))
        throw new Error('Single-click should select the document on Home without opening it');
      firstDoc.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
      await waitTick(200);
      if(!document.getElementById('adcn').hasAttribute('data-browse'))
        throw new Error('Reopening a document from Home should default to Browse Mode');
      document.getElementById('btn-browse').click();
      await waitTick(120);

      // 3. Real UI click: add H1 and H2
      document.getElementById('btn-add-h1').click();
      await waitTick(150);
      document.getElementById('btn-add-h2').click();
      await waitTick(150);

      // 4. Test exact formula insertion order: "放大器" -> +A_0 at end -> +f_u at end => "放大器$A_0$$f_u$"
      let h2TitleInput = document.querySelectorAll('.adcn-title-input')[1];
      if (!h2TitleInput) throw new Error('H2 title input missing');
      h2TitleInput.focus();
      setVal(h2TitleInput, '放大器');
      h2TitleInput.dispatchEvent(new Event('change', { bubbles: true }));
      await waitTick(150);

      h2TitleInput = document.querySelectorAll('.adcn-title-input')[1];
      h2TitleInput.focus();
      h2TitleInput.setSelectionRange(3, 3);
      const chooseHeadingAction = label => {
        document.querySelectorAll('.adcn-section-card > .tag-bar')[1].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
        for(const name of ['Insert Tag',label]){
          const item=Array.from(document.querySelectorAll('#adcn-context-menu button')).find(b=>b.textContent===name);
          if(!item)throw new Error('Missing heading menu item '+name);
          item.click();
        }
      };
      chooseHeadingAction('Inline Equation…');
      setVal(document.getElementById('tex'), 'A_0');
      document.querySelector('#panel .actions .solid').click();
      await waitTick(180);

      h2TitleInput = document.querySelectorAll('.adcn-title-input')[1];
      if (h2TitleInput.value !== '放大器$A_0$') {
        throw new Error('Expected 放大器$A_0$ after 1st insert, got: ' + h2TitleInput.value);
      }
      // Put caret at end (8) and insert f_u
      h2TitleInput.focus();
      h2TitleInput.setSelectionRange(h2TitleInput.value.length, h2TitleInput.value.length);
      chooseHeadingAction('Inline Equation…');
      setVal(document.getElementById('tex'), 'f_u');
      document.querySelector('#panel .actions .solid').click();
      await waitTick(180);

      h2TitleInput = document.querySelectorAll('.adcn-title-input')[1];
      if (h2TitleInput.value !== '放大器$A_0$$f_u$') {
        throw new Error('Expected exact order 放大器$A_0$$f_u$, got: ' + h2TitleInput.value);
      }

      // 5. Focused idle autosave test (<3s): focus paragraph textarea, type Chinese, do NOT blur or click Save, wait 2.2s
      chooseHeadingAction('Text');
      const paragraphDeadline=performance.now()+2500;
      while(!document.querySelector('.adcn-block-item.paragraph textarea')&&performance.now()<paragraphDeadline)
        await waitTick(20);
      let paraTextarea = document.querySelector('.adcn-block-item.paragraph textarea');
      if (!paraTextarea) throw new Error('Paragraph textarea missing');
      paraTextarea.focus();
      setVal(paraTextarea, '自动保存中文测试 $V_{DD}$');
      await waitTick(2200);
      if (document.activeElement !== paraTextarea) {
        throw new Error('Idle autosave stole focus from paragraph textarea');
      }

      return { phase1: 'ok', titleAfterTwoFormulas: h2TitleInput.value };
    })()
  `)) as { phase1: string; titleAfterTwoFormulas: string };

  // Focused edits must reach recovery without changing the saved project.
  const projectsDir = path.join(libraryRoot, 'ADC_UI', 'projects');
  const projFiles = fs.readdirSync(projectsDir).filter(f=>f.endsWith('.json'));
  const diskContent = fs.readFileSync(path.join(projectsDir, projFiles[0]!), 'utf8');
  const recoveryDir=path.join(libraryRoot,'recovery');
  if(diskContent.includes('自动保存中文测试')||!fs.readdirSync(recoveryDir).some(f=>
    f.endsWith('.json')&&fs.readFileSync(path.join(recoveryDir,f),'utf8').includes('自动保存中文测试')))
    throw Error('Idle edits must be isolated in the recovery copy.');

  // Phase 2: formatting, save/redo, table, reopen and PDF export.
  const phase2 = (await win.webContents.executeJavaScript(`
    (async () => {
      const waitTick = (ms = 120) => new Promise((r) => setTimeout(r, ms));
      const waitFrames = () =>
        new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const setVal = (el, val) => {
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };

      // Verify recovery on disk before any explicit Save can consume it.
      let paraTextarea=document.querySelector('.adcn-block-item.paragraph textarea');
      if(document.activeElement!==paraTextarea)throw Error('Lost focus during recovery verification');
      paraTextarea.setSelectionRange(1,4,'backward');
      for(const pressed of ['true','false']){
        await waitTick();
        document.querySelector('[data-format=bold]').click();
        await waitTick(180);
        paraTextarea=document.querySelector('.adcn-block-item.paragraph textarea');
        if(document.activeElement!==paraTextarea||paraTextarea.selectionStart!==1||paraTextarea.selectionEnd!==4||
           paraTextarea.selectionDirection!=='backward'||document.querySelector('[data-format=bold]').getAttribute('aria-pressed')!==pressed)
          throw Error('Formatting lost the selected range or toolbar state');
      }

      // Keep text redo available after the editor loses focus and the user saves.
      const waitHistory = async (ready, message) => {
        const deadline=performance.now()+2500;
        while(!ready()&&performance.now()<deadline)await waitTick(20);
        if(!ready())throw new Error(message);
      };
      const original=paraTextarea.value;
      paraTextarea.setSelectionRange(original.length,original.length);
      document.execCommand('insertText',false,' redo');
      if(paraTextarea.value!==original+' redo'||!document.execCommand('undo'))
        throw new Error('Native text undo was not dispatched');
      const redo=document.getElementById('btn-redo');
      await waitHistory(()=>paraTextarea.value===original&&!redo.disabled,'Native text undo failed');
      paraTextarea.blur();
      await waitTick();
      if(redo.disabled)throw new Error('Redo disabled after blur');
      document.getElementById('btn-save').click();
      await waitTick(200);
      redo.click();
      const text=()=>document.querySelector('.adcn-block-item.paragraph textarea')?.value;
      await waitHistory(()=>text()===original+' redo','Redo failed after Save');
      // Redo restores an application checkpoint, not a browser editing command.
      document.getElementById('btn-undo').click();
      await waitHistory(()=>text()===original&&!redo.disabled,'Could not undo restored text');

      const menuItem = label => {
        const item=Array.from(document.querySelectorAll('#adcn-context-menu button')).find(b=>b.textContent===label);
        if(!item)throw new Error('Missing tag menu item '+label);
        item.click();
      };
      const openActions = () => {
        const card=document.querySelectorAll('.adcn-section-card')[1];
        card.querySelector(':scope > .tag-bar').click();
        const bar=card.querySelector(':scope > .tag-bar');
        const rect=bar.getBoundingClientRect();
        if(card.querySelector('.grip')||document.elementFromPoint(card.getBoundingClientRect().right+12,rect.top+10)!==card.querySelector(':scope > .tag-gutter'))
          throw new Error('Heading gutter must select the tag without a grip');
        bar.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
      };
      openActions();
      const labels = () => Array.from(document.querySelectorAll('#adcn-context-menu button'),b=>b.textContent);
      if(labels().slice(0,6).join('|')!=='Copy Tag|Cut Tag|Paste Here|Change Type|Insert Tag|Properties'||labels().includes('Select All'))
        throw new Error('Heading menu should start with tag actions only');
      menuItem('Insert Tag');
      // Legacy conclusion records remain readable, but Annotation now creates a field.
      document.body.click();
      await window.adcNotebook.insertConclusion(document.querySelectorAll('.adcn-section-card')[1].dataset.section,'');
      await window.__adcnRenderFromMain();
      await waitTick(150);
      const concTextarea = document.querySelector('.adcn-block-item.conclusion textarea');
      concTextarea.focus();
      concTextarea.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
      if(!labels().includes('Select All')||labels().includes('Cut Tag'))throw new Error('Expected text commands');
      const editItems=Array.from(document.querySelectorAll('#adcn-context-menu .menu-row button'));
      if(editItems.some((el,i)=>i&&el.getBoundingClientRect().top<=editItems[i-1].getBoundingClientRect().top))
        throw Error('Expected one action per menu row');
      if(labels().some(l=>l==='Inline Equation…'||l==='Equation Reference…'))throw Error('Unexpected equation shortcuts');
      if(labels().at(-1)!=='Delete Block')throw Error('Expected top-level Delete Block');
      menuItem('Tag Actions');
      if(!document.querySelector('#adcn-context-menu > .flyout'))throw Error('Missing nested tag menu');
      if(!labels().includes('Undo')||!labels().includes('Select All')||labels().filter(label=>label==='Delete Block').length!==1)
        throw new Error('Expected compact block menu');
      if(labels().some(label=>label.includes('Movement'))||!labels().includes('Cut Tag'))
        throw new Error('Unexpected movement controls');
      menuItem('Properties');
      if(!document.querySelector('#properties #labels')||document.querySelector('#stage,#important,#locked'))
        throw new Error('Unexpected tag properties');
      document.body.click();
      setVal(concTextarea, '最终结论：带宽 $f_u$ 满足要求');

      openActions();
      menuItem('Insert Tag');
      menuItem('Table');
      const tsvInput = document.querySelector('#panel textarea');
      setVal(tsvInput, 'Corner' + String.fromCharCode(9) + 'PM' + String.fromCharCode(10) + 'tt' + String.fromCharCode(9) + '62.5');
      document.querySelector('#panel .actions .solid').click();
      await waitTick(150);

      const filter=document.getElementById('tag-filter');
      filter.click();
      const filterBy=key=>Array.from(document.querySelectorAll('.tag-choice')).find(b=>b.dataset.kind===key).click();
      const visibleKinds=()=>Array.from(document.querySelectorAll('.adcn-block-item'),b=>
        b.closest('[hidden]')?'':b.dataset.kind).filter(Boolean).sort().join('|');
      filterBy('table');
      if(visibleKinds()!=='table'||document.querySelectorAll('.adcn-outline-item:not([hidden])').length!==2)
        throw new Error('Filter must retain parent heading and matching child');
      filterBy('conclusion');
      if(visibleKinds()!=='conclusion|table')throw new Error('Multi-select filter did not show both types');
      filterBy('');
      if(!visibleKinds().includes('paragraph'))throw new Error('All Tags did not restore text');
      filter.click();
      const cellInput = document.querySelector('.adcn-table-cell-input');
      setVal(cellInput, '63.8');
      cellInput.dispatchEvent(new Event('change', { bubbles: true }));
      await waitTick(150);

      document.getElementById('btn-save').click();
      await waitTick(250);
      if(document.getElementById('btn-reopen'))throw new Error('Unexpected reload control');
      const reopened=await window.adcNotebook.reopenLibrary();
      if(!reopened.ok)throw new Error('Could not reopen test library');
      await window.__adcnRenderFromMain();

      const reopenedTitle = document.querySelectorAll('.adcn-title-input')[1]?.value ?? '';
      const reopenedPara = document.querySelector('.adcn-block-item.paragraph textarea')?.value ?? '';
      const reopenedConc = document.querySelector('.adcn-block-item.conclusion textarea')?.value ?? '';
      const reopenedCell = document.querySelector('.adcn-table-cell-input')?.value ?? '';

      if (reopenedTitle !== '放大器$A_0$$f_u$') {
        throw new Error('Title order lost after reopen: ' + reopenedTitle);
      }
      if (!reopenedPara.includes('自动保存中文测试')) {
        throw new Error('Paragraph lost after reopen: ' + reopenedPara);
      }
      if (!reopenedConc.includes('最终结论：带宽')) {
        throw new Error('Conclusion lost after reopen: ' + reopenedConc);
      }
      if (reopenedCell !== '63.8') {
        throw new Error('Table cell lost after reopen: ' + reopenedCell);
      }

      // Regression: image-heavy documents exceeded Chromium's navigation URL limit.
      const canvas=document.createElement('canvas');
      canvas.width=1024;canvas.height=720;
      const graphics=canvas.getContext('2d'),pixels=graphics.createImageData(canvas.width,canvas.height);
      let seed=7;
      for(let i=0;i<pixels.data.length;i+=4){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        pixels.data[i]=seed>>>24;pixels.data[i+1]=(seed>>>16)&255;
        pixels.data[i+2]=(seed>>>8)&255;pixels.data[i+3]=255;
      }
      graphics.putImageData(pixels,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve));
      const last=(await window.adcNotebook.getState()).sections.at(-1);
      const equation=await window.adcNotebook.insertMathBlock(last.id,'x^2+y^2=z^2');
      if(!equation.ok)throw Error('Could not create display equation');
      const image=await window.adcNotebook.pasteImage(last.id,last.blocks.length,new Uint8Array(await blob.arrayBuffer()));
      if(blob.size<1600000||!image.ok)throw Error('Could not create the large PDF test image.');
      await window.__adcnRenderFromMain();
      const browseBtn = document.getElementById('btn-browse');
      if (!browseBtn) throw new Error('Browse Mode button missing');
      browseBtn.click();
      await waitTick(120);
      if (!document.getElementById('adcn')?.hasAttribute('data-browse')) throw new Error('Browse Mode attribute not set');
      if (document.getElementById('btn-save')?.disabled!==false) throw new Error('Save should remain available in Browse Mode');
      const browsePara = document.querySelector('.adcn-block-item.paragraph');
      const browseParaTa = browsePara?.querySelector('textarea');
      const browseParaPreview = browsePara?.querySelector('.adcn-rich-preview');
      if (!browseParaTa?.readOnly) throw new Error('Paragraph textarea should be readOnly in Browse Mode');
      browsePara?.querySelector('.tag-bar')?.click();
      browseParaPreview?.click();
      if (document.activeElement === browseParaTa) throw new Error('Paragraph became editable in Browse Mode');
      const countBeforeDel = document.querySelectorAll('.adcn-block-item').length;
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
      await waitTick(100);
      if (document.querySelectorAll('.adcn-block-item').length !== countBeforeDel) throw new Error('Delete removed block in Browse Mode');
      const math=document.querySelector('.adcn-block-item.math');
      if(!math?.querySelector('.katex'))throw Error('Display equation did not render');
      math.click();
      if(document.getElementById('panel').open||!document.getElementById('adcn').hasAttribute('data-browse'))
        throw Error('Single click edited equation in Browse Mode');
      math.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
      if(document.getElementById('adcn').hasAttribute('data-browse'))throw Error('Math double-click did not exit Browse Mode');
      const editPanel=document.getElementById('panel');
      if(!editPanel.open||editPanel.querySelector('#tex')?.value!=='x^2+y^2=z^2')throw Error('Wrong equation editor after browse exit');
      editPanel.close();
      await waitTick();
      browseBtn.click();
      await waitTick(100);
      if (!document.getElementById('adcn')?.hasAttribute('data-browse')) throw new Error('Browse Mode did not resume');
      const browseCell = document.querySelector('.adcn-table td[data-address]');
      browseCell?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      if (document.activeElement === browseCell?.querySelector('textarea')) throw new Error('Table cell became editable in Browse Mode');
      await waitTick(120);
      if (document.getElementById('adcn')?.hasAttribute('data-browse')) throw new Error('Browse Mode did not exit');
      if (browseParaTa?.readOnly) throw new Error('Paragraph remained readOnly after exiting Browse Mode');
      browseParaPreview?.click();
      if(document.activeElement===browseParaTa||!browsePara.classList.contains('picked'))throw Error('Single click should select text');
      browseParaPreview.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
      if(document.activeElement!==browseParaTa)throw Error('Double click should edit text');
      browseParaTa.blur();
      // Verify preset formula insertion inside Insert/Edit equation is undoable via native Ctrl+Z undo stack.
      document.querySelector('#toolbox-list [data-tag="tag-math"]')?.click();
      await waitTick(80);
      const texArea = document.getElementById('tex');
      const wrapBox = document.getElementById('dialog-wrap');
      const presetBtn = document.querySelector('#math-presets .math-preset-btn');
      if (!texArea || wrapBox || !presetBtn) throw new Error('Edit equation controls missing');
      const texBefore = texArea.value;
      presetBtn.click();
      if (texArea.value === texBefore) throw new Error('Preset formula did not insert into #tex');
      document.execCommand('undo');
      if (texArea.value !== texBefore) throw new Error('Preset formula insertion could not be undone: ' + texArea.value);
      document.getElementById('panel')?.close();
      document.getElementById('export-menu').click();
      const formats=Array.from(document.querySelectorAll('#adcn-context-menu button'));
      if(formats.map(b=>b.textContent).join('|')!=='Word (.docx)|Markdown (.md)|PDF (.pdf)')throw new Error('Export menu options missing');
      formats[2].click();
      for (let i = 0; i < 120; i++) {
        await waitTick(100);
        const st = document.getElementById('adcn-statusbar')?.innerText ?? '';
        if (st.includes('PDF exported')) {
          break;
        }
      }
      await waitFrames();

      const statusText = document.getElementById('adcn-statusbar')?.innerText ?? '';
      if (!statusText.includes('PDF exported')) {
        throw new Error('Expected PDF export status in statusbar, got: ' + statusText);
      }
      return {
        ok: true,
        reopenedTitle,
        exportImageBytes:blob.size,
        reopenedCell,
        katexCount: document.querySelectorAll('.katex').length,
        statusText,
      };
    })()
  `)) as { ok: boolean; reopenedTitle: string; reopenedCell: string; katexCount: number; statusText: string };

  if (screenshotPath) {
    const img = await win.webContents.capturePage();
    fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
    fs.writeFileSync(screenshotPath, img.toPNG());
  }

  console.log(JSON.stringify({ realUiRegression: { ...result, ...phase2 }, screenshotPath }));
}

function editorWindow(parent?:BrowserWindow) {
  const distRoot = path.resolve(__dirname, '..', '..');
  const assets = resolveAssetPaths(distRoot);
  const check = verifyOfflineAssets(assets);
  if (!check.ok) {
    throw new Error(`Offline assets incomplete: ${check.missing.join(', ')}`);
  }

  const win = new BrowserWindow({
    ...(parent&&{parent,skipTaskbar:true}),
    width: parent?Math.min(1220,parent.getBounds().width):1360,
    height: parent?Math.min(810,parent.getBounds().height):860,
    minWidth: 960,
    minHeight: 640,
    title: 'ADC Notebook',
    icon: path.join(path.dirname(assets.htmlPath), 'notebook.png'),
    show: false,
    webPreferences: {
      preload: assets.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.webContents.on('context-menu', (_event, params) => {
    if (!params.isEditable) return;
    Menu.buildFromTemplate([
      {role:'undo',label:'Undo'}, {role:'redo',label:'Redo'}, {type:'separator'},
      {role:'cut',label:'Cut'}, {role:'copy',label:'Copy'}, {role:'paste',label:'Paste'},
      {role:'selectAll',label:'Select All'},
    ]).popup({window:win});
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedLocalUrl(targetUrl)) {
      event.preventDefault();
    }
  });

  return {win,assets};
}

async function editExtension(parent:BrowserWindow,root:string,info:NonNullable<DesktopSessionController['extensionEditor']>){
  const {readExtension,writeExtension}=await import('./extension-templates');
  const structure=info.creating?[]:readExtension(root,info.key);
  const scratch=fs.mkdtempSync(path.join(app.getPath('temp'),'adc-extension-'));
  let controller:DesktopSessionController|undefined,editor:BrowserWindow|undefined;
  try{
    const session=controller=await DesktopSessionController.openExtension(scratch,info,structure);
    if(parent.isDestroyed())return false;
    const {win,assets}=editorWindow(parent);
    editor=win;
    registerIpcHandlers(session,win);
    let saved=false,finished=false;
    const closed=new Promise<boolean>(resolve=>win.once('closed',()=>resolve(saved)));
    win.webContents.ipc.handle('adc:finishExtension',(_event,save:boolean)=>{
      if(finished)return '';
      if(save){
        const active=session.getActiveDocumentAndProject();
        if(!active)return 'invalid';
        try{
          if(!writeExtension(root,info.key,active.document))return 'empty';
        }catch{return 'invalid'}
        saved=true;
      }
      finished=true;
      setImmediate(()=>{if(!win.isDestroyed())win.destroy()});
      return '';
    });
    win.webContents.once('render-process-gone',()=>{if(!win.isDestroyed())win.destroy()});
    await win.loadFile(assets.htmlPath);
    if(!win.isDestroyed()&&!parent.isDestroyed()){
      templateWindows.set(parent,win);
      const dock=(hidden:boolean)=>{
        if(parent.isDestroyed())return;
        parent.setEnabled(hidden);
        parent.webContents.send('adc:templateDock',hidden?info.name:'');
      };
      win.on('minimize',()=>{
        win.hide();
        dock(true);
        if(!parent.isDestroyed())parent.focus();
      });
      win.on('show',()=>dock(false));
      win.once('closed',()=>{
        templateWindows.delete(parent);
        if(!parent.isDestroyed()){
          parent.setEnabled(true);
          parent.webContents.send('adc:templateDock','');
        }
      });
      win.show();
    }
    return await closed;
  }finally{
    if(editor&&!editor.isDestroyed())editor.destroy();
    await controller?.shutdown(true).catch(()=>undefined);
    // Only the unique scratch folder created above is disposable.
    await fs.promises.rm(scratch,{recursive:true,force:true,maxRetries:3}).catch(()=>undefined);
  }
}

function createMainWindow(libraryRoot: string): BrowserWindow {
  const {win,assets}=editorWindow();
  registerIpcHandlers(sessionController!,win);
  const isHeadlessSmoke=process.argv.some(arg=>['--smoke-exit','--smoke-verify','--smoke-real-ui'].includes(arg));
  let closing = false;
  win.on('close', (event) => {
    if (allowWindowClose || !sessionController) {
      return;
    }
    event.preventDefault();
    if (closing||restoreTemplate(win)) return;
    closing = true;
    void (async () => {
        const ready = await win.webContents.executeJavaScript(
          "typeof window.__adcnFlushDrafts === 'function' && window.__adcnFlushDrafts()"
        ).catch(() => false);
      const session=sessionController!;
      if(!ready){
        const choice=await dialog.showMessageBox(win,{
          type:'warning',title:'Unsaved Changes',message:'Some edits could not be saved.',
          detail:'Check incomplete formulas or return to editing. Discarding will remove all unsaved changes.',
          buttons:['Keep Editing','Discard All and Exit'],defaultId:0,cancelId:0
        });
        if(choice.response!==1)return;
        if(!session.resolveChanges(false).ok)return;
      }else{
        const decision=await askToSave(win,session);
        if(decision===null)return;
        if(decision&&!decision.ok){
          await dialog.showMessageBox(win,{type:'error',message:decision.message||'Save failed. Your documents remain open.'});
          return;
        }
      }
      const result=await session.shutdown(false);
      if(!result.ok)return;
      allowWindowClose=true;
      win.close();
    })().finally(() => { closing = false; });
  });

  win.once('ready-to-show', () => {
    if (process.argv.includes('--smoke-exit')) {
      void (async () => {
        await sessionController?.shutdown(true);
        app.exit(0);
      })();
      return;
    }
    if (!isHeadlessSmoke) {
      win.show();
    }
  });

  if (process.argv.includes('--smoke-verify') || process.argv.includes('--smoke-real-ui')) {
    const screenshotPath = getCliArgValue('--screenshot');
    const isRealUi = process.argv.includes('--smoke-real-ui');
    win.webContents.once('did-finish-load', () => {
      void (async () => {
        try {
          if (isRealUi) {
            await runRealUiRegression(win, libraryRoot, screenshotPath);
          } else {
            await runDomSmokeVerification(win, screenshotPath);
          }
          await sessionController?.shutdown(true);
          app.exit(0);
        } catch (err) {
          console.error(err);
          await sessionController?.shutdown(true);
          app.exit(1);
        }
      })();
    });
  }

  void win.loadFile(assets.htmlPath);
  return win;
}

app.commandLine.appendSwitch('lang','en-US');
// Chromium scopes this lock to the user-data directory, including isolated test profiles.
if(!app.requestSingleInstanceLock()){
  app.quit();
}else{
  app.on('second-instance',()=>{
    const win=mainWindow;
    if(!win||win.isDestroyed())return;
    if(win.isMinimized())win.restore();
    win.show();win.focus();
  });
  void startDesktop();
}

async function startDesktop(){
  await app.whenReady();
  Menu.setApplicationMenu(null);
  enforceOfflineSessionPolicy();
  const libraryArg = getCliArgValue('--library');
  const libraryRoot = libraryArg ?? path.join(app.getPath('userData'), 'library');
  sessionController = await DesktopSessionController.open(libraryRoot);
  try{
    await sessionController.manualSaving(async info=>{
      if(info.conflict){
        await dialog.showMessageBox({type:'warning',title:'Document Recovery',
          message:info.damaged?'Recovery data for '+info.project+' is unreadable. Opening the saved version.':info.project+' changed on disk. The saved version will open.',
          detail:'The recovery copy is preserved separately at '+info.file});
        return false;
      }
      const choice=await dialog.showMessageBox({type:'question',title:'Document Recovery',
        message:'Recover unsaved changes in '+info.project+'?',
        detail:info.documents.join('\n')+'\n\nRecovery copy: '+info.time+
          '\nRecover opens changes for review. Save to update the original. Keep Saved deletes the recovery copy.',
        buttons:['Recover','Keep Saved'],defaultId:0,cancelId:0,noLink:true});
      return choice.response===0;
    });
  }catch(error){
    dialog.showErrorBox('Document Recovery','No recovery data has been discarded. '+String(error));
    await sessionController.shutdown(true);app.quit();return;
  }
  mainWindow = createMainWindow(libraryRoot);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow(libraryRoot);
    }
  });
}

app.on('window-all-closed', () => {
  mainWindow = null;
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
