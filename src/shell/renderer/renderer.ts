/// <reference lib="dom.iterable" />
(function initAdcDesktopRenderer() {
  type Command = import('../desktop-session').EditCommand;
  type Alignment=import('../../contracts').MediaAlignment;
  type MediaSize=import('../desktop-session').MediaSize;
  type Metadata = import('../../contracts').TagMetadata;
  type Input=import('../ic-records').RecordInput;
  type ViewBlock=DesktopViewStateLike['sections'][number]['blocks'][number];
  type ArchiveAction=import('../archive-service').ArchiveAction;
  interface RendererApi {
    archive(action:ArchiveAction,id:string):Promise<import('../archive-service').ArchiveResult|null>;
    ic(command:import('../ic-records').IcCommand):Promise<DesktopCommandResultLike>;
    previewScript(id:string,index:number,diff:boolean):Promise<string>;
    paste():Promise<void>;
    edit(command:Command):Promise<DesktopCommandResultLike>;
    bin():Promise<{id:string;name:string}[]>;
    reorderDocuments(ids:string[]):Promise<DesktopCommandResultLike>;
    addGroup(section:string):Promise<DesktopCommandResultLike>;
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
    switchProject: (id: string,homeOnly?:boolean) => Promise<DesktopCommandResultLike>;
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
    updateSectionTitle: (sectionId: string, rawTitle: string) => Promise<DesktopCommandResultLike>;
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
    commitDraft:(doc:string,revision:number,section:string,id:string,field:'body'|'conclusion',value:string)=>
      Promise<DesktopCommandResultLike|{ok:true;block:ViewBlock;revision:number;updatedAt:string;projectRevision:number;projectUpdatedAt:string;historyCursor?:DesktopViewStateLike['historyCursor'];statusBar:DesktopViewStateLike['statusBar']}>;
    closeDocument:(id:string)=>Promise<DesktopCommandResultLike|null>;
    idleSave:()=>Promise<DesktopCommandResultLike|null>;
    updateBlockInlineText: (
      blockId: string,
      field: 'body' | 'conclusion',
      rawText: string,
    ) => Promise<DesktopCommandResultLike>;
    saveImageAs(doc:string,block?:string):Promise<{outputPath?:string;canceled?:boolean;error?:string}>;
    copyImage: (doc:string,id:string,preview?:Uint8Array,cropped?:boolean)=>Promise<boolean>;
    readImage: (doc: string, block?: string) => Promise<string | null>;
    extensionImage: (data:Uint8Array)=>Promise<{format:'png'|'svg';data:Uint8Array}|null>;
    pasteImage: (section:string,index:number,data?:Uint8Array)=>Promise<DesktopCommandResultLike>;
    insertImage: (section: string, index?: number) => Promise<DesktopCommandResultLike>;
    pasteExcelTable: (sectionId: string, rawTsv: string, index?: number, spans?:import('../../contracts').TableBlock['spans']) => Promise<DesktopCommandResultLike>;
    updateTableCellText: (
      blockId: string,
      rowIndex: number,
      colIndex: number,
      nextText: string,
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
    redo: () => Promise<DesktopCommandResultLike>;
    undo: (expected?:{documentId:string;revision:number}) => Promise<DesktopCommandResultLike>;
    saveNow: () => Promise<DesktopCommandResultLike>;
    reopenLibrary: () => Promise<DesktopCommandResultLike>;
    toggleSidebar: (side: 'left' | 'right') => Promise<DesktopCommandResultLike>;
    setZoom: (percent: number) => Promise<number>;
    editMathBlock: (id:string,tex:string,numbered?:boolean,wrapEquation?:boolean) => Promise<DesktopCommandResultLike>;
    exportWord: RendererApi['exportPdf'];
    exportMarkdown: RendererApi['exportPdf'];
    exportPdf: (wrap?:boolean) => Promise<{ ok: boolean; canceled?: boolean; outputPath?: string; error?: string }>;
  }

  interface DesktopViewStateLike {
    windowed:boolean;
    renderTokens?:Readonly<Record<string,number>>;
    libraryRoot:string;
    offlineOnly: boolean;
    readOnly: boolean;
    canRedo: boolean;
    historyCursor?:{undo?:string;redo?:string};
    deletedDocuments:{id:string;name:string}[];
    unavailableFolders:string[];
    projects: Array<{ missing:boolean;folder:string; id: string; name: string; revision: number; createdAt:string;updatedAt:string;documentCount: number }>;
    tagClipboard?:import('../desktop-session').DesktopViewState['tagClipboard'];
    activeProjectId: string | null;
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
        alignment?:Alignment;
        size?:MediaSize;
        metrics?:import('../../contracts').PvtBlock['records'];
        tags:Metadata;
        link?:import('../desktop-session').DesktopBlockView['link'];
        language?:import('../../contracts').ScriptLanguage;
        id: string;
        kind: string;
        text: string;
        html: string;
        formatRuns?:FormatRuns;
        equationNumber?:string;
        figurePrefix?:string;
        tablePrefix?:string;
        tex?: string;
        spans?:import('../../contracts').TableBlock['spans'];
        cellStyles?:import('../../contracts').TableBlock['cellStyles'];
        computed?:import('../../tables/engineering').GridResult;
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

  interface DesktopCommandResultLike {
    dirtyCells?:string[];
    insertedTags?:string[];
    code?:string;
    ok: boolean;
    message?: string;
    state: DesktopViewStateLike;
  }

  interface WindowWithNotebook extends Window {
    adcNotebook?: RendererApi;
    __adcnRenderFromMain?: () => Promise<void>;
    __adcnFlushDrafts?: () => Promise<boolean>;
  }

  const win = window as WindowWithNotebook;
  const maybeApi = win.adcNotebook;
  if (!maybeApi) {
    return;
  }
  const api: RendererApi = maybeApi;
  const t = UiI18n.t;
  const pick = UiI18n.pick;
  UiI18n.applyStatic();

  const WIRED_TAG_IDS = new Set([
    'sec-h1',
    'sec-h2',
    'sec-h3','sec-h4','tag-code',
    'tag-paragraph',
    'tag-math',
    'tag-image',
    'tag-table',
    'tag-conclusion','tag-sim','tag-debug','tag-spec','tag-layout',
  ]);

  const {leaveField}=EditorFocus;
  const {chord,documentCommand,plainDelete}=EditorInput;
  let currentState: DesktopViewStateLike | null = null;
  const unlockedDocs = new Set<string>();
  let browseMode = true;
  const isBrowseMode = () => browseMode && currentState?.layout.activeView === 'document';
  const interaction=new EditorCommands.Interaction(()=>!!currentState?.readOnly||isBrowseMode());
  const isDocReadOnly=()=>interaction.readOnly;
  let extraStatusNote = '';
  // Focus belongs to the command that created the field, never to the next unrelated render.
  type InsertionFocus={draftKey:string;caret:number|'select'};
  type ActionResult=DesktopCommandResultLike & {cellDelta?:CellDelta;insertionFocus?:InsertionFocus;selectInserted?:string};
  type InsertOrigin={origin?:EditorPoint;panel?:{index?:number}};
  function focusResult(result:DesktopCommandResultLike,draftKey:string,caret:InsertionFocus['caret']=0){
    return {...result,insertionFocus:{draftKey,caret}};
  }
  function insertedField(result:DesktopCommandResultLike,section:string,index?:number,selectOnly=false):ActionResult{
    const block=result.ok&&result.state.sections.find(s=>s.id===section)?.blocks.at(index??-1);
    if(!block)return result;
    if(selectOnly)return {...result,selectInserted:block.id};
    return block.kind==='code'?focusResult(result,'code:'+block.id,block.text.length):focusResult(result,'blk:'+block.id);
  }
  const pendingDraftFlushes = new Map<string, () => Promise<void>>();
  const activeIdleTimers = new Map<string, ReturnType<typeof setTimeout>>();


  const inputNewProject = document.getElementById('input-new-project') as HTMLInputElement | null;
  const inputNewDoc = document.getElementById('input-new-doc') as HTMLInputElement | null;
  const outlineCaptions=new Map<string,HTMLElement>();
  const outlineList = document.getElementById('outline-list');
  const homeView = document.getElementById('home-view');
  const docView = document.getElementById('doc-view');


  const statusBarEl = document.getElementById('adcn-statusbar');
  const errorBanner = document.getElementById('adcn-error-banner');
  const btnZoom = document.getElementById('btn-zoom');
  const offlineStatus = document.getElementById('adcn-offline-status');

  const contextMenuEl = document.getElementById('adcn-context-menu');

  const el = (id: string) => document.getElementById(id)!;
  const circuitPaths:Record<string,string>={
    'Op Amp':'M2 8h4m-4 8h4M6 3v18l14-9zM20 12h2M8 9h3M8 15h3M9.5 13.5v3',
    Comparator:'M1 8h3M1 16h3M4 3v18l13-9zM7 9h3M7 15h3M8.5 13.5v3M17 12h2V7h4',
    ADC:'M2 5l10-3 10 3v14l-10 3-10-3zM4 12q2-7 4 0t4 0M14 15h2V9h2v6h2',
    DAC:'M2 5l10-3 10 3v14l-10 3-10-3zM4 15h2V9h2v6h2M12 12q2-7 4 0t4 0',
    Capacitor:'M2 12h7M9 4v16M15 4v16M15 12h7',
    Resistor:'M1 12h3l2-5 3 10 3-10 3 10 3-10 2 5h3',
    MOSFET:'M2 12h6M8 5v14M11 5v14M11 7h7V2M11 17h7v5M18 12h-7m3-3-3 3 3 3',
    Inductor:'M1 14h2c0-9 6-9 6 0 0-9 6-9 6 0 0-9 6-9 6 0h2',
    'Current Source':'M12 1v4M12 19v4M12 5a7 7 0 1 0 .01 0M12 16V8m-3 3 3-3 3 3',
    'Voltage Source':'M12 1v4M12 19v4M12 5a7 7 0 1 0 .01 0M10 10h4m-2-2v4M10 15h4',
    Clock:'M1 17h4V7h6v10h6V7h6',
    Sine:'M2 12c3-11 7-11 10 0s7 11 10 0',
    Spectrum:'M2 3v18h20M6 18v-5M10 18V4M14 18v-7M18 18v-3',
    'Bode Plot':'M3 3v18h18M6 7h6l9 10M12 12v1m0 3v1',
    Noise:'M1 12h3l2-6 3 13 2-10 3 6 3-12 2 14 2-5h2',
    Chip:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
    Layout:'M3 3h7v7H3zM14 14h7v7h-7zM14 4h6v6M4 14v6h6M10 10l4 4',
    Probe:'M2 22l5-5M5 15l4 4M7 14l9-9 3 3-9 9M17 6l4-4M14 18h2l2-5 2 5h2'
  };
  const officePaths={
    Meeting:'M9 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6M2 17v-1a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1M16 4a3 3 0 0 1 0 6m2 2a4 4 0 0 1 4 4v1M2 20h20',
    Book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    'Wall Clock':'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 6v6l4 2',
    Calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4m8-4v4M3 10h18M7 14h1m3 0h1m3 0h1M7 17h1m3 0h1',
    Presentation:'M2 4h20M4 4v12h16V4M12 16v3l-4 3m4-3 4 3M7 12l3-3 3 2 4-4',
    Briefcase:'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2M9 7V4h6v3M3 12q9 4 18 0M12 13v3',
    Mail:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M3 7l9 6 9-6',
    Bookmark:'M6 21V5q0-2 2-2h8q2 0 2 2v16l-6-4z'
  };
  const iconPaths:Record<string,string>={...circuitPaths,...officePaths};
  const icon = (name:string)=>Object.hasOwn(iconPaths,name)
    ?'<svg class="lucide" aria-hidden="true" viewBox="0 0 24 24"><path d="'+iconPaths[name]+'"/></svg>'
    :'<svg class="lucide" aria-hidden="true"><use href="#ic-'+esc(name)+'"/></svg>';
  const esc = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const tones = ['#2870df','#8250ce','#058876','#d15e30','#b04285','#26849d'];
  const category = (name:string) => t(({presim:'Pre-layout',postsim:'Post-layout',measurement:'Measurement',debug:'Debug'} as Record<string,string>)[name.toLowerCase()] ?? 'Design note');
  // Load local math faces while Home is visible, before measuring a long
  // document. Fallback fonts remain available if a file cannot be read.
  void Promise.allSettled(['16px NotebookTeX','italic 16px NotebookVariables'].map(face=>document.fonts.load(face)));
  const panel = el('panel') as HTMLDialogElement;
  const details = el('details');
  const folded = new Set<string>();
  const tagFilter=new Set<string>();
  let draggedDoc = '';
  const documentDragType='application/x-adc-document';
  function clearDocumentDrag(){
    draggedDoc='';
    document.querySelectorAll('.adcn-project-item[data-drop=copy]').forEach(n=>n.removeAttribute('data-drop'));
    document.querySelectorAll('.over').forEach(n=>n.classList.remove('over'));
  }
  let timer = 0;
  let templateId = '';
  let suggestedDoc='';

  function tip(msg:string) {
    msg=shortcutHints(t(msg));
    if(panel.open){
      let warning=details.querySelector<HTMLElement>('.form-error');
      if(!warning){warning=document.createElement('p');warning.className='form-error';warning.setAttribute('role','alert');details.append(warning)}
      warning.textContent=msg;warning.scrollIntoView({block:'nearest'});return;
    }
    el('notice').classList.remove('export-success');
    el('notice').textContent = msg;
    el('notice').hidden = false;
    clearTimeout(timer);
    timer = window.setTimeout(()=>el('notice').hidden=true,3000);
  }
  function button(parent:HTMLElement,html:string,action:()=>void,cls='',hint='') {
    const b = document.createElement('button');
    b.type='button'; b.innerHTML=html; b.className=cls; b.title=hint;
    b.onclick=action; parent.append(b); return b;
  }
  const panelHandle=panel.querySelector<HTMLElement>(':scope > .row')!;
  let panelDrag:{pointer:number;x:number;y:number}|undefined;
  function movePanel(x:number,y:number){
    const rect=panel.getBoundingClientRect();
    panel.style.margin='0';
    panel.style.inset=Math.max(0,Math.min(y,innerHeight-rect.height))+'px auto auto '+
      Math.max(0,Math.min(x,innerWidth-rect.width))+'px';
  }
  panelHandle.onpointerdown=e=>{
    if(!panel.classList.contains('movable')||e.button!==0||!e.isPrimary||(e.target as Element).closest('button'))return;
    e.preventDefault();
    const rect=panel.getBoundingClientRect();
    panelDrag={pointer:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
    panelHandle.setPointerCapture(e.pointerId);
  };
  panelHandle.onpointermove=e=>{
    if(panelDrag?.pointer===e.pointerId)movePanel(e.clientX-panelDrag.x,e.clientY-panelDrag.y);
  };
  panelHandle.onlostpointercapture=()=>{panelDrag=undefined};
  function constrainPanel(){
    if(!panel.open||!panel.style.inset)return;
    const rect=panel.getBoundingClientRect();movePanel(rect.left,rect.top);
  }
  window.addEventListener('resize',constrainPanel);
  new ResizeObserver(constrainPanel).observe(panel);
  window.addEventListener('wheel',event=>{
    if(!panel.open||!panel.classList.contains('movable')||event.ctrlKey||!event.deltaY)return;
    const rect=panel.getBoundingClientRect();
    if(event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom){
      if((event.target as Element).closest('select'))return;
      for(let n=event.target as HTMLElement;n&&panel.contains(n);n=n.parentElement!){
        if(n.scrollHeight>n.clientHeight+1&&/auto|scroll/.test(getComputedStyle(n).overflowY)&&
          (event.deltaY<0?n.scrollTop>0:n.scrollTop+n.clientHeight<n.scrollHeight-1))return;
      }
    }
    event.preventDefault();
    const page=el('pane-center');
    page.scrollTop+=event.deltaY*(event.deltaMode===1?18:event.deltaMode===2?page.clientHeight:1);
  },{passive:false,capture:true});
  const panelFooter=el('panel-actions');
  const closePanel=panelFooter.querySelector<HTMLButtonElement>('[data-close]')!;
  function panelActions(cancel=true){
    closePanel.textContent=t(cancel?'Cancel':'Close');
    return panelFooter;
  }
  function showPanel(title:string,html:string,movable=false) {
    if(!panel.open){
      panelReturn=editorPoint();
      // A native dialog returns focus to the previous element on close.
      // Release a grid here so it cannot reclaim keys after a successful insert.
      if(panelReturn?.mode==='Selected'&&panelReturn.cells){
        const active=document.activeElement;
        if(active instanceof HTMLElement&&active.closest('#doc-view [data-address]'))active.blur();
        TableEditing.clear();
      }
    }
    panel.classList.toggle('movable',movable);
    panelHandle.title=movable?t('Drag to move'):'';
    panel.style.margin='';panel.style.inset='';panelDrag=undefined;
    panel.querySelector('h2')!.textContent=t(title); details.innerHTML=html;
    panelFooter.replaceChildren(closePanel);
    panelActions(false);
    const embedded=details.querySelector('.actions');
    if(embedded){
      panelActions().append(...embedded.children);
      embedded.remove();
    }
    panel.showModal(); details.querySelector<HTMLElement>('input,textarea')?.focus();
  }
  // Flyouts remain inside the parent menu so outside-click and focus handling
  // see a single tree. Fixed positioning keeps long menus independently scrollable.
  const branchOpener=new WeakMap<HTMLButtonElement,()=>HTMLElement>();
  function collapseBranch(menu:HTMLElement){
    menu.querySelector<HTMLElement>(':scope > .flyout')?.remove();
    menu.querySelector('[aria-haspopup="menu"][aria-expanded="true"]')?.setAttribute('aria-expanded','false');
  }
  function branch(trigger:HTMLButtonElement,build:(menu:HTMLElement)=>void){
    GridTools.submenu(trigger);
    trigger.setAttribute('aria-expanded','false');
    const parent=trigger.closest<HTMLElement>('.context')!;
    const open=()=>{
      const visible=parent.querySelector<HTMLElement>(':scope > .flyout');
      if(visible&&trigger.getAttribute('aria-expanded')==='true')return visible;
      collapseBranch(parent);
      const child=document.createElement('div');
      child.className='context flyout';parent.append(child);
      trigger.setAttribute('aria-expanded','true');
      build(child);
      const bounds=parent.getBoundingClientRect(),item=trigger.getBoundingClientRect();
      const right=bounds.right-1,left=bounds.left-child.offsetWidth+1;
      // Reserve room for a third level when Tag Actions itself has children.
      const reserve=child.querySelector('[aria-haspopup="menu"]')?child.offsetWidth:0;
      const startRight=right+child.offsetWidth<=innerWidth-8&&
        (right+child.offsetWidth+reserve<=innerWidth-8||left-reserve<4);
      const x=startRight?right:left;
      placeMenu(child,x,item.top-7);
      return child;
    };
    branchOpener.set(trigger,open);
    trigger.onmousedown=e=>e.preventDefault();
    trigger.onclick=e=>{e.stopPropagation();open()};
  }
  function watchBranches(menu:HTMLElement){
    let timer=0;
    menu.onpointerover=e=>{
      clearTimeout(timer);
      const item=(e.target as Element).closest('button');
      if(!item||item.closest('.context')!==menu||e.pointerType==='touch')return;
      const open=branchOpener.get(item);
      const change=()=>{
        if(!item.isConnected||!item.matches(':hover'))return;
        if(open)open();else collapseBranch(menu);
      };
      // Briefly tolerate diagonal travel towards an already open child.
      if(menu.querySelector(':scope > .flyout'))timer=window.setTimeout(change,150);
      else change();
    };
    menu.onscroll=()=>{if(menu.scrollTop)collapseBranch(menu)};
  }
  function popup(x:number,y:number,items:MenuChoices,menu=el('adcn-context-menu')){
    menu.replaceChildren();
    for(const [title,fn] of items){
      const entry=button(menu,esc(title),()=>{},/^(?:Delete|删除)/.test(title)?'danger':'');
      entry.onclick=event=>{event.stopPropagation();hideContextMenu();fn()};
    }
    menu.hidden=false;
    placeMenu(menu,x,y);
  }
  function placeMenu(menu:HTMLElement,x:number,y:number){
    menu.setAttribute('role','menu');
    watchBranches(menu);
    menu.querySelectorAll('button:not([role])').forEach(b=>b.setAttribute('role','menuitem'));
    menu.scrollTop=0;
    menu.style.maxHeight=Math.max(60,innerHeight-18)+'px';
    menu.style.left=Math.max(4,Math.min(x,innerWidth-menu.offsetWidth-8))+'px';
    menu.style.top=Math.max(4,Math.min(y,innerHeight-menu.offsetHeight-8))+'px';
  }
  function projectDialog(p:{id:string;name:string},action:'rename'|'archive'|'restore'){
    const title=t({rename:'Rename project',archive:'Move to Recycle Bin',restore:'Restore project'}[action]);
    showPanel(title,(action==='archive'
      ?pick('<p>Move <b>'+esc(p.name)+'</b> and its documents to the app Recycle Bin?</p>','<p>将 <b>'+esc(p.name)+'</b> 及其文档移至应用回收站？</p>')
      :'<label>'+t('Project name')+'<input maxlength="120" value="'+esc(p.name)+'"></label>'));
    const input=details.querySelector('input');
    input?.select();
    const apply=button(panelActions(),title,()=>{
      if(input&&!input.value.trim()){input.focus();return}
      panel.close();
      void runAction(()=>api.edit({action,id:p.id,name:input?.value}));
    },action==='archive'?'solid danger':'solid');
    input?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply.click()}});
  }
  el('recycle-bin').onclick=async()=>{
    try{
      const items=await api.bin();
      const docs=currentState?.deletedDocuments??[];
      showPanel('Recycle Bin',docs.length
        ?pick('<p>Deleted documents in the current project</p>','<p>当前项目中已删除的文档</p>')
        :items.length
          ?pick('<p>Restore a project or send all deleted projects to the Windows Recycle Bin.</p>','<p>可恢复项目，或将所有已删除项目移至 Windows 回收站。</p>')
          :pick('<p>The Recycle Bin is empty.</p>','<p>回收站为空。</p>'));
      for(const doc of docs)button(details,esc(doc.name)+'<span class="space"></span>'+t('Restore'),()=>{
        panel.close();void runAction(()=>api.edit({action:'documentAction',id:doc.id,operation:'restore'}));
      },'file restore-document');
      if(items.length&&docs.length)details.insertAdjacentHTML('beforeend',pick('<p>Deleted projects</p>','<p>已删除的项目</p>'));
      for(const p of items)button(details,esc(p.name)+'<span class="space"></span>'+t('Restore'),()=>{
        panel.close();projectDialog(p,'restore');
      },'file');
      if(items.length)button(panelActions(false),t(docs.length?'Empty deleted projects':'Empty Recycle Bin'),()=>{
        panel.close();
        void runAction(async()=>{const result=await api.edit({action:'empty'});
          if(result.ok)tip('Moved to the Windows Recycle Bin.');return result});
      },'solid danger');
    }catch{tip('Unable to read the Recycle Bin.')}
  };
  type MenuChoices=Array<[string,()=>void]>;
  let menuOwner:HTMLElement|undefined;
  function bindMenu(trigger:HTMLElement,open:()=>void){
    trigger.setAttribute('aria-haspopup','menu');
    trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-controls','adcn-context-menu');
    const show=()=>{
      hideContextMenu();
      open();
      menuOwner=trigger;
      trigger.setAttribute('aria-expanded','true');
    };
    trigger.onclick=event=>{
      event.stopPropagation();
      if(menuOwner===trigger)hideContextMenu();else show();
    };
    trigger.onkeydown=event=>{
      if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
      event.preventDefault();show();
      const buttons=contextMenuEl?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      (event.key==='ArrowDown'?buttons?.[0]:buttons?.[buttons.length-1])?.focus();
    };
  }
  function dropdown(trigger:HTMLElement,items:MenuChoices){
    bindMenu(trigger,()=>{
      const rect=trigger.getBoundingClientRect();
      popup(rect.left,rect.bottom+5,items.map(([label,fn])=>[t(label),fn]));
    });
  }
  const outlinePane=el('pane-left'),divider=el('outline-resizer');
  const sidebarScroll=el('sidebar-scroll');
  let widthLibrary:string|undefined;
  function setOutlineWidth(width:number){
    if(width>0)outlinePane.style.setProperty('--outline-width',width+'px');
    else outlinePane.style.removeProperty('--outline-width');
  }
  function resetOutlineWidth(){
    setOutlineWidth(0);
    persist('outline-width',0);
  }
  divider.ondblclick=resetOutlineWidth;
  divider.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    e.preventDefault();
    const initial=outlinePane.offsetWidth;
    const limit=Math.floor(el('adcn-workspace-body').clientWidth*.30);
    let width=initial;
    divider.setPointerCapture(e.pointerId);
    divider.classList.add('resizing');
    divider.onpointermove=move=>{
      if(move.pointerId!==e.pointerId)return;
      const next=Math.max(182,Math.min(limit,initial+move.clientX-e.clientX));
      if(next!==width)setOutlineWidth(width=next);
    };
    divider.onlostpointercapture=()=>{
      divider.onpointermove=divider.onlostpointercapture=null;
      divider.classList.remove('resizing');
      if(width!==initial)persist('outline-width',width);
    };
  };
  function restoreWorkspace(){
    resetOutlineWidth();
    folded.clear();tagFilter.clear();
    el('outline-tab').click();el('tools-tab').click();
    void runAction(()=>api.edit({action:'reset'}));
  }
  function newDocumentMenu(trigger:HTMLElement){
    dropdown(trigger,[['Blank Document',()=>createDoc()],['From Template',()=>void openTemplates()],
      ['Import Markdown',()=>void importDocument('markdown')],['Import Word',()=>void importDocument('word')]]);
  }
  function createDoc(template='') {
    if(!currentState?.activeProjectId){el('new-project').click();return}
    templateId=template;
    (el('create-doc') as HTMLDialogElement).showModal();
    inputNewDoc?.focus();
  }
  function wave(i:number) {
    let d='';
    for(let x=0;x<=510;x+=2) {
      const v=[Math.sin(x/26)*Math.exp(-x/330)*44,Math.tanh(Math.sin(x/35)*5)*32,
        Math.sin(x/15)*8+Math.sin(x/3)*4+Math.sin(x/63)*23,Math.sin(x/23)*Math.cos(x/95)*39][i%4]!;
      d+=(x?'L':'M')+x+' '+(78+v).toFixed(2);
    }
    return '<svg viewBox="0 0 510 152" preserveAspectRatio="none" aria-hidden="true"><path d="'+d+'" fill="none" stroke="currentColor" stroke-width="4"/></svg>';
  }
  function pref(key:string){return 'adc:'+currentState?.libraryRoot+':'+key}
  function stored<T>(key:string,fallback:T):T{
    try{return JSON.parse(localStorage.getItem(pref(key))??'null')??fallback}catch{return fallback}
  }
  function persist(key:string,value:unknown){
    try{localStorage.setItem(pref(key),JSON.stringify(value));return true}
    catch{tip('Unable to save local preferences.');return false}
  }
  // Native Windows drag loops can consume wheel input. Capture the pointer
  // instead and hit-test the current layout again after each scroll.
  type DropRow={node:HTMLElement;id:string};
  type HeadingDrop={before:string|null;position:'before'|'after';mark:HTMLElement;label:string};
  type SheetDrag={fromContent?:boolean;slot?:InsertionResolver.Drop;headingSlot?:HeadingDrop;ids?:string[];copy?:boolean;headings?:{pane:HTMLElement;items:DropRow[];sections:DesktopViewStateLike['sections']};handle:HTMLElement;pointer:number;kind:'heading'|'block'|'tag';value:string;
    x:number;y:number;shift:boolean;active:boolean;titleAnchor?:Range;titleRange?:Range};
  let drag:SheetDrag|undefined;
  let frame=0,previousTime=0,pauseEdgeUntil=0;
  let marked:HTMLElement|undefined;
  const ghost=document.createElement('div');
  ghost.className='drag-label';ghost.hidden=true;document.body.append(ghost);
  const dragSymbol=document.createElement('span'),dragCaption=document.createTextNode('');
  ghost.append(dragSymbol,dragCaption);
  let dragWidth=0;
  function dragLabel(text:string){
    if(dragCaption.data!==text){dragCaption.data=text;dragWidth=0}
  }
  function startPreview(d:SheetDrag){
    const item=d.handle.closest<HTMLElement>('.adcn-block-item');
    const level=d.handle.closest<HTMLElement>('[data-level]')?.dataset.level;
    const id=d.kind==='tag'?d.value:d.kind==='heading'?'sec-h'+(level||1):'tag-'+item?.dataset.kind;
    const meta=tags[id]??(id.startsWith('extension-')?tags['tag-sim']:undefined);
    dragSymbol.innerHTML=icon(d.handle.dataset.extensionIcon??meta?.[1]??(d.kind==='tag'?'Boxes':'FileText'));
    dragSymbol.style.color=(d.handle.dataset.extensionIcon&&d.handle.style.getPropertyValue('--tone'))||meta?.[2]||d.handle.style.getPropertyValue('--tone')||'#1953a5';
    dragLabel(d.handle.getAttribute('aria-label')||d.handle.textContent?.trim().slice(0,45)||'Move');
    ghost.hidden=false;
  }
  function wireSheetDrag(handle:HTMLElement,kind:SheetDrag['kind'],value:string){
    handle.classList.add('sheet-drag');
    handle.ondragstart=e=>e.preventDefault();
    handle.addEventListener('pointerdown',e=>beginSheetDrag(e,handle,kind,value));
    handle.addEventListener('lostpointercapture',e=>{
      if(drag?.handle===handle&&drag.pointer===e.pointerId)finishDrag();
    });
  }
  function beginSheetDrag(e:PointerEvent,handle:HTMLElement,kind:SheetDrag['kind'],value:string,fromContent=false){
    if(isBrowseMode()||e.button!==0||!e.isPrimary||drag||(e.target as Element).closest('.adcn-section-num'))return;
    drag={fromContent,handle,pointer:e.pointerId,kind,value,x:e.clientX,y:e.clientY,shift:e.shiftKey,active:false};
    if(kind==='block'){
      const picked=selectedTags().map(tagId);
      drag.ids=picked.includes(value)?picked:[value];
    }
    drag.copy=e.ctrlKey;
    if(handle.matches('.adcn-title-preview')&&!e.shiftKey&&!e.ctrlKey){
      const anchor=document.caretRangeFromPoint(e.clientX,e.clientY);
      if(anchor&&handle.contains(anchor.startContainer)&&
         !anchor.startContainer.parentElement?.closest('.adcn-section-num,.katex'))drag.titleAnchor=anchor;
    }
    if(!handle.classList.contains('adcn-outline-item'))document.body.classList.add('sheet-holding');
    // Keep clicks on the original preview until the pointer crosses the drag threshold.
    if(!fromContent)handle.setPointerCapture(e.pointerId);
  }
  function scrollPane(d:SheetDrag){
    const bounds=outlinePane.getBoundingClientRect();
    if(!outlinePane.hidden&&d.x>=bounds.left&&d.x<bounds.right)return sidebarScroll;
    return el('pane-center');
  }
  function clearMark(){
    if(marked)delete marked.dataset.drop;
    marked=undefined;
  }
  // In a spread, Y coordinates restart at the top of each right-hand page.
  function pageAt(x:number,y:number){
    if(!spread)return 0;
    const papers=pageLayer.children;
    let lo=0,hi=Math.ceil(papers.length/2);
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(papers[mid*2]!.getBoundingClientRect().top<=y)lo=mid+1;else hi=mid;
    }
    const left=Math.max(0,lo-1)*2;
    const box=sheet.getBoundingClientRect();
    return left+Number(left+1<papers.length&&x>box.left+box.width/2);
  }
  function outlineTarget(d:SheetDrag){
    const row=document.elementFromPoint(d.x,d.y)?.closest('.outline-row');
    return row?.querySelector<HTMLElement>('.adcn-outline-item');
  }
  function hit(d:SheetDrag){
    const pane=scrollPane(d);
    if(pane===sidebarScroll){
      const id=outlineTarget(d)?.dataset.section;
      return id?docView?.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(id)+'"]'):null;
    }
    const target=document.elementFromPoint(d.x,d.y);
    if(!target||!pane.contains(target))return null;
    if(target.closest('.adcn-section-card'))return target;
    if(d.kind==='tag'&&!currentState?.sections.length)
      return docView?.querySelector<HTMLElement>('.empty-sheet')??null;
    // The selection bar travels outside the card. Project gutter and gap hits onto the page.
    const page=pageAt(d.x,d.y);
    const cards=Array.from(pane.querySelectorAll<HTMLElement>('.adcn-section-card:not([hidden])'));
    let preceding:HTMLElement|undefined;
    for(const card of cards){
      const nodes=spread?[card,...card.querySelectorAll<HTMLElement>('.adcn-block-item:not([hidden])')]:[card];
      for(const n of nodes){
        if(spread&&Number(n.dataset.page)!==page)continue;
        // The entire gap above a heading belongs to the preceding visible
        // section. A nearest-edge test sends the lower half below the heading.
        const box=n.getBoundingClientRect();
        if(d.y<box.top)return preceding??card;
        if(d.y<=box.bottom)return card;
        preceding=card;
      }
    }
    return preceding;
  }
  function headingDrop(d:SheetDrag):HeadingDrop|undefined{
    const pane=scrollPane(d),outline=pane===sidebarScroll;
    const hitNode=document.elementFromPoint(d.x,d.y);
    if(!hitNode||!pane.contains(hitNode)||hitNode.closest('.tit')||
       (outline&&el('outline-list').hidden))return;
    const sections=currentState!.sections;
    if(d.headings?.pane!==pane||d.headings.sections!==sections){
      const items:DropRow[]=[];
      const selector=outline?'.adcn-outline-item':'.adcn-section-card,.adcn-block-item';
      for(const node of pane.querySelectorAll<HTMLElement>(selector)){
        if(node.closest('[hidden]')||node.classList.contains('preamble'))continue;
        const id=node.dataset.block??node.dataset.section;
        if(id)items.push({node,id});
      }
      d.headings={pane,items,sections};
    }
    const items=d.headings.items;
    if(!items.length){
      const mark=docView?.querySelector<HTMLElement>('.empty-sheet');
      if(mark&&!outline&&insertingHeading(d))return {before:null,position:'after',mark,label:'H'+headingLevel(d.value)};
      return;
    }
    const paged=spread&&!outline,page=paged?pageAt(d.x,d.y):0;
    return {...InsertionResolver.heading(items,page,d.y,paged),
      label:folded.has(d.value)?pick('Move section and contents','移动章节及内容'):pick('Move heading only','仅移动标题')};
  }
  const headingLevel=(tag:string)=>/^sec-h[1-4]$/.test(tag)?Number(tag.at(-1)) as 1|2|3|4:undefined;
  const insertingHeading=(d:SheetDrag)=>d.kind==='tag'&&headingLevel(d.value)!==undefined;
  function paintDrag(d:SheetDrag){
    clearMark();d.slot=undefined;d.headingSlot=undefined;
    if(d.kind==='heading'||insertingHeading(d)){
      const drop=d.headingSlot=headingDrop(d);
      const label=drop?.label??pick('Move heading','移动标题');
      dragLabel(insertingHeading(d)?'H'+headingLevel(d.value):d.copy?pick(label.replace('Move','Copy'),label.replace('移动','复制')):label);
      if(drop){
        marked=drop.mark;
        marked.dataset.drop=drop.position;
      }
      return;
    }
    if(d.kind==='block'){
      const count=d.ids?.length??1;
      dragLabel(pick((d.copy?'Copy ':'Move ')+(count===1?'block':count+' blocks'),(d.copy?'复制 ':'移动 ')+count+' 个块'));
    }
    const target=hit(d);
    if(!target||!currentState?.activeDocumentId)return;
    const slot=d.slot=InsertionResolver.content(target,outlineTarget(d),currentState.sections,
      currentState.activeDocumentId,pageAt(d.x,d.y),d.y,spread);
    if(!slot)return;
    marked=slot.mark;
    marked.dataset.drop=slot.position;
  }
  function followDrag(now:number){
    const d=drag;
    if(!d?.active)return;
    const pane=scrollPane(d),rect=pane.getBoundingClientRect();
    const edge=Math.min(84,rect.height/4);
    const elapsed=Math.min(40,now-previousTime);
    previousTime=now;
    if(now>=pauseEdgeUntil&&edge>0&&d.x>=rect.left&&d.x<=rect.right){
      const distance=Math.min(d.y-rect.top,rect.bottom-d.y);
      if(distance<edge){
        const sign=d.y<rect.top+edge?-1:1;
        const ratio=Math.min(1,(edge-distance)/edge);
        pane.scrollTop+=sign*(0.10+1.15*ratio*ratio)*elapsed;
        paintDrag(d);
      }
    }
    frame=requestAnimationFrame(followDrag);
  }
  function finishDrag(){
    const d=drag;
    if(!d)return;
    drag=undefined;
    cancelAnimationFrame(frame);clearMark();
    ghost.hidden=true;
    document.body.classList.remove('sheet-dragging','sheet-holding','moving-heading');
    if(d.handle.hasPointerCapture(d.pointer))d.handle.releasePointerCapture(d.pointer);
    CSS.highlights.delete('heading-selection');
    if(d.active||d.titleRange){
      const swallow=(e:MouseEvent)=>{e.preventDefault();e.stopImmediatePropagation()};
      window.addEventListener('click',swallow,true);
      setTimeout(()=>window.removeEventListener('click',swallow,true),0);
    }
  }
  window.addEventListener('pointermove',e=>{
    const d=drag;
    if(!d||e.pointerId!==d.pointer)return;
    if(!d.active){
      if(Math.hypot(d.x-e.clientX,d.y-e.clientY)<5)return;
      // Horizontal selection stays in the title. Leaving the row starts a section drag.
      if(d.titleAnchor&&!e.shiftKey&&Math.abs(e.clientX-d.x)>Math.abs(e.clientY-d.y)&&
         d.handle.contains(document.elementFromPoint(e.clientX,e.clientY))){
        const end=document.caretRangeFromPoint(e.clientX,e.clientY);
        if(end&&d.handle.contains(end.startContainer)){
          const [left,right]=d.titleAnchor.compareBoundaryPoints(Range.START_TO_START,end)<=0
            ?[d.titleAnchor,end]:[end,d.titleAnchor];
          const range=left.cloneRange();
          range.setEnd(right.startContainer,right.startOffset);
          d.titleRange=range;
          CSS.highlights.set('heading-selection',new Highlight(range));
          return;
        }
      }
      d.titleRange=undefined;CSS.highlights.delete('heading-selection');
      if(d.fromContent){
        if(!d.handle.isConnected||interaction.mode!=='Selected'||!interaction.ids.has(d.value)){finishDrag();return}
        d.handle.setPointerCapture(d.pointer);
      }
      d.active=true;previousTime=performance.now();pauseEdgeUntil=0;
      document.body.classList.add('sheet-dragging');
      if(d.kind==='heading'||insertingHeading(d))document.body.classList.add('moving-heading');
      startPreview(d);
      frame=requestAnimationFrame(followDrag);
    }
    d.x=e.clientX;d.y=e.clientY;d.shift=e.shiftKey;d.copy=e.ctrlKey;
    paintDrag(d);
    // Keep the symbol beside the pointer without forcing a layout on every move.
    dragWidth ||= ghost.offsetWidth;
    // The 22px hand sits inside the badge, centered on its 11px hotspot.
    const left=d.x+dragWidth-12>innerWidth;
    const x=left?Math.min(innerWidth,d.x+12)-dragWidth:Math.max(0,d.x-12);
    const y=Math.max(15,Math.min(innerHeight-15,d.y));
    ghost.style.transform='translate3d('+x+'px,'+y+'px,0) translateY(-50%)';
    ghost.classList.toggle('drag-left',left);
  },true);
  window.addEventListener('wheel',e=>{
    if(!drag?.active)return;
    e.preventDefault();
    const pane=scrollPane(drag);
    const unit=e.deltaMode===1?18:e.deltaMode===2?pane.clientHeight:1;
    pane.scrollTop+=e.deltaY*unit;
    pauseEdgeUntil=performance.now()+180;
    paintDrag(drag);
  },{capture:true,passive:false});
  window.addEventListener('pointerup',e=>{
    const d=drag;
    if(!d||d.pointer!==e.pointerId)return;
    // Pointer-up may be the first event at the final coordinate.
    if(d.active&&!d.titleRange&&(d.x!==e.clientX||d.y!==e.clientY||d.shift!==e.shiftKey)){
      d.x=e.clientX;d.y=e.clientY;d.shift=e.shiftKey;paintDrag(d);
    }
    if(d.titleRange){
      const range=d.titleRange;
      const input=d.handle.closest('section')!.querySelector<HTMLInputElement>('.adcn-title-input')!;
      const start=sourceOffset(d.handle,range.startContainer,range.startOffset);
      const end=sourceOffset(d.handle,range.endContainer,range.endOffset);
      finishDrag();
      input.focus({preventScroll:true});input.setSelectionRange(start,end);rememberSelection();
      return;
    }
    if(d.kind==='heading'||insertingHeading(d)){
      d.shift=e.shiftKey;
      const drop=d.active?d.headingSlot:undefined;
      finishDrag();
      if(drop?.mark.isConnected){
        if(insertingHeading(d))insertHeading(headingLevel(d.value)!,drop.before);
        else void moveHeading(d.value,drop,e.ctrlKey);
      }
      return;
    }
    const slot=d.active?d.slot:undefined;
    finishDrag();
    if(!slot?.target.isConnected||!slot.mark.isConnected)return;
    const {target,gap,before}=slot;
    if(target.classList.contains('empty-sheet')){addTag(d.value,null,null,0);return}
    const destination=target.closest<HTMLElement>('.adcn-section-card')!;
    if(gap){
      if(d.kind==='block')void dropBlocks(d.ids??[d.value],gap.section,null,e.ctrlKey);
      else addTag(d.value,gap.section,null,gap.index);
      return;
    }
    const dataTransfer=new DataTransfer();
    if(d.ids)dataTransfer.setData('application/x-adc-selection',JSON.stringify(d.ids));
    // Table insertion reveals its section only after the picker commits.
    if(!(d.kind==='tag'&&d.value==='tag-table')&&folded.delete(destination.dataset.section!))applyFold();
    if(before)dataTransfer.setData('application/x-adc-before',before);
    else dataTransfer.setData('application/x-adc-append','1');
    dataTransfer.setData('application/x-adc-'+d.kind,d.value);
    target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer,
      clientX:d.x,clientY:d.y,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey}));
  },true);
  window.addEventListener('pointercancel',finishDrag,true);
  window.addEventListener('blur',finishDrag);
  for(const event of ['keydown','keyup'] as const)window.addEventListener(event,e=>{
    if(!drag||(!drag.active&&!drag.titleRange))return;
    if(e.key==='Escape'){finishDrag();e.preventDefault();e.stopPropagation()}
    else if(drag.active&&e.key==='Control'){drag.copy=e.ctrlKey;paintDrag(drag)}
    else if(drag.active&&e.key==='Shift'){drag.shift=e.shiftKey;paintDrag(drag)}
  },true);
  function wireHeading(handle:HTMLElement,id:string){
    handle.title=t('Drag the heading only, or collapse first to move its contents.');
    wireSheetDrag(handle,'heading',id);
  }
  async function moveHeading(source:string,{before}:HeadingDrop,copy=false){
    if(isBrowseMode())return;
    const doc=currentState?.activeDocumentId;
    await runAction(async()=>{
      const result=await api.ic({action:'dragHeading',source,before,copy,folded:folded.has(source)});
      if(result.ok){
        source=result.insertedTags?.[0]??source;
        interaction.section=source;interaction.block=null;

      }
      return result;
    });
    if(doc!==currentState?.activeDocumentId||interaction.section!==source)return;
    const card=docView?.querySelector<HTMLElement>('[data-section="'+CSS.escape(source)+'"]');
    ViewportController.reveal(card?.querySelector('.adcn-title-preview'));
    el('outline-list').querySelector('[data-section="'+CSS.escape(source)+'"]')?.scrollIntoView({block:'nearest'});
  }
  const wordCounts=new WeakMap<HTMLElement,number>();
  function words(text:string){
    return text.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}_])+/gu)?.length??0;
  }
  function updateCount(reuse=false){
    const counter=document.getElementById('word-count');
    if(!counter)return;
    let count=0;
    for(const card of documentCards.values()){
      let n=reuse?wordCounts.get(card):undefined;
      if(n===undefined){
        n=words(card.querySelector<HTMLInputElement>('.adcn-title-input')?.value??'');
        wordCounts.set(card,n);
      }
      count+=n;
    }
    for(const node of documentBlocks.values()){
      let n=reuse?wordCounts.get(node):undefined;
      if(n===undefined){
        const b=renderedBlocks.get(node);
        n=b&&(b.record||b.kind==='math')?words(b.text):0;
        for(const field of node.querySelectorAll('textarea'))n+=words(field.value);
        wordCounts.set(node,n);
      }
      count+=n;
    }
    counter.textContent=pick(count.toLocaleString('en-US')+(count===1?' word':' words'),count.toLocaleString('zh-CN')+' 字');
  }
  let countTimer=0;
  document.addEventListener('input',event=>{
    if(!docView?.contains(event.target as Node))return;
    clearTimeout(countTimer);
    countTimer=window.setTimeout(updateCount,180);
  });
  const coverObserver=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting||!entry.target.isConnected)continue;
      const cover=entry.target as HTMLElement;
      coverObserver.unobserve(cover);
      void loadImage(cover,cover.dataset.coverDoc!);
    }
  },{rootMargin:'240px'});
  function syncSidebars(s:DesktopViewStateLike,home:boolean){
    if(widthLibrary!==s.libraryRoot){
      widthLibrary=s.libraryRoot;
      setOutlineWidth(stored('outline-width',0));
    }
    el('pane-left').hidden=home||!s.layout.leftOutlineOpen;
    el('pane-right').hidden=home||!s.layout.rightToolboxOpen;
    for(const side of ['left','right']){
      const pane=el('pane-'+side),control=el('btn-toggle-'+side);
      control.setAttribute('aria-controls',pane.id);
      control.setAttribute('aria-expanded',String(!pane.hidden));
      control.title=pick(
        (pane.hidden?'Show ':'Hide ')+(side==='left'?'Outline and Files':'Tools and Properties'),
        (pane.hidden?'显示':'隐藏')+(side==='left'?'大纲与文件':'工具与属性'),
      );
      control.setAttribute('aria-label',control.title);
    }
  }
  // Session-only navigation state belongs to an open tab, never to an edit transaction.
  type ViewAnchor=ViewportController.ViewAnchor;
  function restoreTabView(pane:HTMLElement,view:TabView){
    sidebarScroll.scrollTop=view.outline;
    ViewportController.preserve(pane,view);
  }
  type TabView={anchor?:ViewAnchor;outline:number;point?:EditorPoint;browsing?:EditorPoint;top:number;left:number;folds:string[];filters:string[]};
  let tabOrigin:EditorPoint|undefined;
  const tabViews=new Map<string,TabView>();
  const tabKey=(project:string|null,doc:string)=>JSON.stringify([project,doc]);
  const openTabsByProject=new Map<string,Set<string>>();
  function projectOpenTabs(projectId:string|null){
    if(!projectId)return new Set<string>();
    let tabs=openTabsByProject.get(projectId);
    if(!tabs){tabs=new Set<string>();openTabsByProject.set(projectId,tabs)}
    return tabs;
  }
  const selectedHomeDocs=new Set<string>();
  let selectedHomeProjectId:string|null=null;
  let homeDocAnchorId:string|null=null;
  function syncHomeDocSelection(){
    if(!homeView)return;
    homeView.querySelectorAll<HTMLElement>('[data-home-doc]').forEach(node=>{
      const picked=selectedHomeDocs.has(node.dataset.homeDoc!);
      node.classList.toggle('picked',picked);
      node.setAttribute('aria-selected',String(picked));
    });
  }
  homeView?.addEventListener('click',event=>{
    if((event.target as Element).closest('[data-home-doc],button,a,input,select,textarea'))return;
    if(!selectedHomeDocs.size)return;
    selectedHomeDocs.clear();homeDocAnchorId=null;syncHomeDocSelection();
  });
  const sortPaths={
    manual:'M8 2v14M5 5l3-3 3 3M5 13l3 3 3-3M15 4h12M15 9h12M15 14h12',
    asc:'M1 14 5 4l4 10M2.5 11h5M12 9h8m-3-3 3 3-3 3M24 4h7l-7 10h7',
    desc:'M1 4h7L1 14h7M12 9h8m-3-3 3 3-3 3M23 14l4-10 4 10M24.5 11h5',
    recent:'M9 2v5h5M9 7a7.2 7.2 0 1 1 .7 6M16 5v4l3 2',
    new:'M9 4h14v12H9zM9 8h14M12 2v4M20 2v4M14 12h4M16 10v4'
  };
  function showSortMode(trigger:HTMLElement,mode:keyof typeof sortPaths,label:string){
    trigger.title=label;
    trigger.setAttribute('aria-description',label);
    if(trigger.dataset.sortMode===mode)return;
    trigger.dataset.sortMode=mode;
    trigger.innerHTML='<svg viewBox="0 0 32 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+sortPaths[mode]+'"/></svg>';
  }
  let navigationKey='';
  const outlineRows=new Map<string,{row:HTMLElement;key:string}>();
  function renderNavigation(s:DesktopViewStateLike,home:boolean,retain=false){
    const active=s.documents.find(d=>d.id===s.activeDocumentId);
    el('adcn').toggleAttribute('data-home',home);
    el('pane-center').hidden=home;
    syncSidebars(s,home);
    document.querySelector('nav')!.hidden=home;
    el('new-project').hidden=el('open-project').hidden=!home;el('project-home').hidden=home;
    el('project-home').querySelector('span')!.textContent=s.statusBar.projectName;
    el('total').textContent=String(s.projects.length);
    const tabs=projectOpenTabs(s.activeProjectId);
    if(!home&&active)tabs.add(active.id);
    // The tab callbacks depend on order, label, properties and open state, not content revisions.
    const key=home?'':JSON.stringify([UiI18n.isZh(),s.activeProjectId,s.activeDocumentId,s.readOnly,
      s.statusBar.projectName,stored('doc-sort','manual'),s.documents.map(d=>[
        d.id,d.name,d.starred,d.tags,tabs.has(d.id),d!==active&&s.dirtyDocuments?.includes(d.id)
      ])]);
    if(retain&&key===navigationKey){
      docView!.querySelectorAll('.image-slot,.empty-sheet').forEach(n=>n.remove());
      renderDocumentOutline(s);
      return;
    }
    navigationKey=key;
    el('project-list').replaceChildren();el('doc-tag-list').replaceChildren();
    const sort=stored<keyof typeof sortPaths>('sort','manual');
    const trigger=el('project-sort');
    const modes={manual:t('Manual Order'),asc:t('Name A–Z'),desc:t('Name Z–A'),recent:t('Recently Updated'),new:t('Newest First')};
    showSortMode(trigger,sort,t('Sort Projects')+' · '+modes[sort]);
    bindMenu(trigger,()=>{
      const rect=trigger.getBoundingClientRect(),menu=el('adcn-context-menu');
      const options=Object.entries(modes);
      popup(rect.left,rect.bottom+5,options.map(([key,label])=>[label,()=>{
        if(key!==sort&&persist('sort',key))renderNavigation(s,home);
      }]));
      menu.querySelectorAll('button').forEach((item,i)=>{
        const selected=options[i]?.[0]===sort;
        item.setAttribute('role','menuitemradio');
        item.setAttribute('aria-checked',String(selected));
        item.classList.toggle('current-sort',selected);
      });
    });
    const order=stored<string[]>('order',[]);
    const projects=[...s.projects].sort((a,b)=>{
      if(sort==='recent')return b.updatedAt.localeCompare(a.updatedAt);
      if(sort==='new')return b.createdAt.localeCompare(a.createdAt);
      if(sort==='manual')return (order.includes(a.id)?order.indexOf(a.id):Infinity)-(order.includes(b.id)?order.indexOf(b.id):Infinity);
      return (sort==='desc'?-1:1)*a.name.localeCompare(b.name,undefined,{numeric:true});
    });
    const offline=el('offline-projects');
    offline.hidden=!s.unavailableFolders.length;
    offline.textContent=t('Unavailable locations');
    for(const path of s.unavailableFolders){
      const line=document.createElement('div');
      line.textContent=path;offline.append(line);
      button(line,t('Reconnect…'),()=>void openProject(path),'outline');
      button(line,t('Remove link'),()=>{
        showPanel('Remove unavailable location',pick('<p>Remove this link from Home? No files will be deleted.</p>','<p>从首页移除此位置记录？不会删除任何文件。</p>')+'<p>'+esc(path)+'</p>');
        button(panelActions(),t('Remove link'),()=>{
          panel.close();void runAction(()=>api.edit({action:'forgetLocation',folder:path}));
        },'solid danger');
      },'outline');
    }
    if(!offline.hidden)button(offline,t('Retry'),()=>void runAction(()=>api.reopenLibrary()),'outline');
    for(const p of projects) {
      const chosen=p.id===s.activeProjectId;
      const projectButton=button(el('project-list'),icon(chosen?'FolderOpen':'Folder')+esc(p.name)+'<small>'+p.documentCount+'</small>',
        ()=>void runAction(()=>api.switchProject(p.id,true)),
        'adcn-project-item'+(chosen?' sel':''));
      projectButton.draggable=sort==='manual';
      projectButton.title=p.folder+(projectButton.draggable?pick(' · Drag up or down to reorder',' · 上下拖动可排序'):pick(' · Select Manual Order to reorder',' · 切换到手动排序后可调整顺序'));
      projectButton.ondragstart=e=>e.dataTransfer?.setData('application/x-adc-project',p.id);
      projectButton.ondragenter=projectButton.ondragover=e=>{
        if(draggedDoc&&e.dataTransfer?.types.includes(documentDragType)){
          if(chosen||s.readOnly||p.missing)return;
          e.preventDefault();e.dataTransfer.dropEffect='copy';
          projectButton.dataset.drop='copy';
          return;
        }
        if(sort!=='manual'||!e.dataTransfer?.types.includes('application/x-adc-project'))return;
        e.preventDefault();projectButton.dataset.drop='before';
      };
      projectButton.ondragleave=e=>{
        if(!(e.relatedTarget instanceof Node&&projectButton.contains(e.relatedTarget)))delete projectButton.dataset.drop;
      };
      projectButton.ondrop=e=>{
        e.preventDefault();delete projectButton.dataset.drop;
        if(draggedDoc&&e.dataTransfer?.types.includes(documentDragType)){
          const doc=draggedDoc,source=s.activeProjectId;
          clearDocumentDrag();
          if(!source||chosen||s.readOnly||p.missing||e.dataTransfer.getData(documentDragType)!==doc)return;
          void runAction(async()=>{
            const result=await api.edit({action:'copyDocument',source,target:p.id,id:doc});
            if(result.ok)tip(result.message??'Document copied.');
            return result;
          });
          return;
        }
        const id=e.dataTransfer?.getData('application/x-adc-project');
        if(sort!=='manual'||!id||id===p.id||!projects.some(item=>item.id===id))return;
        const next=projects.map(item=>item.id).filter(k=>k!==id);
        next.splice(projects.indexOf(p),0,id);
        persist('order',next);renderNavigation(s,home);
      };
      projectButton.oncontextmenu=event=>{
        event.preventDefault();
        popup(event.clientX,event.clientY,[
          [t('Show in Explorer'),()=>void showFolder(p.id)],
          [pick('Export Project…','导出完整项目…'),()=>void archiveProject('archive',p.id)],
          [pick('Check Integrity','检查完整性'),()=>void archiveProject('audit',p.id)],
          [t('Change storage location…'),()=>void changeLocation(p.id)],
          [t('Rename'),()=>projectDialog(p,'rename')],
          [t('Delete'),()=>projectDialog(p,'archive')],
        ]);
      };
    }
    coverObserver.disconnect();
    if(!home&&homeView!.firstChild)homeView!.replaceChildren();
    homeView!.hidden=!home; docView!.hidden=home;
    const listView=home&&stored<string>('document-view','grid')==='list';
    const docSort=stored<keyof typeof sortPaths>('doc-sort','manual');
    const homeDocs=home?[...s.documents].sort((a,b)=>{
      if(docSort==='recent')return b.updatedAt.localeCompare(a.updatedAt);
      if(docSort==='new')return b.createdAt.localeCompare(a.createdAt);
      if(docSort==='manual')return 0;
      return (docSort==='desc'?-1:1)*a.name.localeCompare(b.name,undefined,{numeric:true});
    }):s.documents;
    if(home&&!s.activeProjectId){
      homeView!.innerHTML='<div class="welcome"><div class="dim">'+t('Workspace  / Documents')+'</div><h1>'+t('Create your first project')+'</h1><p>'+t('Choose New Project to start, or Open Project to use an existing or copied project folder.')+'</p><div class="docs"></div></div>';
      const covers=homeView!.querySelector<HTMLElement>('.docs')!;
      for(const [i,name] of ['presim','postsim','Measurement','Debug'].entries()){
        const card=button(covers,'<div class="cover"><div class="row">'+icon('FileText')+' 0'+(i+1)+'</div>'+wave(i)+'</div><div class="docinfo"><b>'+name+'</b><small>'+category(name)+'</small></div>',()=>{
          suggestedDoc=name;el('new-project').click();
        },'doc',pick('Create a project and add  '+name,'创建项目并新建 '+name));
        card.style.setProperty('--tone',tones[i]!);
      }
      homeView!.querySelector('.docs')!.insertAdjacentHTML('beforebegin','<div class="label">'+t('Start with a document')+'</div>');
    }else if(home){

      homeView!.innerHTML='<div><div class="row"><div><div class="dim">'+t('Workspace  / Documents')+'</div><h1 style="margin-top:6px">'+
        esc(s.statusBar.projectName)+'</h1></div><div class="space"></div>'+
        '<div class="split primary"><button id="add-doc">'+icon('Plus')+t('New Document')+'</button>'+
        '<button id="new-doc-menu" title="'+esc(t('New Document Options'))+'" aria-label="'+esc(t('New Document Options'))+'">'+icon('ChevronDown')+'</button></div></div>'+
        '<div class="label doc-views">'+pick('Project Documents · '+s.documents.length,'项目文档 · '+s.documents.length)+
        '<button id="doc-sort" aria-label="'+esc(t('Sort Documents'))+'"></button>'+
        '<span class="space"></span>'+
        '<span class="view-switch" role="group" aria-label="'+esc(t('Document view'))+'">'+
        '<button id="view-grid" title="'+esc(t('Grid View'))+'" aria-label="'+esc(t('Grid View'))+'" aria-pressed="'+!listView+'">'+icon('Grid')+'</button>'+
        '<button id="view-list" title="'+esc(t('List View'))+'" aria-label="'+esc(t('List View'))+'" aria-pressed="'+listView+'">'+icon('List')+'</button></span></div>'+
        (listView?'<div class="recent"><div class="doc-line list-heading"><span>'+t('Name')+'</span><span>'+t('Sections')+'</span><span>'+t('Last Modified')+'</span></div></div>':'<div class="docs"></div>')+'</div>';
      const folder=s.projects.find(p=>p.id===s.activeProjectId);
      if(folder){
        const location=button(homeView!.querySelector('h1')!.parentElement!,icon('FolderOpen')+'<span>'+esc(folder.folder)+'</span>',
          ()=>void showFolder(folder.id),'project-path',t('Show in Explorer')+' · '+folder.folder);
        location.setAttribute('aria-label',t('Show project in Explorer'));
      }
      el('add-doc').onclick=()=>createDoc();
      newDocumentMenu(el('new-doc-menu'));
      const docSortTrigger=el('doc-sort');
      showSortMode(docSortTrigger,docSort,t('Sort Documents')+' · '+modes[docSort]);
      bindMenu(docSortTrigger,()=>{
        const rect=docSortTrigger.getBoundingClientRect(),menu=el('adcn-context-menu');
        const options=Object.entries(modes);
        popup(rect.left,rect.bottom+5,options.map(([key,label])=>[label,()=>{
          if(key!==docSort&&persist('doc-sort',key))renderNavigation(s,home);
        }]));
        menu.querySelectorAll('button').forEach((item,idx)=>{
          const selected=options[idx]?.[0]===docSort;
          item.setAttribute('role','menuitemradio');
          item.setAttribute('aria-checked',String(selected));
          item.classList.toggle('current-sort',selected);
        });
      });
      for(const mode of ['grid','list']){
        el('view-'+mode).onclick=()=>{
          if((mode==='list')===listView)return;
          if(persist('document-view',mode)){
            renderNavigation(s,true);
            el('view-'+mode).focus({preventScroll:true});
          }
        };
      }
      if(!s.documents.length)homeView!.querySelector('.recent,.docs')!.innerHTML=
        '<p class="empty-docs">'+t('Create a document, choose a template or drop a Markdown or Word (.docx) file here.')+'</p>';
    }else{
      const header='<div class="doc-heading"><h1>'+esc(active?.name??'')+'</h1><div class="row dim" style="margin-top:4px">'+
        esc(s.statusBar.projectName)+' / <span id="word-count"></span></div><div class="sep" style="margin-bottom:2px"></div></div>';
      if(retain){
        docView!.querySelector('.doc-heading')!.outerHTML=header;
        docView!.querySelectorAll('.end,.image-slot,.empty-sheet').forEach(n=>n.remove());
      }else docView!.innerHTML=header;
    }
    const dateFormat=listView?new Intl.DateTimeFormat(UiI18n.isZh()?'zh-CN':'en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):null;
    const openTabs=projectOpenTabs(s.activeProjectId);
    const validDocIds=new Set(s.documents.map(doc=>doc.id));
    function forgetTab(id:string){
      openTabs.delete(id);
      tabViews.delete(tabKey(s.activeProjectId,id));
    }
    for(const id of [...openTabs])if(!validDocIds.has(id))forgetTab(id);
    if(s.activeProjectId!==selectedHomeProjectId){
      selectedHomeProjectId=s.activeProjectId;
      selectedHomeDocs.clear();homeDocAnchorId=null;
    }else{
      for(const id of [...selectedHomeDocs])if(!validDocIds.has(id))selectedHomeDocs.delete(id);
      if(homeDocAnchorId&&!validDocIds.has(homeDocAnchorId))
        homeDocAnchorId=selectedHomeDocs.size?[...selectedHomeDocs].at(-1)!:null;
    }
    if(!home&&active)openTabs.add(active.id);
    const visible=()=>home?homeDocs:s.documents.filter(doc=>openTabs.has(doc.id));
    homeDocs.forEach((d,i)=>{
      if(!home&&!openTabs.has(d.id))return;
      const open=()=>void runAction(()=>api.openDocument(d.id));
      const star=d.starred?'<span class="doc-star" title="'+esc(t('Starred'))+'" aria-label="'+esc(t('Starred'))+'">★</span>':'';
      let target:HTMLButtonElement;
      if(!home){
        const prefix=d.name.length>24?d.name.match(/^[^ _-]+(?:[ _-]+[^ _-]+){1,2}(?=[ _-])/)?.[0]:undefined;
        const tab=document.createElement('div');
        tab.className='doc-tab';
        el('doc-tag-list').append(tab);
        target=button(tab,icon('FileText')+star+'<span class="tab-name">'+esc(prefix?prefix+'…':d.name)+'</span>',open,'tab'+(active===d?' sel':''),d.name);
        // Capture before native tab focus, without suppressing drag-to-reorder.
        target.addEventListener('pointerdown',e=>{if(e.button===0)tabOrigin=editorPoint()});
        target.setAttribute('aria-label',d.name);
        target.toggleAttribute('data-dirty',active!==d&&!!s.dirtyDocuments?.includes(d.id));
        const close=button(tab,icon('X'),()=>{
          void runAction(async()=>{
            const saved=await api.closeDocument(d.id);
            if(!saved)return {ok:false,state:currentState!};
            if(!saved.ok)return saved;
            unlockedDocs.delete(d.id);
            if(active!==d){forgetTab(d.id);return saved}
            const tabs=visible(),index=tabs.indexOf(d);
            const next=tabs[index+1]??tabs[index-1];
            const result=await (next?api.openDocument(next.id):api.returnToHome());
            if(result.ok)forgetTab(d.id);
            return result;
          });
        },'tab-close',t('Close Tab'));
        close.setAttribute('aria-label',pick('Close '+d.name,'关闭 '+d.name));
      }else if(dateFormat){
        const stamp=Date.parse(d.updatedAt);
        const summary='<span class="list-name">'+icon('FileText')+star+'<b>'+esc(d.name)+'</b></span>'+
          '<span>'+d.count+'</span><span>'+(Number.isFinite(stamp)?dateFormat.format(stamp):'—')+'</span>';
        target=button(homeView!.querySelector('.recent')!,summary,()=>{},'file doc-line',d.name);
      }else{
        const cover='<div class="cover"><div class="row">'+icon('FileText')+String(i+1).padStart(2,'0')+'</div>'+wave(i)+'</div>'+
          '<div class="docinfo"><b>'+star+esc(d.name)+'</b><div class="row dim">'+esc(category(d.name))+'<span class="space"></span>'+pick(d.count+' sections',d.count+' 个章节')+'</div></div>';
        target=button(homeView!.querySelector('.docs')!,cover,()=>{},'doc',d.name);
        const preview=target.querySelector<HTMLElement>('.cover')!;
        preview.dataset.coverDoc=d.id;
        coverObserver.observe(preview);
      }
      if(home){
        target.dataset.homeDoc=d.id;
        const picked=selectedHomeDocs.has(d.id);
        target.classList.toggle('picked',picked);
        target.setAttribute('aria-selected',String(picked));
        target.onclick=e=>{
          hideContextMenu();
          const ids=homeDocs.map(doc=>doc.id);
          const index=ids.indexOf(d.id);
          if(e.shiftKey){
            const anchorIndex=homeDocAnchorId?ids.indexOf(homeDocAnchorId):-1;
            const start=anchorIndex>=0?anchorIndex:index;
            const [lo,hi]=start<=index?[start,index]:[index,start];
            if(!e.ctrlKey&&!e.metaKey)selectedHomeDocs.clear();
            for(let k=lo;k<=hi;k++)selectedHomeDocs.add(ids[k]!);
            if(anchorIndex<0)homeDocAnchorId=d.id;
          }else if(e.ctrlKey||e.metaKey){
            if(selectedHomeDocs.has(d.id))selectedHomeDocs.delete(d.id);
            else selectedHomeDocs.add(d.id);
            homeDocAnchorId=d.id;
          }else{
            selectedHomeDocs.clear();
            selectedHomeDocs.add(d.id);
            homeDocAnchorId=d.id;
          }
          syncHomeDocSelection();
        };
        target.ondblclick=e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey)return;
          e.preventDefault();
          selectedHomeDocs.clear();
          selectedHomeDocs.add(d.id);
          homeDocAnchorId=d.id;
          syncHomeDocSelection();
          open();
        };
      }
      target.style.setProperty('--tone',tones[i%tones.length]!);
      const canReorder=!home||docSort==='manual';
      const moveDocument=(step:number)=>{
        if(!canReorder)return;
        const docs=visible(),next=docs.indexOf(d)+step;
        const neighbor=docs[next];
        if(!neighbor)return;
        const baseList=home?homeDocs:s.documents;
        const order=baseList.map(doc=>doc.id);
        order.splice(baseList.indexOf(d),1);order.splice(baseList.indexOf(neighbor),0,d.id);
        void runAction(()=>api.reorderDocuments(order)).then(()=>{
          document.querySelectorAll<HTMLElement>(home?'.doc,.recent button.doc-line':'.tab')[next]?.focus();
        });
      };
      target.oncontextmenu=e=>{
        e.preventDefault();
        if(home&&!selectedHomeDocs.has(d.id)){
          selectedHomeDocs.clear();
          selectedHomeDocs.add(d.id);
          homeDocAnchorId=d.id;
          syncHomeDocSelection();
        }
        const selectedDocs=home?homeDocs.filter(doc=>selectedHomeDocs.has(doc.id)):[d];
        if(home&&selectedDocs.length>1){
          const count=selectedDocs.length;
          const allStarred=selectedDocs.every(doc=>doc.starred);
          const runBatch=(operation:'duplicate'|'delete'|'star'|'unstar')=>{
            const targets=operation==='star'||operation==='unstar'
              ?selectedDocs.filter(doc=>doc.starred!==(operation==='star'))
              :selectedDocs;
            if(!targets.length)return;
            void runAction(async()=>{
              let last:DesktopCommandResultLike|undefined;
              for(const doc of targets){
                last=await api.edit({action:'documentAction',id:doc.id,operation});
                if(!last.ok)return last;
                if(operation==='delete'){forgetTab(doc.id);selectedHomeDocs.delete(doc.id)}
              }
              return last!;
            });
          };
          popup(e.clientX,e.clientY,[
            [pick('Open '+count+' documents','打开 '+count+' 个文档'),()=>{
              void runAction(async()=>{
                const result=await api.openDocument(selectedDocs[0]!.id);
                if(result.ok)for(const doc of selectedDocs)openTabs.add(doc.id);
                return result;
              });
            }],
            [pick('Duplicate '+count+' documents','复制 '+count+' 个文档'),()=>runBatch('duplicate')],
            [pick((allStarred?'Unstar ':'Star ')+count+' documents',(allStarred?'取消标星 ':'标星 ')+count+' 个文档'),()=>runBatch(allStarred?'unstar':'star')],
            [pick('Delete '+count+' documents…','删除 '+count+' 个文档…'),()=>{
              showPanel('Delete documents',pick(
                '<p>Move <b>'+count+' documents</b> to the Recycle Bin? You can restore them from this project.</p>',
                '<p>将选中的 <b>'+count+' 个文档</b>移至回收站？之后仍可在本项目中恢复。</p>',
              ));
              button(panelActions(),t('Move to Recycle Bin'),()=>{panel.close();runBatch('delete')},'solid danger');
            }],
          ]);
          return;
        }
        const actions:[string,()=>void][]=[];
        if(home||active!==d)actions.push([t('Open document'),open]);
        else actions.push([t('Save as Template…'),saveTemplate]);
        const update=(operation:'duplicate'|'delete'|'star'|'unstar')=>
          void runAction(()=>api.edit({action:'documentAction',id:d.id,operation}));
        actions.push([t('Duplicate document'),()=>update('duplicate')],
          [t(d.starred?'Unstar':'Star'),()=>update(d.starred?'unstar':'star')]);
        const docs=visible();
        if(canReorder&&docs[0]!==d)actions.push([t(listView?'Move Up':'Move Left'),()=>moveDocument(-1)]);
        if(canReorder&&docs.at(-1)!==d)actions.push([t(listView?'Move Down':'Move Right'),()=>moveDocument(1)]);
        if((e.target as Element).closest('.cover')?.querySelector('img'))
          actions.push([t('Save image as…'),()=>void saveImageAs(d.id)]);
        popup(e.clientX,e.clientY,[...actions,[t('Document properties'),()=>{
          showPanel('Document properties','<label>'+t('Name')+'<input id="doc-name" maxlength="120" value="'+esc(d.name)+'"></label><div id="doc-fields"></div>');
          const name=el('doc-name') as HTMLInputElement;
          properties(el('doc-fields'),d.tags,tags=>({action:'document',id:d.id,name:name.value.trim(),tags}),undefined,undefined,name);
        }],[t('Delete document…'),()=>{
          showPanel('Delete document',pick(
            '<p>Move <b>'+esc(d.name)+'</b> to the Recycle Bin? You can restore it from this project.</p>',
            '<p>将 <b>'+esc(d.name)+'</b> 移至回收站？之后仍可在本项目中恢复。</p>',
          ));
          button(panelActions(),t('Move to Recycle Bin'),()=>{panel.close();update('delete')},'solid danger');
        }]]);
      };
      target.draggable=true;
      target.title=d.name+(canReorder?'':pick(' · Select Manual Order to reorder',' · 切换到手动排序后可调整顺序'));
      target.onkeydown=e=>{
        if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
        e.preventDefault();
        moveDocument(e.key==='ArrowLeft'?-1:1);
      };
      target.ondragstart=e=>{
        if(!e.dataTransfer)return;
        draggedDoc=d.id;e.dataTransfer.effectAllowed='copyMove';
        e.dataTransfer.setData(documentDragType,d.id);
        e.dataTransfer.setData('text/plain',d.name);
      };
      target.ondragend=clearDocumentDrag;
      target.ondragover=e=>{if(canReorder&&draggedDoc&&e.dataTransfer){e.preventDefault();e.dataTransfer.dropEffect='move';target.classList.add('over')}};
      target.ondragleave=()=>target.classList.remove('over');
      target.ondrop=e=>{
        e.preventDefault();if(!canReorder||!draggedDoc||d.id===draggedDoc)return;
        const baseList=home?homeDocs:s.documents;
        const order=baseList.map(doc=>doc.id).filter(id=>id!==draggedDoc);
        order.splice(i,0,draggedDoc);clearDocumentDrag();
        void runAction(()=>api.reorderDocuments(order));
      };
    });
    renderDocumentOutline(s);
  }
  function renderDocumentOutline(s:DesktopViewStateLike){
    const live=new Set<string>();
    let cursor=outlineList!.firstElementChild;

    for(const [index,item] of s.outline.entries()){
      const id=item.sectionId;
      live.add(id);
      const expandable=(s.outline[index+1]?.level??0)>item.level;
      const tone=tagTone('sec-h'+item.level,tones[item.level-1]!);
      const key=JSON.stringify([item.level,item.number,item.titleHtml,tone,UiI18n.isZh()]);
      const prior=outlineRows.get(id);
      if(prior?.key===key){
        const control=prior.row.querySelector('.outline-fold');
        if(expandable&&!control)button(prior.row,'',()=>toggleFold(id),'outline-fold');
        if(!expandable)control?.remove();
        if(prior.row!==cursor)outlineList!.insertBefore(prior.row,cursor);
        cursor=prior.row.nextElementSibling;
        continue;
      }
      const row=document.createElement('div');
      row.className='outline-row';
      outlineList!.insertBefore(row,cursor);
      if(prior?.row===cursor)cursor=cursor.nextElementSibling;
      prior?.row.remove();
      outlineRows.set(id,{row,key});
      const b=button(row, '<span>'+item.number+'</span><span class="outline-caption">'+item.titleHtml+'</span>',()=>{
        jumpToSection(item.sectionId);
      },'tree adcn-outline-item'+(item.sectionId===interaction.section?' sel':''));
      b.addEventListener('click',event=>{
        const card=tagNodes().find(n=>n.dataset.section===item.sectionId&&!n.dataset.block);
        if(!card)return;
        if(event.ctrlKey||event.shiftKey){
          event.stopImmediatePropagation();selectTag(event,card,item.sectionId);
        }else pickTag(card,item.sectionId);
        syncOutlineSelection();
      },true);
      b.oncontextmenu=event=>{
        event.preventDefault();event.stopPropagation();
        showContextMenu(event.clientX,event.clientY,item.sectionId);
        syncOutlineSelection();
      };
      wireHeading(b,item.sectionId);
      b.dataset.level=String(item.level);
      b.title=t('Click to jump to section. Drag to move. Collapse first to include contents.');
      if(expandable)button(row,'',()=>toggleFold(id),'outline-fold');
      b.dataset.a='goto';b.dataset.section=item.sectionId;
      row.style.marginLeft=(item.level-1)*13+'px';
      outlineCaptions.set(item.sectionId,b.querySelector<HTMLElement>('.outline-caption')!);
      b.style.setProperty('--tone',tone);
    }
    for(const [id,entry] of outlineRows)if(!live.has(id)){
      entry.row.remove();outlineRows.delete(id);outlineCaptions.delete(id);
    }
    if(!el('files-list').hidden)renderFiles(s);
  }
  const fileRows=new Map<string,HTMLButtonElement>();
  function renderFiles(s:DesktopViewStateLike){
    const list=el('files-list');
    const live=new Set<string>();
    let cursor=list.firstElementChild;
    for(const file of s.files){
      const id=file.block;
      live.add(id);
      let row=fileRows.get(id);
      if(!row){
        row=button(list,'',()=>jumpToFile(id),'tree file-entry');
        row.dataset.a='goto-file';
        fileRows.set(id,row);
      }
      if(row.textContent!==file.name)row.textContent=row.title=file.name;
      if(row.dataset.kind!==file.kind){
        row.dataset.kind=file.kind;
        row.style.setProperty('--tone',tagTone('tag-'+file.kind,tags['tag-'+file.kind]?.[2]??'#347ac1'));
      }
      if(row!==cursor)list.insertBefore(row,cursor);
      cursor=row.nextElementSibling;
    }
    for(const [id,row] of fileRows)if(!live.has(id)){row.remove();fileRows.delete(id)}
    filterFiles();
  }
  function filterFiles(){
    const list=el('files-list');
    if(list.hidden)return;
    let visible=false;
    for(const row of fileRows.values()){
      const hide=tagFilter.size>0&&!tagFilter.has(row.dataset.kind!);
      if(row.hidden!==hide)row.hidden=hide;
      if(!hide)visible=true;
    }
    let empty=list.querySelector<HTMLElement>('.files-empty');
    if(visible){empty?.remove();return}
    if(!empty){empty=document.createElement('div');empty.className='files-empty';list.append(empty)}
    const message=fileRows.size?pick('No matching files','没有匹配的文件'):t('No files linked');
    if(empty.textContent!==message)empty.textContent=message;
  }
  function jumpToFile(id:string){
    const node=documentBlocks.get(id);
    const card=node?.closest<HTMLElement>('.adcn-section-card');
    if(!node||!card||fileRows.get(id)?.hidden)return;
    if(TableEditing.selection())TableEditing.clear();
    if(node.closest('[hidden]'))expandPath(card,true);
    fileRows.get(id)?.blur();
    pickTag(node,card.dataset.section!,id);
    jumpTo(node,'center');
  }
  function syncFileSelection(){
    if(el('files-list').hidden)return;
    for(const [id,row] of fileRows){
      const selected=interaction.ids.has(id);
      if(row.classList.contains('sel')!==selected)row.classList.toggle('sel',selected);
      if(row.getAttribute('aria-pressed')!==String(selected))row.setAttribute('aria-pressed',String(selected));
    }
  }
  // A long smooth scroll crosses hundreds of unmeasured rows. Jump directly
  // and anchor the destination while nearby equations and text acquire size.
  const {anchorJump,cancelJump}=ViewportController;
  for(const type of ['wheel','pointerdown','keydown'])window.addEventListener(type,cancelJump,{capture:true,passive:true});
  function jumpTo(target:HTMLElement,block:'start'|'center'){
    ViewportController.navigate(target,block,!!docView?.classList.contains('large-doc')&&!spread);
  }
  function jumpToSection(id:string){
    const card=Array.from(document.querySelectorAll<HTMLElement>('.adcn-section-card')).find(c=>c.dataset.section===id);
    if(card)jumpTo(card,'start');
  }
  function reveal(id:string) {
    const card=docView?.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(id)+'"]');
    if(card)expandPath(card);
    jumpToSection(id);
    interaction.block=null;selectCard(id);
  }
  function openProperties(){
    showRightTab(false);
    if(el('pane-right').hidden)el('btn-toggle-right').click();
  }
  // Only explicit selection changes tabs. Draft updates and redraws keep Tools available.
  function selectCard(id:string,revealProperties=false){
    interaction.section=id;
    document.querySelectorAll<HTMLElement>('.adcn-outline-item').forEach(b=>b.classList.toggle('sel',b.dataset.section===id));
    const section=currentState?.sections.find(x=>x.id===id);
    const pane=el('properties');
    if(!section){pane.textContent=t('Select a section or block.');return}
    const block=section.blocks.find(b=>b.id===interaction.block);
    if(revealProperties&&(block||section.number))openProperties();
    const pending=propertyDrafts.get(block?.id??section.id);
    const data=pending?.tags??block?.tags??section.tags;
    // The tag menu may open before the paragraph's blur save has completed.
    const draft=block?.kind==='paragraph'
      ?document.querySelector<HTMLTextAreaElement>('textarea[data-draft-key="blk:'+CSS.escape(block.id)+'"]')?.value
      :undefined;
    pane.innerHTML='<div class="label">'+esc(block?tagName(block):pick('Heading '+section.level,'标题 '+section.level))+'</div><h3>'+
      esc(section.number+' '+section.titleText)+'</h3><div class="sep"></div>';
    properties(pane,data,(tags,level)=>({
      action:'properties',section:id,block:block?.id,tags,...(level===undefined?{}:{level})
    }),block?.kind==='paragraph'&&/^\s*\$\$(?:(?!\$\$)[\s\S])+\$\$\s*$/.test(draft??block.text)?'math':block?.kind,
      block?undefined:id);
    if(block?.kind==='paragraph'&&!/^\s*\$\$/.test(draft??block.text)){
      const label=document.createElement('label');
      label.textContent=t('Heading level');
      const select=document.createElement('select');
      select.id='heading-level';
      select.add(new Option(t('Text'),''));
      for(const level of [1,2,3,4] as const){
        const option=new Option('H'+level,String(level));
        option.disabled=level>(section.number?section.level+1:1);
        select.add(option);
      }
      select.disabled=isBrowseMode();
      select.onchange=()=>{
        if(isBrowseMode())return;
        const level=Number(select.value) as HeadingLevel;
        if(!level)return;
        select.value='';
        promoteParagraph(id,block,level);
      };
      label.append(select);
      pane.querySelector('.sep')!.after(label);
    }
    if(block&&(block.kind==='table'||block.kind==='image')){
      const node=docView?.querySelector<HTMLElement>('[data-block="'+CSS.escape(block.id)+'"]');
      if(node)mediaControls.get(node)?.properties(pane);
    }
  }
  type HeadingLevel=1|2|3|4;
  function promoteParagraph(section:string,block:ViewBlock,level:HeadingLevel){
    if(isBrowseMode())return;
    void runAction(()=>{
      const source=document.querySelector<HTMLTextAreaElement>('textarea[data-draft-key="blk:'+CSS.escape(block.id)+'"]')?.value??block.text;
      return api.edit({action:'body',section,block:block.id,source,start:0,end:source.length,
        content:{kind:'heading',level,title:source}});
    });
  }
  function headingControl(id:string){
    const rows=currentState!.sections;
    const at=rows.findIndex(row=>row.id===id);
    const level=rows[at]!.level;
    const draft=propertyDrafts.get(id);
    const selected=draft?.action==='properties'?draft.level??level:level;
    const previous=rows[at-1]?.level??0;
    let depth=0;
    for(let i=at+1;i<rows.length&&rows[i]!.level>level;i++)
      depth=Math.max(depth,rows[i]!.level-level);
    return '<label>'+t('Heading level')+'<select id="heading-level">'+[1,2,3,4].map(n=>{
      const reason=n+depth>4?t('Exceeds H4'):n>previous+1?pick('Needs H'+(n-1),'需要先有 H'+(n-1)):'';
      return '<option value="'+n+'" '+(n===selected?'selected':reason?'disabled':'')+'>H'+n+
        (reason?' — '+reason:'')+'</option>';
    }).join('')+'</select></label>';
  }
  type PropertyEdit=Extract<Command,{action:'properties'|'document'}>;
  const propertyDrafts=new Map<string,PropertyEdit>();
  let propertyQueue=Promise.resolve(),propertyId=0;
  function properties(pane:HTMLElement,data:Metadata,command:(tags:Metadata,level?:HeadingLevel)=>PropertyEdit,
    kind?:string,headingId?:string,name?:HTMLInputElement){
    const canShowLabels=!!kind&&['image','table','code'].includes(kind);
    const key=(id:string)=>pane.id==='doc-fields'?'doc-'+id:id;
    pane.innerHTML+=
      (headingId?headingControl(headingId):'')+
      (kind==='math'?numberControl('number-equation',data.numberEquation):'')+
      '<label>'+t('Labels')+'<input id="'+key('labels')+'" placeholder="ADC, FFT" value="'+esc(data.labels.join(', '))+'"></label>'+
      (kind==='table'?'<label><input type="checkbox" id="coordinates" '+(data.showCoordinates?'checked':'')+'> '+esc(t('Row Numbers & Column Letters'))+'</label>':'')+
      (canShowLabels?'<label><input type="checkbox" id="show-labels" '+(data.showLabels?'checked':'')+'> '+t(kind==='table'?'Show labels above':'Show labels below')+'</label>':'')+
      (kind==='image'||kind==='table'?'<label><input type="checkbox" id="number-figure"> '+pick('Prefix Label with '+(kind==='table'?'TABLE I.':'Fig. #.'),'题注添加编号前缀 '+(kind==='table'?'TABLE I.':'Fig. #.'))+'</label>':'');
    if(kind==='image'||kind==='table'){
      const show=pane.querySelector<HTMLInputElement>('#show-labels')!;
      const prefix=pane.querySelector<HTMLInputElement>('#number-figure')!;
      prefix.disabled=!show.checked;
      prefix.checked=show.checked&&!!(kind==='table'?data.numberTable:data.numberFigure);
      show.addEventListener('input',()=>{
        prefix.disabled=!show.checked;
        prefix.checked=show.checked;
      });
    }
    // Retain the actual controls, even if selection changes before a queued save runs.
    const controls=Array.from(pane.querySelectorAll<HTMLInputElement|HTMLSelectElement>('input,select'));
    if(name)controls.push(name);
    const readOnlyPane=pane.id!=='doc-fields'&&isBrowseMode();
    if(readOnlyPane){
      for(const field of controls)field.disabled=true;
      return;
    }
    const getField=(id:string)=>controls.find(input=>input.id===key(id))!;
    const read=()=>{
      const labels=Array.from(new Set((getField('labels') as HTMLInputElement).value.split(',').map(x=>x.trim()).filter(Boolean)));
      const tags={...data,labels,
        ...(kind==='math'?{numberEquation:(getField('number-equation') as HTMLInputElement).checked}:{}),
        ...(kind==='table'?{numberTable:(getField('number-figure') as HTMLInputElement).checked,showCoordinates:(getField('coordinates') as HTMLInputElement).checked}:{}),
        ...(kind==='image'?{numberFigure:(getField('number-figure') as HTMLInputElement).checked}:{}),
        ...(canShowLabels?{showLabels:(getField('show-labels') as HTMLInputElement).checked}:{})};
      return command(tags,headingId?Number(getField('heading-level').value) as HeadingLevel:undefined);
    };
    const draftKey='properties:'+ ++propertyId;
    let last=read(),idle=0,composing=false;
    const target=last.action==='document'?last.id:last.block??last.section;
    let draft:PropertyEdit;
    const clear=()=>{
      pendingDraftFlushes.delete(draftKey);
      if(propertyDrafts.get(target)===draft)propertyDrafts.delete(target);
    };
    const commit=async()=>{
      clearTimeout(idle);
      if(composing||!pendingDraftFlushes.has(draftKey))return;
      const edit=draft;
      const changedLevel=edit.action==='properties'&&last.action==='properties'&&edit.level!==last.level;
      let state:DesktopViewStateLike|undefined;
      if(JSON.stringify(edit)!==JSON.stringify(last)){
        const result=await api.edit(edit);
        if(!result.ok){
          if(edit!==draft)return;
          if(name){tip(result.message??'Check the document name.');name.focus();return}
          clear();
          if(!pendingDraftFlushes.size)renderState(result.state);
          tip(result.message??'Could not update properties.');return;
        }
        last=edit;
        state=result.state;

      }
      if(edit!==draft||composing)return;
      clear();
      if(name)details.querySelector('.form-error')?.remove();
      if(!state){if(currentState)updateChromeFromState(currentState);return}
      const tableSelector=kind==='table'&&edit.action==='properties'&&edit.block?'[data-block="'+CSS.escape(edit.block)+'"] .adcn-table':null;
      const grid=tableSelector?docView?.querySelector<HTMLTableElement>(tableSelector):null;
      const restoreView=grid?pinTable(grid):undefined;
      if(edit.action==='properties'&&edit.block&&(kind==='image'||kind==='table')&&
         !!edit.tags.showCoordinates===!!data.showCoordinates&&state.activeDocumentId===currentState?.activeDocumentId){
        const blocks=new Map(state.sections.flatMap(s=>s.blocks.filter(b=>b.kind===kind).map(b=>[b.id,b] as const)));
        const pane=el('pane-center'),top=pane.scrollTop;
        for(const node of pane.querySelectorAll<HTMLElement>('.adcn-block-item.'+kind)){
          const block=blocks.get(node.dataset.block!);
          if(block){syncCaption(node,block);renderedBlocks.set(node,block)}
        }
        currentState=state;updateChromeFromState(state);
        if(spread)layoutPages();
        if(restoreView)restoreView();else pane.scrollTop=top;
        return;
      }
      if(pendingDraftFlushes.size||(!name&&!controls[0]?.isConnected&&document.activeElement?.matches('[data-draft-key]'))){
        currentState=state;updateChromeFromState(state);return;
      }
      const focus=controls.find(c=>c===document.activeElement);
      const caret=focus instanceof HTMLInputElement?focus.selectionStart:null;
      const raw=focus?.value;
      renderState(state);
      if(restoreView&&tableSelector)restoreView(docView?.querySelector<HTMLTableElement>(tableSelector)??undefined);
      if(focus&&!name){
        const field=document.getElementById(focus.id);
        field?.focus({preventScroll:true});
        if(caret!==null&&field instanceof HTMLInputElement){
          if(raw!==undefined)field.value=raw;
          field.setSelectionRange(caret,caret);
        }
      }
      if(changedLevel&&headingId){
        const card=document.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(headingId)+'"]');
        if(card){expandPath(card);card.querySelector('.adcn-section-head')?.scrollIntoView({block:'nearest'})}
      }
    };
    const flush=()=>{
      propertyQueue=propertyQueue.catch(()=>{}).then(commit);
      return propertyQueue;
    };
    const schedule=(delay:number)=>{
      clearTimeout(idle);
      textRedos.length=0;
      draft=read();propertyDrafts.set(target,draft);
      pendingDraftFlushes.set(draftKey,flush);
      if(currentState)updateChromeFromState(currentState);
      if(!composing)idle=window.setTimeout(()=>void flush().catch(()=>tip('Save failed. Press Ctrl+S to retry.')),delay);
    };
    for(const field of controls){
      field.addEventListener('compositionstart',()=>{composing=true;schedule(0)});
      field.addEventListener('compositionend',()=>{composing=false;schedule(900)});
      field.addEventListener('input',()=>schedule(900));
      field.addEventListener('change',()=>schedule(field instanceof HTMLSelectElement||field.type==='checkbox'?0:100));
      field.addEventListener('blur',()=>{if(pendingDraftFlushes.has(draftKey))schedule(100)});
    }
  }
  function toggleFold(id:string){
    if(folded.has(id))folded.delete(id);else folded.add(id);
    applyFold();
  }
  function updateFoldControl(control:HTMLElement,closed:boolean,number:string){
    control.setAttribute('aria-expanded',String(!closed));
    control.title=pick((closed?'Expand':'Collapse')+' section '+number,(closed?'展开':'折叠')+'章节 '+number);
    control.setAttribute('aria-label',control.title);
  }
  // Sections are in reading order. Retain the path to each matching block.
  function matchingSections(){
    if(!tagFilter.size)return;
    const path:SectionView[]=[],matches=new Set<string>();
    for(const section of currentState?.sections??[]){
      while(path.length&&path.at(-1)!.level>=section.level)path.pop();
      path.push(section);
      if(section.blocks.some(block=>tagFilter.has(tagType(block))))
        for(const parent of path)matches.add(parent.id);
    }
    if(matches.size)return matches;
    tagFilter.clear();
  }
  function applyFold(){
    const matches=matchingSections();
    filterFiles();
    lastFilter=!!matches||!!folded.size;
    function visibleRows(selector:string,visit:(node:HTMLElement,closed:boolean)=>void){
      let depth=4;
      document.querySelectorAll<HTMLElement>(selector).forEach(node=>{
        const level=Number(node.dataset.level),id=node.dataset.section!;
        const hidden=level>depth||!!matches&&!matches.has(id);
        if(node.hidden!==hidden)node.hidden=hidden;
        if(hidden)return;
        const closed=folded.has(id);
        depth=closed?level:4;
        visit(node,closed);
      });
    }
    visibleRows('.adcn-outline-item',(b,closed)=>{
      const control=b.nextElementSibling as HTMLElement|null;
      if(!control)return;
      let child=b.parentElement!.nextElementSibling?.firstElementChild as HTMLElement|null;
      if(matches){
        while(child&&Number(child.dataset.level)>Number(b.dataset.level)&&!matches.has(child.dataset.section!))
          child=child.parentElement!.nextElementSibling?.firstElementChild as HTMLElement|null;
      }
      control.hidden=!child||Number(child.dataset.level)<=Number(b.dataset.level);
      updateFoldControl(control,closed,b.firstElementChild!.textContent!);
    });
    visibleRows('.adcn-section-card',(card,closed)=>{
      card.classList.toggle('closed',closed);
      card.querySelectorAll<HTMLElement>('.adcn-section-num').forEach(n=>updateFoldControl(n,closed,n.textContent!));
      card.querySelectorAll<HTMLElement>('.adcn-block-item').forEach(b=>{
        const hide=closed||!!matches&&!tagFilter.has(b.dataset.kind!);
        if(b.hidden!==hide)b.hidden=hide;
      });
    });
    pruneHiddenSelection();
    const filter=el('tag-filter'),badge=filter.querySelector('span')!;
    filter.classList.toggle('sel',!!matches);
    badge.hidden=!matches;badge.textContent=String(tagFilter.size);
    filter.title=matches?t('Filter by Tag')+' · '+Array.from(tagFilter,labelFor).join(', '):t('Filter by Tag');
    if(spread)schedulePages();
  }
  const tags:Record<string,[string,string,string]>={
    'sec-h1':['H1','Heading1',tones[0]!],'sec-h2':['H2','Heading2',tones[1]!],'sec-h3':['H3','Heading3',tones[2]!],'sec-h4':['H4','Type',tones[3]!],
    'tag-paragraph':['Text','Type','#537091'],'tag-math':['Math','Sigma','#7853c7'],'tag-image':['Image','Image','#078c8b'],
    'tag-table':['Table','Table2','#21864e'],'tag-code':['Code','CodeXml','#c27712'],'tag-conclusion':['Conclusion','MessageSquareText','#b14886'],
    'tag-sim':['Simulation','Activity','#2b6fdb'],'tag-pvt':['PVT','ListChecks','#c45a28'],'tag-script':['Script','FileCode2','#7551c2'],
    'tag-file':['Path','Folder','#9c7522'],'tag-spec':['Spec','SlidersHorizontal','#0e8a81'],'tag-debug':['Debug','Bug','#c94366'],
    'tag-layout':['Layout','Layout','#7650c8']
  };
  let removedGroups:Group[]|undefined;
  function deleteGroup(groups:Group[],group:Group){
    if(isBrowseMode())return;
    if(persist('groups',groups.filter(g=>g!==group))){
      removedGroups=groups;renderTools();tip('Group removed. Existing entries are unchanged.');
    }
  }
  const extensionNames=()=>stored<string[]>('extension-names',[]);
  const extensionKey=(key:string,name?:string)=>name?key+':'+name:key;
  type ExtensionStyle=NonNullable<Input['extensionStyle']>;
  const icIcons=['Activity','SlidersHorizontal','Bug',...Object.keys(circuitPaths)];
  const officeIcons=[...Object.keys(officePaths),'FileText','FolderOpen','ListChecks','MessageSquareText','Pencil','Table2'];
  const extensionIcons=[...icIcons,...officeIcons];
  function defaultStyle(key:string):ExtensionStyle{
    const base=tags[key==='Debug'?'tag-debug':key==='Spec'?'tag-spec':key==='Layout'?'tag-layout':'tag-sim']!;
    return {name:key,icon:base[1],color:base[2]};
  }
  function extensionStyle(key:string,style=stored<ExtensionStyle>('extension-style:'+key,defaultStyle(key))){
    return style&&extensionIcons.includes(style.icon)&&/^#[a-f0-9]{6}$/i.test(style.color)&&typeof style.name==='string'
      ?style:defaultStyle(key);
  }
  function styleDialog(key:string,target?:{block:ViewBlock;section:string}){
    if(isBrowseMode()||isDocReadOnly())return;
    const initial=target?extensionStyle(key,target.block.record?.extensionStyle??defaultStyle(key)):extensionStyle(key);
    const draft={...initial};
    showPanel('Extension Properties','<div class="extension-settings"><div class="extension-preview"></div>'+
      '<label>Name<input id="extension-label" maxlength="64" autocomplete="off"></label>'+
      '<div class="label">Color</div><div class="sim-palette"></div>'+
      '<div class="label">IC Icons</div><div class="extension-icons"></div>'+
      '<div class="label">Office Icons</div><div class="extension-icons"></div><small role="alert"></small></div>');
    const field=details.querySelector<HTMLInputElement>('#extension-label')!;
    const preview=details.querySelector<HTMLElement>('.extension-preview')!;
    const colors=details.querySelector<HTMLElement>('.sim-palette')!;
    const icons=details.querySelectorAll<HTMLElement>('.extension-icons');
    field.value=draft.name;
    function paint(){
      preview.style.setProperty('--tone',draft.color);
      preview.innerHTML=icon(draft.icon)+esc(field.value.trim()||key);
      for(const b of colors.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.color===draft.color));
      for(const b of details.querySelectorAll<HTMLButtonElement>('.extension-icons button'))b.setAttribute('aria-pressed',String(b.dataset.icon===draft.icon));
    }
    for(const [label,color] of standardColors){
      const b=button(colors,'',()=>{draft.color=color;paint()},'',t(label));
      b.style.setProperty('--swatch',color);b.dataset.color=color;b.setAttribute('aria-label',t(label));
    }
    const labels:Record<string,string>={FileText:'Document',FolderOpen:'Folder',ListChecks:'Checklist',MessageSquareText:'Comment',Table2:'Spreadsheet'};
    for(const [i,group] of [icIcons,officeIcons].entries())for(const id of group){
      const label=labels[id]??id;
      const b=button(icons[i]!,icon(id),()=>{draft.icon=id;paint()},'',label);
      b.dataset.icon=id;b.setAttribute('aria-label',label);
    }
    field.oninput=paint;paint();
    const actions=panelActions();
    button(actions,'Reset',()=>{Object.assign(draft,defaultStyle(key));field.value=key;paint()},'outline');
    const save=button(actions,t('Save'),async()=>{
      draft.name=field.value.trim();
      const reserved=[...extensionNames(),...Object.values(tags).map(x=>x[0])].filter(x=>x!==key);
      if(!draft.name||(!target&&reserved.some(x=>[x,extensionStyle(x).name].some(y=>y.toLowerCase()===draft.name.toLowerCase())))){
        details.querySelector('small')!.textContent=draft.name?'This name is already in use.':'Enter an extension name.';
        field.focus();return;
      }
      if(target){
        const {block,section}=target;
        if(!await draftsReady())return;
        const result=await api.ic({action:'record',section,block:block.id,input:{...block.record!,extensionStyle:draft},browse:false});
        if(!result.ok){tip(result.message??'Unable to save properties.');return}
        panel.close();renderState(result.state);
      }else if(persist('extension-style:'+key,draft)){
        panel.close();renderTools();
      }
    },'solid');
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click()}};
    field.focus();field.select();
  }
  function extensionTool(grid:HTMLElement,id:string,key:string,custom=false){
    const {name,color,icon:svg}=extensionStyle(key);
    const b=button(grid,icon(svg)+esc(name),()=>insertTool(id),'adcn-tag-btn',name);
    b.dataset.tag=id;b.dataset.extensionIcon=svg;b.setAttribute('aria-label',name);b.style.setProperty('--tone',color);
    b.disabled=isBrowseMode()||isDocReadOnly();b.draggable=!b.disabled;wireSheetDrag(b,'tag',id);
    b.oncontextmenu=e=>{
      e.preventDefault();
      if(b.disabled)return;
      const items:MenuChoices=[[pick('Color','颜色'),()=>toolColor(b,color,value=>{
        if(persist('extension-style:'+key,{...extensionStyle(key),color:value}))renderTools();
      })],[t('Properties'),()=>styleDialog(key)]];
      if(custom)items.push(['Remove from Tools',()=>{
        if(persist('extension-names',extensionNames().filter(x=>x!==key)))renderTools();
      }]);
      popup(e.clientX,e.clientY,items);
    };
  }
  function extensionEditor(){
    if(isBrowseMode()||isDocReadOnly())return;
    showPanel('New Extension','<label>Extension Name<input id="extension-name" maxlength="64" autocomplete="off"></label><small role="alert"></small>');
    const field=details.querySelector<HTMLInputElement>('#extension-name')!;
    const create=button(panelActions(),'Create',()=>{
      const name=field.value.trim(),names=extensionNames();
      const reserved=[...names,...Object.values(tags).map(x=>x[0])];
      if(!name||reserved.some(x=>[x,extensionStyle(x).name].some(y=>y.toLowerCase()===name.toLowerCase()))){
        details.querySelector('small')!.textContent=name?'This name is already in use.':'Enter an extension name.';
        field.focus();return;
      }
      if(!persist('extension-names',[...names,name]))return;
      panel.close();renderTools();
      el('toolbox-list').querySelector('[data-tag="extension-'+names.length+'"]')?.scrollIntoView({block:'nearest'});
    },'solid');
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();create.click()}};
    field.focus();
  }
  function renderExtensions(grid:HTMLElement){
    const create=button(grid.previousElementSibling as HTMLElement,icon('Plus'),extensionEditor,'extension-create','New Extension');
    create.setAttribute('aria-label','New Extension');create.disabled=isBrowseMode()||isDocReadOnly();
    for(const id of WIRED_TAG_IDS)if(id.startsWith('extension-'))WIRED_TAG_IDS.delete(id);
    extensionNames().forEach((name,i)=>{
      if(name==='Layout')return;
      const id='extension-'+i;
      WIRED_TAG_IDS.add(id);
      extensionTool(grid,id,name,true);
    });
  }
  const tagTone=(id:string,color:string)=>'var(--tool-'+id+','+color+')';
  function toolColor(b:HTMLElement,color:string,apply:(value:string)=>void){
    if(isBrowseMode()||isDocReadOnly())return;
    showPaintOptions(b,color,value=>{if(value)apply(value)});
  }
  function renderTools() {
    const box=el('toolbox-list');box.replaceChildren();
    const ids=Object.keys(tags).filter(id=>WIRED_TAG_IDS.has(id));
    for(const [groupTitle,keys] of [
      ['Headings',ids.slice(0,4)],['Content',ids.slice(4,10)],['Extension',ids.slice(10)]
    ] as const){
      box.insertAdjacentHTML('beforeend','<div class="label">'+t(groupTitle)+'</div>');
      const grid=document.createElement('div');grid.className='grid';box.append(grid);
      if(groupTitle==='Headings')grid.style.gridTemplateColumns='repeat(4,1fr)';
      for(const id of keys){
        const [rawName,svg,color]=tags[id]!;
        if(groupTitle==='Extension'){extensionTool(grid,id,rawName);continue}
        const name=t(rawName);
        const heading=id.startsWith('sec-');
        const b=button(grid,heading?name:icon(svg)+name,()=>insertTool(id), 'adcn-tag-btn',name);
        if(heading)b.id='btn-add-'+rawName.toLowerCase();
        const key='tool-'+id;
        const saved=stored<string>(key,'');
        if(standardColors.some(([,hex])=>hex===saved))el('adcn').style.setProperty('--'+key,saved);
        b.setAttribute('aria-label',name);b.dataset.tag=id;b.style.setProperty('--tone',tagTone(id,color));
        b.disabled=isBrowseMode()||!WIRED_TAG_IDS.has(id);b.draggable=!b.disabled;
        if(!WIRED_TAG_IDS.has(id))b.title=name+pick(' · Unavailable',' · 暂不可用');
        if(WIRED_TAG_IDS.has(id)){
          wireSheetDrag(b,'tag',id);
          b.oncontextmenu=e=>{
            e.preventDefault();
            const root=el('adcn').style;
            toolColor(b,root.getPropertyValue('--'+key)||color,value=>{
              if(persist(key,value))root.setProperty('--'+key,value);
            });
          };
        }
      }
      if(groupTitle==='Extension')renderExtensions(grid);
    }
    const groups=stored<Group[]>('groups',[starter]);
    const groupLabel=document.createElement('div');groupLabel.className='label';
    groupLabel.textContent=t('Tag groups');box.append(groupLabel);
    const title=pick('New Group','新建标签组');
    const newGroupBtn=button(groupLabel,icon('Plus'),()=>groupEditor(groups,-1),'extension-create',title);
    newGroupBtn.setAttribute('aria-label',title);
    newGroupBtn.disabled=isBrowseMode()||isDocReadOnly();
    groups.forEach((group,i)=>{
      const line=document.createElement('div');line.className='group-row';box.append(line);
      const id='group-'+i;
      WIRED_TAG_IDS.add(id);
      const tag=button(line,icon('Boxes')+esc(t(group.name)),()=>insertTool(id),'tag');
      tag.disabled=isBrowseMode();tag.draggable=!tag.disabled;tag.dataset.tag=id;tag.style.setProperty('--tone',group.color);tag.style.borderLeft='3px solid '+group.color;
      wireSheetDrag(tag,'tag',id);
      tag.oncontextmenu=e=>{
        e.preventDefault();
        if(isBrowseMode())return;
        popup(e.clientX,e.clientY,[[pick('Color','颜色'),()=>toolColor(tag,group.color,value=>{
          if(persist('groups',groups.map(g=>g===group?{...g,color:value}:g)))renderTools();
        })],[t('Edit'),()=>groupEditor(groups,i)],[t('Duplicate'),()=>groupEditor(groups,-1,{...group,name:group.name+' copy'})],
          [t('Delete'),()=>{deleteGroup(groups,group)}]]);
      };
      tag.onkeydown=e=>{if(plainDelete(e)&&!isBrowseMode()){e.stopPropagation();deleteGroup(groups,group)}};
      tag.title=t('Click to insert · Right-click to edit, duplicate or delete');
    });
    if(removedGroups){
      const undoGroupBtn=button(box,t('Undo deletion'),()=>{
        if(isBrowseMode())return;
        if(persist('groups',removedGroups)){removedGroups=undefined;renderTools()}
      },'outline');
      undoGroupBtn.disabled=isBrowseMode();
    }
  }
  const schema:Record<string,string[]>={
    sim:['Module','Library','Test','View','Config','Corner','Supply','Temperature','Comment','Variables','Analysis 1','Run Options 1','Outputs 1'],
    pvt:['Test','History','Planned','Results','Notes'],script:['Path','Version','Language','Purpose','Parameters','Notes'],
    math:['TeX'],table:['Headers'],code:['Language','Code'],
    file:['Name','Path','Notes'],spec:['Test','Parameter','Expression','Unit','Typical','Minimum','Maximum','Conditions','Notes'],
    debug:['Issue','Status','Symptoms','Cause','Fix','Verification'],paragraph:['Text'],conclusion:['Text'],custom:[]
  };
  const labelFor=(key:string)=>t(tags['tag-'+key]?.[0]??(key==='custom'?'Custom fields':key));
  const tagType=(block:ViewBlock)=>block.record?.type??block.kind;
  function tagName(block:ViewBlock){
    return block.link?pick('Tag Reference','标签引用'):block.record?.extensionStyle?.name??block.record?.extensionName??labelFor(tagType(block));
  }
  function adeSources(kind:string){
    return (currentState?.sections??[]).flatMap(s=>s.blocks.flatMap(b=>b.record?.type===kind?[b.record.fields]:[]));
  }
  function adeField(form:HTMLFormElement,type:string,key:string,label:HTMLLabelElement,field:HTMLElement){
    const section=key==='Test'?({sim:'Test Setup',spec:'Output Spec',pvt:'Results Setup'} as Record<string,string>)[type]:
      key==='Corner'?'Corners & History':key==='Analyses'?'Analyses & Outputs':key==='Unit'?'Limits':undefined;
    if(section){
      const h=document.createElement('strong');h.className='wide ade-heading';h.textContent=section;form.append(h);
    }
    const labels:Record<string,string>={Parameter:'Output / Parameter',Expression:'Output Expression',Minimum:'Min ≥',Maximum:'Max ≤',Typical:'Typ · Reference',Module:'DUT / Module',Environment:'ADE',Corner:'Process / Corners',Supply:'VDD (V)',Temperature:'Temperature (°C)',Options:'Analysis / Run Options',Notes:t('Notes'),Variables:'Design Variables',Outputs:'Outputs / Expressions'};
    label.textContent=labels[key]??label.textContent;
    const hints:Record<string,string>={Test:'AC_gain',Module:'OTA',View:'maestro',Cell:'tb_ota',Corner:'TT, SS, FF',Supply:'1.62, 1.8, 1.98',Temperature:'-40, 27, 125',Options:'tran stop=10u maxstep=1n',Variables:'VDD=1.8\nCL=2p',Outputs:'Gain = …\nPM = …',History:'Interactive.0',Result:'/work/.../psf',Parameter:'Gain',Conditions:'CL=2p, VDD=1.8 V',Expression:'Calculator / OCEAN expression',Planned:'Auto'};
    if(key==='Parameter')field.setAttribute('required','');
    if(hints[key])field.setAttribute('placeholder',hints[key]!);
    if(key==='Test'&&type==='spec'){
      const list=document.createElement('datalist');list.id='ade-tests';
      for(const s of adeSources('sim'))list.append(new Option('',s.Test||s.Module));
      field.setAttribute('list',list.id);form.append(list);
    }

  }
  function cornerSweep(form:HTMLFormElement,body:HTMLTableSectionElement,row:(values:string[])=>void){
    const get=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
    const sims=adeSources('sim'),specs=adeSources('spec');
    const panel=document.createElement('details');panel.className='wide ade-generator';panel.open=!!specs.length;form.append(panel);
    const title=document.createElement('summary');title.textContent=pick('Generate Corner Sweep','生成工艺角扫描');panel.append(title);
    const group=document.createElement('div');group.className='ade-sweep';panel.append(group);
    function choose(label:string,items:string[]){
      const select=document.createElement('select');select.setAttribute('aria-label',label);
      select.add(new Option(label,''));
      items.forEach((v,i)=>select.add(new Option(v,String(i))));
      group.append(select);return select;
    }
    const setup=choose('Simulation Setup',sims.map(s=>[s.Test,s.Module,s.History].filter(Boolean).join(' · ')||'Simulation'));
    const spec=choose('Output Spec',specs.map(s=>[s.Test,s.Parameter,s.Unit,s.Conditions].filter(Boolean).join(' · ')));
    const axes=['Process','VDD (V)','Temp (°C)'].map((name,i)=>{
      const label=document.createElement('label');label.textContent=name;
      const input=document.createElement('input');input.placeholder=['TT, SS, FF','1.62, 1.8, 1.98','-40, 27, 125'][i]!;
      label.append(input);group.append(label);return input;
    });
    const values=()=>axes.map(a=>[...new Set(a.value.split(/[,;，；]+/).map(x=>x.trim()).filter(Boolean))]);
    const count=()=>{
      const n=values().reduce((n,v)=>n*Math.max(1,v.length),1);
      generate.textContent=pick('Append '+n+' Points','追加 '+n+' 个点');
      generate.disabled=spec.value===''||n>2000;
      generate.title=n>2000?'Maximum 2,000 points per sweep':'';
    };
    setup.onchange=()=>{
      if(!setup.value)return;
      const s=sims[+setup.value]!;
      if(Array.from(body.rows).some(tr=>Array.from(tr.querySelectorAll('input')).some(input=>input.value))&&
        (get('Test').value&&get('Test').value!==(s.Test||s.Module)||get('History').value&&get('History').value!==s.History)){
        setup.value='';tip('Keep the original test and history for existing measurements.');return;
      }
      get('Test').value=s.Test||s.Module||'';get('History').value=s.History||'';
      [s.Corner,s.Supply,s.Temperature].forEach((v,j)=>axes[j]!.value=v??'');count();
    };
    const key=(v:string[])=>JSON.stringify([v[0],v[1],v[5]]);
    const generate=button(group,'',()=>{
      const s=specs[+spec.value]!;
      if(!s?.Parameter||!s.Minimum?.trim()&&!s.Maximum?.trim()){tip('Choose a Spec with a parameter and at least one limit.');return}
      const test=get('Test');
      if(test.value&&s.Test&&test.value!==s.Test){tip('Choose a Spec for the same test.');return}
      if(!test.value)test.value=s.Test??'';
      const [ps,vs,ts]=values().map(v=>v.length?v:['']);
      if(!values().some(v=>v.length)){tip('Enter a process, voltage or temperature.');return}
      const unit=(s:string,u:string)=>s&&Number.isFinite(Number(s))?s+' '+u:s;
      const existing=new Set<string>();
      for(const tr of Array.from(body.rows)){
        const v=Array.from(tr.querySelectorAll('input'),x=>x.value);
        if(v.some(Boolean))existing.add(key(v));else tr.remove();
      }
      const before=body.rows.length;
      for(const p of ps!)for(const v of vs!)for(const temp of ts!){
        const corner=[p,unit(v,'V'),unit(temp,'°C')].filter(Boolean).join(' · ');
        const data=[s.Parameter,s.Unit??'',s.Minimum??'',s.Maximum??'','',corner];
        if(existing.has(key(data)))continue;
        row(data);existing.add(key(data));
      }
      if(body.rows.length===before)tip('These points are already in the grid.');
      const plan=get('Planned');
      if(!plan.value||+plan.value===before)plan.value=String(body.rows.length);
    },'outline');
    axes.forEach(a=>a.oninput=count);spec.onchange=count;count();
    if(!specs.length)spec.options[0]!.text='Add a Spec Tag first';
  }

  function imageDimensions<T extends {widthPx:number;heightPx:number;lockAspect:boolean}>(image:HTMLImageElement|null,base:T,w:number,h:number,axis:'width'|'height'|'both'):T{
      if(base.lockAspect){
        const ratio=image?.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight:base.widthPx/base.heightPx;
        if(axis==='height'){h=Math.max(1,h);w=h*ratio}
        else{w=Math.max(1,w);h=w/ratio}
        const scale=Math.min(1,32768/Math.max(w,h));
        w*=scale;h*=scale;
      }
      return {...base,widthPx:clampPx(w),heightPx:clampPx(h)};
  }
  function imageControls(panel:HTMLElement,frame:HTMLElement,img:HTMLImageElement,item:NonNullable<Input['screenshots']>[number],remember:(reverse:()=>void)=>void,changed:()=>void){
    const box=document.createElement('div');box.className='sim-image-controls';
    box.innerHTML='<strong>'+t('Image')+'</strong><div class="media-align"></div><div class="sim-dims"></div>';
    panel.append(box);frame.classList.add('shot-selected');
    const align=box.querySelector<HTMLElement>('.media-align')!;
    const dims=box.querySelector<HTMLElement>('.sim-dims')!;
    const base=()=>item.size??{widthPx:img.naturalWidth,heightPx:img.naturalHeight,lockAspect:true};
    function repaint(){
      const size=base();
      width.value=String(size.widthPx);height.value=String(size.heightPx);lock.checked=size.lockAspect;
      changed();
      frame.dataset.align=item.alignment??'center';
      img.style.width=size.widthPx+'px';img.style.aspectRatio=size.widthPx+' / '+size.heightPx;
      TableEditing.showAlignment(alignButton,frame.dataset.align,true);
    }
    function checkpoint(){
      remember(EditorCommands.swap(()=>({size:item.size,alignment:item.alignment}),
        state=>{Object.assign(item,state);repaint()}));
    }
    function set(w:number,h:number,axis:'width'|'height'){
      item.size=imageDimensions(img,base(),w,h,axis);
      repaint();
    }
    const alignButton=button(align,'',()=>{
      checkpoint();item.alignment=TableEditing.nextAlignment(item.alignment??'center');repaint();
    });
    alignButton.onmousedown=e=>e.preventDefault();
    function number(axis:'width'|'height'){
      const label=document.createElement('label');label.textContent=t(axis==='width'?'Width':'Height')+' (px)';
      const input=document.createElement('input');input.type='number';input.min='1';input.max='32768';input.required=true;
      input.onchange=()=>{
        if(!input.validity.valid){repaint();return}
        checkpoint();set(axis==='width'?+input.value:base().widthPx,axis==='height'?+input.value:base().heightPx,axis);
      };
      label.append(input);dims.append(label);return input;
    }
    const width=number('width'),height=number('height');
    const lock=document.createElement('input');lock.type='checkbox';
    const label=document.createElement('label');label.className='sim-check';label.append(lock,' '+t('Lock Aspect Ratio'));box.append(label);
    lock.onchange=()=>{checkpoint();item.size={...base(),lockAspect:lock.checked};set(base().widthPx,base().heightPx,'width')};
    button(box,t('Reset Size'),()=>{checkpoint();delete item.size;repaint()},'outline');
    const grip=document.createElement('span');grip.className='sim-grip';grip.title=t('Resize image');img.parentElement!.append(grip);
    grip.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();e.stopPropagation();checkpoint();grip.setPointerCapture(e.pointerId);
      const start=img.getBoundingClientRect(),initial=item.size,alignment=frame.dataset.align;
      const move=(ev:PointerEvent)=>{
        const dx=(ev.clientX-e.clientX)*(alignment==='right'?-1:alignment==='center'?2:1);
        set(Math.min(frame.clientWidth,Math.max(1,start.width+dx)),start.height+ev.clientY-e.clientY,'width');
      };
      function finish(cancel:boolean){
        grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
        if(cancel){item.size=initial;repaint()}
      }
      grip.onpointermove=move;grip.onpointerup=()=>finish(false);grip.onpointercancel=grip.onlostpointercapture=()=>finish(true);
    };
    repaint();
    return ()=>{box.remove();grip.remove();frame.classList.remove('shot-selected')};
  }

  type ExtensionField=[label:string,width:2|3|4|6,hint:string,images?:boolean,nativeKey?:string];
  type ExtensionProfile={titles:[string,string,string];sections:ExtensionField[][];extras:ExtensionField[]};
  const specProfile:ExtensionProfile={
    titles:['Measurement Definition','Limits & Conditions','Verification Results'],
    sections:[
      [['Module',3,'ADC core',false,'Module'],['Testbench',3,'Library / cell / view',false,'Test'],
       ['Parameter',4,'SNDR',true],['Unit',2,'dB'],['Measurement Expression',6,'Calculator expression or measurement method',true]],
      [['Minimum',2,'Lower limit'],['Typical',2,'Design target'],['Maximum',2,'Upper limit'],
       ['Process',2,'TT / SS / FF',false,'Corner'],['VDD',2,'1.8 V',false,'Supply'],['Temperature',2,'27 °C',false,'Temperature'],
       ['Test Conditions',6,'Input amplitude, frequency, sample rate and load',true]],
      [['Measured Value',2,'Result'],['Margin',2,'To nearest limit'],['Status',2,'Pass / Fail / Pending'],
       ['Evidence',6,'Run ID, result or plot',true]]
    ],
    extras:[['Spec ID',3,'Requirement ID'],['Source',3,'Datasheet or design brief',true],['Worst Corner',3,'Process, supply and temperature'],['Notes',6,'Notes',true]]
  };
  const debugProfile:ExtensionProfile={
    titles:['Issue Summary','Reproduction','Root Cause & Fix'],
    sections:[
      [['Issue',6,'Describe the failure'],['Module',2,'ADC core',false,'Module'],['Revision',2,'Design revision'],['Status',2,'Open / Fixed / Verified'],
       ['Expected Behavior',3,'Expected result',true],['Observed Behavior',3,'Failure signature or plot',true]],
      [['Testbench',3,'Library / cell / view'],['Run ID',3,'ADE history or run name'],
       ['Process',2,'TT / SS / FF',false,'Corner'],['VDD',2,'1.8 V',false,'Supply'],['Temperature',2,'27 °C',false,'Temperature'],
       ['Steps to Reproduce',6,'Stimulus, variables and sequence',true]],
      [['Root Cause',6,'What caused the failure?',true],['Fix',6,'Circuit or configuration change',true],
       ['Regression Check',6,'Retested corners, results and remaining risks',true]]
    ],
    extras:[['Severity',3,'Impact'],['Owner',3,'Responsible engineer'],['Hypothesis',6,'Possible cause',true],['Error Log',6,'Simulator messages',true],['Notes',6,'Notes',true]]
  };
  const layoutProfile:ExtensionProfile={
    titles:['Floorplan','Isolation & Routing','Parasitic Extraction'],
    sections:[
      [['Overview',6,'Block placement, dimensions and orientation',true],
       ['Signal Flow',6,'Input and output paths, feedback and clock routing',true]],
      [['Ana-Dig Iso',6,'Analog and digital isolation, wells, guard rings and supplies',true],
       ['Logic',6,'Control logic, clock distribution and switching paths',true],
       ['Key Node',6,'Sensitive nets, matching and shielding',true]],
      [['C+CC',6,'Ground and coupling capacitance by net',true],
       ['R+C+CC',6,'Extracted resistance, ground capacitance and coupling capacitance',true]]
    ],
    extras:[]
  };
  function profileFor(name?:string){
    return name==='Spec'?specProfile:name==='Debug'?debugProfile:name==='Layout'?layoutProfile:undefined;
  }
  type LayoutField=NonNullable<Input['fieldLayout']>[number];
  function profileFields(profile:ExtensionProfile,part:number,prefix='',analysis=1):LayoutField[]{
    const owner=prefix+['Module','Corner','Analysis '+analysis][part];
    const slots=[['Module','Library','Test','View','Config'],['Comment','Corner','Supply','Temperature','Variables'],
      ['Analysis '+analysis,'Run Options '+analysis,'Outputs '+analysis]][part]!;
    const entries:LayoutField[]=profile.sections[part]!.map(([label,width,,allowImages,native],i)=>({
      key:native?prefix+native:'custom-profile-'+crypto.randomUUID(),label,width:String(width),
      allowImages:!!allowImages,collapsed:false,removed:false,color:tones[i%tones.length],
      custom:native?undefined:{owner,value:''}
    }));
    // Keep absent simulation slots as removal markers for existing readers and round trips.
    for(const slot of slots)if(!entries.some(x=>x.key===prefix+slot))
      entries.push({key:prefix+slot,removed:true,collapsed:false});
    return entries;
  }
  function profileLayout(profile:ExtensionProfile):SimulationLayout{
    const headings:NonNullable<Input['headings']>={};
    ['Testpath','Interactive','Analyses'].forEach((key,i)=>{
      headings[key]={title:profile.titles[i]!,level:i===2?2:1,color:tones[i===2?1:0]!};
    });
    return {name:'',headings,fields:profile.sections.flatMap((_,i)=>profileFields(profile,i))};
  }


  function simulationPanel(host:HTMLElement,input:Input,block?:ViewBlock,editing=false,
      commitTag?:(session:ExtensionDraft.Session,target:HTMLElement)=>Promise<boolean|undefined>){
    const fields={...input.fields};

    const pending=new Set<Promise<void>>();
    const binding=new Map<HTMLElement,ExtensionDraft.FieldBinding>();
    host.classList.add('simulation-panel');
    const profile=profileFor(input.extensionName);
    const profileCatalog=profile?[...profile.sections.flat(),...profile.extras]:[];
    const specialized=profile&&input.fieldLayout?.some(x=>x.key.startsWith('custom-profile-'))?profile:undefined;
    const layout=new Map((input.fieldLayout??[]).map((x,i)=>[x.key,{...x,index:i}]));
    function seedGroup(part:number,prefix:string,index=1){
      if(!specialized)return;
      const owner=prefix+(part===1?'Corner':'Analysis '+index);
      if(Array.from(layout.values()).some(entry=>entry.custom?.owner===owner))return;
      for(const entry of profileFields(specialized,part,prefix,index))layout.set(entry.key,{...entry,index:layout.size});
    }
    let syncSelection=()=>{},syncActions=()=>{};
    const parts=new EditorCommands.SelectionMachine<HTMLElement>(isDocReadOnly);
    let dragged:HTMLElement|undefined,marker:HTMLElement|undefined;
    let closeImage:(()=>void)|undefined;
    function resetImage(){closeImage?.();closeImage=undefined}
    function paintParts(){
      resetImage();
      for(const node of host.querySelectorAll('.sim-selected'))node.classList.remove('sim-selected');
      for(const node of parts.ids)node.classList.add('sim-selected');
      syncSelection();requestModeUpdate();
    }
    function select(node:HTMLElement){parts.replace([node]);paintParts()}
    function clearPart(){parts.clear();paintParts()}
    function focusPart(node:HTMLElement,reveal=true){
      const target=node.querySelector<HTMLElement>('.sim-field-head')??node;
      target.focus({preventScroll:true});
      if(parts.single!==node)select(node);
      if(reveal)target.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function returnPartFocus(){
      if(parts.single&&!host.inert)focusPart(parts.single,false);
    }
    function visibleParts(){
      return Array.from(host.querySelectorAll<HTMLElement>('.sim-field,.sim-heading'))
        .filter(n=>!n.closest('[hidden],.sim-fold-hidden')&&n.getClientRects().length);
    }
    function removeParts(nodes:HTMLElement[],before=parts.snapshot()){
      const visible=visibleParts();
      const removed=new Set(nodes);
      const affected=visible.filter(n=>removed.has(n));
      if(!affected.length)return;
      const previous=visible[visible.indexOf(affected[0]!)-1];
      const after={ids:previous?[previous]:[],anchor:previous??null};
      const apply=(deleted:boolean)=>{
        for(const n of affected)n.hidden=deleted;
        applyFolds();
        const live=new Set(visibleParts());
        const point=deleted?after:before;
        const focus=point.ids.find(n=>live.has(n));
        if(focus)focusPart(focus);
        else if(document.activeElement instanceof HTMLElement&&host.contains(document.activeElement))document.activeElement.blur();
        parts.restore(point,live);paintParts();
      };
      const commit=()=>{remember(()=>apply(false),()=>apply(true));apply(true)};
      if(affected.length===1){commit();return}
      const prompt=document.createElement('dialog');
      prompt.className='extension-confirm';
      prompt.innerHTML='<h2>Delete Selected Tags?</h2><p>Remove '+affected.length+' visible tags from this extension?</p><div class="actions"></div>';
      const row=prompt.querySelector<HTMLElement>('.actions')!;
      const cancel=button(row,'Cancel',()=>prompt.close(),'outline');
      cancel.dataset.close='';
      button(row,'Delete',()=>prompt.close('delete'),'danger');
      prompt.onclose=()=>{
        prompt.remove();
        if(!panel.open||!host.isConnected)return;
        if(prompt.returnValue==='delete')commit();
        else {
          const live=new Set(visibleParts());
          const owner=before.ids.find(node=>live.has(node));
          if(owner)focusPart(owner,false);
          parts.restore(before,live);paintParts();
        }
      };
      panel.append(prompt);prompt.showModal();cancel.focus();
    }
    const clearMarker=()=>{marker?.removeAttribute('data-insert');marker=undefined};
    const color:Record<string,string>={Module:'#2769de',Library:'#7156cd','Testbench Path':'#00857f',Cellview:'#bb6817',Config:'#517097',Process:'#8452c9',VDD:'#127fae',Temperature:'#d36b32',Comment:'#bb4380','Design Variable':'#098778',Analysis:'#286adf','Run Options':'#8051c8',Outputs:'#13885e'};
    let undoButton:HTMLButtonElement,redoButton:HTMLButtonElement;
    const history=EditorCommands.history((undo,redo)=>{
      undoButton.disabled=!undo;redoButton.disabled=!redo;
    });
    const {remember}=history;
    function replay(direction:EditorCommands.Direction){
      if(host.inert)return;
      if(!history.replay(direction))return;
      // Image history repaints the live size and alignment controls. Dispose
      // them only if the selected screenshot no longer belongs to this field.
      if(closeImage&&!parts.single?.querySelector('.shot-selected'))resetImage();
      const status=host.parentElement?.querySelector('.sim-save-one');
      if(status)status.textContent='Save Tag';
      if([...parts.ids].some(n=>!host.contains(n)||n.hidden))clearPart();
      applyFolds();syncRemovals();syncSelection();
      if(!closeImage&&parts.single&&!parts.single.contains(document.activeElement)&&!host.parentElement?.querySelector('.sim-settings :focus'))focusPart(parts.single);
    }
    function rememberPosition(node:HTMLElement){
      remember(EditorCommands.swap(()=>({parent:node.parentElement,next:node.nextSibling}),
        ({parent,next})=>{if(parent)parent.insertBefore(node,next);else node.remove()}));
    }
    function rememberStyle(node:HTMLElement){
      remember(EditorCommands.swap(()=>{
        const {width,allowImages,level}=node.dataset;
        return {width,allowImages,level,tone:node.style.getPropertyValue('--field-tone')};
      },({tone,...style})=>{
        for(const [key,value] of Object.entries(style)){
          if(value===undefined)delete node.dataset[key];else node.dataset[key]=value;
        }
        node.style.setProperty('--field-tone',tone);select(node);
      }));
    }
    function setFolded(wrap:HTMLElement,folded:boolean){
      wrap.classList.toggle('sim-folded',folded);
      const fold=wrap.querySelector('.sim-fold')!;
      fold.setAttribute('aria-expanded',String(!folded));
      fold.setAttribute('aria-label',(folded?'Expand ':'Collapse ')+wrap.dataset.label);
    }
    function decorate(wrap:HTMLElement,caption:HTMLElement,name:string,title:string){
      const pref=layout.get(name);

      wrap.dataset.original=title;
      wrap.style.setProperty('--field-tone',pref?.color&&/^#[a-f0-9]{6}$/i.test(pref.color)?pref.color:color[title]??'#527099');
      if(pref?.width)wrap.dataset.width=pref.width;
      title=pref?.label||title;
      caption.textContent=title;
      wrap.dataset.field=name;
      if(pref?.custom)wrap.dataset.custom='true';
      wrap.dataset.label=title;
      const head=document.createElement('div');head.className='sim-field-head';
      caption.replaceWith(head);head.append(caption);
      const foldButton=button(head,icon('ChevronDown'),toggle,'sim-fold',title);
      function toggle(){
        const was=wrap.classList.contains('sim-folded');
        if(editing)remember(()=>setFolded(wrap,was),()=>setFolded(wrap,!was));
        setFolded(wrap,!was);
        if(editing)focusPart(wrap);
      }
      setFolded(wrap,!!pref?.collapsed);
      if(!editing)return;
      wrap.addEventListener('focusin',e=>{if(e.target===head||e.target instanceof HTMLTextAreaElement)select(wrap)});
      wrap.addEventListener('click',e=>{
        if(!(e.target as Element).closest('button,textarea,input,select,.sim-shot'))focusPart(wrap);
        else if(parts.single!==wrap)select(wrap);
      });
      head.tabIndex=0;foldButton.tabIndex=-1;
      head.draggable=true;
      head.title=pick('Drag to reorder · Delete to remove','拖动排序 · Delete 删除');
      head.onmousedown=e=>{if(!(e.target as Element).closest('button'))head.focus({preventScroll:true})};
      head.ondragstart=e=>{
        if(!e.dataTransfer)return;
        e.stopPropagation();dragged=wrap;select(wrap);
        e.dataTransfer.effectAllowed='move';
        e.dataTransfer.setData('application/x-sim-field',title);
      };
      head.ondragend=()=>{clearMarker();dragged=undefined};
      function side(e:DragEvent){
        const b=wrap.getBoundingClientRect(),a=dragged!.getBoundingClientRect();
        const sameLine=a.top<b.bottom&&a.bottom>b.top;
        return sameLine?e.clientX<b.left+b.width/2:e.clientY<b.top+b.height/2;
      }
      wrap.ondragover=e=>{
        if(!dragged||dragged.parentElement!==wrap.parentElement||dragged===wrap)return;
        e.preventDefault();e.stopPropagation();clearMarker();marker=wrap;
        wrap.dataset.insert=side(e)?'before':'after';
      };
      wrap.ondragleave=e=>{if(marker===wrap&&!wrap.contains(e.relatedTarget as Node|null))clearMarker()};
      wrap.ondrop=e=>{
        if(!dragged||dragged.parentElement!==wrap.parentElement||dragged===wrap)return;
        e.preventDefault();e.stopPropagation();
        rememberPosition(dragged);
        if(side(e))wrap.before(dragged);else wrap.after(dragged);
        clearMarker();dragged=undefined;syncSelection();
      };
      const remove=()=>removeParts([wrap]);
      const del=button(head,icon('Trash2'),remove,'sim-remove','Remove '+title);
      del.tabIndex=-1;
      del.addEventListener('click',e=>e.stopPropagation());
      del.setAttribute('aria-label','Remove '+title);
      head.onkeydown=e=>{
        if(e.target!==head)return;
        if(plainDelete(e))remove();
        else if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}
        else if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&['ArrowUp','ArrowDown'].includes(e.key)){
          const nodes=children(wrap.parentElement!).filter(n=>!n.hidden);
          const up=e.key==='ArrowUp',other=nodes[nodes.indexOf(wrap)+(up?-1:1)];
          if(other){rememberPosition(wrap);if(up)other.before(wrap);else other.after(wrap);syncSelection();head.focus()}
        }else return;
        e.preventDefault();e.stopPropagation();
      };
      wrap.hidden=!!pref?.removed;
    }
    const children=(parent:HTMLElement)=>Array.from(parent.querySelectorAll<HTMLElement>(':scope > .sim-field'));
    function titleOf(parent:HTMLElement){
      return parent.querySelector<HTMLElement>(parent===host?':scope > .sim-heading > span':':scope > .row > strong')!;
    }
    function setTitle(parent:HTMLElement,custom?:string){
      const h=titleOf(parent);
      if(custom!==undefined)parent.dataset.customTitle=custom;
      h.textContent=parent.dataset.customTitle||parent.dataset.defaultTitle||'';
      if(parent===host)h.parentElement!.dataset.label=h.textContent;
    }
    function initTools(){
      const tools=document.createElement('div');tools.className='sim-tools';
      tools.innerHTML='<strong>'+t('Tools')+'</strong><div class="sim-settings">'+
        '<strong>'+t('Properties')+'</strong>'+
        '<label>'+t('Name')+'<input maxlength="64" id="sim-name"></label>'+
        '<label>'+pick('Width','宽度')+'<select id="sim-width"><option value="">Auto</option>'+
        [2,3,4,6].map(n=>'<option value="'+n+'">'+Math.round(n/6*100)+'%</option>').join('')+'</select></label>'+
        '<div class="sim-palette" role="group" aria-label="Color"></div></div>';
      host.after(tools);
      const controls=document.createElement('span');controls.className='sim-history';
      tools.querySelector('strong')!.append(controls);
      function historyButton(direction:EditorCommands.Direction,label:string,hint:string){
        const btn=button(controls,icon('Undo2'),()=>replay(direction),'sim-'+direction,shortcutHints(hint));
        btn.setAttribute('aria-label',label);btn.disabled=true;
        btn.onmousedown=e=>e.preventDefault();
        return btn;
      }
      undoButton=historyButton('undo','Undo','Undo (Ctrl+Z)');
      redoButton=historyButton('redo','Redo','Redo (Ctrl+Y or Ctrl+Shift+Z)');
      host.addEventListener('focusout',history.separate);
      tools.addEventListener('focusout',history.separate);

      const library=document.createElement('div');library.className='sim-library';
      library.innerHTML='<div class="sim-new"><input maxlength="64" placeholder="'+pick('New Tag Name','新标签名称')+'" aria-label="New Tag Name"><button type="button" aria-label="Create Tag">'+icon('Plus')+'</button></div>'+
        '<details open><summary>TagLib</summary><div class="sim-options sim-custom"></div></details>';
      tools.querySelector('.sim-settings')!.before(library);
      const levels=document.createElement('div');levels.className='sim-levels';
      library.prepend(levels);
      for(const n of [1,2,3]){
        const [text,,tone]=tags['sec-h'+n]!;
        const b=button(levels,text,()=>{
          if(parts.single?.classList.contains('sim-heading'))applyLevel(parts.single,n);
        },'adcn-tag-btn',text);
        b.dataset.level=String(n);b.style.setProperty('--tone',tone);
        b.draggable=true;
        b.ondragstart=e=>e.dataTransfer?.setData('application/x-sim-level',String(n));
      }
      levels.insertAdjacentHTML('beforebegin','<strong>'+t('Headings')+'</strong>');
      function applyLevel(h:HTMLElement,n:number){
        if(!baseline.has(h))snapshot(h)();
        rememberStyle(h);h.dataset.level=String(n);h.style.setProperty('--field-tone',tones[n-1]!);applyFolds();select(h);
      }
      host.addEventListener('dragover',e=>{
        if(e.dataTransfer?.types.includes('application/x-sim-level')&&(e.target as Element).closest('.sim-heading'))e.preventDefault();
      });
      host.addEventListener('drop',e=>{
        const h=(e.target as Element).closest<HTMLElement>('.sim-heading');
        const n=Number(e.dataTransfer?.getData('application/x-sim-level'));
        if(h&&[1,2,3].includes(n)){e.preventDefault();e.stopPropagation();applyLevel(h,n)}
      });
      const custom=library.querySelector<HTMLElement>('.sim-custom')!;
      const draft=library.querySelector('input')!;
      type Template={title:string;color:string;width:string;allowImages?:boolean};
      const template=(title:string):Template=>({title,color:'#0070c0',width:''});
      const key=extensionKey('sim-taglib-v2',input.extensionName);
      const legacy=stored<(string|Template)[]>(extensionKey('sim-field-templates',input.extensionName),[]).map(x=>typeof x==='string'?template(x):x);
      const defaults=Object.entries(color).filter(([title])=>!legacy.some(x=>x.title===title)).map(([title,color])=>({
        title,color,width:['Design Variable','Comment','Outputs','Testbench Path'].includes(title)?'6':
          ['Process','VDD','Temperature'].includes(title)?'2':'3',
        allowImages:['Design Variable','Analysis','Outputs'].includes(title)
      }));
      const libraryDefaults=profile?[...profile.sections,profile.extras].flatMap(section=>section.map(([title,width,,images],i)=>({
        title,width:String(width),allowImages:!!images,color:tones[i%tones.length]!
      }))):defaults;
      let templates=stored<Template[]>(key,[...legacy,...libraryDefaults.filter(x=>!legacy.some(y=>y.title===x.title))]);
      let source:Template|undefined;
      function update(next:Template[]){
        if(!persist(key,next))return false;
        const previous=templates;
        function restore(list:Template[]){
          if(!persist(key,list))return false;
          templates=list;renderTemplates();cancelEdit();return true;
        }
        remember(()=>restore(previous),()=>restore(next));
        templates=next;renderTemplates();syncActions();return true;
      }
      function insert(parent:HTMLElement,style:Template,at?:HTMLElement,before=false,right=false){
        // Measure before moving any fields. A Simulation row has six grid tracks.
        const originalWidth=at?.dataset.width;
        const start=at&&!before?Math.round((at.getBoundingClientRect().left-parent.getBoundingClientRect().left)/Math.max(1,parent.getBoundingClientRect().width)*6):0;
        const remaining=6-start;
        const current=at?Number(fieldWidth(at)):0;
        let width=style.width;
        if(at&&!before){
          const free=remaining-current;
          if(right){
            if(free>=2)width=String(Math.min(Number(width)||free,free));
            else if(remaining>=4){
              const left=remaining===6?Math.min(4,current===6?3:current):2;
              at.dataset.width=String(left);width=String(remaining-left);
            }else{
              // Start a new pair when fewer than four tracks are available.
              at.dataset.width='4';width='2';
            }
          }else if(!width&&free>=2)width=String(free);
        }
        const {title}=style;
        let node=children(parent).find(x=>x.hidden&&x.dataset.label===title);
        const old=node&&{next:node.nextSibling,tone:node.style.getPropertyValue('--field-tone'),width:node.dataset.width,allow:node.dataset.allowImages,folded:node.classList.contains('sim-folded')};
        if(!node){
          field(parent,'custom-'+crypto.randomUUID(),title,pick('Text or Ctrl+V to paste a screenshot','文字或 Ctrl+V 粘贴截图'),true,true);
          node=parent.lastElementChild as HTMLElement;
          node.dataset.custom='true';
        }
        const inserted=node,pairedWidth=at?.dataset.width;
        // Restoring a slot from the palette creates a blank entry. Only Undo restores its old content.
        const slot=binding.get(inserted)!;
        const text=inserted.querySelector('textarea')!.value;
        const frames=Array.from(inserted.querySelectorAll<HTMLElement>('.sim-shot'));
        const removed=slot.items.splice(0);
        frames.forEach(frame=>frame.remove());
        slot.resetText?.('');
        remember(()=>{
          if(at)at.dataset.width=originalWidth??'';
          if(old){
            parent.insertBefore(inserted,old.next);inserted.hidden=true;
            inserted.dataset.width=old.width??'';inserted.dataset.allowImages=old.allow;
            inserted.style.setProperty('--field-tone',old.tone);
            slot.resetText?.(text);slot.items.push(...removed);inserted.append(...frames);
            setFolded(inserted,old.folded);
          }else inserted.remove();
          if(at)select(at);
        },()=>{
          if(at)at.dataset.width=pairedWidth??'';
          slot.items.length=0;frames.forEach(frame=>frame.remove());slot.resetText?.('');
          place();
        });
        const place=()=>{
          inserted.dataset.allowImages=String(style.allowImages??true);inserted.dataset.width=width;
          inserted.style.setProperty('--field-tone',style.color);
          if(at){if(before)at.before(inserted);else at.after(inserted)}
          else{
            const last=children(parent).filter(x=>x!==inserted).at(-1);
            if(last)last.after(inserted);
            else titleOf(parent).parentElement!.after(inserted);
          }
          inserted.hidden=false;
          applyFolds(inserted);
          setFolded(inserted,false);
          select(inserted);inserted.scrollIntoView({block:'nearest'});
        };
        place();
        node.querySelector<HTMLElement>('textarea,input')?.focus({preventScroll:true});
      }
      function menu(e:MouseEvent,items:[string,()=>void][],anchor?:HTMLElement){
        e.preventDefault();e.stopPropagation();
        const box=document.createElement('div');box.className='sim-tag-menu';box.popover='auto';tools.append(box);
        for(const [label,fn] of items)button(box,label,()=>{box.hidePopover();fn()});
        box.ontoggle=()=>{
          if(!box.matches(':popover-open')){box.remove();anchor?.setAttribute('aria-expanded','false')}
        };
        anchor?.setAttribute('aria-expanded','true');
        box.showPopover();
        const rect=anchor?.getBoundingClientRect();
        const x=rect?rect.right-box.offsetWidth:e.clientX,y=rect?rect.bottom+4:e.clientY;
        box.style.left=Math.max(4,Math.min(x,innerWidth-box.offsetWidth-6))+'px';
        box.style.top=Math.max(4,Math.min(y,innerHeight-box.offsetHeight-6))+'px';
        return box;
      }
      // A heading is a layout slot. Its fields and repeated groups stay in place.
      function setHeadingRemoved(h:HTMLElement,removed:boolean){
        h.hidden=removed;
        applyFolds();
        if(removed){
          h.classList.remove('sim-selected');
          if(parts.ids.has(h))clearPart();
          syncSelection();
        }else select(h);
      }
      function removeHeading(h:HTMLElement){removeParts([h])}
      const restore=button(library,'Restore Heading',()=>{},'outline sim-restore-heading');
      levels.after(restore);
      restore.onclick=e=>{
        const hidden=Array.from(host.querySelectorAll<HTMLElement>('.sim-heading[hidden]'));
        menu(e,hidden.map(h=>{
          const group=h.closest('.sim-group');
          const suffix=group&&groups.children.length>1?' · '+(Array.from(groups.children).indexOf(group)+1):'';
          return [h.dataset.label!+suffix,()=>{
            remember(()=>setHeadingRemoved(h,true),()=>setHeadingRemoved(h,false));
            setHeadingRemoved(h,false);
            applyFolds(h);h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
          }];
        }),restore);
      };
      host.addEventListener('keydown',e=>{
        if(!plainDelete(e)||!(e.target instanceof HTMLElement)||!e.target.matches('.sim-heading'))return;
        e.preventDefault();e.stopPropagation();removeHeading(e.target);
      });
      // Right-click must not focus another member and collapse a range before contextmenu.
      const partAt=(e:MouseEvent)=>(e.target as Element).closest<HTMLElement>('.sim-field,.sim-heading');
      const modified=(e:MouseEvent)=>e.ctrlKey||e.metaKey||e.shiftKey;
      host.addEventListener('mousedown',e=>{
        if(e.button===0&&modified(e)&&partAt(e)&&!(e.target as Element).closest('button,.sim-shot')){
          e.preventDefault();e.stopPropagation();return;
        }
        if(e.button!==2||parts.ids.size<2)return;
        const node=partAt(e);
        if(node&&parts.ids.has(node)){e.preventDefault();e.stopPropagation()}
      },true);
      host.addEventListener('click',e=>{
        if(!modified(e)||(e.target as Element).closest('button,.sim-shot'))return;
        const node=partAt(e);
        if(!node)return;
        e.preventDefault();e.stopPropagation();
        window.getSelection()?.removeAllRanges();
        const rows=visibleParts();
        parts.select(node,e.shiftKey,e.ctrlKey||e.metaKey,start=>{
          const a=rows.indexOf(start),b=rows.indexOf(node);
          return a<0||b<0?[]:rows.slice(Math.min(a,b),Math.max(a,b)+1);
        });
        const snapshot=parts.snapshot();
        const owner=parts.ids.has(node)?node:snapshot.ids.at(-1);
        if(owner)focusPart(owner,false);
        else if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
        parts.restore(snapshot,new Set(rows));paintParts();
      },true);
      host.addEventListener('contextmenu',e=>{
        const node=partAt(e);
        if(!node)return;
        const multiple=parts.ids.size>1&&parts.ids.has(node);
        if(!multiple)focusPart(node,false);
        const selected=parts.snapshot();
        const remove:[string,()=>void]=[t('Delete'),()=>removeParts(selected.ids,selected)];
        if(multiple||node.classList.contains('sim-heading')){
          const popup=menu(e,[remove]);
          popup.onmousedown=event=>event.preventDefault();
          return;
        }
        const popup=menu(e,[['Add to TagLib',()=>saveTemplate.click()],remove]);
        popup.querySelector('button')!.disabled=saveTemplate.disabled;
      });
      const sortKey=extensionKey('sim-taglib-sort',input.extensionName);
      const modes={manual:t('Manual Order'),asc:t('Name A–Z'),desc:t('Name Z–A')};
      let sort=stored<keyof typeof modes>(sortKey,'manual');
      const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
      const summary=library.querySelector('summary')!;
      const row=document.createElement('div');row.className='sim-lib-row';
      const details=summary.parentElement!;details.before(row);row.append(details);
      const trigger=button(row,'',()=>{},'sim-lib-sort','Sort TagLib');
      trigger.setAttribute('aria-label','Sort TagLib');
      trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');
      trigger.onclick=e=>{
        e.stopPropagation();e.preventDefault();
        const keys=Object.keys(modes) as (keyof typeof modes)[];
        const list=menu(e,keys.map(mode=>[modes[mode],()=>{
          if(mode!==sort&&persist(sortKey,mode)){sort=mode;renderTemplates()}
        }]),trigger);
        list.setAttribute('role','menu');
        list.querySelectorAll('button').forEach((b,i)=>{
          b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked',String(keys[i]===sort));
          if(keys[i]===sort)b.classList.add('sel');
        });
      };
      function renderTemplates(){
        showSortMode(trigger,sort,'Sort TagLib · '+modes[sort]);
        custom.replaceChildren();
        const ordered=sort==='manual'?templates:[...templates].sort((a,b)=>
          collator.compare(a.title,b.title)*(sort==='desc'?-1:1));
        ordered.forEach(style=>{
          const {title}=style;
          const tile=document.createElement('div');tile.className='sim-template';custom.append(tile);
          const item=button(tile,'',()=>{
            const anchor=parts.single?.classList.contains('sim-field')&&host.contains(parts.single)&&!parts.single.hidden?parts.single:undefined;
            const missing=Array.from(host.querySelectorAll<HTMLElement>('.sim-field[hidden]')).find(x=>x.dataset.label===title);
            insert(anchor?.parentElement??missing?.parentElement??host,style,anchor);
          });
          item.textContent=title;item.title=title;
          if(style.allowImages??true){
            const badge=document.createElement('span');badge.className='sim-image-badge';
            badge.title='Allows Images';badge.innerHTML=icon('Image');item.append(badge);
          }
          tile.style.setProperty('--field-tone',style.color);
          item.draggable=true;
          item.ondragstart=e=>{source=style;e.dataTransfer?.setData('application/x-sim-template',title)};
          item.ondragend=()=>{source=undefined;clearMarker()};
          item.ondragover=e=>{
            if(sort!=='manual'||!source||source===style)return;
            e.preventDefault();clearMarker();marker=tile;
            tile.dataset.insert=templates.indexOf(source)<templates.indexOf(style)?'after':'before';
          };
          item.ondragleave=e=>{if(marker===tile&&!tile.contains(e.relatedTarget as Node|null))clearMarker()};
          item.ondrop=e=>{
            if(sort!=='manual'||!source||source===style)return;
            e.preventDefault();
            const next=templates.filter(x=>x!==source);
            next.splice(templates.indexOf(style),0,source);
            source=undefined;clearMarker();update(next);
          };
          item.oncontextmenu=e=>menu(e,[
            [t('Properties'),()=>editTemplate(style)],
            [t('Delete'),()=>{if(update(templates.filter(x=>x!==style))&&editingStyle===style)cancelEdit()}]
          ]);
        });
      }
      function create(){
        const title=draft.value.trim();
        if(!title){draft.focus();return}
        if(!hasTemplate(title)){
          if(!update([template(title),...templates]))return;
        }
        library.querySelector('details')!.open=true;
        draft.value='';library.scrollTop=0;
      }
      library.querySelector<HTMLButtonElement>('.sim-new button')!.onclick=create;
      draft.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();create()}};
      renderTemplates();
      function destination(e:DragEvent){
        const target=e.target as HTMLElement;
        const parent=target.closest<HTMLElement>('.sim-analysis,.sim-group')??host;
        let at=target.closest<HTMLElement>('.sim-field');
        if(!at){
          // Use the nearest visible field when dropping in the grid gap.
          let best=Infinity;
          for(const node of children(parent)){
            if(node.hidden||!node.getClientRects().length)continue;
            const b=node.getBoundingClientRect();
            const distance=Math.hypot(Math.max(b.left-e.clientX,0,e.clientX-b.right),Math.max(b.top-e.clientY,0,e.clientY-b.bottom));
            if(distance<best){best=distance;at=node}
          }
        }
        if(!at)return {parent,at:undefined,before:false,right:false};
        const rect=at.getBoundingClientRect();
        const right=e.clientY>=rect.top&&e.clientY<=rect.bottom&&
          e.clientX>=rect.left+rect.width*(rect.width < parent.clientWidth * .8 ? .5 : .75);
        const before=!right&&(e.clientY<rect.top||e.clientY<=rect.bottom&&
          (rect.width<parent.clientWidth*.8?e.clientX<rect.left+rect.width/2:e.clientY<rect.top+rect.height/2));
        return {parent,at,before,right};
      }
      host.addEventListener('dragover',e=>{
        if(!source)return;
        e.preventDefault();e.stopPropagation();
        const {parent,at,before,right}=destination(e);
        if(e.dataTransfer)e.dataTransfer.dropEffect='copy';
        clearMarker();marker=at??parent;
        marker.dataset.insert=right?'right':before?'before':'after';
      },true);
      host.addEventListener('drop',e=>{
        if(!source)return;
        e.preventDefault();e.stopPropagation();
        const {parent,at,before,right}=destination(e);
        const style=source;source=undefined;clearMarker();
        insert(parent,style,at,before,right);
      },true);

      const name=tools.querySelector<HTMLInputElement>('#sim-name')!;
      const width=tools.querySelector<HTMLSelectElement>('#sim-width')!;
      const fieldWidth=ExtensionDraft.fieldWidth;
      const palette=tools.querySelector<HTMLElement>('.sim-palette')!;
      const settings=tools.querySelector<HTMLElement>('.sim-settings')!;
      const allow=document.createElement('input');allow.type='checkbox';allow.id='sim-allow-images';
      const check=document.createElement('label');check.className='sim-check';check.append(allow,' '+pick('Allow Images','允许添加图片'));settings.append(check);
      allow.onchange=()=>{if(parts.single){rememberStyle(parts.single);parts.single.dataset.allowImages=String(allow.checked);syncActions();returnPartFocus()}};
      let editingStyle:Template|undefined;
      const saveTemplate=button(settings,'Add to TagLib',()=>{
        if(!parts.single||!parts.single.classList.contains('sim-field'))return;
        const style={title:parts.single.dataset.label!,color:parts.single.style.getPropertyValue('--field-tone'),width:fieldWidth(parts.single),allowImages:allow.checked};
        if(hasTemplate(style.title)||!update([style,...templates]))return;
        library.querySelector('details')!.open=true;
        library.scrollTop=0;
        tip(pick('Saved to TagLib','已保存到 TagLib'));
      },'outline sim-save-template');
      const hasTemplate=(label:string,except?:Template)=>templates.some(x=>x!==except&&x.title.trim().toLowerCase()===label.trim().toLowerCase());
      // Compare only editable properties. Typing content, folding or moving a tag is not a property edit.
      type Shot=NonNullable<Input['screenshots']>[number];
      const baseline=new WeakMap<HTMLElement,string>();
      const imageBaseline=new WeakMap<Shot,string>();
      const imageState=(shot:Shot)=>JSON.stringify([shot.alignment??'center',shot.size]);
      const defaultImageState=JSON.stringify(['center',null]);
      const properties=(node:HTMLElement)=>JSON.stringify([node.dataset.label,node.dataset.level,
        node.style.getPropertyValue('--field-tone'),fieldWidth(node),node.dataset.allowImages]);
      function snapshot(node:HTMLElement){
        const value=properties(node);
        const images=binding.get(node)?.items.map(shot=>[shot,imageState(shot)] as const)??[];
        return ()=>{
          baseline.set(node,value);
          for(const [shot,state] of images)imageBaseline.set(shot,state);
        };
      }
      function dirty(node:HTMLElement){
        if(!baseline.has(node))snapshot(node)();
        if(baseline.get(node)!==properties(node))return true;
        return binding.get(node)?.items.some(shot=>(imageBaseline.get(shot)??defaultImageState)!==imageState(shot))??false;
      }
      let saving=false,feedbackTimer=0;
      let lastSaved:HTMLElement|undefined;
      const saveOne=button(settings,'Save Tag',async()=>{
        if(!parts.single||!commitTag||saveOne.disabled)return;
        const target=parts.single,markSaved=snapshot(target);
        clearTimeout(feedbackTimer);saving=true;saveOne.textContent='Saving…';saveOne.disabled=true;
        try{
          if(await commitTag(session,target)){
            markSaved();lastSaved=target;
            saveOne.textContent='Tag Saved';
            clearTimeout(feedbackTimer);
            feedbackTimer=window.setTimeout(()=>{saveOne.textContent='Save Tag'},1400);
          }
        }catch{tip('Could not save the selected tag.')}
        finally{saving=false;syncActions()}
      },'solid sim-save-one');
      syncActions=()=>{
        const node=parts.single&&host.contains(parts.single)&&!parts.single.hidden?parts.single:undefined;
        const modified=!!node&&dirty(node);
        saveOne.disabled=saving||!modified;
        if(!saving&&(modified||lastSaved!==node||saveOne.textContent==='Saving…'))saveOne.textContent='Save Tag';
        saveTemplate.disabled=!node||!node.classList.contains('sim-field')||hasTemplate(node.dataset.label??'');
      };
      for(const node of host.querySelectorAll<HTMLElement>('.sim-heading,.sim-field'))snapshot(node)();
      const pair=document.createElement('div');pair.className='sim-tag-actions';
      pair.append(saveTemplate,saveOne);settings.append(pair);
      const actions=document.createElement('div');actions.className='row sim-template-actions';settings.append(actions);
      function cancelEdit(){editingStyle=undefined;sync()}
      let draftColor='';
      function editTemplate(style:Template){
        clearPart();
        editingStyle=style;draftColor=style.color;
        name.value=style.title;width.value=style.width;allow.checked=style.allowImages??true;
        sync();name.focus();name.select();
      }
      button(actions,t('Cancel'),cancelEdit,'outline');
      button(actions,t('Save'),()=>{
        const title=name.value.trim();
        if(!title||hasTemplate(title,editingStyle)){name.focus();tip('Enter a unique tag name.');return}
        const next={title,color:draftColor,width:width.value,allowImages:allow.checked};
        if(update(templates.map(x=>x===editingStyle?next:x)))cancelEdit();
      },'solid');
      host.addEventListener('click',e=>{
        if(!(e.target as Element).closest('.sim-field,.sim-heading,button')){
          clearPart();
        }
      });
      function sync(){
        restore.hidden=!host.querySelector('.sim-heading[hidden]');
        if(parts.single)editingStyle=undefined;
        const current=parts.single&&host.contains(parts.single)&&!parts.single.hidden?parts.single:undefined;
        const heading=current?.classList.contains('sim-heading')??false;
        for(const b of levels.querySelectorAll('button'))b.setAttribute('aria-pressed',String(heading&&b.dataset.level===current?.dataset.level));
        settings.hidden=!current&&!editingStyle;
        settings.querySelector('strong')!.textContent=editingStyle?'TagLib · '+t('Properties'):t('Properties');
        actions.hidden=!editingStyle;
        width.parentElement!.hidden=check.hidden=heading;
        syncActions();
        saveTemplate.hidden=heading||!!editingStyle;saveOne.hidden=!!editingStyle;
        if(current){
          allow.checked=current.dataset.allowImages==='true';
          name.value=current.dataset.label??'';
          width.value=fieldWidth(current);
        }
        palette.querySelectorAll('button').forEach(b=>{
          b.setAttribute('aria-pressed',String(b.dataset.color===(editingStyle?draftColor:current?.style.getPropertyValue('--field-tone'))));
        });
      }
      name.oninput=()=>{
        if(!parts.single)return;
        const title=name.value.trim()||parts.single.dataset.original!;
        const node=parts.single,old=node.dataset.label!;
        if(old!==title)remember(()=>{select(node);rename(old)},()=>{select(node);rename(title)},node);
        rename(title);syncActions();
      };
      function rename(title:string){
        if(!parts.single)return;
        parts.single.dataset.label=title;
        if(parts.single.classList.contains('sim-heading')){
          parts.single.querySelector('span')!.textContent=title;
          if(parts.single.dataset.original==='Testpath'){host.dataset.customTitle=title}
          return;
        }
        parts.single.querySelector('label')!.textContent=title;
        parts.single.querySelector('textarea,input')!.setAttribute('aria-label',title);
        parts.single.querySelector('.sim-remove')!.setAttribute('aria-label','Remove '+title);

      };
      width.onchange=()=>{if(parts.single){rememberStyle(parts.single);parts.single.dataset.width=width.value;width.value=fieldWidth(parts.single);syncActions();returnPartFocus()}};
      for(const [colorName,hex] of standardColors){
        const swatch=button(palette,'',()=>{
          if(editingStyle){draftColor=hex;sync()}else if(parts.single){rememberStyle(parts.single);parts.single.style.setProperty('--field-tone',hex);sync();returnPartFocus()}
        },'',t(colorName));
        swatch.dataset.color=hex;swatch.style.setProperty('--swatch',hex);
        swatch.setAttribute('aria-label',t(colorName));
      }
      syncSelection=sync;
      const dispatch=EditorInput.nestedHandler({
        host,state:parts,name,visible:visibleParts,paint:paintParts,focus:focusPart,
        remove:removeParts,replay,save:()=>editorFocus.nested()?.save?.(),
        localUndo:target=>!!target.closest('.sim-new,.sim-layout-editor,.sim-dims')||!!editingStyle&&target===name,
        isHeader:target=>target.matches('.sim-field-head,.sim-heading'),
        edit:current=>{
          if(current.classList.contains('sim-heading')){enterField(name);name.select();return}
          const field=current.querySelector('textarea');
          if(current.classList.contains('sim-folded'))current.querySelector<HTMLButtonElement>('.sim-fold')?.click();
          if(field)enterField(field);
        }
      });
      editorFocus.attach({host,state:parts,dispatch});
      panelFooter.prepend(extensionMode);

      sync();
    }

    function orderFields(parent:HTMLElement,owner:string){
      parent.dataset.owner=owner;
      for(const entry of layout.values()){
        if(entry.custom?.owner===owner&&entry.key.startsWith('custom-'))
          field(parent,entry.key,entry.label||'Text',pick('Text or Ctrl+V to paste a screenshot','文字或 Ctrl+V 粘贴截图'),true,true);
      }
      const nodes=children(parent);
      const rank=(el:HTMLElement)=>layout.get(el.dataset.field!)?.index??Infinity;
      if(nodes.length&&layout.size){
        const anchor=nodes.at(-1)!.nextSibling;
        nodes.sort((a,b)=>rank(a)-rank(b)).forEach(el=>parent.insertBefore(el,anchor));
      }
      const savedTitle=layout.get(nodes[0]?.dataset.field??'')?.title;
      if(parent===host)parent.dataset.defaultTitle='Testpath';
      if(savedTitle||parent===host)setTitle(parent,savedTitle??parent.dataset.customTitle??'');
    }

    // Folding only affects presentation. The hidden flag denotes a deleted field.
    function applyFolds(reveal?:HTMLElement){
      // Each repeated Interactive starts at the same outline depth. Its Analyses
      // heading may be a peer or an ancestor, even though it lives inside the grid.
      function walk(parent:HTMLElement,collapsed:HTMLElement[]){
        for(const node of Array.from(parent.children) as HTMLElement[]){
          if(node.classList.contains('sim-groups')){
            for(const group of Array.from(node.children))walk(group as HTMLElement,[...collapsed]);
            continue;
          }
          if(!node.matches('.sim-heading,.sim-field,.sim-caption,.sim-list'))continue;
          if(node.hidden)continue;
          const level=Number(node.dataset.level);
          if(level){
            while(collapsed.length&&Number(collapsed.at(-1)!.dataset.level)>=level)collapsed.pop();
          }
          if(reveal&&(node===reveal||node.contains(reveal))){
            for(const h of collapsed)h.setAttribute('aria-expanded','true');
          }
          node.classList.toggle('sim-fold-hidden',collapsed.length>0);
          if(level&&node.getAttribute('aria-expanded')==='false')collapsed.push(node);
        }
      }
      walk(host,[]);
      if(reveal)walk(host,[]);
      if([...parts.ids].some(n=>n.closest('[hidden],.sim-fold-hidden')))clearPart();
    }
    function section(title:string,parent=host,key=title){
      const h=document.createElement('div');h.className='wide sim-heading';
      const saved=input.headings?.[key],caption=document.createElement('span');
      h.hidden=!!saved?.removed;
      h.dataset.headingKey=key;h.dataset.original=title;h.dataset.label=saved?.title||title;
      const level=saved?.level??(title==='Analyses'?2:1);
      h.dataset.level=String(level);
      h.style.setProperty('--field-tone',saved?.color||tones[level-1]!);
      caption.textContent=h.dataset.label;h.append(caption);parent.append(h);
      h.setAttribute('aria-expanded','true');
      caption.title=pick('Double-click to collapse or expand','双击折叠或展开');
      h.ondblclick=e=>{
        e.stopPropagation();
        if(e.ctrlKey||e.shiftKey||e.metaKey||(e.target as Element).closest('button'))return;
        e.preventDefault();
        h.setAttribute('aria-expanded',String(h.getAttribute('aria-expanded')==='false'));
        applyFolds();
      };
      if(editing){
        h.tabIndex=0;
        h.onfocus=()=>select(h);
        h.onclick=e=>{if(!(e.target as Element).closest('button'))focusPart(h)};
        h.onkeydown=e=>{if(e.target===h&&e.key==='Enter'){e.preventDefault();select(h)}};
      }
      return h;
    }
    function field(parent:HTMLElement,name:string,label:string,hint='',wide=false,paste=false){
      if(!editing&&layout.get(name)?.title)parent.dataset.customTitle=layout.get(name)!.title;
      if(!editing&&layout.get(name)?.removed)return;
      const value=fields[name]??'';
      const wrap=document.createElement('div');wrap.className='sim-field'+(wide?' wide':'');parent.append(wrap);
      const caption=document.createElement('label');caption.textContent=label;wrap.append(caption);
      const items=(input.screenshots??[]).filter(x=>x.key===name).map(x=>({...x}));
      wrap.dataset.allowImages=String(layout.get(name)?.allowImages??(paste||items.length>0));
      binding.set(wrap,{name,items});
      decorate(wrap,caption,name,label);
      if(editing){
        const control=document.createElement('textarea');
        control.value=value;control.placeholder=profileCatalog.find(x=>x[0]===wrap.dataset.label)?.[2]??hint;control.name=name;
        control.rows=1;control.tabIndex=-1;
        EditorFocus.selectBeforeEdit(control,()=>focusPart(wrap,false));
        let previous=control.value;
        binding.get(wrap)!.resetText=text=>{previous=control.value=text};
        control.addEventListener('input',()=>{
          if(previous===control.value)return;
          const old=previous;previous=control.value;
          const next=previous;
          // Text history does not own focus. Only structural changes restore a selection.
          const restore=(value:string)=>{control.value=previous=value};
          remember(()=>restore(old),()=>restore(next),control);
        });
        control.setAttribute('aria-label',wrap.dataset.label!);wrap.append(control);
        {
          control.onpaste=e=>{
            if(wrap.dataset.allowImages!=='true')return;
            const file=Array.from(e.clipboardData?.files??[]).find(f=>f.type==='image/png'||f.type==='image/jpeg'||f.type==='image/svg+xml');
            if(!file)return;
            e.preventDefault();
            const task=extensionScreenshot(file).then(source=>{
              if(!wrap.isConnected)return;
              const item={key:name,source};
              items.push(item);const frame=preview(item,new Blob([new Uint8Array(source)],{type:'image/png'}));
              remember(()=>{items.splice(items.indexOf(item),1);frame.remove();select(wrap)},
                ()=>{items.push(item);wrap.append(frame);select(wrap)});
            }).catch(()=>tip('Could not read the screenshot.'));
            pending.add(task);void task.finally(()=>pending.delete(task));
          };
        }
      }else{
        if(!value&&!items.length){wrap.remove();return}
        const text=document.createElement('div');text.textContent=value;wrap.append(text);
      }
      function preview(item:typeof items[number],file?:Blob){
        const frame=document.createElement('div');frame.className='sim-shot';wrap.append(frame);
        frame.dataset.align=item.alignment??'center';
        const holder=document.createElement('div');frame.append(holder);
        holder.className='sim-photo';
        const ready=(img:HTMLImageElement)=>{
          if(item.size){img.style.width=item.size.widthPx+'px';img.style.aspectRatio=item.size.widthPx+' / '+item.size.heightPx}
          holder.replaceChildren(img);
          if(frame.hasAttribute('data-open'))img.click();
        };
        if(editing)holder.onclick=e=>{
          e.stopPropagation();
          const img=holder.querySelector('img');
          if(!img||e.target!==img)return;
          focusPart(wrap,false);
          select(wrap);
          const tools=details.querySelector<HTMLElement>('.sim-settings')!;
          closeImage=imageControls(tools,frame,img,item,remember,syncActions);
          tools.lastElementChild?.scrollIntoView({block:'nearest'});
        };
        if(file){
          const image=new Image(),url=URL.createObjectURL(file);
          image.onload=()=>{URL.revokeObjectURL(url);ready(image)};image.onerror=()=>URL.revokeObjectURL(url);image.src=url;
        }else if(block&&currentState?.activeDocumentId){
          holder.textContent=t('Image unavailable');
          void loadImage(holder,currentState.activeDocumentId,block.id+'~shot'+item.source,ready);
        }
        if(editing)button(frame,'×',()=>{
          const index=items.indexOf(item),next=frame.nextSibling;
          remember(()=>{items.splice(index,0,item);wrap.insertBefore(frame,next);select(wrap)},
            ()=>{items.splice(index,1);frame.remove();select(wrap)});
          resetImage();items.splice(index,1);frame.remove();
        },'outline','Remove Screenshot');
        return frame;
      }
      items.forEach(item=>preview(item));
    }
    if(!block&&!Object.hasOwn(fields,'View'))fields.View='maestro';
    const pathHeader=section('Testpath');
    if(input.headings?.Testpath)host.dataset.customTitle=pathHeader.dataset.label;
    field(host,'Module','Module','OTA');field(host,'Library','Library','analogLib');
    field(host,'Test','Testbench Path','lib / tb_ota / schematic',true);
    field(host,'View','Cellview','maestro');field(host,'Config','Config','config');
    orderFields(host,'Module');
    const hint=pick('Text or Ctrl+V to paste a screenshot','输入文字或按 Ctrl+V 粘贴截图');
    const header=section('Interactive');
    const groups=document.createElement('div');groups.className='wide sim-groups';host.append(groups);
    const syncRemovals=()=>Array.from(groups.children).forEach(g=>{
      const remove=g.querySelector<HTMLButtonElement>('.remove-interactive');
      if(remove)remove.hidden=groups.children.length===1;
    });
    // Stable draft keys keep partial saves independent of unsaved removals and renumbering.
    const groupLabel=specialized===layoutProfile?'Routing Group':specialized===specProfile?'Condition Set':specialized?'Reproduction':'Interactive';
    let lastGroup=0;
    function interactive(n:number){
      const added=!n;
      if(added)n=lastGroup+1;
      lastGroup=n;
      const prefix=n===1?'':'Interactive '+n+' · ';
      const group=document.createElement('div');group.className='sim-group';groups.append(group);
      const heading=document.createElement('div');heading.className='wide row sim-caption';heading.append(document.createElement('strong'));group.append(heading);
      if(editing)button(heading,'×',()=>{rememberPosition(group);group.remove();syncRemovals();syncSelection()},'outline remove-interactive','Remove '+groupLabel);
      if(added)seedGroup(1,prefix);
      field(group,prefix+'Comment','Comment','',true);
      field(group,prefix+'Corner','Process','TT');
      field(group,prefix+'Supply','VDD','1.8 V');
      field(group,prefix+'Temperature','Temperature','27 °C');
      field(group,prefix+'Variables','Design Variable',hint,true,true);
      orderFields(group,prefix+'Corner');
      const header=section('Analyses',group,prefix+'Analyses');
      if(added&&specialized){
        header.dataset.label=specialized.titles[2];
        header.querySelector('span')!.textContent=specialized.titles[2];
      }
      const resultLabel=specialized===layoutProfile?'Extraction':specialized===specProfile?'Result':specialized?'Fix':'Analysis';
      const list=document.createElement('div');list.className='wide sim-list';group.append(list);
      let lastAnalysis=0;
      function add(i:number){
        const fresh=!i;
        if(fresh)i=lastAnalysis+1;
        lastAnalysis=i;
        const card=document.createElement('div');card.className='sim-analysis';list.append(card);
        const head=document.createElement('div');head.className='wide row sim-caption';head.append(document.createElement('strong'));card.append(head);
        if(editing)button(head,'×',()=>{rememberPosition(card);card.remove();syncSelection()},'outline','Remove '+resultLabel);
        if(fresh||added)seedGroup(2,prefix,i);
        field(card,prefix+'Analysis '+i,'Analysis',hint,false,true);
        field(card,prefix+'Run Options '+i,'Run Options','stop=10u maxstep=1n');
        field(card,prefix+'Outputs '+i,'Outputs',hint,true,true);
        orderFields(card,prefix+'Analysis '+i);
        if(fresh){
          remember(()=>{card.remove();lastAnalysis--},()=>{list.append(card);lastAnalysis++});
          card.querySelector<HTMLTextAreaElement>('.sim-field:not([hidden]) textarea')?.focus();
          card.scrollIntoView({block:'nearest'});
        }
      }
      if(editing)button(header,'+',()=>{header.setAttribute('aria-expanded','true');applyFolds();add(0)},'outline','Add '+resultLabel).setAttribute('aria-label','Add '+resultLabel);
      if(added&&specialized)add(1);
      else for(let i=1;Object.hasOwn(fields,prefix+'Analysis '+i);i++)add(i);
      if(added){remember(()=>{group.remove();lastGroup--},()=>{groups.append(group);lastGroup++});syncRemovals();syncSelection();group.scrollIntoView({block:'nearest'})}
    }
    if(editing)button(header,'+',()=>{header.setAttribute('aria-expanded','true');applyFolds();interactive(0)},'outline','Add '+groupLabel).setAttribute('aria-label','Add '+groupLabel);
    if(!Object.hasOwn(fields,'Analysis 1')&&(fields.Analyses||fields.Options||fields.Outputs)){
      fields['Analysis 1']=fields.Analyses||'';fields['Run Options 1']=fields.Options||'';fields['Outputs 1']=fields.Outputs||'';
    }
    interactive(1);
    for(let n=2;Object.hasOwn(fields,'Interactive '+n+' · Corner');n++)interactive(n);
    syncRemovals();
    if(!editing&&fields.Conclusion)field(host,'Conclusion','Conclusion','',true);
    if(!editing)return;
    const session=ExtensionDraft.create(host,groups,input,!!block,binding,pending);
    initTools();
    return session;
  }

  type SimulationLayout={name:string;headings:Input['headings'];fields:NonNullable<Input['fieldLayout']>};
  function simulationTemplates(form:HTMLElement,key:string,layouts:SimulationLayout[],
      collect:ExtensionDraft.Session['collect']){
    const editor=document.createElement('div');editor.className='sim-layout-editor';editor.popover='auto';
    const save=button(panelFooter,'Save as Template',()=>{},'outline sim-save-layout');
    save.popoverTargetElement=editor;
    closePanel.after(save);
    editor.ontoggle=()=>{
      if(!editor.matches(':popover-open'))return;
      const rect=save.getBoundingClientRect();
      editor.style.left=Math.max(8,Math.min(rect.left+(rect.width-editor.offsetWidth)/2,innerWidth-editor.offsetWidth-8))+'px';
      editor.style.top=Math.max(8,rect.top-editor.offsetHeight-8)+'px';
      commit.textContent='Save Template';name.focus();name.select();
    };
    const name=document.createElement('input');name.maxLength=64;name.placeholder='Template Name';name.setAttribute('aria-label',name.placeholder);
    editor.append(name);
    const commit=button(editor,'Save Template',async()=>{
      const title=name.value.trim();
      if(!title){name.focus();return}
      if(layouts.some(x=>x.name===title)&&commit.textContent!=='Overwrite'){commit.textContent='Overwrite';return}
      const {headings,fieldLayout}=await collect();
      if(!form.isConnected)return;
      // Keep built-in removal markers so deleted defaults stay absent. Never store field contents or images.
      const fields=fieldLayout.filter(x=>!x.custom||!x.removed);
      const next=[{name:title,headings,fields},...layouts.filter(x=>x.name!==title)];
      if(!persist(key,next))return;
      layouts=next;editor.hidePopover();name.value='';commit.textContent='Save Template';
      save.textContent='Template Saved';setTimeout(()=>{save.textContent='Save as Template'},1800);
    },'outline');
    name.oninput=()=>{commit.textContent='Save Template'};
    name.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commit.click()}
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();editor.hidePopover();save.focus()}
    };
    closePanel.before(editor);
  }

  function recordForm(section:string,input:Input,index?:number,block?:ViewBlock){
    if(isBrowseMode())return;
    const layoutKey=extensionKey('simulation-layouts-v1',input.extensionName);
    const layouts=input.type==='sim'?stored<SimulationLayout[]>(layoutKey,[]):[];
    // Newest saved layout comes first. Editing an existing record always uses its own data.
    const profile=profileFor(input.extensionName);
    const layout=!block?layouts[0]??(profile?profileLayout(profile):undefined):undefined;
    if(layout){
      input={type:'sim',extensionName:input.extensionName,headings:layout.headings,fieldLayout:layout.fields,
        fields:Object.fromEntries(layout.fields.map(item=>[item.key,'']))};
    }
    if(!block&&input.type==='sim'){
      const key=input.extensionName||'Simulation';
      const style=extensionStyle(key);
      if(JSON.stringify(style)!==JSON.stringify(defaultStyle(key)))input={...input,extensionStyle:style};
    }
    const {type,fields}=input;
    const form=document.createElement('form');form.className='ic-fields';
    showPanel(input.extensionStyle?.name||input.extensionName||labelFor(type),'');
    details.append(form);
    const gate=EditorCommands.saveGate();
    let origin=panelReturn;
    function commitRecordView(result:ActionResult,updated:ViewBlock|undefined,close:boolean){
      const after=updated&&type==='sim'?tagPoint(result.state,updated.id):undefined;
      if(!commitEdit(result,after?origin:undefined,{
        prepare:()=>{
          if(!block)revealInsertion(result.state,section);
          if(close)panel.close();
        },after
      },origin?.doc))return false;
      if(after)origin=after;
      return true;
    }
    async function writeRecord<T>(commit:()=>Promise<T>){
      return gate.run(async()=>{
        if(type==='sim')details.inert=form.inert=true;
        try{return await commit()}
        catch{tip('Could not save the record. Your edits are still open.')}
        finally{if(type==='sim')details.inert=form.inert=false}
      });
    }
    const editor=type==='sim'?simulationPanel(form,input,block,true,(session,target)=>
      writeRecord(()=>session.saveSelected(target,async draft=>{
        const before=new Set(currentState?.sections.find(x=>x.id===section)?.blocks.map(x=>x.id));
        if(!await draftsReady()||!form.isConnected||!panel.open)return;
        const result=await api.ic({action:'record',section,index,block:block?.id,input:{...draft,extensionName:input.extensionName,extensionStyle:input.extensionStyle},browse:false});
        if(!result.ok){tip(result.message??'Could not save tag.');return}
        const blocks=result.state.sections.find(x=>x.id===section)?.blocks;
        const updated=blocks?.find(x=>block?x.id===block.id:!before.has(x.id)&&x.record?.type==='sim');
        if(!commitRecordView(result,updated,false))return;
        if(!updated?.record){tip('Reopen Simulation to continue editing.');panel.close();return}
        block=updated;
        return updated.record;
      }))):undefined;
    const keys=editor?[]:type==='custom'?Object.keys(fields):schema[type]!;
    const ade=['sim','spec','pvt'].includes(type);
    if(ade)form.classList.add('ade-editor');
    for(const key of keys){
      if(key==='Results'){
        const box=document.createElement('div');box.className='wide pvt-grid';
        box.innerHTML=pick('<p>Paste six Excel columns or paste measured values into Value. Leave unused limits empty.</p>','<p>可粘贴 Excel 六列数据，或仅在实测值列粘贴结果。</p>')+
          '<table><thead><tr>'+pick(['Parameter','Unit','Min','Max','Value','Corner'].map(x=>'<th>'+x+'</th>').join(''),['参数','单位','最小值','最大值','实测值','工艺角'].map(x=>'<th>'+x+'</th>').join(''))+'</tr></thead><tbody></tbody></table>';
        const body=box.querySelector('tbody')!;
        function row(values:string[]=[]){
          const tr=body.insertRow();
          for(let i=0;i<6;i++){
            const cell=document.createElement('input');cell.value=values[i]??'';
            cell.onpaste=e=>{
              const t=e.clipboardData?.getData('text/plain')??'';
              if(!/[\t\n]/.test(t))return;
              e.preventDefault();
              const lines=t.replace(/\r/g,'').replace(/\n+$/,'').split('\n').map(x=>x.split('\t'));
              if(lines[0]?.[0]?.toLowerCase()==='parameter')lines.shift();
              if(lines.some(v=>v.length+i>6)){tip('Paste within the six result columns.');return}
              const start=tr.sectionRowIndex;
              lines.forEach((v,j)=>{
                if(!body.rows[start+j])row();
                v.forEach((x,k)=>body.rows[start+j]!.cells[i+k]!.querySelector('input')!.value=x);
              });
            };
            tr.insertCell().append(cell);
          }
          button(tr.insertCell(),'×',()=>tr.remove(),'',pick('Remove result','移除此行'));
        }
        if(fields.Results)fields.Results.split('\n').forEach(line=>row(line.split('\t')));else row();
        button(box,pick('+ Result','+ 添加结果'),()=>row(),'outline');
        cornerSweep(form,body,row);form.append(box);continue;
      }
      const label=document.createElement('label');
      label.textContent=key==='Result'?pick('Result path','结果路径'):key==='Planned'?pick('Planned points','计划点数'):key==='Notes'&&type==='pvt'?pick('Notes / linked script','备注 / 关联脚本'):key;
      const wide=['Expression','Conclusion','Path','Result','Notes','Symptoms','Fix','Verification','Cause','Purpose','Text'].includes(key);
      if(wide)label.className='wide';
      const field=document.createElement(key==='Language'||key==='Status'?'select':wide&&!['Path','Result'].includes(key)?'textarea':'input');
      if(ade)adeField(form,type,key,label,field);
      field.name=key;
      if(key==='Language')field.innerHTML=languageOptions('python');
      if(key==='Status')field.innerHTML=['Open','Investigating','Resolved','Verified'].map(v=>'<option value="'+v+'">'+esc(t(v))+'</option>').join('');
      if(fields[key]!==undefined&&(!(field instanceof HTMLSelectElement)||fields[key]))field.value=fields[key]!;
      if(field instanceof HTMLInputElement&&key==='Path')field.placeholder=pick('Windows or Linux path · text only','Windows 或 Linux 路径 · 纯文本保存');
      label.append(field);form.append(label);
    }
    const actions=panelActions();
    const commitRecord=async(browse=false)=>{
      const values:Record<string,string>=Object.create(null);
      const simulation=await editor?.collect(values);
      if(!editor)form.querySelectorAll<HTMLInputElement>('input[name],textarea[name],select[name]').forEach(field=>values[field.name]=field.value);
      if(ade&&!form.reportValidity())return;
      if(type==='spec'&&!values.Parameter?.trim()){tip('Enter an output name.');return}
      if(type==='pvt')values.Results=Array.from(form.querySelectorAll('tbody tr')).map(tr=>Array.from(tr.querySelectorAll('input')).map(el=>el.value).join('\t')).filter(line=>line.trim()).join('\n');
      if(!browse&&['file','script'].includes(type)&&!values.Path?.trim()){tip('Enter a path or import a file.');return}
      if(!await draftsReady())return;
      const result=await api.ic({action:'record',section,index,block:block?.id,input:{type,fields:values,...simulation,extensionName:input.extensionName,extensionStyle:input.extensionStyle},browse});
      if(result.code==='CANCELED')return;
      if(!result.ok){tip(result.message??'Check input.');return}
      const updated=block??result.state.sections.find(s=>s.id===section)?.blocks.at(index??-1);
      if(commitRecordView(result,updated,true)&&!block&&type==='sim')block=updated;
    };
    const save=(browse=false)=>writeRecord(()=>commitRecord(browse));
    if(editor){
      simulationTemplates(form,layoutKey,layouts,editor.collect);
      const prompt=document.createElement('dialog');prompt.className='extension-confirm';
      prompt.innerHTML='<h2>Unsaved Changes</h2><p>Save your changes before closing?</p><div class="actions"></div>';
      panel.append(prompt);
      const row=prompt.querySelector<HTMLElement>('.actions')!;
      button(row,'Keep Editing',()=>prompt.close(),'outline');
      button(row,'Discard',()=>{prompt.close();panel.close()},'outline');
      button(row,t('Save'),()=>{prompt.close();void save()},'solid');
      function requestClose(){
        if(gate.busy||prompt.open)return;
        if(!editor!.hasChanges()){panel.close();return}
        prompt.showModal();
      }
      const handleCancel=(e:Event)=>{
        if(e.target!==panel)return;
        e.preventDefault();requestClose();
      };
      const handleClose=(e:Event)=>{
        e.preventDefault();e.stopImmediatePropagation();requestClose();
      };
      const child=editorFocus.nested();
      if(child?.host===form)child.save=()=>void save();
      const session=new AbortController();
      const options={capture:true,signal:session.signal};
      closePanel.addEventListener('click',handleClose,options);
      panel.addEventListener('cancel',handleCancel,options);
      panel.addEventListener('close',()=>{
        session.abort();
        prompt.remove();
      },{once:true});
    }
    if(type==='sim'){
      const initial=panelReturn;
      if(block)clearSelection();
      // Save Tag also commits a record. Discard only drops subsequent edits.
      panel.addEventListener('close',()=>{
        if(panelReturn===initial)resumePanel(origin,origin===initial);
      },{once:true});
    }
    if(type==='script')button(actions,pick('Import version…','导入版本…'),()=>void save(true),'outline');
    button(actions,t('Save'),()=>void save(),'solid');
    form.onsubmit=e=>{e.preventDefault();void save()};
    if(type!=='sim')form.querySelector<HTMLElement>('input,textarea')?.focus();
  }
  function recordView(box:HTMLElement,owner:()=>string,b:ViewBlock,documentId:string){
    const input=b.record!;
    const {type,fields}=input;
    box.classList.add('ic-record');
    const style=input.extensionStyle&&extensionStyle(input.extensionName||'Simulation',input.extensionStyle);
    box.style.setProperty('--accent',style?.color??(input.extensionName?defaultStyle(input.extensionName).color:tags['tag-'+type]?.[2])??'#347ac1');
    const title=document.createElement('div');title.className='row';
    title.innerHTML=(style?icon(style.icon):'')+'<strong>'+esc(style?.name||input.extensionName||labelFor(type))+'</strong>';
    title.title=pick('Double-click to edit','双击编辑');
    box.ondblclick=e=>{
      if(isBrowseMode()||(e.target as Element).closest('button'))return;
      if(!interaction.ids.has(b.id))pickTag(box,owner(),b.id);
      const key=(e.target as Element).closest<HTMLElement>('.sim-field')?.dataset.field;
      recordForm(owner(),input,undefined,b);
      if(key){
        const tag=details.querySelector<HTMLElement>('.sim-field[data-field="'+CSS.escape(key)+'"]');
        tag?.querySelector<HTMLButtonElement>('.sim-fold[aria-expanded=false]')?.click();
        tag?.querySelector<HTMLElement>('input,textarea')?.focus();
      }
    };
    box.append(title);
    if(type==='sim'){
      // Presentation only. Keep the record and its nested folds intact.
      const key='extension-fold:'+currentState?.activeProjectId+':'+documentId+':'+b.id;
      const name=title.querySelector('strong')!.textContent;
      box.classList.add('simulation-panel');
      let rendered=false;
      const fold=button(title,icon('ChevronDown'),()=>{},'extension-fold');
      function show(expanded:boolean){
        box.classList.toggle('extension-collapsed',!expanded);
        fold.setAttribute('aria-expanded',String(expanded));
        fold.title=(expanded?'Collapse ':'Expand ')+name;
        fold.setAttribute('aria-label',fold.title);
        if(expanded&&!rendered){
          simulationPanel(box,input,b);
          rendered=true;
        }
      }
      fold.onclick=e=>{
        e.stopPropagation();
        const collapsed=fold.getAttribute('aria-expanded')==='true';
        show(!collapsed);
        if(collapsed)persist(key,true);
        else try{localStorage.removeItem(pref(key))}catch{tip('Unable to save local preferences.')}
      };
      show(!stored(key,false));
      box.addEventListener('click',e=>{
        const img=(e.target as Element).closest('.sim-shot img');
        if(!img||isBrowseMode())return;
        e.stopPropagation();
        const tag=img.closest<HTMLElement>('.sim-field')!;
        const index=Array.from(tag.querySelectorAll('.sim-shot')).indexOf(img.closest('.sim-shot')!);
        recordForm(owner(),input,undefined,b);
        const shot=details.querySelector('[data-field="'+CSS.escape(tag.dataset.field!)+'"]')?.querySelectorAll('.sim-shot')[index];
        shot?.setAttribute('data-open','');shot?.scrollIntoView({block:'nearest'});
      });return;
    }
    const summary=document.createElement('div');
    summary.innerHTML=Object.entries(fields).filter(([key,val])=>key!=='Results'&&val).map(([key,val])=>'<div><b>'+esc(key)+'</b> '+esc(val)+'</div>').join('');
    if(['sim','spec','pvt'].includes(type))summary.className='ade-summary';
    box.append(summary);
    if(b.metrics){
      const table=document.createElement('table');
      const valid=b.metrics.filter(x=>['PASS','FAIL'].includes(x.status));
      const worst=new Map<string,(typeof valid)[number]>();
      for(const row of valid){
        const key=JSON.stringify([row.parameter,row.unit,row.lowerLimit,row.upperLimit]);
        if(row.margin!==undefined&&row.margin<(worst.get(key)?.margin??Infinity))worst.set(key,row);
      }
      const total=document.createElement('p');
      const missing=Math.max(0,Number(fields.Planned)-b.metrics.length);
      total.textContent='Pass '+valid.filter(x=>x.status==='PASS').length+' · Valid '+valid.length+' / '+fields.Planned+' · Failed '+valid.filter(x=>x.status==='FAIL').length+' · Errors '+b.metrics.filter(x=>x.status==='ERROR').length+' · Unchecked '+(missing+b.metrics.filter(x=>x.status==='unchecked').length)+
        Array.from(worst.values()).map(x=>'\nLowest margin: '+x.parameter+' @ '+(x.corner||'—')+' · '+x.margin+' '+x.unit).join('');
      table.innerHTML='<tr><th>Parameter</th><th>Unit</th><th>Min</th><th>Max</th><th>Value</th><th>Corner</th><th>Margin</th><th>Status</th></tr>'+
        b.metrics.map(x=>'<tr class="status-'+x.status+'">'+[x.parameter+' '+x.unit,x.lowerLimit,x.upperLimit,x.rawValue,x.corner,x.margin===undefined?'':String(+x.margin.toPrecision(6)),x.status].map(s=>'<td>'+esc(s||'—')+'</td>').join('')+'</tr>').join('');
      const filter=button(title,pick('Issues Only','仅看异常'),()=>{
        const on=filter.getAttribute('aria-pressed')!=='true';
        filter.setAttribute('aria-pressed',String(on));
        table.querySelectorAll<HTMLElement>('.status-PASS').forEach(r=>r.hidden=on);
      },'outline');
      box.append(total,scrollContent(table));
    }
  }
  function scrollContent(content:HTMLElement){
    const wrapper=document.createElement('div');
    wrapper.className='tag-scroll';wrapper.append(content);return wrapper;
  }
  function scriptVersions(b:ViewBlock){
      const fields=b.record!.fields;
      showPanel('Script versions','<select></select><pre class="script-preview"></pre>');
      const list=details.querySelector('select')!,pre=details.querySelector('pre')!;
      b.versions!.forEach((v,i)=>list.add(new Option((i+1)+' · '+v,String(i))));
      list.selectedIndex=b.versions!.length-1;
      const preview=async(diff=false)=>{
        const text=await api.previewScript(b.id,list.selectedIndex,diff);
        if(diff)pre.textContent=text;else pre.innerHTML=highlight(text,(fields.Language||'text') as Language);
      };
      list.onchange=()=>void preview();
      button(panelActions(false),t('Compare with previous'),()=>void preview(true),'outline');
      void preview();
  }

  type Group={name:string;color:string;items:Input[]};
  const starter:Group={name:'OTA Design',color:'#3674cc',items:[
    {type:'spec',fields:{Parameter:'DC gain',Unit:'dB'}},{type:'sim',fields:{Module:'OTA'}},
    {type:'conclusion',fields:{Text:''}}]};
  function groupEditor(groups:Group[],at:number,seed?:Group){
    if(isBrowseMode())return;
    const old=groups[at]??seed;
    showPanel('Tag group','<label>'+t('Name')+'<input id="group-name"></label><input type="color" id="group-color"><p>'+pick('Choose blocks in order. Set optional defaults, one Field=Value per line.','按顺序添加内容块，可设置默认字段（每行一条 Field=Value）。')+'</p><div id="parts"></div>');
    const name=el('group-name') as HTMLInputElement,color=el('group-color') as HTMLInputElement;
    name.value=old?.name??'';color.value=old?.color??'#3272ce';
    const part=(item:Input)=>{
      const row=document.createElement('div');row.className='part row';
      const select=document.createElement('select');
      // Retain the original type when editing a legacy group.
      for(const k of Object.keys(schema)){
        if(k==='custom'||k===item.type||WIRED_TAG_IDS.has('tag-'+k))select.add(new Option(labelFor(k),k));
      }
      select.value=item.type;
      const area=document.createElement('textarea');area.rows=2;
      const defaults=()=>{area.value=schema[select.value]!.map(x=>x+'=').join('\n');area.placeholder='Field=Value'};
      select.onchange=defaults;defaults();
      if(Object.keys(item.fields).length)area.value=Object.entries(item.fields).map(([k,v])=>k+'='+v).join('\n');
      row.draggable=true;
      row.ondragstart=e=>e.dataTransfer?.setData('application/x-part',String(Array.from(el('parts').children).indexOf(row)));
      row.ondragover=e=>e.preventDefault();
      row.ondrop=e=>{
        const id=e.dataTransfer?.getData('application/x-part');
        if(!id)return;
        e.preventDefault();
        const source=el('parts').children[Number(id)];
        if(source&&source!==row)el('parts').insertBefore(source,e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2?row:row.nextSibling);
      };
      row.append(select,area);button(row,'↑',()=>{if(row.previousSibling)row.parentNode!.insertBefore(row,row.previousSibling)});
      button(row,'×',()=>row.remove());el('parts').append(row);
    };
    (old?.items??[{type:'paragraph',fields:{}}]).forEach(part);
    const actions=panelActions();
    button(actions,t('+ Block'),()=>part({type:'paragraph',fields:{}}),'outline');
    if(at>=0)button(actions,t('Delete'),()=>{
      panel.close();deleteGroup(groups,old!);
    },'outline danger');
    button(actions,t('Save group'),()=>{
      try{
        const items=Array.from(details.querySelectorAll('.part')).map(row=>{
          const type=row.querySelector('select')!.value;
          const fields:Record<string,string>=Object.create(null);
          for(const line of row.querySelector('textarea')!.value.split('\n').filter(x=>x.trim())){
            const cut=line.indexOf('='),key=line.slice(0,cut).trim();
            if(cut<1||!key||type!=='custom'&&!schema[type]!.includes(key)&&!(type==='sim'&&/^(Interactive \d+ · (Corner|Supply|Temperature|Variables|Comment|Analysis \d+|Run Options \d+|Outputs \d+)|Run)$|^(Analysis |Run Options |Outputs )\d+$|^(History|Result|Cell|Revision|Environment|Simulator|Options|Analyses|Outputs|Conclusion)$/.test(key)))throw Error('Use Field=Value, or select Custom fields.');
            fields[key]=line.slice(cut+1);
          }
          return {type,fields};
        });
        if(!name.value.trim()||!items.length)throw Error('Enter a name and at least one block.');
        const group={name:name.value.trim(),color:color.value,items};
        if(at>=0)groups[at]=group;else groups.push(group);
        if(persist('groups',groups)){removedGroups=undefined;panel.close();renderTools()}
      }catch(err){tip((err as Error).message)}
    },'solid');
  }
  async function extensionScreenshot(file:File){
    const bytes=new Uint8Array(await file.arrayBuffer());
    const drawing=await api.extensionImage(bytes);
    const fallback=()=>{
      if(file.type==='image/png')return bytes;
      throw Error('Unsupported screenshot');
    };
    if(!drawing)return fallback();
    if(drawing.format==='png')return drawing.data;
    // Render vector artwork only at the PNG-only screenshot boundary.
    const img=new Image(),url=URL.createObjectURL(new Blob([new Uint8Array(drawing.data)],{type:'image/svg+xml'}));
    try{
      img.src=url;await img.decode();
      const w=img.naturalWidth,h=img.naturalHeight;
      if(!w||!h)return fallback();
      const canvas=document.createElement('canvas');
      const scale=Math.min(3,6144/Math.max(w,h),Math.sqrt(16000000/(w*h)));
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height);
      const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
      return png?new Uint8Array(await png.arrayBuffer()):fallback();
    }catch{return fallback()}
    finally{URL.revokeObjectURL(url)}
  }
  async function copyImage(doc:string,block:ViewBlock){
    try{
      const crop=block.size?.kind==='image'?block.size.crop:undefined;
      const img=documentBlocks.get(block.id)?.querySelector('img');
      let preview:Uint8Array|undefined;
      if(crop||img?.src.startsWith('data:image/svg+xml')){
        if(!img)return false;
        await img.decode();
        const w=img.naturalWidth,h=img.naturalHeight;
        const width=w*(crop?.width??1),height=h*(crop?.height??1);
        const scale=Math.min(img.src.startsWith('data:image/svg+xml')?3:1,6144/Math.max(width,height),Math.sqrt(16000000/(width*height)));
        const canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
        canvas.getContext('2d')!.drawImage(img,w*(crop?.left??0),h*(crop?.top??0),width,height,0,0,canvas.width,canvas.height);
        const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
        if(!png)return false;
        preview=new Uint8Array(await png.arrayBuffer());
      }
      return await api.copyImage(doc,block.id,preview,!!crop);
    }catch{return false}
  }
  async function saveImageAs(doc:string,block?:string){
    const result=await api.saveImageAs(doc,block);
    if(!result.canceled)tip(result.error??pick('Image saved: ','图片已保存：')+result.outputPath);
  }

  async function loadImage(container: HTMLElement, doc: string, block?: string,ready?:(img:HTMLImageElement)=>void) {
    const src = await api.readImage(doc, block).catch(() => null);
    if(!container.isConnected)return;
    if(!src){
      if(ready)container.querySelector('.image-loading')?.replaceWith(t('Image unavailable'));
      else if(container.classList.contains('reference-preview'))container.textContent=t('Image unavailable');
      return;
    }
    const image = new Image();
    image.alt = block ? 'Document image' : '';
    image.draggable = false;
    image.onload = () => {
      image.onload=image.onerror=null;
      if(!container.isConnected)return;
      if(ready)ready(image);else container.replaceChildren(image);
    };
    image.onerror=()=>{if(ready&&container.isConnected)container.querySelector('.image-loading')?.replaceWith(t('Image unavailable'))};
    image.src = src;
  }

  // Size protection is local to this app session, never a document edit.
  const unlockedMedia=new Set<string>();
  const mediaControls=new WeakMap<HTMLElement,{locked:()=>boolean;properties:(pane:HTMLElement)=>void;reset:()=>void;fit?:()=>void;cycleAlignment?:()=>void}>();
  const sumPixels=(values:readonly number[])=>values.reduce((a,b)=>a+b,0);
  const clampPx=(value:number,min=1)=>Math.max(min,Math.min(32768,Math.round(value)));
  // Distribute rounding error across tracks so their sum matches the entered total.
  function scaleTracks(values:readonly number[],total:number,min:number){
    let remaining=Math.min(values.length*32768,Math.max(values.length*min,Math.round(total)));
    let weight=sumPixels(values);
    const order=values.map((_,i)=>i);
    const direction=remaining<weight?1:-1;
    order.sort((i,j)=>direction*(values[i]!-values[j]!));
    const result=[...values];
    for(const i of order){
      const value=values[i]!;
      result[i]=clampPx(remaining*value/weight,min);
      weight-=value;remaining-=result[i]!;
    }
    return result;
  }
  // Move one edge in display pixels. Keep the opposite edge in source coordinates.
  function cropAxis(px:number,start:number,span:number,delta:number,leading:boolean){
    const limit=leading?start+span:1-start;
    const full=px/span;
    const max=Math.max(px,Math.round(limit*full));
    const size=Math.min(max,clampPx(px+(leading?-delta:delta),Math.min(px,12)));
    if(size===px)return {size,start,span};
    const length=size===max?limit:size/full;
    return {size,start:leading?Math.max(0,limit-length):start,span:length};
  }
  function startImageCrop(node:HTMLElement){
    if(isDocReadOnly())return;
    const frame=node.querySelector<HTMLElement>('.size-frame');
    if(!frame)return;
    if(interaction.single!==tagId(node))selectCanvasTag(node);
    window.getSelection()?.removeAllRanges();
    frame.focus({preventScroll:true});
  }
  function wireMedia(node:HTMLElement,owner:()=>string,block:ViewBlock,content:HTMLImageElement|HTMLTableElement,documentId:string){
    const lockKey=JSON.stringify([currentState?.activeProjectId,documentId,block.id]);
    const locked=()=>!unlockedMedia.has(lockKey);
    const table=content instanceof HTMLTableElement?content:null;
    const image=content instanceof HTMLImageElement?content:null;
    const frame=document.createElement('div');frame.className='size-frame';
    const viewport=scrollContent(frame);viewport.classList.add('size-viewport');
    const clip=image?document.createElement('div'):null;
    if(clip){clip.className='image-clip';clip.append(content)}
    frame.append(clip??content);node.prepend(viewport);
    const columns=document.createElement('colgroup');
    let rows=table?Array.from(table.rows):[];
    if(table){
      for(const _ of block.headers??[])columns.append(document.createElement('col'));
      table.prepend(columns);
    }
    let saved=block.size??null;
    let fitProperty:HTMLButtonElement|undefined;
    function updateFitLabel(){
      if(!fitProperty)return;
      const mode=saved?.kind==='table'?saved.fitMode:undefined;
      const label=t(mode==='col'?'Fit Widths':mode==='row'?'Fit Heights':mode==='both'?'AutoFit Contents':'AutoFit');
      fitProperty.title=label;
      fitProperty.setAttribute('aria-label',label);
      fitProperty.innerHTML=esc(label)+' '+icon('ChevronDown');
    }
    const fallback='center';
    let alignment=table?fallback:block.alignment;
    let alignButton:HTMLButtonElement|undefined;
    function paintAlignment(){
      const active=alignment??fallback;
      frame.dataset.align=active;
      if(alignButton)TableEditing.showAlignment(alignButton,active,true);
    }
    function cycleAlignment(){
      if(isDocReadOnly())return;
      alignment=TableEditing.nextAlignment(alignment??fallback);
      paintAlignment();
      persist({action:'alignMedia',section:owner(),block:block.id,alignment});
    }
    paintAlignment();
    let col=0,row=0;
    let refresh:(size:MediaSize)=>void=()=>{};
    function measure():MediaSize{
      if(saved)return saved;
      if(image)return {kind:'image',widthPx:image.offsetWidth||image.naturalWidth,heightPx:image.offsetHeight||image.naturalHeight,lockAspect:true};
      // Round boundaries, not individual widths, to avoid cumulative drift.
      let boundary=0;
      const columnWidthsPx=Array.from(columns.children,c=>{
        const previous=Math.round(boundary);
        boundary+=c.getBoundingClientRect().width/(viewZoom/100);
        return Math.max(32,Math.round(boundary)-previous);
      });
      return {kind:'table',columnWidthsPx,
        rowHeightsPx:rows.map(tr=>Math.max(24,tr.offsetHeight))};
    }
    function dimensions(s:MediaSize){
      return s.kind==='image'?[s.widthPx,s.heightPx] as const:
        [sumPixels(s.columnWidthsPx),sumPixels(s.rowHeightsPx)] as const;
    }
    function paint(size:MediaSize|null){
      frame.classList.toggle('sized',!!size);
      if(image&&clip){
        const dims=size?.kind==='image'?size:null;
        clip.style.width=dims?dims.widthPx+'px':'';
        clip.style.height=dims?dims.heightPx+'px':'';
        image.style.transform=dims?.crop?`translate(${-100*(dims.crop.left??0)}%,${-100*(dims.crop.top??0)}%)`:'';
        image.style.width=dims?dims.widthPx/(dims.crop?.width??1)+'px':'';
        image.style.height=dims?dims.heightPx/(dims.crop?.height??1)+'px':'';
      }else if(table){
        const tracks=size?.kind==='table'?size:null;
        table.style.width=tracks?sumPixels(tracks.columnWidthsPx)+'px':'';
        table.style.tableLayout=tracks?'fixed':'';
        Array.from(columns.children).forEach((c,i)=>(c as HTMLElement).style.width=tracks?tracks.columnWidthsPx[i]+'px':'');
        rows.forEach((tr,i)=>tr.style.height=tracks?tracks.rowHeightsPx[i]+'px':'');
      }
    }
    paint(saved);
    const key='size:'+block.id;
    let queue=Promise.resolve();
    function save(size:MediaSize|null,restoreView=table?pinTable(table):undefined){
      if(isDocReadOnly())return;
      paint(size);
      restoreView?.();
      if(JSON.stringify(saved)===JSON.stringify(size))return;
      saved=size;
      if(image)refresh(measure());
      if(table)updateFitLabel();
      refresh(measure());
      persist({action:'resize',section:owner(),block:block.id,size});
    }
    function persist(command:Extract<Command,{action:'resize'|'alignMedia'}>){
      renderedBlocks.delete(node);
      textRedos.length=0;
      const commit=async()=>{
        const result=await api.edit(command);
        if(!result.ok){
          const previous=result.state.sections.find(s=>s.id===command.section)?.blocks.find(b=>b.id===block.id);
          if(command.action==='resize'){saved=previous?.size??null;paint(saved);updateFitLabel();refresh(measure())}
          else{alignment=previous?.alignment;paintAlignment()}
          tip(result.message??'Could not update layout.');
        }
        if(node.isConnected){currentState=result.state;updateChromeFromState(result.state)}
      };
      queue=queue.catch(()=>{}).then(commit);
      const flush=()=>queue;
      pendingDraftFlushes.set(key,flush);
      void queue.then(()=>{
        if(pendingDraftFlushes.get(key)===flush)pendingDraftFlushes.delete(key);
        if(currentState)updateChromeFromState(currentState);
      }).catch(()=>{
        if(pendingDraftFlushes.get(key)===flush)pendingDraftFlushes.delete(key);
        tip('Could not save layout.');
      });
    }
    function resize(base:MediaSize,w:number,h:number,axis:'width'|'height'|'both'):MediaSize{
      if(base.kind==='table')return {...base,fitMode:undefined,
        columnWidthsPx:axis==='height'?base.columnWidthsPx:scaleTracks(base.columnWidthsPx,w,32),
        rowHeightsPx:axis==='width'?base.rowHeightsPx:scaleTracks(base.rowHeightsPx,h,24)};
      if(base.lockAspect){
        const ratio=image?.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight*(base.crop?.width??1)/(base.crop?.height??1):base.widthPx/base.heightPx;
        if(axis==='height'){h=Math.max(1,h);w=h*ratio}
        else{w=Math.max(1,w);h=w/ratio}
        const scale=Math.min(1,32768/Math.max(w,h));
        w*=scale;h*=scale;
      }
      return {...base,widthPx:clampPx(w),heightPx:clampPx(h)};
    }
    function track(base:MediaSize,axis:'col'|'row',index:number,value:number):MediaSize{
      if(base.kind!=='table')return base;
      const prop=axis==='col'?'columnWidthsPx':'rowHeightsPx';
      const values=[...base[prop]];
      values[index]=clampPx(value,axis==='col'?32:24);
      return {...base,fitMode:undefined,[prop]:values};
    }
    // Read intrinsic column widths in one layout pass, then measure wrapped
    // row heights at the final widths. Browser table layout handles spans.
    function fitMenu(trigger:HTMLButtonElement){
      const r=trigger.getBoundingClientRect();
      popup(r.left,r.bottom+4,[[t('AutoFit Contents'),()=>fit()],[t('Fit Widths'),()=>fit('col')],[t('Fit Heights'),()=>fit('row')]]);
    }
    function fit(axis:'both'|'col'|'row'='both',index?:number){
      if(!table||locked()||isDocReadOnly()||!viewport.clientWidth)return;
      const base=measure();
      if(base.kind!=='table')return;
      const widths=[...base.columnWidthsPx],heights=[...base.rowHeightsPx];
      const next={...base,fitMode:axis,columnWidthsPx:widths,rowHeightsPx:heights};
      const available=viewport.clientWidth-(block.tags.showCoordinates?39:1);
      const restoreView=pinTable(table);
      frame.classList.add('fit-preview');
      try{
        if(axis!=='row'){
          paint(null);
          frame.classList.add('sized','fit-width');
          const natural=Array.from(columns.children,c=>clampPx((c as HTMLElement).offsetWidth+3,32));
          frame.classList.remove('fit-width');
          if(index!==undefined)widths[index]=natural[index]!;
          else if(axis==='col')natural.forEach((w,i)=>widths[i]=w);
          else{
            // Preserve short columns and wrap only those exceeding the budget.
            let budget=Math.max(32*natural.length,available);
            const order=natural.map((_,i)=>i).sort((a,b)=>natural[a]!-natural[b]!);
            order.forEach((i,k)=>{
              widths[i]=Math.min(natural[i]!,Math.floor(budget/(order.length-k)));
              budget-=widths[i]!;
            });
          }
        }
        if(axis!=='col'){
          paint(next);
          rows.forEach(tr=>tr.style.height='');
          rows.forEach((tr,i)=>{
            if(index===undefined||index===i)heights[i]=clampPx(tr.offsetHeight,24);
          });
        }
      }finally{
        frame.classList.remove('fit-width','fit-preview');
        paint(saved);
      }
      save(next,restoreView);
    }
    function beginResize(e:PointerEvent,grip:HTMLElement,axis:'corner'|'col'|'row',index=0){
      if(e.button!==0||!e.isPrimary||isDocReadOnly()||(locked()&&!frame.hasAttribute('data-cropping')))return;
      e.preventDefault();e.stopPropagation();
      // Pointer capture suppresses the normal blur. Finish typing before the
      // resize so Undo targets the layout change, not the previous text edit.
      const active=document.activeElement;
      if(table&&active instanceof HTMLElement&&active.matches('textarea,input,[contenteditable]')){
        const cell=table.contains(active)?active.closest<HTMLElement>('[data-address]'):null;
        if(cell){
          cell.tabIndex=-1;
          cell.focus({preventScroll:true});
        }else active.blur();
      }
      if(axis==='col')col=index;
      if(axis==='row')row=index;
      const zoom=viewZoom/100;
      const base=measure(),[width,height]=dimensions(base);
      const cropping=!!image&&frame.hasAttribute('data-cropping');
      const crop=base.kind==='image'?base.crop:undefined;
      const fromLeft=grip.dataset.corner?.endsWith('left')??false;
      const fromTop=grip.dataset.corner?.startsWith('top')??false;
      // Pin the preview independently of the image's paragraph alignment.
      if(cropping){
        viewport.style.minHeight=viewport.offsetHeight+'px';
        if(viewport.scrollWidth<=viewport.clientWidth)viewport.style.overflow='visible';
      }
      const pinLeft=cropping||!!image&&frame.dataset.align==='right';
      if(pinLeft){
        frame.style.marginLeft=(frame.getBoundingClientRect().left-viewport.getBoundingClientRect().left)/zoom+viewport.scrollLeft+'px';
        frame.style.marginRight='0';
      }
      const available=viewport.clientWidth;
      // A wrapped cell can make a row taller than its saved minimum height.
      const rowHeight=axis==='row'?rows[index]!.getBoundingClientRect().height/zoom:0;

      function centeredWidth(initial:number,dx:number){
        // Only half the width change moves the edge until the margins disappear.
        const right=Math.max(initial,(initial+available)/2)+dx;
        return right<available?2*right-available:right;
      }
      let next:MediaSize|null=null;
      // Keep the scroll range stable while shrinking a table at the end of the page.
      const page=table&&axis!=='corner'?node.closest<HTMLElement>('#doc-view:not(.spread)'):null;
      const pinColumn=table&&axis==='col'?pinTable(table,grip.dataset.address):undefined;
      const oldMinHeight=page?.style.minHeight;
      if(page)page.style.minHeight=Math.ceil(page.getBoundingClientRect().height/zoom)+'px';
      const badge=document.createElement('span');badge.className='size-badge';node.append(badge);
      grip.setPointerCapture(e.pointerId);
      const move=(event:PointerEvent)=>{
        if(event.pointerId!==e.pointerId)return;
        const dx=(event.clientX-e.clientX)/zoom,dy=(event.clientY-e.clientY)/zoom;
        if(cropping&&base.kind==='image'){
          const x=cropAxis(width,crop?.left??0,crop?.width??1,dx,fromLeft);
          const y=cropAxis(height,crop?.top??0,crop?.height??1,dy,fromTop);
          frame.style.transform=`translate(${fromLeft?width-x.size:0}px,${fromTop?height-y.size:0}px)`;
          next=x.size===width&&y.size===height?base:{...base,widthPx:x.size,heightPx:y.size,
            crop:x.span>=1-1e-10&&y.span>=1-1e-10?undefined:{
              left:x.start,top:y.start,width:x.span,height:y.span}};
        }else if(axis==='corner'){
          // Centered frames grow on both sides. Images always use the right corner.
          const target=frame.dataset.align==='right'&&!image?width-dx:
            frame.dataset.align==='center'&&available>0?centeredWidth(width,dx):width+dx;
          const byHeight=image&&Math.abs(dy/height)>Math.abs((target-width)/width);
          next=resize(base,target,height+dy,byHeight?'height':'both');
        }else if(base.kind==='table'){
          if(axis==='col'){
            // Transfer pixels across this divider only. Clamp once for both columns.
            const widths=base.columnWidthsPx,left=widths[index]!,right=widths[index+1]!;
            const delta=Math.max(32-left,right-32768,Math.min(Math.round(dx),right-32,32768-left));
            const pair=[...widths];
            pair[index]=left+delta;
            pair[index+1]=right-delta;
            next=delta?{...base,fitMode:undefined,columnWidthsPx:pair}:base;
          }else next=track(base,'row',index,rowHeight+dy);
        }
        if(!next)return;
        paint(next);refresh(next);pinColumn?.();
        badge.textContent=dimensions(next).join(' × ')+' px';
      };
      const finish=(apply:boolean)=>{
        grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
        window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',cancel);
        if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);
        const restoreView=table?pinTable(table):undefined;
        if(page)page.style.minHeight=oldMinHeight??'';
        badge.remove();
        if(cropping){frame.style.transform='';viewport.style.minHeight='';viewport.style.overflow=''}
        if(pinLeft){frame.style.marginLeft='';frame.style.marginRight=''}
        if(apply&&next&&next!==base)save(next,restoreView);else{paint(saved);refresh(base);pinColumn?.()}
      };
      const cancel=()=>finish(false);
      const escape=(key:KeyboardEvent)=>{if(key.key==='Escape'){key.stopImmediatePropagation();key.preventDefault();cancel()}};
      grip.onpointermove=move;grip.onpointerup=()=>finish(true);
      grip.onpointercancel=grip.onlostpointercapture=cancel;
      window.addEventListener('keydown',escape,true);window.addEventListener('blur',cancel);
    }
    function resetSize(){
      if(image&&saved?.kind==='image'&&saved.crop){
        save({...saved,widthPx:clampPx(image.naturalWidth*saved.crop.width),
          heightPx:clampPx(image.naturalHeight*saved.crop.height),lockAspect:true});
      }else save(null);
    }
    const corner=button(frame,'',()=>{},'size-handle size-corner',t('Resize '+block.kind));
    corner.hidden=locked();
    corner.tabIndex=-1;corner.setAttribute('aria-label',corner.title);
    corner.onclick=e=>e.stopPropagation();
    corner.onpointerdown=e=>beginResize(e,corner,'corner');
    if(image){
      frame.tabIndex=-1;
      corner.dataset.corner='bottom-right';
      const mode=(editing:boolean)=>{
        for(const extra of frame.querySelectorAll('.crop-extra'))extra.remove();
        if(editing){
          for(const side of ['top-left','top-right','bottom-left']){
            const handle=button(frame,'',()=>{},'size-handle size-corner crop-extra','Crop '+side);
            handle.tabIndex=-1;handle.dataset.corner=side;
            handle.setAttribute('aria-label',handle.title);
            handle.onclick=e=>e.stopPropagation();
            handle.onpointerdown=e=>beginResize(e,handle,'corner');
          }
        }
        frame.toggleAttribute('data-cropping',editing);
        corner.hidden=locked()&&!editing;
        corner.title=t(editing?'Crop image':'Resize image');
        corner.setAttribute('aria-label',corner.title);
        requestModeUpdate();
      };
      frame.onfocus=()=>{interaction.edit('crop',frame);mode(true)};
      frame.onblur=()=>mode(false);
      frame.onkeydown=e=>{
        if(e.target!==frame||e.isComposing)return;
        if(plainDelete(e)||((e.ctrlKey||e.metaKey)&&['x','v'].includes(e.key.toLowerCase()))){
          e.preventDefault();e.stopPropagation();return;
        }
        if(e.repeat||!['Escape','Enter'].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        frame.blur();
      };
      node.addEventListener('dblclick',e=>{
        if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
           (e.target as Element).closest('button,a,input,textarea'))return;
        e.preventDefault();e.stopPropagation();startImageCrop(node);
      });
      // A programmatically focusable frame must not activate cropping on a single click.
      frame.onmousedown=e=>{if(e.button===0)e.preventDefault()};
    }
    if(table){
      corner.ondblclick=e=>{e.preventDefault();e.stopPropagation();if(!isDocReadOnly())fit()};
      const edgeRadius=3;
      // Resolve a shared border from either side without adding controls to every cell.
      function edge(e:MouseEvent){
        if(locked()||isDocReadOnly()||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey||(e.target as Element).closest('.cell-fill'))return;
        const target=e.target as Element;
        let cell=target.closest<HTMLTableCellElement>('td[data-address],th[data-address]');
        // A collapsed outer border can hit the table itself or the adjacent tag gutter.
        if(!cell&&target.matches('table,tbody,thead,tr,.size-frame,.size-viewport,.tag-gutter')){
          const bounds=content.getBoundingClientRect();
          const dx=bounds.right-e.clientX,dy=bounds.bottom-e.clientY;
          if(dx < -edgeRadius||dy < -edgeRadius||e.clientX<bounds.left||e.clientY<bounds.top||Math.min(dx,dy)>edgeRadius)return;
          const inner=document.elementFromPoint(Math.min(e.clientX,bounds.right-3),Math.min(e.clientY,bounds.bottom-3));
          if(!inner||!content.contains(inner)||inner.closest('.cell-fill'))return;
          cell=inner.closest<HTMLTableCellElement>('td[data-address],th[data-address]');
        }
        if(!cell)return;
        const rect=cell.getBoundingClientRect();
        const x=Number(cell.dataset.col),y=Number(cell.dataset.row)+1;
        const internal=x+cell.colSpan<columns.children.length;
        const dx=Math.min(internal||e.type==='dblclick'?rect.right-e.clientX:Infinity,x?e.clientX-rect.left:Infinity);
        const dy=Math.min(rect.bottom-e.clientY,y?e.clientY-rect.top:Infinity);
        const radius=Math.min(edgeRadius,rect.width/4,rect.height/4);
        if(dx<=radius&&dx<=dy)return {cell,axis:'col' as const,index:e.clientX-rect.left<=radius&&x?x-1:x+cell.colSpan-1};
        if(dy<=radius)return {cell,axis:'row' as const,index:e.clientY-rect.top<=radius&&y?y-1:y+cell.rowSpan-1};
      }
      const cursor=(axis?:string)=>{
        if(node.dataset.resize===axis)return;
        if(axis)node.dataset.resize=axis;else delete node.dataset.resize;
      };
      node.addEventListener('pointermove',e=>{if(!e.buttons)cursor(edge(e)?.axis)},true);
      node.addEventListener('pointerleave',()=>cursor());
      node.addEventListener('pointerdown',e=>{
        const hit=edge(e);
        if(!hit||e.button!==0||!e.isPrimary)return;
        cursor(hit.axis);
        beginResize(e,hit.cell,hit.axis,hit.index);
      },true);
      node.addEventListener('dblclick',e=>{
        const hit=edge(e);
        if(!hit)return;
        e.preventDefault();e.stopImmediatePropagation();
        fit(hit.axis,hit.index);
      },true);
      // Keyboard navigation and selection restoration focus the cell without a pointer event.
      const syncTrack=(e:Event)=>{
        const cell=(e.target as Element).closest<HTMLElement>('[data-address]');
        if(!cell)return;
        const x=Number(cell.dataset.col),y=Number(cell.dataset.row)+1;
        if(col===x&&row===y)return;
        col=x;row=y;
        if(interaction.block===block.id&&node.isConnected)refresh(measure());
      };
      table.addEventListener('pointerdown',syncTrack);
      table.addEventListener('focusin',syncTrack);
    }
    function properties(pane:HTMLElement){
      const box=document.createElement('div');box.className='size-controls';
      pane.querySelector('.sep')!.after(box);
      box.innerHTML='<div class="label">'+t('Size (px)')+'</div>';
      const protect=document.createElement('input');
      protect.type='checkbox';protect.id='size-protect';protect.checked=locked();
      const lockLabel=document.createElement('label');
      lockLabel.append(protect,' '+pick('Lock Stretch','锁定尺寸'));
      if(!table)box.addEventListener('focusin',()=>{interaction.replace([tagId(node)]);paintSelection()});
      const grid=document.createElement('div');grid.className='size-grid';box.append(grid);
      const number=(id:string,title:string,min:number,change:(v:number)=>void)=>{
        const label=document.createElement('label');label.textContent=title;
        const input=document.createElement('input');input.type='number';input.min=String(min);
        input.id='size-'+id;input.step='1';input.max=String(table&&id==='width'?columns.children.length*32768:table&&id==='height'?rows.length*32768:32768);
        label.append(input);grid.append(label);
        input.onchange=()=>{
          if(!input.checkValidity()||!input.value){tip(pick('Enter a whole number from '+min+' to '+input.max+'.','请输入 '+min+' 到 '+input.max+' 之间的整数。'));refresh(measure());return}
          change(input.valueAsNumber);
        };
        input.onkeydown=e=>{
          if(e.key==='Escape'){refresh(measure());input.blur()}
          if(e.key==='Enter'||(e.ctrlKey&&e.key.toLowerCase()==='s')){e.preventDefault();input.blur()}
        };
        return input;
      };
      const total=(axis:'width'|'height',value:number)=>{
        const base=measure(),[w,h]=dimensions(base);
        save(resize(base,axis==='width'?value:w,axis==='height'?value:h,axis));
      };
      const width=number('width',t('Width'),table?columns.children.length*32:1,v=>total('width',v));
      const height=number('height',t('Height'),table?rows.length*24:1,v=>total('height',v));
      if(image){
        const lock=document.createElement('input');lock.type='checkbox';lock.id='size-lock';
        const label=document.createElement('label');label.append(lock,' '+t('Lock aspect ratio'));box.append(label);
        lock.onchange=()=>{
          const base=measure();
          if(base.kind==='image')save(resize({...base,lockAspect:lock.checked},base.widthPx,base.heightPx,'width'));
        };
        refresh=size=>{if(size.kind==='image'){
          width.value=String(size.widthPx);height.value=String(size.heightPx);lock.checked=size.lockAspect;
        }};
      }else{
        const select=(axis:string,title:string,count:number,change:(i:number)=>void)=>{
          const label=document.createElement('label');label.textContent=title;
          const list=document.createElement('select');list.id='size-'+axis;
          for(let i=0;i<count;i++)list.add(new Option(block.tags.showCoordinates?(axis==='row'?String(i+1):GridTools.letters(i)):axis==='row'&&!i?t('Header'):String(axis==='row'?i:i+1),String(i)));
          list.onchange=()=>{change(list.selectedIndex);refresh(measure())};
          label.append(list);grid.append(label);return list;
        };
        const column=select('column',t('Column'),columns.children.length,i=>col=i);
        const cw=number('column-width',t('Column width'),32,v=>save(track(measure(),'col',col,v)));
        const line=select('row',t('Row'),rows.length,i=>row=i);
        const rh=number('row-height',t('Row height'),24,v=>save(track(measure(),'row',row,v)));
        refresh=size=>{if(size.kind==='table'){
          const [w,h]=dimensions(size);width.value=String(w);height.value=String(h);
          column.selectedIndex=col;line.selectedIndex=row;
          cw.value=String(size.columnWidthsPx[col]);rh.value=String(size.rowHeightsPx[row]);
        }};
      }
      box.append(lockLabel);
      if(table){
        const axes=document.createElement('div');axes.className='size-grid size-actions';box.append(axes);
        const auto=button(axes,t('AutoFit')+' '+icon('ChevronDown'),()=>{},'outline',t('AutoFit'));
        auto.setAttribute('aria-haspopup','menu');
        fitProperty=auto;updateFitLabel();
        auto.onclick=e=>{e.stopPropagation();fitMenu(auto)};
        button(axes,t('Reset Size'),()=>save(null),'outline');
      }else{
        const actions=document.createElement('div');actions.className='media-align';box.append(actions);
        button(actions,t('Reset Size'),resetSize,'outline');
        const restore=button(actions,t('Reset Crop'),()=>{
          if(saved?.kind!=='image'||!saved.crop)return;
          const {crop,...size}=saved;
          save({...size,widthPx:clampPx(size.widthPx/crop.width),heightPx:clampPx(size.heightPx/crop.height)});
        },'outline');
        const update=refresh;
        restore.dataset.resetCrop='';
        refresh=size=>{update(size);restore.hidden=size.kind!=='image'||!size.crop};
      }
      const sizes=box.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input:not(#size-protect),select,button:not([data-reset-crop])');
      const syncLock=()=>{
        corner.hidden=locked()&&!frame.hasAttribute('data-cropping');
        if(locked())delete node.dataset.resize;
        sizes.forEach(control=>control.disabled=locked()||isDocReadOnly());
      };
      protect.onchange=()=>{
        if(protect.checked)unlockedMedia.delete(lockKey);else unlockedMedia.add(lockKey);
        syncLock();
      };
      syncLock();
      const title=document.createElement('div');title.className='label';title.textContent=t('Alignment');
      if(image){
        const bar=document.createElement('div');bar.className='media-align';
        box.append(title,bar);
        alignButton=button(bar,'',cycleAlignment);
        alignButton.disabled=isDocReadOnly();
        alignButton.onmousedown=e=>e.preventDefault();
        paintAlignment();
      }
      refresh(measure());
      if(isDocReadOnly()){
        box.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>{control.disabled=true});
      }
    }
    mediaControls.set(node,{locked,properties,reset:resetSize,...(table?{fit:()=>fit()}:{cycleAlignment})});
    return (next:ViewBlock)=>{
      if(!table||!next.headers)return;
      block=next;
      rows=Array.from(table.rows);
      const count=next.headers.length;
      while(columns.childElementCount<count)columns.append(document.createElement('col'));
      while(columns.childElementCount>count)columns.lastElementChild!.remove();
      row=Math.max(0,Math.min(row,rows.length-1));
      col=Math.max(0,Math.min(col,count-1));
      saved=next.size??null;
      paint(saved);updateFitLabel();
    };
  }

  function showImageSlot(section:string,index:number){
    const card=Array.from(document.querySelectorAll<HTMLElement>('.adcn-section-card'))
      .find(node=>node.dataset.section===section);
    const blank=!currentState?.sections.length?docView?.querySelector<HTMLElement>('.empty-sheet'):null;
    if((!card&&!blank)||isDocReadOnly())return;
    const origin=editorPoint();
    document.querySelector('.image-slot')?.remove();
    clearSelection();
    interaction.block=null;interaction.host=null;selectCard(section);
    folded.delete(section);tagFilter.clear();applyFold();
    const slot=document.createElement('div');
    slot.className='image-slot row';slot.tabIndex=0;
    slot.setAttribute('role','group');slot.setAttribute('aria-label',t('Paste an image'));
    slot.innerHTML=icon('Image')+'<span>'+t('Paste an image')+' <kbd>'+binding('Ctrl+V')+'</kbd></span><span class="space"></span>';
    let busy=false;
    const insert=async(browse:boolean,file?:File)=>{
      if(busy)return;
      busy=true;
      try{
        const data=file?new Uint8Array(await file.arrayBuffer()):undefined;
        if(!await draftsReady()||!slot.isConnected)return;
        const result=browse?await api.insertImage(section,index):await api.pasteImage(section,index,data);
        if(!slot.isConnected)return;
        if(!result.ok){tip(result.message??'Unable to insert image.');return}
        if(result.code==='CANCELED')return;
        interaction.block=result.state.sections.find(s=>s.id===section)?.blocks[index]?.id??null;
        commitAction(result,section,origin);
      }catch{tip('Could not insert the image. Try again.')}
      finally{busy=false;if(slot.isConnected)slot.focus({preventScroll:true})}
    };
    button(slot,t('Choose file…'),()=>void insert(true),'outline');
    button(slot,'×',()=>slot.remove(),'',t('Cancel'));
    slot.onclick=e=>{e.stopPropagation();if(!(e.target as Element).closest('button'))slot.focus()};
    slot.onkeydown=e=>{
      if(!e.metaKey&&EditorInput.chord(e)==='Ctrl+V'){
        e.preventDefault();e.stopPropagation();if(!e.repeat)void insert(false);
      }else if(['Escape','Delete','Backspace'].includes(e.key)){
        e.preventDefault();e.stopPropagation();if(!busy)slot.remove();
      }
    };
    slot.onpaste=e=>{
      e.preventDefault();e.stopPropagation();
      const file=Array.from(e.clipboardData?.files??[]).find(f=>f.type.startsWith('image/'));
      void insert(false,file);
    };
    if(card)card.insertBefore(slot,card.querySelectorAll('.adcn-block-item').item(index));
    else blank!.after(slot);
    if(spread)layoutPages();
    slot.focus({preventScroll:true});slot.scrollIntoView({block:'nearest'});
  }

  // Resolve the insertion gap from document order, never from the last focused field.
  function insertionPoint(anchor?:string,above=false){
    return InsertionResolver.at(currentState!.sections,anchor,above);
  }
  // Multi-selection always ends at the last selected Tag in document order.
  // Keep a block ID for cuts, since removing earlier rows shifts the index.
  function selectionInsertionPoint(fallback?:HTMLElement){
    const target=interaction.target;
    if(target?.kind==='cell'){
      const id=target.owner.closest<HTMLElement>('[data-block]')?.dataset.block;
      return id?insertionPoint(id):undefined;
    }
    if(interaction.single)return insertionPoint(interaction.single);
    const last=selectedTags().at(-1)??fallback;
    if(last)return insertionPoint(tagId(last));
    return interaction.mode==='Selected'?undefined:insertionPoint();
  }
  function returnToCanvas(){
    const active=document.activeElement;
    if(active instanceof HTMLElement&&active.closest('#tools-tab,#properties-tab,#toolbox-list'))active.blur();
  }
  // Keep the canvas focus until click dispatch. Otherwise a button press
  // would end Editing before insertTool can apply the three-state rule.
  el('pane-right').addEventListener('mousedown',event=>{
    if(event.button===0&&interaction.target&&
        (event.target as Element).closest('#tools-tab,#toolbox-list [data-tag]'))event.preventDefault();
  });
  function insertTool(id:string){
    if(!currentState?.activeDocumentId||isDocReadOnly()||interaction.mode==='Editing')return;
    const point=selectionInsertionPoint();
    if(!point)return;
    returnToCanvas();
    const {section,index,before}=point;
    const level=headingLevel(id);
    if(level){insertHeading(level,before);return}
    const at=section?.id??'intro-'+currentState.activeDocumentId;
    if(id==='tag-image'){void runAction(()=>api.insertImage(at,index),at);return}
    addTag(id,at,null,index);
  }
  function appendText(){void insertTextTag()}
  let insertingText=false;
  function insertTextTag(anchor?:string,above=false){
    const point=insertionPoint(anchor,above);
    if(point)return insertTextAt(point.section?.id,point.index,'paragraph',above);
  }
  async function insertTextAt(section:string|undefined,index:number|undefined,kind:'paragraph'|'conclusion',selectOnly=false){
    const doc=currentState?.activeDocumentId;
    if(!doc||isDocReadOnly()||insertingText)return;
    const destination=section??'intro-'+doc;
    insertingText=true;
    try{
      await runAction(async()=>{
        const result=kind==='conclusion'?await api.insertConclusion(destination,'',index):
          await api.insertParagraph(destination,'',index);
        return insertedField(result,destination,index,selectOnly);
      },destination);
    }finally{insertingText=false}
  }
  function selectCanvasTag(node:HTMLElement){
    const section=node.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(!section)return;
    (document.activeElement as HTMLElement|null)?.blur();
    window.getSelection()?.removeAllRanges();
    const id=tagId(node);
    interaction.replace([id]);
    syncTagSelection(section,node.dataset.block);
    const row=node.dataset.block?node:node.querySelector('.adcn-title-preview');
    ViewportController.reveal(row);
  }
  let pendingJump:AbortController|undefined;
  function jumpDocument(end:boolean){
    if(interaction.ids.size){
      const nodes=tagNodes().filter(node=>!node.closest('[hidden]'));
      const target=end?nodes.at(-1):nodes[0];
      if(target)selectCanvasTag(target);
    }
    const pane=el('pane-center');
    pendingJump?.abort();
    pane.scrollTop=end?pane.scrollHeight:0;
    if(!end||!currentState?.windowed)return;
    // Offscreen rows have estimated heights until Chromium lays out the new viewport.
    const gesture=pendingJump=new AbortController(),doc=currentState.activeDocumentId;
    const stop=()=>gesture.abort();
    for(const type of ['wheel','pointerdown','keydown','touchstart']){
      window.addEventListener(type,stop,{capture:true,passive:true,signal:gesture.signal});
    }
    let frames=0,stable=0;
    const settle=()=>{
      if(gesture.signal.aborted)return;
      if(currentState?.activeDocumentId!==doc||currentState.layout.activeView!=='document'){stop();return}
      const bottom=pane.scrollHeight-pane.clientHeight;
      if(Math.abs(pane.scrollTop-bottom)>1){pane.scrollTop=bottom;stable=0}
      else stable++;
      if(++frames>=8||stable>=3)stop();
      else requestAnimationFrame(settle);
    };
    requestAnimationFrame(settle);
  }
  function stepTag(down:boolean){
    const nodes=tagNodes().filter(node=>!node.closest('[hidden]'));
    const id=interaction.adjacent(nodes.map(tagId),down);
    const next=id&&nodes.find(n=>tagId(n)===id);
    if(next)selectCanvasTag(next);
  }
  const {enterField,resetEnter}=EditorInput.install({
    panel,overlayKey,bindings:()=>bindings,commands:()=>commands,paste:()=>void api.paste(),
    nested:()=>editorFocus.nested(),documentDialog:()=>!!details.querySelector('#doc-fields'),
    selection:interaction,
    documentId:()=>currentState?.layout.activeView==='document'?currentState.activeDocumentId:null,
    blocked:jump=>(!jump&&isDocReadOnly())||!!closeQuickTags||!!(contextMenuEl&&!contextMenuEl.hidden),
    canInsert:()=>!insertingText,step:stepTag,jump:jumpDocument,
    insert:(anchor,above)=>void insertTextTag(anchor,above),
    editImage:startImageCrop,
    editTable:node=>{
      const table=node.querySelector<HTMLTableElement>('.adcn-table');
      if(table)TableEditing.editLast(table);
    },
    openBlockDialog:node=>{
      const section=node.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
      const block=currentState?.sections.find(s=>s.id===section)?.blocks.find(b=>b.id===node.dataset.block);
      if(!section||!block)return;
      if(block.kind==='math')editEquation(section,block);
      else if(block.record)recordForm(section,block.record,undefined,block);
    }
  });
  function insertHeading(level:1|2|3|4,before:string|null){
    const documentId=currentState?.activeDocumentId;
    if(!documentId||isDocReadOnly())return;
    void runAction(async()=>{
      const result=await api.ic({action:'insertHeading',level,documentId,before});
      const id=result.insertedTags?.[0];
      if(!result.ok||!id)return result;
      revealInsertion(result.state,id);
      return focusResult(result,'title:'+id,'select');
    });
  }
  function addTag(id:string,section=interaction.section,host=interaction.host,index?:number) {
    if(isBrowseMode())return;
    const level=headingLevel(id);
    if(level){
      const point=insertionPoint(section??undefined);
      if(point)insertHeading(level,point.before);
      return;
    }
    // Plain Markdown can consist entirely of unnumbered introductory blocks.
    section??=currentState?.sections[0]?.id??null;
    // Resolve the first block only on commit, so cancelling a picker leaves no section.
    if(!currentState?.sections.length&&currentState?.activeDocumentId)section='intro-'+currentState.activeDocumentId;
    if(!section){tip('Add a section first.');return}
    if(id==='tag-math'){formula(section,host,index);return}
    if(id.startsWith('group-')){
      const group=stored<Group[]>('groups',[starter])[Number(id.slice(6))];
      if(group)void runAction(()=>api.ic({action:'group',section,index,items:group.items}),section);
      return;
    }
    if(id.startsWith('extension-')){
      const extensionName=extensionNames()[Number(id.slice(10))];
      if(extensionName)recordForm(section,{type:'sim',extensionName,fields:{}},index);
      return;
    }
    if(['tag-sim','tag-spec','tag-debug','tag-layout'].includes(id)){
      recordForm(section,{type:'sim',extensionName:id==='tag-sim'?undefined:tags[id]![0],fields:{}},index);return;
    }
    if(id==='tag-code'){
      showPanel('Insert code','<label>'+t('Language')+'<select>'+languageOptions('matlab')+'</select></label>',true);
      button(panelActions(),t('Insert code'),()=>{
        const language=details.querySelector('select')!.value as Language;
        panel.close();
        void insertFromPanel(section,index,async()=>insertedField(
          await api.edit({action:'code',section,language,code:'',index}),section,index));
      },'solid');return;
    }
    if(id==='tag-image'){
      if(index===undefined)void runAction(()=>api.insertImage(section));
      else showImageSlot(section,index);
      return;
    }
    if(id==='tag-table'){
      showPanel('Insert table',
        '<div class="table-picker"><div id="table-grid"></div><div class="table-counts">'+
        '<label>'+pick('Rows','行数')+'<input id="table-rows" type="number" min="1" max="1000" required value="3"></label>'+
        '<label>'+pick('Columns','列数')+'<input id="table-cols" type="number" min="1" max="100" required value="3"></label>'+
        '<output id="table-count"></output></div></div>'+
        '<label for="table-template">'+pick('Markdown Template or Excel Cells','Markdown 模板或 Excel 单元格')+'</label>'+
        '<textarea id="table-template" rows="5" wrap="off" spellcheck="false"></textarea>');
      const field=details.querySelector('textarea')!;
      const rows=details.querySelector<HTMLInputElement>('#table-rows')!;
      const cols=details.querySelector<HTMLInputElement>('#table-cols')!;
      const grid=el('table-grid'),count=el('table-count');
      let copied:ReturnType<typeof TableEditing.clipboardTable>;
      let custom=false;
      const size=(r:number,c:number)=>pick(r+' rows × '+c+' columns',r+' 行 × '+c+' 列');
      const preview=(r:number,c:number)=>{
        count.textContent=size(r,c);
        tiles.forEach((tile,i)=>tile.classList.toggle('lit',i%8<c&&Math.floor(i/8)<r));
      };
      const reset=()=>{
        if(custom)return;
        const r=rows.valueAsNumber,c=cols.valueAsNumber;
        cols.setCustomValidity(r*c>10000?pick('Use at most 10,000 cells.','最多支持 10,000 个单元格。'):'');
        if(!rows.validity.valid||!cols.validity.valid){field.value='';count.textContent='';return}
        preview(r,c);
        const line='|'+'   |'.repeat(c);
        field.value=line+'\n|'+'---|'.repeat(c)+('\n'+line).repeat(r-1);
      };
      const insert=()=>{
        if(!custom&&(!rows.reportValidity()||!cols.reportValidity()))return;
        if(!field.value.trim()&&!copied)reset();
        const text=copied?.tsv??TableEditing.markdownGrid(field.value);
        if(text===null){field.setCustomValidity(pick('Match the column count in each row.','每行的列数应一致。'));field.reportValidity();return}
        const data=text??field.value;
        panel.close();void insertFromPanel(section,index,()=>api.pasteExcelTable(section,data,index,copied?.spans));
      };
      const tiles=Array.from({length:48},(_,i)=>{
        const r=Math.floor(i/8)+1,c=i%8+1;
        const tile=button(grid,'',()=>{rows.value=String(r);cols.value=String(c);reset();insert()});
        tile.setAttribute('aria-label',size(r,c));
        tile.onpointerenter=tile.onfocus=()=>{if(!custom)preview(r,c)};
        return tile;
      });
      grid.onpointerleave=()=>{if(!custom)preview(+rows.value,+cols.value)};
      for(const input of [rows,cols]){
        input.oninput=reset;
        input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();insert()}};
      }
      reset();
      const changed=()=>{
        field.setCustomValidity('');
        custom=!!field.value.trim();
        rows.disabled=cols.disabled=custom;
        tiles.forEach(tile=>{tile.disabled=custom;tile.classList.remove('lit')});
        count.textContent=custom?pick('Clear to resize','清空后调整尺寸'):'';
      };
      field.oninput=()=>{copied=undefined;changed()};
      rows.select();
      rows.onpaste=cols.onpaste=field.onpaste=(e:ClipboardEvent)=>{
        if(!e.clipboardData||custom&&field.selectionEnd-field.selectionStart!==field.value.length)return;
        const text=e.clipboardData.getData('text/plain');
        if(e.target!==field&&/^\d+$/.test(text))return;
        copied=TableEditing.clipboardTable(text,e.clipboardData.getData('text/html'));
        if(copied||text){e.preventDefault();field.value=copied?.tsv??text;field.focus();changed()}
      };
      button(panelActions(),t('Insert table'),insert,'solid');return;
    }
    if(id==='tag-paragraph'||id==='tag-conclusion')
      void insertTextAt(section,index,id==='tag-conclusion'?'conclusion':'paragraph');
  }
  function numberControl(id:string,checked=false){
    return '<label class="equation-number-option"><input type="checkbox" id="'+id+'" '+(checked?'checked':'')+'> '+t('Show Equation Number')+'</label>';
  }
  function equationPicker(field:HTMLTextAreaElement){
    const start=field.selectionStart,end=field.selectionEnd;
    const block=field.closest<HTMLElement>('[data-block]');
    const id=block?.dataset.block;
    if(!id||!block)return;
    const choices=currentState?.sections.flatMap(s=>s.blocks.filter(b=>b.equationNumber).map(b=>({b,s})))??[];
    if(!choices.length){tip('Enable Number equation in the properties of a display equation first.');return}
    const source=field.value;
    if(Array.from(source.matchAll(/\[\[eq:[\w-]+\]\]|\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g)).some(m=>
      [start,end].some(p=>p>m.index!&&p<m.index!+m[0].length))){
      tip('Place the cursor outside equations and references.');return;
    }
    showPanel('Insert equation reference','<div id="eq-list"></div>');
    for(const {b,s} of choices){
      const row=button(el('eq-list'),'<strong class="eq-number">('+b.equationNumber+')</strong><span>'+esc(s.number+' '+s.titleText)+'</span><div>'+equationHtml(b)+'</div>',()=>{
        panel.close();
        if(!field.isConnected||field.value!==source)return;
        field.blur();
        const next=source.slice(0,start)+'[[eq:'+b.id+']]'+source.slice(end);
        void runAction(()=>api.updateBlockInlineText(id,block.classList.contains('conclusion')?'conclusion':'body',next));
      },'eq-choice');
      row.title=b.tex??'';
    }
    el('eq-list').querySelector('button')?.focus();
  }
  function followEquation(event:MouseEvent,link:HTMLElement){
    event.preventDefault();event.stopPropagation();
    const target=Array.from(document.querySelectorAll<HTMLElement>('.adcn-block-item.math')).find(b=>b.dataset.block===link.dataset.equation);
    if(!target)return;
    const card=target.closest<HTMLElement>('.adcn-section-card')!;
    mountMath(target);
    expandPath(card);
    jumpTo(target,'center');
    target.animate([{backgroundColor:'#dbeafe'},{backgroundColor:'transparent'}],{duration:1500});
  }
  function normalizeFieldValue(field:HTMLInputElement|HTMLTextAreaElement,activeCaret?:number){
    const value=field.value;
    const clean=field.id==='tex'?MathPunctuation.tex(value):MathPunctuation.inline(value,activeCaret);
    if(value===clean)return;
    const start=field.selectionStart??value.length,end=field.selectionEnd??start;
    const offset=(pos:number)=>{
      if(clean.length===value.length)return pos;
      let shift=0;
      for(let i=0;i<pos;i++)if(value[i]==='…'&&clean[i+shift]==='.')shift+=2;
      return pos+shift;
    };
    const top=field.scrollTop,left=field.scrollLeft;
    field.value=clean;
    if(document.activeElement===field)field.setSelectionRange(offset(start),offset(end));
    field.scrollTop=top;field.scrollLeft=left;
  }
  function normalizeFormulaField(event:Event){
    const field=event.target;
    if(!(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)||
      !field.matches('#tex,.adcn-title-input,.adcn-textarea,.table-header-input,.adcn-table-cell-input'))return;
    if(event.type==='input'&&(event as InputEvent).isComposing)return;
    const caret=event.type==='blur'?undefined:(field.selectionEnd??field.selectionStart??field.value.length);
    normalizeFieldValue(field,caret);
  }
  document.addEventListener('input',normalizeFormulaField,true);
  document.addEventListener('compositionend',normalizeFormulaField,true);
  document.addEventListener('blur',normalizeFormulaField,true);
  type MathPreset={label:string;tex:string;tip?:string;katex?:boolean;wrap?:[string,string];caret?:number};
  const MATH_PRESET_GROUPS:readonly {id:string;en:string;zh:string;kind:'greek'|'struct';items:readonly MathPreset[]}[]=[
    {
      id:'greek-lower',en:'Greek (a–z)',zh:'希腊小写',kind:'greek',
      items:[
        {label:'α',tex:'\\alpha'},{label:'β',tex:'\\beta'},{label:'γ',tex:'\\gamma'},{label:'δ',tex:'\\delta'},
        {label:'ε',tex:'\\varepsilon'},{label:'ϵ',tex:'\\epsilon'},{label:'ζ',tex:'\\zeta'},{label:'η',tex:'\\eta'},
        {label:'θ',tex:'\\theta'},{label:'ϑ',tex:'\\vartheta'},{label:'ι',tex:'\\iota'},{label:'κ',tex:'\\kappa'},
        {label:'λ',tex:'\\lambda'},{label:'μ',tex:'\\mu'},{label:'ν',tex:'\\nu'},{label:'ξ',tex:'\\xi'},
        {label:'ο',tex:'\\omicron'},{label:'π',tex:'\\pi'},{label:'ϖ',tex:'\\varpi'},{label:'ρ',tex:'\\rho'},
        {label:'ϱ',tex:'\\varrho'},{label:'σ',tex:'\\sigma'},{label:'ς',tex:'\\varsigma'},{label:'τ',tex:'\\tau'},
        {label:'υ',tex:'\\upsilon'},{label:'φ',tex:'\\varphi'},{label:'ϕ',tex:'\\phi'},{label:'χ',tex:'\\chi'},
        {label:'ψ',tex:'\\psi'},{label:'ω',tex:'\\omega'},
      ],
    },
    {
      id:'greek-upper',en:'Greek (A–Z)',zh:'希腊大写',kind:'greek',
      items:[
        {label:'Α',tex:'\\Alpha'},{label:'Β',tex:'\\Beta'},{label:'Γ',tex:'\\Gamma'},{label:'Δ',tex:'\\Delta'},
        {label:'Ε',tex:'\\Epsilon'},{label:'Ζ',tex:'\\Zeta'},{label:'Η',tex:'\\Eta'},{label:'Θ',tex:'\\Theta'},
        {label:'Ι',tex:'\\Iota'},{label:'Κ',tex:'\\Kappa'},{label:'Λ',tex:'\\Lambda'},{label:'Μ',tex:'\\Mu'},
        {label:'Ν',tex:'\\Nu'},{label:'Ξ',tex:'\\Xi'},{label:'Ο',tex:'\\Omicron'},{label:'Π',tex:'\\Pi'},
        {label:'Ρ',tex:'\\Rho'},{label:'Σ',tex:'\\Sigma'},{label:'Τ',tex:'\\Tau'},{label:'Υ',tex:'\\Upsilon'},
        {label:'Φ',tex:'\\Phi'},{label:'Χ',tex:'\\Chi'},{label:'Ψ',tex:'\\Psi'},{label:'Ω',tex:'\\Omega'},
      ],
    },
    {
      id:'ops-matrix-braces',en:'Sum · Integral · Matrix · Braces',zh:'求和·积分·矩阵·大括号',kind:'struct',
      items:[
        {label:'\\sum_{i=1}^{N}',tex:'\\sum_{i=1}^{N} ',tip:'Sum / 求和',katex:true},
        {label:'\\sum_{n=-\\infty}^{+\\infty}',tex:'\\sum_{n=-\\infty}^{+\\infty} ',tip:'Infinite Sum / 无穷求和',katex:true},
        {label:'\\prod_{i=1}^{N}',tex:'\\prod_{i=1}^{N} ',tip:'Product / 连乘',katex:true},
        {label:'\\int_{a}^{b}',tex:'\\int_{a}^{b}  \\,dx',tip:'Definite Integral / 定积分',katex:true,caret:13},
        {label:'\\int_{-\\infty}^{+\\infty}',tex:'\\int_{-\\infty}^{+\\infty}  \\,dt',tip:'Infinite Integral / 无穷积分',katex:true,caret:26},
        {label:'\\iint_{D}',tex:'\\iint_{D}  \\,dx\\,dy',tip:'Double Integral / 二重积分',katex:true,caret:10},
        {label:'\\oint_{C}',tex:'\\oint_{C}  \\,dl',tip:'Contour Integral / 环路积分',katex:true,caret:10},
        {label:'\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',tex:'\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',tip:'2×2 Matrix ( ) / 2×2 圆括号矩阵',katex:true},
        {label:'\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}',tex:'\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}',tip:'2×2 Matrix [ ] / 2×2 方括号矩阵',katex:true},
        {label:'\\begin{pmatrix}a&b&c\\\\d&e&f\\\\g&h&i\\end{pmatrix}',tex:'\\begin{pmatrix} a_{11} & a_{12} & a_{13} \\\\ a_{21} & a_{22} & a_{23} \\\\ a_{31} & a_{32} & a_{33} \\end{pmatrix}',tip:'3×3 Matrix / 3×3 矩阵',katex:true},
        {label:'\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}',tex:'\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}',tip:'Determinant | | / 行列式',katex:true},
        {label:'\\begin{cases}a,&x\\ge 0\\\\b,&x<0\\end{cases}',tex:'\\begin{cases} a, & x \\ge 0 \\\\ b, & x < 0 \\end{cases}',tip:'Piecewise Brace (2 rows) / 大花括号分段(2行)',katex:true},
        {label:'\\begin{cases}a\\\\b\\\\c\\end{cases}',tex:'\\begin{cases} a, & c_1 \\\\ b, & c_2 \\\\ c, & c_3 \\end{cases}',tip:'Piecewise Brace (3 rows) / 大花括号分段(3行)',katex:true},
        {label:'\\left\\{\\ \\ \\right\\}',tex:'\\left\\{  \\right\\}',tip:'Large Braces / 自适应大花括号',katex:true,wrap:['\\left\\{ ',' \\right\\}'],caret:8},
        {label:'\\begin{aligned}y&=a\\\\&=b\\end{aligned}',tex:'\\begin{aligned} y &= a + b \\\\ &= c \\end{aligned}',tip:'Aligned Equations / 多行对齐公式',katex:true},
      ],
    },
    {
      id:'common',en:'Common',zh:'常用结构与符号',kind:'struct',
      items:[
        {label:'\\frac{a}{b}',tex:'\\frac{a}{b}',tip:'Fraction / 分式',katex:true,wrap:['\\frac{','}{}'],caret:6},
        {label:'\\sqrt{x}',tex:'\\sqrt{x}',tip:'Square Root / 根号',katex:true,wrap:['\\sqrt{','}'],caret:6},
        {label:'\\frac{\\partial y}{\\partial x}',tex:'\\frac{\\partial y}{\\partial x}',tip:'Partial Derivative / 偏导数',katex:true},
        {label:'\\frac{dy}{dt}',tex:'\\frac{dy}{dt}',tip:'Derivative / 微分',katex:true},
        {label:'\\left(\\ \\right)',tex:'\\left(  \\right)',tip:'Auto Parentheses / 自适应括号',katex:true,wrap:['\\left( ',' \\right)'],caret:7},
        {label:'\\left|\\ \\right|',tex:'\\left|  \\right|',tip:'Magnitude / 绝对值与模值',katex:true,wrap:['\\left| ',' \\right|'],caret:7},
        {label:'\\overline{x}',tex:'\\overline{x}',tip:'Overline / 均值或均方上划线',katex:true,wrap:['\\overline{','}'],caret:10},
        {label:'\\vec{x}',tex:'\\vec{x}',tip:'Vector / 向量',katex:true,wrap:['\\vec{','}'],caret:5},
        {label:'\\cdot',tex:'\\cdot ',tip:'Dot / 点乘',katex:true},
        {label:'\\times',tex:'\\times ',tip:'Times / 乘号',katex:true},
        {label:'\\pm',tex:'\\pm ',tip:'Plus-Minus / 正负号',katex:true},
        {label:'\\infty',tex:'\\infty',tip:'Infinity / 无穷大',katex:true},
        {label:'\\le',tex:'\\le ',tip:'Less or Equal / 小于等于',katex:true},
        {label:'\\ge',tex:'\\ge ',tip:'Greater or Equal / 大于等于',katex:true},
        {label:'\\approx',tex:'\\approx ',tip:'Approximately / 约等于',katex:true},
        {label:'\\ne',tex:'\\ne ',tip:'Not Equal / 不等于',katex:true},
        {label:'\\ll',tex:'\\ll ',tip:'Much Less / 远小于',katex:true},
        {label:'\\gg',tex:'\\gg ',tip:'Much Greater / 远大于',katex:true},
        {label:'\\in',tex:'\\in ',tip:'Element of / 属于',katex:true},
        {label:'\\notin',tex:'\\notin ',tip:'Not an element of / 不属于',katex:true},
        {label:'\\subset',tex:'\\subset ',tip:'Proper subset / 真包含于',katex:true},
        {label:'\\subseteq',tex:'\\subseteq ',tip:'Subset or equal / 包含于',katex:true},
        {label:'\\supset',tex:'\\supset ',tip:'Proper superset / 真包含',katex:true},
        {label:'\\supseteq',tex:'\\supseteq ',tip:'Superset or equal / 包含',katex:true},
        {label:'\\cup',tex:'\\cup ',tip:'Union / 并集',katex:true},
        {label:'\\cap',tex:'\\cap ',tip:'Intersection / 交集',katex:true},
        {label:'\\emptyset',tex:'\\emptyset ',tip:'Empty set / 空集',katex:true},
        {label:'\\forall',tex:'\\forall ',tip:'For all / 任意',katex:true},
        {label:'\\exists',tex:'\\exists ',tip:'Exists / 存在',katex:true},
        {label:'\\land',tex:'\\land ',tip:'Logical AND / 逻辑与',katex:true},
        {label:'\\lor',tex:'\\lor ',tip:'Logical OR / 逻辑或',katex:true},
        {label:'\\neg',tex:'\\neg ',tip:'Logical NOT / 逻辑非',katex:true},
        {label:'\\Rightarrow',tex:'\\Rightarrow ',tip:'Implies / 推出',katex:true},
        {label:'\\Leftrightarrow',tex:'\\Leftrightarrow ',tip:'If and only if / 等价于',katex:true},
        {label:'\\partial',tex:'\\partial ',tip:'Partial / 偏微符号',katex:true},
        {label:'^{\\circ}',tex:'^\\circ',tip:'Degree / 度数符号',katex:true},
        {label:'\\to',tex:'\\to ',tip:'Arrow / 趋近箭头',katex:true},
        {label:'\\angle',tex:'\\angle ',tip:'Phase Angle / 相位角',katex:true},
      ],
    },
  ];
  let activeMathPresetTab='ops-matrix-braces';
  const paragraphInsert=new WeakMap<HTMLTextAreaElement,(value:BodyContent,start:number,end:number)=>void>();
  function editEquation(section:string,block:ViewBlock){
    formula(section,null,undefined,{id:block.id,tex:block.tex??'',numbered:block.tags.numberEquation});
  }
  function formula(section:string,host:HTMLInputElement|HTMLTextAreaElement|null,index?:number,existing?:{id:string;tex:string;numbered?:boolean},onDisplay?:(tex:string,numbered:boolean)=>void){
    if(isBrowseMode())return;
    const target=host?.isConnected&&host.closest('section')?.dataset.section===section?host:null;
    const start=target?.selectionStart??0,end=target?.selectionEnd??start;
    showPanel(existing?'Edit equation':'Insert equation','<div class="math-presets" id="math-presets"></div><label>'+t('Markdown Math')+'</label><textarea id="tex" rows="3" placeholder="'+pick('Example: A_0 or \\frac{V_{ref}}{2}','例如：A_0 或 \\frac{V_{ref}}{2}')+'"></textarea><div id="math-view"></div>',true);
    const insert=target instanceof HTMLTextAreaElement?paragraphInsert.get(target):undefined;
    let display=!target||!!insert&&index!==undefined;
    let insertedBlock=false;
    if(!target||insert){
      el('math-view').insertAdjacentHTML('afterend',
        '<div class="dialog-math-opts">'+
          (insert?'<div class="math-preset-tabs" id="math-placement"></div>':'')+
          numberControl('dialog-number',existing?.numbered)+
        '</div>');
    }
    const input=el('tex') as HTMLTextAreaElement;
    editorFocus.attachEquation(input);
    input.value=MathPunctuation.tex(existing?.tex??target?.value.slice(start,end)??'');
    const source=()=>{
      const raw=MathPunctuation.tex(input.value).trim();
      const marker=raw.startsWith('$$')?'$$':'$';
      return raw.startsWith(marker)&&raw.endsWith(marker)&&raw.length>=marker.length*2
        ?raw.slice(marker.length,-marker.length).trim():raw;
    };
    const actions=panelActions();
    const apply=button(actions,t(existing?'Save':'Insert'),()=>{
      const tex=source();
      const numbered=display&&(el('dialog-number') as HTMLInputElement).checked;
      insertedBlock=display;
      panel.close();
      if(display&&onDisplay){onDisplay(tex,numbered);return}
      if(display&&target&&insert){
        if(!target.isConnected)return;
        const from=start>0&&target.value[start-1]==='\n'?start-1:start;
        const to=target.value[end]==='\n'?end+1:end;
        insert({kind:'math',tex,numbered},from,to);
      }else if(target){
        target.focus();target.setSelectionRange(start,end);
        if(!document.execCommand('insertText',false,'$'+tex+'$')){
          target.setRangeText('$'+tex+'$',start,end,'end');
          target.dispatchEvent(new Event('input',{bubbles:true}));
        }
      }else {
        if(existing)void runAction(()=>api.editMathBlock(existing.id,tex,numbered));
        else void insertFromPanel(section,index,()=>api.insertMathBlock(section,tex,index,numbered));
      }
    },'solid');
    const katexApi=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
    const preview=()=>{
      const tex=source();
      apply.disabled=true;
      if(!tex){el('math-view').textContent='';return}
      const renderOpts={displayMode:display||!!insert,trust:false,throwOnError:true,maxExpand:500,maxSize:25};
      try{
        MathWrap.layout(tex,display&&autoWrap,t=>katexApi.render(MathPunctuation.forRender(t),el('math-view'),renderOpts));
        apply.disabled=false;
      }catch{el('math-view').textContent=t('Check the formula syntax.')}
    };
    if(insert){
      const modes=el('math-placement');
      const refreshMode=()=>{
        modes.querySelectorAll('button').forEach((btn,i)=>{
          const active=display===(i===1);
          btn.classList.toggle('sel',active);
          btn.setAttribute('aria-pressed',String(active));
        });
        el('dialog-number').closest('label')!.hidden=!display;
      };
      for(const mode of [false,true]){
        button(modes,t(mode?'Display':'Inline'),()=>{display=mode;refreshMode();preview()});
      }
      refreshMode();
    }
    const insertPreset=(item:MathPreset)=>{
      const s=input.selectionStart??input.value.length;
      const e=input.selectionEnd??s;
      const selected=input.value.slice(s,e);
      let insertion=item.tex;
      let caretPos=s+(item.caret??insertion.length);
      if(selected&&item.wrap){
        insertion=item.wrap[0]+selected+item.wrap[1];
        caretPos=s+insertion.length;
      }else if(item.tex.startsWith('\\')&&/[A-Za-z]$/.test(item.tex)){
        const nextChar=input.value[e]??'';
        if(/[A-Za-z]/.test(nextChar)){insertion+=' ';caretPos=s+insertion.length}
      }
      input.focus();
      input.setSelectionRange(s,e);
      if(!document.execCommand('insertText',false,insertion)){
        input.setRangeText(insertion,s,e,'end');
      }
      input.setSelectionRange(caretPos,caretPos);
      preview();
    };
    const presetHost=el('math-presets');
    const tabBar=document.createElement('div');tabBar.className='math-preset-tabs';
    const grid=document.createElement('div');grid.className='math-preset-grid';
    presetHost.append(tabBar,grid);
    const renderPresetTab=(groupId:string)=>{
      activeMathPresetTab=groupId;
      tabBar.querySelectorAll<HTMLButtonElement>('button').forEach(btn=>btn.classList.toggle('sel',btn.dataset.group===groupId));
      const group=MATH_PRESET_GROUPS.find(g=>g.id===groupId)??MATH_PRESET_GROUPS[0]!;
      grid.className='math-preset-grid '+group.kind;
      grid.replaceChildren();
      for(const item of group.items){
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='math-preset-btn';
        btn.title=(item.tip?item.tip+' · ':'')+item.tex.trim();
        btn.onmousedown=e=>e.preventDefault();
        btn.onclick=()=>insertPreset(item);
        if(item.katex){
          try{katexApi.render(MathPunctuation.forRender(item.label),btn,{displayMode:false,strict:'ignore',trust:false,throwOnError:false})}
          catch{btn.textContent=item.tex.trim()}
        }else{
          btn.textContent=item.label;
        }
        grid.append(btn);
      }
    };
    for(const group of MATH_PRESET_GROUPS){
      const tab=document.createElement('button');
      tab.type='button';
      tab.dataset.group=group.id;
      tab.textContent=pick(group.en,group.zh);
      tab.onmousedown=e=>e.preventDefault();
      tab.onclick=()=>renderPresetTab(group.id);
      tabBar.append(tab);
    }
    renderPresetTab(activeMathPresetTab);
    input.onkeydown=event=>{
      if(event.key!=='Enter'||event.isComposing||event.keyCode===229||event.defaultPrevented||
         event.ctrlKey||event.metaKey||event.shiftKey)return;
      event.preventDefault();event.stopPropagation();
      if(event.repeat)return;
      if(event.altKey){
        if(!document.execCommand('insertLineBreak')){
          input.setRangeText('\n',input.selectionStart,input.selectionEnd,'end');
          input.dispatchEvent(new Event('input',{bubbles:true}));
        }
      }else if(!apply.disabled)apply.click();
    };
    input.oninput=preview;input.addEventListener('compositionend',preview);preview();
    panel.onclose=()=>{panel.onclose=null;if(!insertedBlock&&target?.isConnected)target.focus()};
  }
  async function editPreview(e:MouseEvent,field:HTMLInputElement|HTMLTextAreaElement,preview:HTMLElement){
    if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
      (e.target as Element).closest('.eq-ref,a,button'))return;
    e.preventDefault();e.stopPropagation();
    window.getSelection()?.removeAllRanges();
    positionCaret(field,preview,e.clientX,e.clientY);
    if(isBrowseMode())await setBrowseMode(false,false);
    if(field.isConnected&&!isDocReadOnly())field.focus({preventScroll:true});
  }
  function positionCaret(input:HTMLInputElement|HTMLTextAreaElement,preview:Element,x:number,y:number) {
    const range=document.caretRangeFromPoint(x,y);
    if(!range||!preview.contains(range.startContainer))return;
    const offset=sourceOffset(preview,range.startContainer,range.startOffset);
    input.setSelectionRange(offset,offset);
  }
  function sourceOffset(preview:Element,container:Node,position:number){
    const before=document.createRange();
    before.selectNodeContents(preview);
    before.setEnd(container,position);
    const part=before.cloneContents();
    part.querySelector('.adcn-section-num')?.remove();
    part.querySelectorAll<HTMLElement>('[data-equation]').forEach(a=>a.replaceWith('[[eq:'+a.dataset.equation+']]'));
    part.querySelectorAll<HTMLElement>('[data-display-tex]').forEach(n=>n.replaceWith('$$'+n.dataset.displayTex+'$$'));
    part.querySelectorAll('.katex-display,.katex').forEach(k=>{
      const tex=k.querySelector('annotation')?.textContent;
      const marker=k.matches('.katex-display')?'$$':'$';
      k.replaceWith(tex?marker+tex+marker:'');
    });
    return part.textContent?.length??0;
  }
  type Language=import('../../contracts').ScriptLanguage;
  const languages:Record<Language,string>={
    matlab:'MATLAB',systemverilog:'SystemVerilog',verilog:'Verilog',veriloga:'Verilog-A',
    verilogams:'Verilog-AMS',python:'Python',bash:'Bash',tcl:'Tcl',skill:'SKILL',
    ocean:'OCEAN',spectre:'Spectre netlist',shell:'Shell',text:'Plain text'
  };
  const keywords:Record<Language,string>={
    matlab:'function end if else elseif for while switch case otherwise break continue return try catch classdef global persistent parfor zeros ones plot fft abs size length disp linspace figure hold',
    python:'as async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or and pass raise return try while with yield True False None print range len self',
    systemverilog:'logic always_ff always_comb always_latch interface endinterface typedef enum class endclass package endpackage struct assert property endproperty bit int string virtual automatic modport import export unique foreach constraint randomize covergroup endgroup',
    verilog:'module endmodule input output inout wire reg assign always initial begin end if else for while case endcase default parameter localparam function endfunction task endtask posedge negedge generate endgenerate integer real timescale include define',
    veriloga:'analog electrical branch discipline enddiscipline nature endnature potential flow ground V I transition ddt idt cross timer absdelay laplace_nd white_noise flicker_noise limexp analysis initial_step final_step',
    verilogams:'connectmodule endconnectmodule connectrules endconnectrules wreal discrete continuous',
    bash:'if then else elif fi while for in do done case esac function export local echo printf read set source exit test cd grep awk sed',
    tcl:'proc set puts expr if then else elseif for foreach while return break continue source switch catch global variable incr list lappend namespace eval',
    skill:'procedure let prog if then else when unless cond case foreach for while return nil t car cdr cons list setq printf sprintf dbOpenCellViewByType dbCreateInst geGetEditCellView',
    ocean:'simulator design resultsDir modelFile analysis desVar option temp run save selectResult openResults getData plot ocnPrint output results value v i clip db20 phase',
    spectre:'simulator lang spectre global include section endsection library endlibrary parameters subckt ends model inline save saveOptions options tran ac dc stb noise pss pac pnoise montecarlo statistics vary process mismatch resistor capacitor inductor vsource isource bsource',
    shell:'',text:''
  };
  keywords.shell=keywords.bash;
  keywords.systemverilog+=' '+keywords.verilog;
  keywords.veriloga+=' '+keywords.verilog;
  keywords.verilogams+=' '+keywords.veriloga;
  keywords.ocean+=' '+keywords.skill;
  function languageOptions(selected:Language){
    return Object.entries(languages).map(([id,label])=>'<option value="'+id+'" '+(selected===id?'selected':'')+'>'+esc(t(label))+'</option>').join('');
  }
  function highlight(source:string,lang:Language){
    if(lang==='text')return esc(source);
    if(!Object.hasOwn(keywords,lang))return esc(source);
    const words=new Set(keywords[lang].split(' '));
    const comment=lang==='matlab'?/%\{[\s\S]*?%\}|%.*/:
      ['bash','shell','tcl','python'].includes(lang)?/#.*/:
      ['skill','ocean'].includes(lang)?/;.*/:lang==='spectre'?/^\s*\*.*|\/\/.*|\/\*[\s\S]*?\*\//:
      /\/\/.*|\/\*[\s\S]*?\*\//;
    const tokens=new RegExp('('+comment.source+')|'+
      /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+'[bBodDhH][0-9a-fA-F_xXzZ]+|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[a-zA-Z]*)|([\x60$]?[a-zA-Z_]\w*)/.source,'gm');
    let html='',pos=0;
    for(const match of source.matchAll(tokens)){
      const token=match[0];
      const type=match[1]?'comment':match[2]?'string':match[3]?'number':
        words.has(token)||/^[\x60$]/.test(token)?'keyword':source[match.index+token.length]==='('?'call':'';
      html+=esc(source.slice(pos,match.index))+(type?'<span class="syn-'+type+'">'+esc(token)+'</span>':esc(token));
      pos=match.index+token.length;
    }
    return html+esc(source.slice(pos));
  }
  type BodyContent=import('../desktop-session').BodyContent;
  function codeLanguage(name:string){
      const key=name.toLowerCase().replace(/[\s_-]/g,'');
      const aliases:Record<string,Language>={sv:'systemverilog',v:'verilog',va:'veriloga',vams:'verilogams',py:'python',sh:'bash',m:'matlab',spectrenetlist:'spectre',scs:'spectre',il:'skill',ocn:'ocean'};
      const lang=Object.hasOwn(aliases,key)?aliases[key]! : Object.hasOwn(languages,key)?key as Language:'text';
      return lang;
  }

  function clipboardBlock(data:DataTransfer):BodyContent|File|null {
    const text=data.getData('text/plain').replace(/\r\n?/g,'\n');
    const fenced=/^\s*\x60{3}([^\n\x60]*)\n([\s\S]*?)\n?\x60{3}\s*$/.exec(text);
    if(fenced)return {kind:'code',language:codeLanguage(fenced[1]!),code:fenced[2]!};
    const image=Array.from(data.files).find(file=>file.type.startsWith('image/'));
    // Word wraps a standalone drawing in an empty HTML layout table.
    if(image&&!text.trim()&&!text.includes('\t'))return image;
    const grid=TableEditing.clipboardTable(text,data.getData('text/html'));
    if(grid)return {kind:'table',...grid};
    // Inspect inert markup only. Never mount clipboard HTML or load external images.
    const template=document.createElement('template');
    template.innerHTML=data.getData('text/html');
    const html=template.content;
    const pre=html.querySelector('pre')??(!text||text.trim()===html.querySelector('code')?.textContent?.trim()?html.querySelector('code'):null);
    if(pre){
      const lang=/language-([\w-]+)/i.exec(pre.className+' '+pre.querySelector('code')?.className);
      return {kind:'code',language:codeLanguage(lang?.[1]??''),code:text||pre.textContent||''};
    }
    const display=/^\s*(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])\s*$/.exec(text);
    const tex=display?.[1]??display?.[2]??html.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    if(tex?.trim()&&!tex.includes('$$')&&!/^\s*\$(?!\$)/.test(text))return {kind:'math',tex:tex.trim()};
    const rows=text.trim().split('\n');
    if(rows.length>=2&&rows.every(row=>row.includes('|'))){
      const cells=rows.map(row=>row.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim()));
      if(cells[1]!.every(x=>/^:?-{3,}:?$/.test(x))&&cells.every(row=>row.length===cells[0]!.length))
        return {kind:'table',tsv:cells.filter((_,i)=>i!==1).map(row=>row.join('\t')).join('\n')};
    }
    if(text.includes('\t')&&!text.trimEnd().split('\n').every(row=>!row.trimStart().includes('\t')))
      return {kind:'table',tsv:text};
    return image??null;
  }

  let closeQuickTags: (()=>void)|undefined;
  function quickTags(ta:HTMLTextAreaElement,section:string,block:string,
    heading?:(level:1|2|3|4)=>void){
    const caret=ta.selectionStart;
    const box=ta.getBoundingClientRect();
    const menu=document.createElement('div');
    menu.id='quick-tags';menu.className='context';
    menu.innerHTML='<input type="search" placeholder="'+esc(t('Find a Tag'))+'" aria-label="'+esc(t('Find a Tag'))+'" autocomplete="off"><div role="listbox"></div>';
    el('adcn').append(menu);
    const query=menu.querySelector('input')!,list=menu.querySelector('div')!;
    const options=Object.entries(tags).filter(([id])=>WIRED_TAG_IDS.has(id))
      .map(([id,[rawName,svg,color]])=>{
        const style=['tag-sim','tag-spec','tag-debug','tag-layout'].includes(id)?extensionStyle(rawName):undefined;
        return {id,name:style?.name??t(rawName),rawName,svg:style?.icon??svg,color:style?.color??tagTone(id,color)};
      });
    extensionNames().forEach((rawName,i)=>{
      if(rawName==='Layout')return;
      const {name,icon:svg,color}=extensionStyle(rawName);
      options.push({id:'extension-'+i,name,rawName,svg,color});
    });
    stored<Group[]>('groups',[starter]).forEach((group,i)=>options.push({
      id:'group-'+i,name:t(group.name),rawName:group.name,svg:'Folder',color:group.color
    }));
    const close=(restore=false)=>{
      closeQuickTags=undefined;
      menu.remove();
      document.removeEventListener('pointerdown',outside,true);
      window.removeEventListener('blur',dismiss);
      if(restore&&ta.isConnected){ta.focus({preventScroll:true});ta.setSelectionRange(caret,caret)}
    };
    closeQuickTags=()=>close(true);
    const dismiss=()=>close();
    function outside(event:PointerEvent){if(!menu.contains(event.target as Node))close()}
    document.addEventListener('pointerdown',outside,true);
    window.addEventListener('blur',dismiss);
    function choose(id:string){
      close(true);
      if(!ta.isConnected)return;
      const point=insertionPoint(block);
      if(!point||point.section?.id!==section)return;
      if(id==='tag-conclusion'&&heading&&!ta.value){
        void runAction(async()=>{
          const result=await api.edit({action:'convert',section,block,kind:'conclusion'});
          return focusResult(result,'blk:'+block);
        });return;
      }
      const level=headingLevel(id);
      if(level){
        if(heading)heading(level);
        else insertHeading(level,point.before);
        return;
      }
      addTag(id,section,ta,point.index);
    }
    let active=0;
    function mark(next:number){
      const rows=list.querySelectorAll('button');
      if(!rows.length)return;
      active=(next+rows.length)%rows.length;
      rows.forEach((b,i)=>b.setAttribute('aria-selected',String(i===active)));
      rows[active]!.scrollIntoView({block:'nearest'});
    }
    function filter(){
      const q=query.value.trim().toLowerCase();
      list.replaceChildren();
      for(const {id,name,rawName,svg,color} of options){
        const alias=id==='tag-math'?'equation formula':id.startsWith('sec-')?'heading '+id.at(-1):'';
        if(![name,rawName,id,alias].some(s=>s.toLowerCase().includes(q)))continue;
        const b=button(list,icon(svg)+esc(name),()=>choose(id));
        b.dataset.tag=id;b.style.setProperty('--tone',color);
        b.setAttribute('role','option');b.onmousedown=e=>e.preventDefault();
      }
      if(!list.childElementCount)list.textContent=t('No tags found');
      mark(0);
    }
    query.oninput=filter;
    query.onkeydown=e=>{
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Tab'||(e.key==='Backspace'&&!query.value)){
        e.preventDefault();close(true);return;
      }
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();mark(active+(e.key==='ArrowDown'?1:-1))}
      if(e.key===' '&&!query.value){
        e.preventDefault();close(true);document.execCommand('insertText',false,'/ ');return;
      }
      if(e.key==='Enter'||(e.key==='/'&&!query.value)){
        e.preventDefault();
        const choice=list.querySelector<HTMLButtonElement>('button[aria-selected=true]');
        if(e.key==='Enter'&&choice)choice.click();
        else {close(true);document.execCommand('insertText',false,'/'+query.value)}
      }
    };
    hideContextMenu();
    menu.style.left=Math.max(6,Math.min(box.left,innerWidth-260))+'px';
    menu.style.top=Math.max(6,Math.min(box.bottom+4,innerHeight-330))+'px';
    filter();query.focus({preventScroll:true});
  }

  function wireSlash(ta:HTMLTextAreaElement,owner:()=>string,block:string,heading?:(level:1|2|3|4)=>void){
    ta.addEventListener('keydown',e=>{
      if(e.key!=='/'||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||ta.readOnly||ta.selectionStart!==ta.selectionEnd)return;
      if(ta.selectionStart&&!/\s/.test(ta.value[ta.selectionStart-1]!))return;
      const prefix=ta.value.slice(0,ta.selectionStart);
      if((prefix.match(/(?<!\\)\${1,2}/g)?.length??0)%2)return;
      e.preventDefault();e.stopPropagation();quickTags(ta,owner(),block,heading);
    });
  }

  function wireParagraph(ta:HTMLTextAreaElement,owner:()=>string,block:string){
    function insert(value:BodyContent|File,start=ta.selectionStart,end=ta.selectionEnd){
      const source=ta.value,section=owner(),origin=editorPoint();
      const ids=new Set(currentState?.sections.map(s=>s.id));
      ta.readOnly=true;
      void runAction(async()=>{
        const content:BodyContent=value instanceof File
          ?{kind:'image',data:new Uint8Array(await value.arrayBuffer())}:value;
        const res=await api.edit({action:'body',section,block,source,start,end,content});
        if(res.ok){
          const target=res.state.sections.find(s=>!ids.has(s.id));
          if(target){
            // An inline heading conversion continues the active typing session.
            revealInsertion(res.state,target.id);
            return focusResult(res,'title:'+target.id,target.titleText.length);
          }else {
            const blocks=res.state.sections.find(s=>s.id===section)?.blocks;
            const index=currentState?.sections.find(s=>s.id===section)?.blocks.findIndex(b=>b.id===block)??-1;
            const pos=index+Number(start>0);
            if(content.kind==='code'&&blocks?.[pos])return focusResult(res,'code:'+blocks[pos]!.id,content.code.length);
            if(end<source.length&&blocks?.[pos+1])return focusResult(res,'blk:'+blocks[pos+1]!.id);
          }
        }
        return res;
      },undefined,true,{origin}).catch(()=>tip('Could not insert clipboard content.')).finally(()=>{ta.readOnly=false});
    }
    paragraphInsert.set(ta,insert);
    wireSlash(ta,owner,block,level=>insert({kind:'heading',level,title:''}));
    let insertionStart=0,composing=false;
    ta.addEventListener('beforeinput',()=>{if(!composing)insertionStart=ta.selectionStart});
    ta.addEventListener('compositionstart',()=>{composing=true;insertionStart=ta.selectionStart});
    function completeDisplay(data:string|null){
      if(ta.readOnly||isDocReadOnly()||ta.selectionStart!==ta.selectionEnd)return;
      if(data!=null&&!data.includes('$'))return;
      normalizeFieldValue(ta);
      const match=MathPunctuation.completedDisplay(ta.value,insertionStart,ta.selectionStart);
      if(!match)return;
      const {start,end:pos,tex}=match;
      const from=start>0&&ta.value[start-1]==='\n'?start-1:start;
      const to=ta.value[pos]==='\n'?pos+1:pos;
      if(tex){
        insert({kind:'math',tex},from,to);
      }else{
        // Remove the empty shortcut before opening the dialog so blur saves valid text.
        ta.setRangeText('',start,pos,'end');
        formula(owner(),null,undefined,undefined,(value,numbered)=>{
          if(ta.isConnected)insert({kind:'math',tex:value,numbered},from,to-(pos-start));
        });
      }
    }
    ta.addEventListener('input',event=>{
      const input=event as InputEvent;
      if(!composing&&!input.isComposing&&input.inputType?.startsWith('insert'))completeDisplay(input.data);
    });
    ta.addEventListener('compositionend',event=>{
      composing=false;completeDisplay(event.data);
    });
    ta.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.isComposing||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||ta.readOnly)return;
      if(e.key==='Tab'){
        e.preventDefault();
        const start=ta.selectionStart,end=ta.selectionEnd;
        const indent='\u3000\u3000';
        if(start!==end)ta.setSelectionRange(start,start);
        document.execCommand('insertText',false,indent);
        if(start!==end)ta.setSelectionRange(start+indent.length,end+indent.length);
        return;
      }
      if(ta.selectionStart!==ta.selectionEnd)return;
      if(e.key!=='Enter'&&e.key!==' ')return;
      const pos=ta.selectionStart;
      const start=ta.value.slice(0,pos).lastIndexOf('\n')+1;
      const line=ta.value.slice(start,pos);
      const display=/^\s*\$\$((?:(?!\$\$).)+)\$\$\s*$/.exec(line);
      if(display&&e.key==='Enter'&&(pos===ta.value.length||ta.value[pos]==='\n')){
        e.preventDefault();
        insert({kind:'math',tex:display[1]!.trim()},Math.max(0,start-1),pos+(pos<ta.value.length?1:0));
        return;
      }
      const match=/^(#{1,4})(?:[ \t]+(.*))?$/.exec(line);
      if(match&&(e.key==='Enter'||match[2]===undefined)){
        e.preventDefault();
        insert({kind:'heading',level:match[1]!.length as 1|2|3|4,title:match[2]?.trim()??''},start,pos);
        return;
      }
      if(e.key==='Enter'&&pos===ta.value.length){
        const complete=/^\x60{3}([^\n\x60]*)\n([\s\S]*?)\n?\x60{3}\s*$/.exec(ta.value);
        if(complete){
          e.preventDefault();
          insert({kind:'code',language:codeLanguage(complete[1]!),code:complete[2]!},0,pos);
          return;
        }
      }
      const fence=/^\x60{3}([^\n\x60]*)$/.exec(line);
      if(e.key==='Enter'&&fence){
        e.preventDefault();
        insert({kind:'code',language:codeLanguage(fence[1]!),code:''},start,pos);
      }
    });
    ta.addEventListener('paste',e=>{
      e.stopPropagation();
      if(!e.clipboardData||ta.readOnly)return;
      const value=clipboardBlock(e.clipboardData);
      if(value){e.preventDefault();insert(value);return}
      const inline=/^\s*\\\((.+?)\\\)\s*$/.exec(e.clipboardData.getData('text/plain'));
      if(inline){
        e.preventDefault();
        document.execCommand('insertText',false,'$'+inline[1]+'$');
      }
    });
  }
  function wireOrderedList(field:HTMLTextAreaElement){
    const refresh=()=>field.classList.toggle('list-edit',/^\d{1,9}\. /m.test(field.value));
    refresh();field.addEventListener('input',refresh);
    field.addEventListener('keydown',event=>{
      if(event.isComposing||event.defaultPrevented||event.shiftKey||event.ctrlKey||event.altKey||
         event.key!=='Enter'||field.readOnly||field.selectionStart!==field.selectionEnd)return;
      const cursor=field.selectionStart;
      const start=field.value.slice(0,cursor).lastIndexOf('\n')+1;
      const line=field.value.slice(start).split('\n',1)[0]!;
      const item=/^(\d{1,9})\. (.*)$/.exec(line);
      if(!item||cursor<start+item[1]!.length+2)return;
      event.preventDefault();
      if(!item[2]!.trim()){
        field.setSelectionRange(start,start+line.length);
        document.execCommand('delete');
      }else{
        const next=Number(item[1])+1;
        document.execCommand('insertText',false,'\n'+(next<=999999999?next+'. ':''));
      }
    });
  }
  function draftFocus(input:HTMLInputElement|HTMLTextAreaElement,owner:()=>string,block:string|null) {
    input.onfocus=()=>{clearSelection();interaction.host=input;interaction.block=block;selectCard(owner())};
    input.addEventListener('keydown',e=>{
      if(!(e instanceof KeyboardEvent)||e.isComposing)return;
      if(e.key==='Escape')input.blur();
      if(!e.shiftKey&&!e.metaKey&&e.ctrlKey&&e.altKey&&e.code==='KeyR'&&input instanceof HTMLTextAreaElement){
        e.preventDefault();equationPicker(input);return;
      }
      if(!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&e.altKey&&e.code==='Equal'){e.preventDefault();formula(owner(),input)}
      if(e.key==='Enter'&&!e.shiftKey&&input instanceof HTMLInputElement){
        e.preventDefault();
        if(!e.repeat)void insertTextTag(owner());
      }
    });
  }
  async function openTemplates(){
    const items=await api.listTemplates();
    showPanel('Templates',items.length
      ?pick('<p class="dim">Choose a template to create a document.</p>','<p class="dim">选择一个模板以创建新文档。</p>')
      :pick('<p class="dim">Use Save as Template in a document to reuse it in other projects.</p>','<p class="dim">在文档中使用“另存为模板”，即可在其他项目中复用。</p>'));
    for(const item of items)button(details,icon('LayoutTemplate')+esc(item.name),()=>{
      panel.close();createDoc(item.id);
    },'file');
  }
  function saveTemplate(){
    showPanel('Save as Template','<label>'+t('Template name')+'</label><input id="template-name" maxlength="96"><p class="dim">'+
      pick('Keep headings, table headers and equations. Clear text, conclusions and table data.','保留标题结构、表头和公式，清空正文、结论和表格数据。')+
      '</p>');
    const input=el('template-name') as HTMLInputElement;
    input.value=currentState?.statusBar.documentName??'';
    button(panelActions(),t('Save template'),async()=>{
      if(!input.value.trim())return;
      if(!await draftsReady()){panel.close();return}
      const result=await api.saveTemplate(input.value.trim());
      panel.close();tip(result.ok?'Template saved':result.message||'Save failed');
    },'solid');
  };
  el('search').onclick=()=>void openFind(currentState?.layout.activeView!=='document');
  // Keep the original chord as the command ID so every editor keeps its own scope checks.
  const {commands,loadShortcuts}=ShortcutSettings;
  let bindings=loadShortcuts();
  const binding=(id:string)=>bindings.get(id)??id;
  function shortcutHints(text:string){
    return text.replace(/(?:Ctrl\s*\+\s*(?:(?:Alt|Shift)\s*\+\s*)?[A-Z0=](?![A-Za-z])|Alt\s*\+\s*=|\bDelete\b(?= to remove| 删除| Remove| 移除)|Alt, H, 4|(?:Type|输入) \/)/g,raw=>{
      if(raw.endsWith(' /'))return raw.slice(0,-1)+binding('/');
      if(raw==='Alt, H, 4')return binding('Ctrl+Shift+X')==='Ctrl+Shift+X'?raw:binding('Ctrl+Shift+X');
      return binding(raw.replace(/\s/g,''));
    });
  }
  const shortcutTitles=Array.from(document.querySelectorAll<HTMLElement>('[title]'))
    .filter(node=>/Ctrl|Alt, H/.test(node.title)).map(node=>({node,title:node.title}));
  function refreshShortcuts(){
    for(const {node,title} of shortcutTitles)node.title=shortcutHints(title);
    document.querySelectorAll('.image-slot kbd').forEach(k=>k.textContent=binding('Ctrl+V'));
  }
  refreshShortcuts();
  function customizeShortcuts(){
    showPanel(pick('Customize Shortcuts','自定义快捷键'),'');
    ShortcutSettings.render(details,panelActions(),bindings,button,draft=>{
      bindings=draft;refreshShortcuts();panel.close();
    });
  }
  const parentFolder=el('storage-path') as HTMLInputElement;
  const createButton=el('btn-new-project') as HTMLButtonElement;
  const newProject=el('create-project') as HTMLDialogElement;
  function updateLocation(){
    const name=inputNewProject!.value.trim();
    el('folder-error').textContent='';
    createButton.disabled=!name||!parentFolder.value;
    el('folder-preview').textContent=parentFolder.value&&name
      ?pick('Project folder: ','项目文件夹：')+parentFolder.value.replace(/[\\/]$/,'')+'\\'+name
      :t('Choose a folder outside the application. Keep the entire project folder together when moving or backing it up.');
  }
  async function changeLocation(id:string){
    if(!await draftsReady())return;
    const res=await api.changeLocation(id);
    if(!res)return;
    if(!res.ok){updateChromeFromState(res.state);tip(res.message??'Could not change storage.');return}
    renderState(res.state);tip('Project saved in the new location.');
  }
  async function showFolder(id:string){
    const error=await api.showFolder(id);
    if(error)tip(error);
  }
  el('open-project').onclick=()=>void openProject();
  async function openProject(reconnect?:string){
    if(!await draftsReady())return;
    const res=await api.openProject(reconnect);
    if(!res)return;
    if(!res.ok){tip(res.message??'Cannot open this project.');return}
    renderState(res.state);
    if(res.message)tip(res.message);
  };
  el('new-project').onclick=()=>{
    parentFolder.value='';parentFolder.title='';inputNewProject!.value='';updateLocation();
    newProject.showModal();inputNewProject!.focus();
  };
  inputNewProject!.oninput=updateLocation;
  parentFolder.onclick=()=>el('choose-storage').click();
  el('choose-storage').onclick=async()=>{
    const folder=await api.chooseStorage();
    if(!folder)return;
    if(typeof folder!=='string'){parentFolder.value='';updateLocation();el('folder-error').textContent=folder.error;return}
    parentFolder.value=folder;parentFolder.title=folder;updateLocation();
  };
  let importing=false;
  async function importDocument(kind:'word'|'markdown',file?:File){
    if(importing)return;
    importing=true;
    try{
      if(!await draftsReady())return;
      const result=await (kind==='word'?api.importWord(file):api.importMarkdown(file));
      if(!result)return;
      const dialog=el('create-doc') as HTMLDialogElement;
      if(dialog.open)dialog.close();
      if(result.ok||result.state.activeDocumentId!==currentState?.activeDocumentId){
        interaction.section=null;interaction.block=null;interaction.host=null;tagFilter.clear();extraStatusNote='';
        renderState(result.state);
        el('pane-center').scrollTop=0;
      }
      if(result.message)tip(result.message);
    }catch{tip(kind==='word'?'Cannot read this Word document. Choose a valid, unencrypted .docx file.':'Could not import this file. Please try Import Markdown again.')}
    finally{importing=false}
  }
  async function switchLanguage(next:UiI18n.Lang){
    if(!UiI18n.setLang(next))return;
    populateTextSizes();
    renderTools();
    updateLocation();
    if(!currentState)return;
    if(currentState.layout.activeView==='document')await draftsReady();
    if(currentState)renderState(currentState);
  }
  newDocumentMenu(el('new-tab'));
  const openMathReference=()=>{
    type RefItem={en:string;zh:string;tex:string;code?:string;display?:boolean};
    type RefSection={id:string;en:string;zh:string;greek?:boolean;items:readonly RefItem[]};
    const sections:readonly RefSection[]=[
      {
        id:'basic',en:'Basic Syntax',zh:'基础语法',
        items:[
          {en:'Inline equation',zh:'行内公式',tex:'V_{ref}=1.2\\text{ V}',code:'$V_{ref}=1.2\\text{ V}$'},
          {en:'Display equation',zh:'独立公式',tex:'H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}',code:'$$H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}$$',display:true},
          {en:'Subscript & superscript',zh:'上下标',tex:'V_{BE},\\ T^{3},\\ n_{i}^{2}',code:'V_{BE}, T^{3}, n_{i}^{2}'},
          {en:'Fraction',zh:'分式',tex:'\\frac{a+b}{c+d}',code:'\\frac{a+b}{c+d}',display:true},
          {en:'Square & nth root',zh:'平方根与 n 次根',tex:'\\sqrt{x},\\ \\sqrt[n]{x}',code:'\\sqrt{x}, \\sqrt[n]{x}'},
          {en:'Auto-sized parentheses',zh:'自适应括号',tex:'\\left(\\frac{a}{b}\\right)',code:'\\left(\\frac{a}{b}\\right)',display:true},
          {en:'Magnitude / absolute value',zh:'绝对值与模值',tex:'\\left|H(j\\omega)\\right|',code:'\\left|H(j\\omega)\\right|'},
          {en:'Overline / mean square',zh:'上划线 / 均方值',tex:'\\overline{V_n^2}',code:'\\overline{V_n^2}'},
          {en:'Accents (hat, tilde, vector)',zh:'帽子、波浪与向量',tex:'\\hat{x},\\ \\tilde{x},\\ \\vec{E},\\ \\dot{x}',code:'\\hat{x}, \\tilde{x}, \\vec{E}, \\dot{x}'},
          {en:'Upright text in math',zh:'公式内正体文本',tex:'\\text{for } 0 \\le t < T_s',code:'\\text{for } 0 \\le t < T_s'},
        ],
      },
      {
        id:'greek',en:'Greek Letters',zh:'希腊字母（大小写）',greek:true,
        items:[
          ...MATH_PRESET_GROUPS[0]!.items.map(it=>({en:it.tex.slice(1),zh:it.tex.slice(1),tex:it.tex})),
          ...MATH_PRESET_GROUPS[1]!.items.map(it=>({en:it.tex.slice(1),zh:it.tex.slice(1),tex:it.tex})),
        ],
      },
      {
        id:'calculus',en:'Sum, Integral & Calculus',zh:'求和、积分与微积分',
        items:[
          {en:'Summation',zh:'有限求和',tex:'\\sum_{i=1}^{N} x_i',code:'\\sum_{i=1}^{N} x_i',display:true},
          {en:'Infinite summation',zh:'无穷求和',tex:'\\sum_{n=-\\infty}^{+\\infty} M_n',code:'\\sum_{n=-\\infty}^{+\\infty} M_n',display:true},
          {en:'Product',zh:'连乘符号',tex:'\\prod_{i=1}^{N} a_i',code:'\\prod_{i=1}^{N} a_i',display:true},
          {en:'Definite integral',zh:'定积分',tex:'\\int_{a}^{b} f(x)\\,dx',code:'\\int_{a}^{b} f(x)\\,dx',display:true},
          {en:'Infinite integral',zh:'无穷积分',tex:'\\int_{-\\infty}^{+\\infty} x(t)e^{-j\\omega t}\\,dt',code:'\\int_{-\\infty}^{+\\infty} x(t)e^{-j\\omega t}\\,dt',display:true},
          {en:'Double & contour integral',zh:'二重与环路积分',tex:'\\iint_{D} f\\,dx\\,dy,\\ \\oint_{C} \\vec{E}\\cdot d\\vec{l}',code:'\\iint_{D} f\\,dx\\,dy, \\oint_{C} \\vec{E}\\cdot d\\vec{l}',display:true},
          {en:'Derivative & partial',zh:'微分与偏导数',tex:'\\frac{dy}{dt},\\ \\frac{\\partial V_{bg}}{\\partial T}',code:'\\frac{dy}{dt}, \\frac{\\partial V_{bg}}{\\partial T}',display:true},
          {en:'Limit',zh:'极限',tex:'\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1',code:'\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1',display:true},
        ],
      },
      {
        id:'matrix',en:'Matrix, Braces & Align',zh:'矩阵、大花括号与对齐',
        items:[
          {en:'Piecewise brace (cases)',zh:'大花括号分段函数',tex:'h(t)=\\begin{cases}1,&\\text{for }0\\le t<T_s\\\\0,&\\text{otherwise}\\end{cases}',code:'h(t)=\\begin{cases}1,&\\text{for }0\\le t<T_s\\\\0,&\\text{otherwise}\\end{cases}',display:true},
          {en:'Large curly braces',zh:'自适应大花括号',tex:'\\left\\{\\frac{a}{b}\\right\\}',code:'\\left\\{\\frac{a}{b}\\right\\}',display:true},
          {en:'Multi-line alignment',zh:'多行等号对齐',tex:'\\begin{aligned}y &= ax + b \\\\ &= cx + d\\end{aligned}',code:'\\begin{aligned}y &= ax + b \\\\ &= cx + d\\end{aligned}',display:true},
          {en:'Matrix ( )',zh:'圆括号矩阵',tex:'\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}',code:'\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}',display:true},
          {en:'Matrix [ ]',zh:'方括号矩阵',tex:'\\begin{bmatrix}1 & 0 \\\\ 0 & 1\\end{bmatrix}',code:'\\begin{bmatrix}1 & 0 \\\\ 0 & 1\\end{bmatrix}',display:true},
          {en:'Determinant | |',zh:'行列式',tex:'\\begin{vmatrix}a & b \\\\ c & d\\end{vmatrix}',code:'\\begin{vmatrix}a & b \\\\ c & d\\end{vmatrix}',display:true},
        ],
      },
      {
        id:'symbols',en:'Operators & Relations',zh:'常用算符与关系符号',
        items:[
          {en:'Dot & cross multiply',zh:'点乘与叉乘',tex:'a \\cdot b,\\ a \\times b',code:'\\cdot , \\times'},
          {en:'Plus-minus & infinity',zh:'正负号与无穷大',tex:'\\pm,\\ \\mp,\\ \\infty',code:'\\pm , \\mp , \\infty'},
          {en:'Inequalities',zh:'不等号与约等于',tex:'\\le,\\ \\ge,\\ \\ne,\\ \\approx,\\ \\equiv,\\ \\propto',code:'\\le , \\ge , \\ne , \\approx , \\equiv , \\propto'},
          {en:'Much less / greater',zh:'远小于 / 远大于',tex:'\\ll,\\ \\gg',code:'\\ll , \\gg'},
          {en:'Arrows',zh:'箭头与推导符号',tex:'\\to,\\ \\leftarrow,\\ \\Rightarrow,\\ \\Leftrightarrow',code:'\\to , \\leftarrow , \\Rightarrow , \\Leftrightarrow'},
          {en:'Set relations',zh:'集合运算与包含关系',tex:'\\in,\\ \\notin,\\ \\subset,\\ \\subseteq,\\ \\supset,\\ \\supseteq,\\ \\cup,\\ \\cap,\\ \\emptyset',code:'\\in , \\notin , \\subset , \\subseteq , \\supset , \\supseteq , \\cup , \\cap , \\emptyset'},
          {en:'Logic operators',zh:'逻辑量词与运算符',tex:'\\forall,\\ \\exists,\\ \\land,\\ \\lor,\\ \\neg',code:'\\forall , \\exists , \\land , \\lor , \\neg'},
          {en:'Circuit & geometry',zh:'并联、垂直、相角与度数',tex:'R_1 \\parallel R_2,\\ \\perp,\\ \\angle 60^\\circ',code:'\\parallel , \\perp , \\angle 60^\\circ'},
          {en:'Partial & nabla',zh:'偏导与梯度算符',tex:'\\partial,\\ \\nabla',code:'\\partial , \\nabla'},
        ],
      },
      {
        id:'ic',en:'Analog / IC Examples',zh:'模拟与 IC 常用示例',
        items:[
          {en:'kT/C sampling noise',zh:'kT/C 采样热噪声',tex:'\\overline{V_n^2} = \\frac{kT}{C}',code:'\\overline{V_n^2} = \\frac{kT}{C}',display:true},
          {en:'Resistor thermal noise',zh:'电阻热噪声',tex:'\\overline{V_n^2} = 4kTR\\Delta f',code:'\\overline{V_n^2} = 4kTR\\Delta f'},
          {en:'Gain in dB',zh:'分贝增益',tex:'A_{dB} = 20\\log_{10}\\left|\\frac{V_{out}}{V_{in}}\\right|',code:'A_{dB} = 20\\log_{10}\\left|\\frac{V_{out}}{V_{in}}\\right|',display:true},
          {en:'BJT collector current',zh:'BJT 集电极电流',tex:'I_C = I_S \\exp\\left(\\frac{V_{BE}}{V_T}\\right)',code:'I_C = I_S \\exp\\left(\\frac{V_{BE}}{V_T}\\right)',display:true},
          {en:'ADC ideal SQNR',zh:'ADC 理想信噪比',tex:'\\text{SQNR} = 6.02N + 1.76\\text{ dB}',code:'\\text{SQNR} = 6.02N + 1.76\\text{ dB}'},
          {en:'Temp. coefficient',zh:'温漂系数 TC',tex:'TC = \\frac{V_{max}-V_{min}}{V_{nominal}(T_{max}-T_{min})}\\times 10^6',code:'TC = \\frac{V_{max}-V_{min}}{V_{nominal}(T_{max}-T_{min})}\\times 10^6',display:true},
        ],
      },
    ];
    showPanel('Markdown Math Reference',
      '<div id="math-help-doc">' +
        '<p class="help-note">'+pick(
          'Use <code>$...$</code> for inline equations inside text, headings or tables, and <code>$$...$$</code> (or the Math tag / <code>'+binding('Alt+=')+'</code>) for display equations. Click Copy to copy any TeX snippet.',
          '正文、标题或表格中使用 <code>$...$</code> 输入行内公式；独立公式可使用 <code>$$...$$</code>、Math 标签或快捷键 <code>'+binding('Alt+=')+'</code>。点击“复制”可直接复制对应代码。'
        )+'</p>'+
        '<div class="help-bar"><input id="math-help-q" type="search" placeholder="'+esc(t('Search formulas or TeX…'))+'"></div>'+
        '<div class="help-tabs" id="math-help-tabs"></div>'+
        '<div class="help-list" id="math-help-list"></div>'+
      '</div>',true);
    const katexApi=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
    const qInput=el('math-help-q') as HTMLInputElement;
    const tabsEl=el('math-help-tabs');
    const listEl=el('math-help-list');
    let activeCat='all';
    const copySnippet=(code:string,btn:HTMLButtonElement)=>{
      const old=btn.textContent;
      void navigator.clipboard.writeText(code).then(()=>{
        btn.textContent=t('Copied');
        window.setTimeout(()=>{if(btn.isConnected)btn.textContent=old},1000);
      },()=>tip('Could not copy to the clipboard.'));
    };
    const renderList=()=>{
      const q=qInput.value.trim().toLowerCase();
      listEl.replaceChildren();
      let shown=0;
      for(const sec of sections){
        if(activeCat!=='all'&&sec.id!==activeCat)continue;
        const matched=sec.items.filter(it=>!q||it.en.toLowerCase().includes(q)||it.zh.toLowerCase().includes(q)||it.tex.toLowerCase().includes(q)||(it.code?.toLowerCase().includes(q)??false));
        if(!matched.length)continue;
        const hdr=document.createElement('div');hdr.className='help-sec';hdr.textContent=pick(sec.en,sec.zh);
        listEl.append(hdr);
        if(sec.greek){
          const grid=document.createElement('div');grid.className='help-greek-grid';
          for(const it of matched){
            const btn=document.createElement('button');btn.type='button';btn.className='help-greek-item';
            btn.title=pick('Click to copy ','点击复制 ')+it.tex;
            const sym=document.createElement('span');
            try{katexApi.render(MathPunctuation.forRender(it.tex),sym,{displayMode:false,strict:'ignore',trust:false,throwOnError:false})}catch{sym.textContent=it.tex}
            const code=document.createElement('code');code.textContent=it.tex;
            btn.append(sym,code);
            btn.onclick=()=>{
              void navigator.clipboard.writeText(it.tex).then(()=>{
                const orig=code.textContent;code.textContent=t('Copied');
                window.setTimeout(()=>{if(code.isConnected)code.textContent=orig},900);
              },()=>tip('Could not copy to the clipboard.'));
            };
            grid.append(btn);shown++;
          }
          listEl.append(grid);
          continue;
        }
        for(const it of matched){
          const row=document.createElement('div');row.className='help-row';
          const desc=document.createElement('div');desc.className='help-desc';desc.textContent=pick(it.en,it.zh);
          const preview=document.createElement('div');preview.className='help-render';
          try{katexApi.render(MathPunctuation.forRender(it.tex),preview,{displayMode:!!it.display,strict:'ignore',trust:false,throwOnError:false})}
          catch{preview.textContent=it.tex}
          const codeText=it.code??it.tex;
          const codeEl=document.createElement('code');codeEl.className='help-code';codeEl.textContent=codeText;
          const cp=document.createElement('button');cp.type='button';cp.className='help-copy';cp.textContent=t('Copy');
          cp.onclick=()=>copySnippet(codeText,cp);
          row.append(desc,preview,codeEl,cp);
          listEl.append(row);shown++;
        }
      }
      if(!shown){
        const empty=document.createElement('div');empty.className='help-empty';empty.textContent=t('No matches');
        listEl.append(empty);
      }
    };
    const tabDefs:[string,string,string][]=[['all','All','全部'],...sections.map(s=>[s.id,s.en,s.zh] as [string,string,string])];
    for(const [id,en,zh] of tabDefs){
      const b=document.createElement('button');b.type='button';b.dataset.cat=id;b.textContent=pick(en,zh);
      if(id===activeCat)b.classList.add('sel');
      b.onclick=()=>{
        activeCat=id;
        tabsEl.querySelectorAll('button').forEach(x=>x.classList.toggle('sel',x.dataset.cat===id));
        renderList();
      };
      tabsEl.append(b);
    }
    qInput.oninput=renderList;
    renderList();
  };
  let autoWrap=localStorage.getItem('adc:wrap-equations')!=='off';
  function toggleEquationWrap(){
    autoWrap=!autoWrap;
    localStorage.setItem('adc:wrap-equations',autoWrap?'on':'off');
    if(currentState)refreshEquationViews(currentState);
  }
  async function archiveProject(action:ArchiveAction,id=''){
    if(!await draftsReady())return;
    tip(pick('Checking project files…','正在检查项目文件…'));
    const result=await api.archive(action,id).catch((e):import('../archive-service').ArchiveResult=>({error:String(e)}));
    if(!result){el('notice').hidden=true;return}
    el('notice').hidden=true;
    const {error,audit,folder}=result;
    const failed=error||audit?.errors.length;
    const heading=failed?pick('Check Failed','检查失败'):folder?
      action==='recover'?pick('Project Recovered','项目已恢复'):pick('Project Exported','项目已导出'):
      audit?.warnings.length?pick('Check Completed with Warnings','检查完成，存在警告'):pick('Integrity Verified','完整性检查通过');
    const lines:string[]=[];
    if(error)lines.push(error);
    if(audit){
      lines.push(pick(audit.documents+' documents · '+audit.versions+' file versions · '+audit.references+' references',
        audit.documents+' 篇文档 · '+audit.versions+' 个文件版本 · '+audit.references+' 个引用'));
      lines.push(...audit.errors,...audit.warnings);
    }
    if(folder)lines.push(folder,action==='recover'?pick('Use Open Project to open this copy.','通过“打开项目”打开此副本。'):
      pick('Open index.html to read offline. Keep the entire folder together.','打开 index.html 离线阅读，请保留整个目录。'));
    if(panel.open){tip(heading+' · '+lines.join(' · '));return}
    showPanel(heading,'<div class="audit-report">'+lines.map(line=>'<p>'+esc(line)+'</p>').join('')+'</div>');
  }
  bindMenu(el('settings'),()=>{
    const rect=el('settings').getBoundingClientRect(),menu=el('adcn-context-menu');
    const langLabel=t('Language');
    const helpLabel=t('Help');
    popup(rect.left,rect.bottom+5,[
      [langLabel,()=>{}],
      [t('Equation Auto Wrap'),toggleEquationWrap],
      [t('Restore Default Workspace'),restoreWorkspace],
      [pick('Project Recovery','项目恢复'),()=>{}],
      [helpLabel,()=>{}],
    ]);
    branch(menu.querySelectorAll('button')[3]!,child=>popup(rect.left,rect.bottom+5,[
      [pick('Verify Archive…','校验归档…'),()=>void archiveProject('verify')],
      [pick('Restore a Copy…','恢复为副本…'),()=>void archiveProject('recover')],
    ],child));
    const wrapBtn=menu.querySelectorAll('button')[1]!;
    wrapBtn.setAttribute('role','menuitemcheckbox');
    wrapBtn.setAttribute('aria-checked',String(autoWrap));
    const langBtn=Array.from(menu.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent===langLabel);
    if(langBtn){
      branch(langBtn,child=>{
        const options:Array<[UiI18n.Lang,string]>=[['en','English'],['zh-CN','简体中文']];
        popup(rect.left,rect.bottom+5,options.map(([code,label])=>[label,()=>void switchLanguage(code)]),child);
        child.querySelectorAll('button').forEach((item,i)=>{
          const selected=options[i]?.[0]===UiI18n.getLang();
          item.setAttribute('role','menuitemradio');
          item.setAttribute('aria-checked',String(selected));
          item.classList.toggle('current-sort',selected);
        });
      });
    }
    const helpBtn=Array.from(menu.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent===helpLabel);
    if(helpBtn){
      branch(helpBtn,child=>{
        popup(rect.left,rect.bottom+5,[
          [pick('Customize Shortcuts','自定义快捷键'),customizeShortcuts],
          [t('Markdown Math Reference'),openMathReference],
        ],child);
      });
    }
    placeMenu(menu,rect.right-menu.offsetWidth,rect.bottom+5);
  });
  bindMenu(el('save-menu'),()=>{
    const rect=el('save-menu').getBoundingClientRect();
    const items:MenuChoices=[[t('Save'),saveDocument]];
    if(!isBrowseMode())items.push([t('Save as Template…'),saveTemplate]);
    popup(rect.left,rect.bottom+5,items);
  });
  homeView!.addEventListener('dragover',event=>{
    if(!event.dataTransfer?.types.includes('Files'))return;
    event.preventDefault();event.dataTransfer.dropEffect='copy';
  });
  homeView!.addEventListener('drop',event=>{
    const files=event.dataTransfer?.files;
    if(!files?.length)return;
    event.preventDefault();event.stopPropagation();
    if(!currentState?.activeProjectId){tip('Select a project first.');return}
    if(files.length!==1||!/[.](md|markdown|docx|doc)$/i.test(files[0]!.name)){tip('Drop one Markdown or Word (.docx) file at a time.');return}
    void importDocument(/[.]docx?$/i.test(files[0]!.name)?'word':'markdown',files[0]);
  },true);
  document.querySelectorAll<HTMLElement>('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog')!.close());
  const finishProperties=async()=>{
    if(await draftsReady()&&panel.open&&details.querySelector('#doc-fields'))panel.close();
  };
  let panelReturn:EditorPoint|undefined;
  function resumePanel(point=panelReturn,scroll=true){
    const origin=panelReturn;
    const resume=()=>{if(!panel.open&&panelReturn===origin)restorePoint(point,scroll)};
    if(panel.open)panel.addEventListener('close',resume,{once:true});
    else resume();
  }
  closePanel.onclick=()=>{
    if(details.querySelector('#doc-fields')){void finishProperties();return}
    panel.close();resumePanel();
  };
  panel.addEventListener('cancel',event=>{
    if(details.querySelector('#doc-fields')){event.preventDefault();void finishProperties()}
    else if(!event.defaultPrevented)resumePanel();
  });
  panel.addEventListener('keydown',event=>{
    if(event.isComposing||event.defaultPrevented)return;
    const equation=details.querySelector<HTMLTextAreaElement>('#tex');
    if(equation&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){
      const inActions=panelFooter.contains(event.target as Node);
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(event.repeat)return;
        if(inActions)closePanel.click();
        else closePanel.focus();
        return;
      }
      if(inActions&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
        event.preventDefault();event.stopPropagation();
        if(event.key==='ArrowUp'){equation.focus();return}
        const buttons=Array.from(panelFooter.querySelectorAll<HTMLButtonElement>('button:enabled:not([hidden])'));
        const index=buttons.indexOf(event.target as HTMLButtonElement);
        const step=event.key==='ArrowLeft'?-1:1;
        if(index>=0)buttons[(index+step+buttons.length)%buttons.length]!.focus();
        return;
      }
    }
    if(!event.isComposing&&!event.metaKey&&documentCommand(event)==='save'&&details.querySelector('#doc-fields')){
      event.preventDefault();if(!event.repeat)saveDocument();
    }
  });
  // A modal backdrop targets the dialog itself, just like its padding. Only
  // dismiss a click that started and ended outside, never a drag or text selection.
  for(const dialog of document.querySelectorAll<HTMLDialogElement>('dialog')){
    let backdrop=false;
    const outside=(event:MouseEvent)=>{
      if(event.target!==dialog)return false;
      const r=dialog.getBoundingClientRect();
      return event.clientX<r.left||event.clientX>=r.right||event.clientY<r.top||event.clientY>=r.bottom;
    };
    dialog.addEventListener('pointerdown',event=>{
      backdrop=event.isPrimary&&event.button===0&&outside(event);
    },true);
    dialog.addEventListener('pointercancel',()=>{backdrop=false});
    dialog.addEventListener('click',event=>{
      const dismiss=backdrop&&outside(event);
      backdrop=false;
      if(!dismiss||!dialog.open)return;
      event.preventDefault();event.stopPropagation();
      // Use the existing Cancel path, including property validation and template cleanup.
      dialog.querySelector<HTMLButtonElement>('[data-close]')!.click();
    },true);
  }
  function tabs(a:string,b:string,one:string,two:string){
    const show=(flag:boolean)=>{
      el(a).classList.toggle('sel',flag);el(b).classList.toggle('sel',!flag);
      el(one).hidden=!flag;el(two).hidden=flag;
    };
    const activate=(first:boolean,event:MouseEvent)=>{
      show(first);
      if(two==='files-list'&&!first&&currentState){renderFiles(currentState);syncFileSelection()}
      // Pointer activation should not trap Enter on a tab. Keep keyboard tab navigation native.
      if(a==='tools-tab'&&event.detail&&interaction.ids.size)returnToCanvas();
    };
    el(a).onclick=e=>activate(true,e);el(b).onclick=e=>activate(false,e);
    return show;
  }
  tabs('outline-tab','files-tab','outline-list','files-list');
  const showRightTab=tabs('tools-tab','properties-tab','toolbox-list','properties');
  bindMenu(el('tag-filter'),()=>{
    const menu=el('adcn-context-menu');
    const counts=new Map<string,number>();
    for(const section of currentState?.sections??[])for(const block of section.blocks){
      const key=tagType(block);
      counts.set(key,(counts.get(key)??0)+1);
    }
    const caption=document.createElement('div');
    caption.className='menu-caption';caption.textContent=t('Filter by Tag');menu.append(caption);
    const choices=['',...Array.from(counts.keys()).sort((a,b)=>labelFor(a).localeCompare(labelFor(b)))];
    for(const key of choices){
      const label=key?labelFor(key):t('All Tags');
      const option=button(menu,'<span class="check"></span>'+esc(label)+
        (key?'<small>'+counts.get(key)+'</small>':''),()=>{},'tag-choice');
      option.dataset.kind=key;
      option.onclick=event=>{
        event.stopPropagation();
        if(!key)tagFilter.clear();
        else if(!tagFilter.delete(key))tagFilter.add(key);
        clearSelection();
        syncOutlineSelection();applyFold();updateChecks();
      };
    }
    function updateChecks(){
      for(const option of menu.querySelectorAll<HTMLElement>('.tag-choice')){
        const key=option.dataset.kind!;
        const checked=key?tagFilter.has(key):!tagFilter.size;
        option.setAttribute('role','menuitemcheckbox');
        option.setAttribute('aria-checked',String(checked));
        option.querySelector('.check')!.textContent=checked?'✓':'';
      }
    }
    const rect=el('tag-filter').getBoundingClientRect();
    menu.hidden=false;placeMenu(menu,rect.right-menu.offsetWidth,rect.bottom+4);updateChecks();
  });
  document.addEventListener('keydown',e=>{
    if(e.isComposing||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){
      const target=e.target as HTMLElement;
      const field=target.matches('#doc-view .adcn-textarea,#doc-view .adcn-title-input,#doc-view .code textarea');
      const card=field&&!isBrowseMode()?target.closest<HTMLElement>('.adcn-section-card'):null;
      if(card?.dataset.section){
        const block=target.closest<HTMLElement>('.adcn-block-item')?.dataset.block;
        e.preventDefault();
        leaveField(target as HTMLInputElement|HTMLTextAreaElement);
        interaction.escape(block??card.dataset.section);
        syncTagSelection(card.dataset.section,block);
        return;
      }
      if(interaction.ids.size)clearCanvasSelection();
      else clearSelection();
      if(target.closest('#doc-view'))target.blur();
    }
    const action=e.metaKey||(!e.ctrlKey&&!e.altKey)?undefined:documentCommand(e);
    if(currentState?.layout.activeView==='document'){
      if(action==='redo'){
        if(!isBrowseMode()&&isTextField()&&!isDocumentField())return;
        e.preventDefault();redo();return;
      }
      if(action==='undo'){
        const target=e.target as Element;
        // A freshly opened cell has no native edit. Let document history handle
        // the preceding table operation instead of swallowing Ctrl+Z.
        if(target.closest('input:not([type=checkbox]),textarea,[contenteditable]')&&
          !target.matches('.adcn-table-cell-input,.table-header-input')&&!atInsertion(target)&&!formatOwnsUndo(target))return;
        e.preventDefault();undoDocument();return;
      }
    }
    if(EditorInput.chord(e)==='Ctrl+K'&&!e.metaKey){e.preventDefault();void openFind(true)}
    if(EditorInput.chord(e)==='Ctrl+F'&&!e.metaKey&&currentState?.layout.activeView==='home'){e.preventDefault();void openFind(true)}
    if(action==='save'){
      e.preventDefault();if(!e.repeat)saveDocument();
    }
  });


  async function flushAllPendingDrafts(): Promise<void> {
    if (pendingDraftFlushes.size === 0) {
      return;
    }
    const flushes = Array.from(pendingDraftFlushes.values());
    for (const fn of flushes) {
      await fn();
    }
  }

  async function draftsReady(): Promise<boolean> {
    try {
      await flushAllPendingDrafts();
      if (pendingDraftFlushes.size === 0) return true;
    } catch {
      tip('Save failed. Your draft is still in the editor.');
      return false;
    }
    const key = pendingDraftFlushes.keys().next().value;
    const field = Array.from(document.querySelectorAll<HTMLElement>('[data-draft-key]'))
      .find(node => node.dataset.draftKey === key);
    field?.focus();
    tip('Check unsaved changes first.');
    return false;
  }
  win.__adcnFlushDrafts = draftsReady;

  function overlayKey(event:KeyboardEvent):boolean{
    const target=event.target;
    if(!(target instanceof Element))return false;
    const dialog=target.closest('dialog[open]');
    // A modal supersedes any document menu that may still be mounted.
    const scope=dialog??document;
    const popup=scope.querySelector<HTMLElement>(':popover-open');
    if(popup){
      if(popup.classList.contains('sim-layout-editor')&&popup.contains(target))return false;
      if(event.key==='Escape'){
        if(!event.isComposing)popup.hidePopover();
        return true;
      }
      // Keep focus and native text selection in the editor while a palette
      // is open. Only its highlighted option can receive keyboard activation.
      const buttons=Array.from(popup.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      const marked=buttons.findIndex(b=>b.hasAttribute('data-key-active'));
      const index=marked<0?buttons.findIndex(b=>b.matches(':focus')):marked;
      const key=event.key;
      if(!event.isComposing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&buttons.length){
        if(key==='Enter'||key===' '){
          if(!event.repeat)buttons[index]?.click();
        }else if(['Tab','ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(key)){
          const backwards=key==='ArrowUp'||key==='ArrowLeft'||(key==='Tab'&&event.shiftKey);
          const next=key==='Home'?0:key==='End'?buttons.length-1:backwards?
            (index<=0?buttons.length-1:index-1):(index+1)%buttons.length;
          buttons.forEach((b,i)=>b.toggleAttribute('data-key-active',i===next));
        }
      }
      return true;
    }
    if(dialog||!contextMenuEl||contextMenuEl.hidden)return false;
    if(event.key==='Escape'){
      const owner=menuOwner;
      hideContextMenu();owner?.focus({preventScroll:true});return true;
    }
    if(event.key==='Tab'){hideContextMenu();return true}
    if(event.isComposing)return !contextMenuEl.contains(target);
    if(contextMenuEl.contains(target)&&target.matches('input,textarea,select'))return false;
    if(['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(event.key)){
      navigateMenu(event,contextMenuEl);return true;
    }
    if((event.key==='Enter'||event.key===' ')&&!event.repeat&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&
      target instanceof HTMLButtonElement&&contextMenuEl.contains(target))target.click();
    return true;
  }
  function navigateMenu(event:KeyboardEvent,root:HTMLElement){
    const current=document.activeElement;
    const menu=current?.closest<HTMLElement>('.context')??root;
    if(event.key==='ArrowRight'){
      if(current instanceof HTMLButtonElement)branchOpener.get(current)?.().querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
      return;
    }
    if(event.key==='ArrowLeft'){
      if(menu.classList.contains('flyout')){
        const parent=menu.parentElement!;
        const owner=parent.querySelector<HTMLButtonElement>('[aria-expanded="true"]');
        collapseBranch(parent);owner?.focus();
      }
      return;
    }
    collapseBranch(menu);
    const buttons=Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const index=buttons.findIndex(b=>b===document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
      event.key==='ArrowDown'?(index+1)%buttons.length:index<=0?buttons.length-1:index-1;
    buttons[next]?.focus();
  }
  const exportButton=el('export-menu') as HTMLButtonElement;
  function hideContextMenu(): void {
    menuOwner?.setAttribute('aria-expanded','false');
    menuOwner=undefined;
    if (contextMenuEl) {
      contextMenuEl.hidden = true;
      contextMenuEl.innerHTML = '';
    }
  }

  function menuHistory(menu:HTMLElement,field?:HTMLInputElement|HTMLTextAreaElement){
    const row=document.createElement('div');row.className='menu-row';
    for(const name of ['Undo','Redo']){
      const item=button(row,t(name),()=>{});
      item.onmousedown=e=>e.preventDefault();
      item.onclick=e=>{
        e.stopPropagation();hideContextMenu();
        if(name==='Redo')redo();
        else undoDocument();
      };
      item.disabled=name==='Redo'&&redoButton.disabled;
    }
    menu.append(row);
  }
  function showContextMenu(
    x: number,
    y: number,
    sectionId: string,
    blockId?: string,
    clickedField?:HTMLInputElement|HTMLTextAreaElement,
    menu=contextMenuEl,
  ): void {
    if(!menu)return;
    menu.replaceChildren();
    const node=tagNodes().find(n=>tagId(n)===(blockId??sectionId));
    if(menu===contextMenuEl){
      if(node&&!interaction.ids.has(tagId(node))){
        pickTag(node,sectionId,blockId);
      }else{interaction.block=blockId??null;selectCard(sectionId,true)}
      syncOutlineSelection();
    }
    const section=currentState?.sections.find(s=>s.id===sectionId);
    const block=section?.blocks.find(b=>b.id===blockId);
    if(!node||!section||(blockId&&!block))return;
    const field=clickedField??node.querySelector<HTMLInputElement|HTMLTextAreaElement>(
      block?'.adcn-textarea,.source textarea,.adcn-table-cell-input,.table-header-input':'.adcn-title-input');
    const surface=menu;
    type Choice=[string,()=>void];
    function action(label:string,run:()=>void,parent:HTMLElement=surface){
      const text=t(label);
      const btn=button(parent,esc(text),run,/^(?:Delete|删除)/.test(text)?'danger':'');
      btn.onmousedown=e=>e.preventDefault();
      btn.onclick=e=>{e.stopPropagation();hideContextMenu();run()};
      return btn;
    }
    function row(){
      const bar=document.createElement('div');
      bar.className='menu-row';
      surface.append(bar);
      return bar;
    }
    function show(){
      surface.hidden=false;
      placeMenu(surface,x,y);
    }
    function submenu(label:string,choices:Choice[]){
      branch(action(label,()=>{}),child=>{
        for(const [name,run] of choices)action(name,run,child);
      });
    }
    const copyText=async(text:string)=>{
      try{await navigator.clipboard.writeText(text);tip('Copied to clipboard.')}
      catch{tip('Could not copy to the clipboard.')}
    };
    const doc=currentState?.activeDocumentId;
    const selectedText=window.getSelection()?.toString()??'';
    const selected=selectedTags();
    const multi=selected.length>1;
    if(isBrowseMode()){
      const caption=document.createElement('div');
      caption.className='menu-caption';
      caption.textContent=multi?pick(selected.length+' tags',selected.length+' 个标签'):block?tagName(block):pick('Heading '+section.number,'标题 '+section.number);
      menu.append(caption);
      if(selectedText)action('Copy',()=>void copyText(selectedText));
      action(multi?pick('Copy Tags','复制多个标签'):block?.kind==='image'?'Copy Image':pick('Copy Tag','复制标签'),()=>void tagCommand('copy'));
      if(!multi){
        if(block?.record){
          const record=block.record;
          const path=record.fields.Path||record.fields.Result;
          if(path)action('Copy Path',()=>void copyText(path));
          if(block.versions?.length)action(pick('Versions ('+block.versions.length+')','历史版本 ('+block.versions.length+')'),()=>scriptVersions(block));
          if(record.type==='pvt'&&record.fields.Results)action('Copy Results',()=>void copyText(record.fields.Results!));
        }else if(block?.kind==='math'){
          action('Copy TeX',()=>void copyText(block.tex??''));
        }else if(doc&&block?.kind==='image'){
          action('Save Image As…',()=>void saveImageAs(doc,block.id));
        }else if(block?.kind==='code'){
          action('Copy Code',()=>void copyText(field?.value??block.text));
        }else if(block?.kind==='table'){
          action('Copy Table as TSV',()=>{
            const values=[(block.headers??[]).slice(),...(block.rows??[]).map(row=>row.map(c=>c.text))];
            for(const cell of node.querySelectorAll<HTMLElement>('[data-address]')){
              values[Number(cell.dataset.row)+1]![Number(cell.dataset.col)]=cell.querySelector('textarea')!.value;
            }
            void copyText(values.map(row=>row.map(value=>/[\n\t"]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value).join('\t')).join('\n'));
          });
        }else if(!selectedText){
          const text=field?.value??(block?block.text:section.titleText);
          if(text)action('Copy',()=>void copyText(text));
        }
        if(!block)action(folded.has(sectionId)?'Expand Section':'Collapse Section',()=>toggleFold(sectionId));
        action('Properties',openProperties);
      }
      show();return;
    }
    const media=multi?undefined:mediaControls.get(node);
    const index=block?section.blocks.indexOf(block)+1:0;
    const addDelete=()=>action(multi?'Delete Selected Tags':block?'Delete Block':headingOnlyDelete(section)?'Delete Heading':'Delete Section',
      ()=>void removeTags(multi?selected:[node])).classList.add('menu-break');

    const textAction=()=>{
      if(!doc||isDocReadOnly()||block?.kind!=='paragraph')return;
      if(multi){
        if(!canMergeText(selected))return;
      }else if(!(field?.value??block.text??'').trim().includes('\n'))return;
      const ids=multi?selected.map(tagId):[block.id];
      action(multi?'Merge Text Tags':'Split by Paragraph',()=>void reshapeTextTags(doc,ids,multi));
    };
    if(clickedField&&!multi){
      const edit=row();
      for(const [label,cmd] of [['Copy','copy'],['Cut','cut'],['Paste','paste'],['Select All','selectAll']] as const){
        action(label,()=>{
          clickedField.focus();
          if(cmd!=='paste'&&clickedField.selectionStart===clickedField.selectionEnd)clickedField.select();
          if(cmd==='paste')void api.paste();
          else document.execCommand(cmd);
        },edit);
      }
      if(!block)action('Inline Equation…',()=>formula(sectionId,clickedField));
      textAction();
      menuHistory(menu,clickedField);
      const tags=action('Tag Actions',()=>{});
      tags.classList.add('menu-break');
      branch(tags,child=>showContextMenu(x,y,sectionId,blockId,undefined,child));
      addDelete();
      show();return;
    }
    const caption=document.createElement('div');
    caption.className='menu-caption';
    caption.textContent=multi?pick(selected.length+' tags',selected.length+' 个标签'):block?tagName(block):pick('Heading '+section.number,'标题 '+section.number);
    menu.append(caption);
    const transfer=row();
    const noun=multi?' Tags':' Tag';
    action(!multi&&block?.kind==='image'?'Copy Image':'Copy'+noun,()=>void tagCommand('copy'),transfer);
    action('Cut'+noun,()=>void tagCommand('cut'),transfer);
    action('Paste Here',()=>void tagCommand('paste',node),transfer).disabled=!currentState?.tagClipboard;
    if(menu===contextMenuEl)textAction();
    if(currentState?.tagClipboard?.cut)action('Cancel Cut',()=>void tagCommand('cancel'));
    if(!multi){
      const more:Choice[]=[];
      const changes:[string,()=>void][]=[];
      if(block&&['paragraph','conclusion','code'].includes(block.kind)){
        for(const kind of ['paragraph','conclusion','code'] as const){
          if(kind!==block.kind)changes.push([t(tags['tag-'+kind]![0]),()=>void runAction(()=>
            api.edit({action:'convert',section:sectionId,block:block.id,kind}))]);
        }
      }
      for(const level of [1,2,3,4] as const){
        if(!block&&level!==section.level)changes.push(['H'+level,()=>void runAction(()=>
          api.edit({action:'properties',section:sectionId,tags:section.tags,level}))]);
        if(block?.kind==='paragraph'&&level<=(section.number?section.level+1:1)){
          changes.push(['H'+level,()=>promoteParagraph(sectionId,block,level)]);
        }
      }
      if(changes.length)submenu('Change Type',changes);
      else action('Change Type',()=>{}).disabled=true;
      const insert=(id:string)=>{
        folded.delete(sectionId);applyFold();
        addTag(id,sectionId,null,index);
      };
      const inserts:Choice[]=Object.entries(tags)
        .filter(([id])=>id.startsWith('tag-')&&WIRED_TAG_IDS.has(id))
        .map(([id,[name]])=>[t(name),()=>insert(id)]);
      if(!block&&section.level<4)
        inserts.unshift(['Subheading',()=>addTag('sec-h'+(section.level+1),sectionId,null)]);
      if(field&&(!block||field.matches('.adcn-textarea'))){
        inserts.push(['Inline Equation…',()=>formula(sectionId,field)]);
        if(field instanceof HTMLTextAreaElement)inserts.push(['Equation Reference…',()=>equationPicker(field)]);
      }
      submenu('Insert Tag',inserts);
      action('Properties',openProperties);
      if(block?.record){
        const record=block.record;
        action(pick('Edit '+tagName(block),'编辑 '+tagName(block)),()=>recordForm(sectionId,record,undefined,block));
        if(record.type==='sim')action('Extension Properties',()=>styleDialog(record.extensionName||'Simulation',{section:sectionId,block}));
        const path=record.fields.Path||record.fields.Result;
        if(path)more.push(['Copy Path',()=>void copyText(path)]);
        if(block.versions?.length)more.push([pick('Versions ('+block.versions.length+')','历史版本 ('+block.versions.length+')'),()=>scriptVersions(block)]);
        if(record.type==='pvt'&&record.fields.Results)more.push(['Copy Results',()=>void copyText(record.fields.Results!)]);
      }else if(block?.kind==='math'){
        action('Edit Equation',()=>editEquation(sectionId,block));
        action('Copy TeX',()=>void copyText(block.tex??''));
      }else if(doc&&block?.kind==='image'){
        action('Save Image As…',()=>void saveImageAs(doc,block.id));
      }
      if(block?.kind==='code'){
        action('Copy Code',()=>void copyText(field?.value??block.text));
        more.push(['Change Language',()=>{
          const lang=node.querySelector('select')!;
          lang.focus();lang.showPicker?.();
        }]);
      }
      if(block?.kind==='table'){
        action('Copy Table as TSV',()=>{
          const values=[(block.headers??[]).slice(),...(block.rows??[]).map(row=>row.map(c=>c.text))];
          for(const cell of node.querySelectorAll<HTMLElement>('[data-address]')){
            values[Number(cell.dataset.row)+1]![Number(cell.dataset.col)]=cell.querySelector('textarea')!.value;
          }
          void copyText(values.map(row=>row.map(value=>/[\n\t"]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value).join('\t')).join('\n'));
        });
      }
      if(media?.cycleAlignment){
        const align=action('Alignment',media.cycleAlignment);
        TableEditing.showAlignment(align,block?.alignment??'center',true);
        align.append(' '+align.title);
      }
      if(media&&!media.locked()){
        if(media.fit)more.push(['AutoFit Contents',media.fit]);
        more.push(['Resize…',()=>{openProperties();el('size-width')?.focus()}]);
        more.push(['Reset Size',()=>media.reset()]);
      }
      if(!block)more.push([folded.has(sectionId)?'Expand Section':'Collapse Section',()=>toggleFold(sectionId)]);
      if(block&&Object.hasOwn(schema,block.record?.type??block.kind))more.push(['Save as Tag Group…',()=>{
        const candidates=section.blocks.slice(section.blocks.indexOf(block));
        showPanel('Save adjacent blocks',pick(
          '<p>Start here and include the following blocks. Review defaults before saving. Paths, scripts, results and notes are cleared.</p><label>Number of blocks<input type="number" min="1" max="'+candidates.length+'" value="1"></label>',
          '<p>从当前块开始包含后续若干块，保存前可确认默认值（路径、脚本、结果和备注会自动清空）。</p><label>包含块数量<input type="number" min="1" max="'+candidates.length+'" value="1"></label>',
        ));
        button(panelActions(),t('Review defaults'),()=>{
          const count=details.querySelector('input')!.valueAsNumber;
          if(!Number.isInteger(count)||count<1||count>candidates.length){tip('Choose a valid range.');return}
          const items:Input[]=candidates.slice(0,count).map(b=>{
            const type=b.record?.type??b.kind;
            const fields:Record<string,string>={};
            if(type==='math')fields.TeX=b.tex??'';
            if(type==='table')fields.Headers=b.headers?.join(',')??'';
            if(type==='code')fields.Language=b.language??'text';
            if(type==='spec'||type==='custom')for(const key of Object.keys(b.record!.fields))fields[key]='';
            if(type==='pvt')fields.Planned=b.record!.fields.Planned??'';
            return {type,fields};
          });
          if(items.some(x=>!Object.hasOwn(schema,x.type))){tip('Exclude attachments or unsupported blocks from the group.');return}
          panel.close();groupEditor(stored('groups',[starter]),-1,{name:'',color:'#3674cc',items});
        },'solid');
      }]);
      if(more.length)submenu('More',more);
    }
    if(menu===contextMenuEl)addDelete();
    show();
  }

  const redoButton=el('btn-redo') as HTMLButtonElement;
  const isTextField=()=>document.activeElement?.matches('textarea,input:not([type=checkbox]),[contenteditable]');
  const isDocumentField=()=>isTextField()&&!!document.activeElement?.closest('#doc-view');
  // A text undo belongs to its editor even after focus leaves it. Save and
  // layout changes can replace the DOM node, so retain the draft key and text.
  type DraftField=HTMLTextAreaElement|HTMLInputElement;
  type TextRedo={key:string;before:string;after:string;caret:number};
  const textRedos:TextRedo[]=[];
  // Chromium reports native undo availability across fields, including detached cells.
  // The insertion boundary survives blur. Only commits from this exact draft may
  // be rewound when Chromium returns the field to its original content.
  type InsertBoundary={doc:string;tx:string;initial:string;atStart:boolean;edits:string[]};
  const insertions=new WeakMap<Element,InsertBoundary>();
  function activeInsertion(field:Element){
    const mark=insertions.get(field);
    if(mark&&mark.doc===currentState?.activeDocumentId&&
        (mark.edits.at(-1)??mark.tx)===currentState.historyCursor?.undo)return mark;
  }
  const atInsertion=(field:Element)=>!!activeInsertion(field)?.atStart;
  async function rewindDraft(mark:InsertBoundary){
    let result:DesktopCommandResultLike|undefined;
    let state=currentState!;
    while(mark.edits.length&&state.activeDocumentId===mark.doc&&state.historyCursor?.undo===mark.edits.at(-1)){
      const doc=state.documents.find(d=>d.id===mark.doc);
      if(!doc)break;
      result=await api.undo({documentId:mark.doc,revision:doc.revision});
      if(!result.ok)return result;
      mark.edits.pop();
      state=result.state;
    }
    return result;
  }
  const editedCells=new WeakSet<Element>();
  let replayingText=false;
  function redoTarget(step:TextRedo){
    const field=document.querySelector<DraftField>('#doc-view [data-draft-key="'+CSS.escape(step.key)+'"]');
    return field&&!field.readOnly&&field.value===step.before?field:null;
  }
  function updateRedo(){
    if(isBrowseMode()){redoButton.disabled=true;return}
    const step=textRedos.at(-1);
    redoButton.disabled=!(step&&redoTarget(step))&&(!currentState?.canRedo||pendingDraftFlushes.size>0);
  }
  function redo(){
    if(isBrowseMode())return;
    const step=textRedos.at(-1);
    if(step){
      const field=redoTarget(step);
      if(!field){textRedos.length=0;updateRedo();return}
      field.focus({preventScroll:true});
      replayingText=true;
      try{
        // Replace only the changed span. The browser records a normal edit,
        // so Ctrl+Z still works after a redraw or a focus change.
        let start=0,end=0;
        const size=Math.min(step.before.length,step.after.length);
        while(start<size&&step.before[start]===step.after[start])start++;
        while(end<size-start&&step.before.at(-1-end)===step.after.at(-1-end))end++;
        field.setSelectionRange(start,step.before.length-end);
        const added=step.after.slice(start,step.after.length-end);
        document.execCommand(added?'insertText':'delete',false,added);
        if(field.value===step.after){
          textRedos.pop();
          field.setSelectionRange(step.caret,step.caret);
        }else tip('Could not redo this text edit.');
      }finally{replayingText=false;updateRedo()}
      return;
    }
    if(currentState?.canRedo&&!pendingDraftFlushes.size)void replayDocument('redo');
  }
  // Keep the active text field's native edit history available to the toolbar.
  redoButton.onmousedown=e=>e.preventDefault();
  redoButton.onclick=redo;
  for(const event of ['input','focusin','focusout'])
    document.addEventListener(event,()=>queueMicrotask(updateRedo));
  let errorKey='',fadeTimer=0,hideTimer=0;
  function pauseError(){
    clearTimeout(fadeTimer);clearTimeout(hideTimer);
    errorBanner?.classList.remove('fading');
  }
  function scheduleError(){
    pauseError();
    if(!errorBanner||errorBanner.hidden||errorBanner.matches(':hover,:focus-within'))return;
    fadeTimer=window.setTimeout(()=>{
      errorBanner.classList.add('fading');
      hideTimer=window.setTimeout(()=>{errorBanner.hidden=true},250);
    },4000);
  }
  function updateError(state:DesktopViewStateLike,failedField?:HTMLElement){
    if(!errorBanner)return;
    const missing=state.projects.find(p=>p.missing&&p.id===state.activeProjectId)??state.projects.find(p=>p.missing);
    const key=state.lastError?'error:'+state.errorId:missing?'missing:'+missing.id:'';
    if(key===errorKey)return;
    errorKey=key;pauseError();
    errorBanner.hidden=!key;
    errorBanner.onclick=null;errorBanner.onkeydown=null;
    errorBanner.removeAttribute('tabindex');errorBanner.removeAttribute('title');
    errorBanner.setAttribute('role','alert');
    if(!key)return;
    if(missing&&(!state.lastError||state.lastError.startsWith('Storage unavailable'))){
      errorBanner.textContent=pick('Storage unavailable: '+missing.name+'. ','存储位置不可用：'+missing.name+'。');
      button(errorBanner,t('Change storage location…'),()=>void changeLocation(missing.id),'outline');
    }else{
      errorBanner.textContent=state.lastError;
      const folder=state.errorFolder;
      const draft=failedField?.dataset.draftKey;
      const block=interaction.block,section=interaction.section;
      if(folder!==undefined||draft||block||section){
        errorBanner.tabIndex=0;
        errorBanner.setAttribute('role','button');
        errorBanner.title=t(folder!==undefined?'Open storage folder':'Go to problem');
        errorBanner.onclick=()=>{
          pauseError();errorBanner.hidden=true;
          if(folder!==undefined){void showFolder(folder);return}
          const field=draft?document.querySelector<DraftField>('[data-draft-key="'+CSS.escape(draft)+'"]'):null;
          const node=field??(block?document.querySelector<HTMLElement>('[data-block="'+CSS.escape(block)+'"]'):null)??
            (section?document.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(section)+'"]'):null);
          const card=node?.closest<HTMLElement>('.adcn-section-card');
          if(!node||!card)return;
          expandPath(card);
          if(!isBrowseMode())field?.focus({preventScroll:true});
          node.scrollIntoView({block:'center',inline:'nearest'});
          const host=node.closest<HTMLElement>('.adcn-block-item,.adcn-section-card')!;
          host.classList.add('error-location');
          window.setTimeout(()=>host.classList.remove('error-location'),1600);
        };
        errorBanner.onkeydown=e=>{
          if(e.key==='Enter'||e.key===' '){e.preventDefault();errorBanner.click()}
        };
      }
    }
    scheduleError();
  }
  if(errorBanner){
    errorBanner.onmousedown=e=>e.preventDefault();
    errorBanner.onmouseenter=pauseError;
    errorBanner.onmouseleave=scheduleError;
    errorBanner.addEventListener('focusin',pauseError);
    errorBanner.addEventListener('focusout',()=>queueMicrotask(scheduleError));
  }
  // Checkpoint failures and manual saves update only the indicator.
  let saveFailure:{project:string;message?:string}|undefined;
  api.onSaveStatus((project,status,message)=>{
    if(currentState?.activeProjectId!==project)return;
    currentState.statusBar.saveStatus=status;
    if(status==='error')saveFailure={project,message};
    else if(status==='saved')saveFailure=undefined;
    paintSaveStatus(currentState);
  });
  function paintSaveStatus(state:DesktopViewStateLike){
    const indicator=document.getElementById('save-indicator');
    const status=state.statusBar.saveStatus;
    const failed=status==='error';
    const pending=!!pendingDraftFlushes.size||status==='dirty'||status==='saving';
    el('doc-tag-list').toggleAttribute('data-unsaved',pending||failed);
    if(!indicator)return;
    indicator.dataset.state=failed?'error':pending?'saving':'saved';
    indicator.textContent=failed?pick('Save Failed','保存失败'):pending?pick('Unsaved','未保存'):
      state.activeProjectId?t('Saved'):t('Ready');
    if(failed){
      const message=(saveFailure?.project===state.activeProjectId&&saveFailure?.message)||state.lastError||
        shortcutHints(t('Save failed. Press Ctrl+S to retry.'));
      indicator.title=pick('View save error','查看保存错误');
      indicator.setAttribute('role','button');indicator.tabIndex=0;
      indicator.onclick=()=>{
        showPanel(pick('Save Failed','保存失败'),'<p>'+esc(message)+'</p>');
      };
      indicator.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();indicator.click()}};
    }else{
      indicator.onclick=null;indicator.onkeydown=null;
      for(const attr of ['title','role','tabindex'])indicator.removeAttribute(attr);
    }
  }
  function updateChromeFromState(state: DesktopViewStateLike,failedField?:HTMLElement): void {
    updateRedo();
    updateError(state,failedField);
    requestModeUpdate();
    if (statusBarEl) {
      const s = state.statusBar;
      const browsePill=state.layout.activeView==='document'&&browseMode?'<span class="browse-pill">'+esc(t('Browse Mode'))+'</span>':'';
      statusBarEl.innerHTML='<span id="save-indicator" aria-live="polite"></span>'+browsePill+'<span class="export-status">'+esc(extraStatusNote.split(':')[0]??'')+'</span><span class="space"></span><span id="document-counts">'+
        (state.layout.activeView==='home'?t('Project Home'):pick(s.sectionCount+' sections '+s.blockCount+' blocks',s.sectionCount+' 个章节 · '+s.blockCount+' 个块'))+'</span>';
      statusBarEl.title=extraStatusNote;
      paintSaveStatus(state);
    }
  }

  type FormatRuns=[number,number,readonly string[]][];
  const refreshFormat=new WeakMap<DraftField,(state:DesktopViewStateLike)=>void>();
  const formatsByField=new WeakMap<Element,FormatRuns>();
  const formatBar=el('format-bar');
  const navigation=formatBar.closest('nav')!;
  // Use the available layout width after the workspace zoom is applied.
  new ResizeObserver(()=>{
    const width=navigation.clientWidth;
    navigation.classList.toggle('compact',width<=1200);
    navigation.classList.toggle('dense',width<=1000);
    navigation.classList.toggle('scroll-format',width<=750);
  }).observe(navigation);
  type Format=import('../../editor/text-format').Format;
  const paintOptions=el('paint-options');
  const standardColors=[
    ['Dark Red','#c00000'],['Red','#ff0000'],['Orange','#ffc000'],['Yellow','#ffff00'],
    ['Light Green','#92d050'],['Green','#00b050'],['Light Blue','#00b0f0'],
    ['Blue','#0070c0'],['Dark Blue','#002060'],['Purple','#7030a0'],['Light Gray','#d9d9d9']
  ] as const;
  type Paint='color'|'background';
  const paints:Record<Paint,string>={color:'#ff0000',background:'#ffff00'};
  function setPaint(kind:Paint,color:string){
    paints[kind]=color;
    // The last paint is for the next action. Icon swatches reflect the selection only.
  }
  function initPaint(kind:Paint){
    const tool=el(kind==='color'?'ink':'shade');
    const saved=stored<string>('paint-'+kind,'');
    setPaint(kind,standardColors.find(([,value])=>value===saved)?.[1]??paints[kind]);
    tool.oncontextmenu=event=>{
      event.preventDefault();event.stopPropagation();
      rememberSelection();
      if(!selection)return;
      palette(tool,kind,value=>void formatText(kind,undefined,value));
    };
  }
  function palette(tool:HTMLElement,kind:Paint,apply:(value:string|null)=>void){
    const current=tool.getAttribute('aria-pressed')==='true'?tool.style.getPropertyValue('--paint'):'';
    showPaintOptions(tool,current,value=>{
      if(value){setPaint(kind,value);persist('paint-'+kind,value)}
      apply(value);
    },tool.dataset.tool==='fill');
  }
  function showPaintOptions(tool:HTMLElement,current:string,apply:(value:string|null)=>void,fill=false){
      paintOptions.replaceChildren();
      paintOptions.setAttribute('aria-label',(tool.getAttribute('aria-label')||tool.textContent)+' options');
      if(fill){
        const reset=button(paintOptions,t('No Fill'),()=>{
          paintOptions.hidePopover();
          apply(null);
        },'no-fill');
        reset.setAttribute('aria-pressed',String(tool.getAttribute('aria-pressed')==='false'));
      }
      for(const [name,value] of standardColors){
        const label=t(name);
        const option=button(paintOptions,'',()=>{
          paintOptions.hidePopover();
          apply(value);
        },'',label);
        option.setAttribute('aria-label',label);
        option.setAttribute('aria-pressed',String(value===current.toLowerCase()));
        option.style.setProperty('--paint',value);
      }
      paintOptions.onmousedown=e=>e.preventDefault();
      if(!paintOptions.matches(':popover-open'))paintOptions.showPopover();
      const rect=tool.getBoundingClientRect();
      paintOptions.style.left=Math.max(6,Math.min(innerWidth-paintOptions.offsetWidth-6,
        rect.left+(rect.width-paintOptions.offsetWidth)/2))+'px';
      const top=rect.bottom+paintOptions.offsetHeight+12<=innerHeight?rect.bottom+6:rect.top-paintOptions.offsetHeight-6;
      paintOptions.style.top=Math.max(6,top)+'px';
  }
  let selection:(({block:string}|{heading:string})&{start:number;end:number;source:string})|null=null;
  function clearFormat(){
    if(paintOptions.matches(':popover-open'))paintOptions.hidePopover();
    selection=null;formatBar.hidden=true;
  }
  function rememberSelection(){
    if(isBrowseMode()){clearFormat();return}
    const field=document.activeElement;
    if(!(field instanceof HTMLTextAreaElement||field instanceof HTMLInputElement)||
       !field.matches('.adcn-textarea,.adcn-title-input'))return;
    const start=field.selectionStart,end=field.selectionEnd;
    if(start===null||end===null||start===end){clearFormat();return}
    const host=field.matches('.adcn-title-input')
      ?{heading:field.closest<HTMLElement>('[data-section]')!.dataset.section!}
      :{block:field.closest<HTMLElement>('[data-block]')!.dataset.block!};
    selection={...host,start,end,source:field.value};
    normalTextSize=parseFloat(getComputedStyle(field).fontSize)||15;
    centerText.hidden=!field.closest('.adcn-block-item[data-kind="paragraph"]');
    if(!centerText.hidden)TableEditing.showAlignment(centerText,field.style.textAlign);
    showFormatting(formatsByField.get(field));
  }
  function showFormatting(runs?:FormatRuns){
    if(!selection)return;
    const {start,end}=selection;
    const parts=runs?.filter(([a,b])=>a<end&&b>start)??[];
    const sizes=new Set(parts.map(([, ,marks])=>marks.find(m=>m.startsWith('font-size:'))));
    const size=sizes.values().next().value;
    textSize.value=sizes.size>1?'':GridTools.fontName(size?parseFloat(size.slice(10)):normalTextSize,normalTextSize);
    for(const btn of formatButtons){
      const kind=btn.dataset.format!;
      const paint=kind==='color'||kind==='background';
      const marks=parts.map(([, ,list])=>list.find(m=>paint?m.startsWith(kind+':'):m===kind));
      if(paint){
        TableEditing.paintState(btn,kind==='color',marks.map(m=>m?.split(':')[1]));
      }else{
        btn.setAttribute('aria-pressed',marks.some(m=>m!==marks[0])?'mixed':String(!!marks[0]));
      }
    }
    formatBar.hidden=false;
  }
  document.addEventListener('focusin',rememberSelection);
  document.addEventListener('selectionchange',rememberSelection);
  document.addEventListener('select',rememberSelection,true);
  document.addEventListener('pointerdown',e=>{
    // Keep the navigation layout stable between pointer down and click.
    if(!(e.target as Element).closest('nav,#paint-options'))clearFormat();
  },true);
  navigation.addEventListener('click',e=>{
    if(!formatBar.contains(e.target as Node))clearFormat();
  });
  formatBar.onmousedown=e=>{if((e.target as Element).closest('button'))e.preventDefault()};
  const textSize=el('text-size') as HTMLSelectElement;
  const formatButtons=Array.from(formatBar.querySelectorAll<HTMLButtonElement>('button[data-format]'));
  let normalTextSize=15;
  function populateTextSizes(){
    const currentVal=textSize.value||'Normal';
    textSize.replaceChildren();
    for(const size of GridTools.fontSizes)textSize.add(new Option(t(size),size));
    textSize.value=currentVal;
  }
  populateTextSizes();
  textSize.onchange=()=>void formatText('font-size',textSize.value==='Normal'?undefined:GridTools.fontPixels(textSize.value,normalTextSize));
  const centerText=el('center-text');
  centerText.onclick=()=>{
    const owner=selection&&'block' in selection?selection.block:undefined;
    if(!owner)return;
    void enqueueDocument(async()=>{
      if(selection&&'block' in selection&&selection.block===owner)await formatText('center');
    }).catch(()=>tip('Could not change alignment.'));
  };
  async function formatText(format:Format|'center',size?:number,chosen?:string|null){
    if(isBrowseMode())return;
    rememberSelection();
    const range=selection;
    if(!range)return;
    const active=formatButtons.find(btn=>btn.dataset.format===format)?.getAttribute('aria-pressed')==='true';
    const color=chosen===null||!(format==='color'||format==='background')?undefined:chosen??(active?undefined:paints[format]);
    if(!await draftsReady())return;
    const section=document.activeElement?.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    const beforeFormat=editorPoint();
    const res=format==='center'
      ?section&&'block' in range?await api.edit({action:'alignText',section,block:range.block,alignment:TableEditing.nextAlignment(centerText.dataset.align)}):null
      :await api.edit({action:'format',...range,format,color,size});
    if(!res)return;
    if(!res.ok){tip(res.message||'Select text first.');return}
    const point=beforeFormat?.mode==='Editing'?beforeFormat:undefined;
    commitEdit(res,point,{format:true,after:point,patch:()=>{
      // A native size picker can own focus. Restore the source selection even then.
      const key='heading' in range?'title:'+range.heading:'blk:'+range.block;
      const selector='[data-draft-key="'+CSS.escape(key)+'"]';
      const field=document.querySelector<DraftField>(selector);
      const refresh=field&&refreshFormat.get(field);
      if(!field||!refresh){renderState(res.state);return}
      // Formatting only changes marks. Keep the live editor, scroll offsets and
      // measured heights of nearby equations intact.
      currentState=res.state;
      textRedos.length=0;
      const owner=field.closest<HTMLElement>('.adcn-block-item,.adcn-section-card');
      if(owner){renderedBlocks.delete(owner);renderedHeadings.delete(owner)}
      refresh(res.state);
      updateChromeFromState(res.state);
      if(!findPanel.hidden)scan(false);
      if(field.value===range.source&&formatBar.contains(document.activeElement)&&selection){
        field.focus({preventScroll:true});
      }
      if(document.activeElement===field)rememberSelection();
    }},beforeFormat?.doc);
  }
  formatButtons.forEach(b=>b.onclick=()=>void formatText(b.dataset.format as Format));

  const findPanel=el('find-panel');
  const query=el('find-q') as HTMLInputElement,replaceWith=el('find-to') as HTMLInputElement;
  type Hit=import('../desktop-session').TextHit;
  let matches:{hit:Hit;range:Range}[]=[],activeMatch=0;
  function restoreCells(){
    document.querySelectorAll<HTMLElement>('.find-cell').forEach(cell=>{
      const input=cell.parentElement?.querySelector('textarea');if(input)input.hidden=false;cell.remove();
    });
  }
  let projectScope=false,searchVersion=0;
  let searchLayout:{folded:Set<string>;filters:Set<string>}|undefined;
  function restoreSearchLayout(){
    const saved=searchLayout;
    searchLayout=undefined;
    if(!saved)return;
    // Keep the current reading position. A result inside a collapsed branch
    // is represented by the nearest visible heading after restoration.
    const pane=el('pane-center'),box=pane.getBoundingClientRect();
    const hit=matches[activeMatch]?.range.startContainer.parentElement;
    const center=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
    const item=(center?.closest<HTMLElement>('.adcn-block-item,.adcn-section-card')??
      hit?.closest<HTMLElement>('.adcn-block-item,.adcn-section-card'));
    const offset=item?item.getBoundingClientRect().top-box.top:0;
    folded.clear();saved.folded.forEach(id=>folded.add(id));
    tagFilter.clear();saved.filters.forEach(id=>tagFilter.add(id));
    applyFold();
    if(spread)layoutPages();
    if(!item?.isConnected)return;
    let anchor:HTMLElement|null=item;
    if(!anchor.getClientRects().length){
      anchor=item.closest<HTMLElement>('.adcn-section-card');
      while(anchor&&!anchor.getClientRects().length)
        anchor=anchor.previousElementSibling as HTMLElement|null;
    }
    if(anchor)pane.scrollTop+=anchor.getBoundingClientRect().top-box.top-(anchor===item?offset:box.height/3);
  }
  let findReturn:EditorPoint|undefined;
  function closeFind(restore=true,resume=false){
    const origin=findReturn;findReturn=undefined;
    cancelJump();
    searchVersion++;
    el('search').setAttribute('aria-expanded','false');
    el('results').replaceChildren();
    findPanel.hidden=true;
    CSS.highlights.delete('adc-match');CSS.highlights.delete('adc-active');
    restoreCells();
    if(restore)restoreSearchLayout();else searchLayout=undefined;
    matches=[];activeMatch=0;
    if(resume)restorePoint(origin);
  }
  // Leave modal cancellation to the native dialog (including select menus).
  // Consume Escape before editor shortcuts can also cancel an underlying layer.
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.isComposing||event.defaultPrevented)return;
    if(document.querySelector('dialog[open]'))return;
    const notice=el('notice');
    if(closeQuickTags)closeQuickTags();
    else if(!findPanel.hidden)closeFind(true,true);
    else if(!homeView?.hidden&&selectedHomeDocs.size){selectedHomeDocs.clear();homeDocAnchorId=null;syncHomeDocSelection()}
    else{
      // Passive notices must not take Escape away from an editor or a pending cut.
      notice.hidden=true;
      return;
    }
    event.preventDefault();event.stopImmediatePropagation();
  },true);
  document.addEventListener('click',event=>{
    const target=event.target;
    if(!(target instanceof Element)||!event.isTrusted||event.button!==0||
      target.closest('dialog,.context,#notice,#find-panel,#paint-options,button,a,input,select,textarea,label,[contenteditable],[role=button],[draggable=true],.find-cell'))return;
    if(!findPanel.hidden)closeFind();
    el('notice').hidden=true;
  },true);
  function expandPath(card:HTMLElement,keepFilter=false){
    let level=Number(card.dataset.level);
    for(let cur:Element|null=card;cur;cur=cur.previousElementSibling){
      if(cur instanceof HTMLElement&&Number(cur.dataset.level)<=level){
        folded.delete(cur.dataset.section!);level=Number(cur.dataset.level)-1;
      }
    }
    if(!keepFilter)tagFilter.clear();
    applyFold();
  }
  function showMatch(scroll:boolean){
    CSS.highlights.delete('adc-active');
    const count=matches.length;
    activeMatch=count?(activeMatch+count)%count:0;
    el('find-count').textContent=(count?activeMatch+1:0)+' / '+count;
    for(const id of ['find-prev','find-next','find-one','find-all'])(el(id) as HTMLButtonElement).disabled=!count;
    el('find-all').textContent=pick('Replace All','全部替换')+' ('+count+')';
    const match=matches[activeMatch];
    if(!match)return;
    const highlight=new Highlight(match.range);highlight.priority=1;
    CSS.highlights.set('adc-active',highlight);
    if(!scroll)return;
    const host=match.range.startContainer.parentElement!;
    const card=host.closest<HTMLElement>('.adcn-section-card')!;
    if(!searchLayout&&(folded.size||tagFilter.size))
      searchLayout={folded:new Set(folded),filters:new Set(tagFilter)};
    expandPath(card);
    if(spread)layoutPages();
    const pre=host.closest('pre');
    if(pre){
      const area=pre.nextElementSibling as HTMLTextAreaElement;
      const rect=match.range.getBoundingClientRect(),box=pre.getBoundingClientRect();
      area.scrollTop+=(rect.top-box.top-box.height/2)*100/viewZoom;
      area.scrollLeft+=rect.left-box.left-box.width/2;
      pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft;
    }
    const pane=el('pane-center'),box=pane.getBoundingClientRect();
    if(currentState?.windowed&&!spread&&!pre){
      anchorJump(()=>match.range.startContainer.isConnected,()=>{
        const offset=match.range.getBoundingClientRect().top-box.top-box.height/2;
        if(Math.abs(offset)>1)pane.scrollTop+=offset;
      });
    }else pane.scrollTop+=match.range.getBoundingClientRect().top-box.top-box.height/2;
  }
  async function projectResults(){
    const version=++searchVersion,results=el('results');
    results.textContent=t('Searching…');
    try{
      const rows=await api.search(query.value);
      if(version!==searchVersion)return;
      results.textContent=rows.length?'':t('No matches');
      for(const row of rows)button(results,icon('FileText')+esc(row.label),()=>{
        closeFind();
        void runAction(()=>api.openDocument(row.id)).then(()=>{
          if(row.section&&currentState?.activeDocumentId===row.id)reveal(row.section);
        });
      },'file');
    }catch{if(version===searchVersion)results.textContent=t('Search failed. Try again.')}
  }
  function scan(scroll=true){
    if(findPanel.hidden)return;
    if(projectScope){void projectResults();return}
    matches=[];restoreCells();
    const highlights=new Highlight();
    CSS.highlights.set('adc-match',highlights);
    const needle=query.value;
    if(!needle){restoreSearchLayout();showMatch(false);return}
    const pattern=new RegExp(needle.replace(/[.*+?^$()|[\]\\]/g,'\\$&'),'gi');
    const fields=document.querySelectorAll<HTMLElement>('#pane-center .adcn-title-preview,#pane-center .adcn-rich-preview,#pane-center .source pre,#pane-center .adcn-table th,#pane-center .adcn-table td');
    for(const field of fields){
      const id=field.closest<HTMLElement>('[data-block]')?.dataset.block??field.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
      if(!id)continue;
      let row:number|undefined,col:number|undefined,root=field;
      if(field instanceof HTMLTableCellElement){
        row=Number(field.dataset.row);col=Number(field.dataset.col);
        const input=field.querySelector('textarea');
        const preview=field.querySelector<HTMLElement>('.cell-preview');
        if (preview?.querySelector('[data-math-length]')) {
          root=preview;
        } else if(input){
          if(!input.value.match(pattern))continue;
          root=document.createElement('div');root.className='find-cell';root.textContent=input.value;
          input.hidden=true;field.append(root);
          root.onclick=()=>{closeFind();if(!isBrowseMode())input.focus()};
        }
      }else if(field.matches('.adcn-rich-preview')&&!(field.previousElementSibling as HTMLTextAreaElement).value)continue;
      // Map rendered characters to their original nodes, including matches crossing style boundaries.
      const runs:{node:Text;start:number;end:number}[]=[];
      let text='';
      function visit(n:Node){
        if(n instanceof Text){
          if(n.length)runs.push({node:n,start:text.length,end:text.length+n.length});
          text+=n.data;
        }else if(n instanceof Element&&n.matches('.adcn-section-num'))return;
        else if(n instanceof HTMLElement&&n.dataset.mathLength)text+='\uFFFC'.repeat(Number(n.dataset.mathLength));
        else if(n instanceof HTMLElement&&n.hasAttribute('data-list-source'))text+='\uFFFC'.repeat(n.textContent?.length??0);
        else if(n instanceof HTMLElement&&n.dataset.equation)text+='\uFFFC'.repeat(n.dataset.equation.length+7);
        else if(n instanceof Element&&n.matches('.katex,.katex-display'))text+='\uFFFC';
        else n.childNodes.forEach(visit);
      }
      visit(root);
      let i=0;
      for(const result of text.matchAll(pattern)){
        const start=result.index!,end=start+result[0].length;
        while(runs[i]&&runs[i]!.end<=start)i++;
        const first=runs[i];
        while(runs[i]&&runs[i]!.end<end)i++;
        const last=runs[i];
        if(!first||!last||result[0].includes('\uFFFC'))continue;
        const range=new Range();
        range.setStart(first.node,start-first.start);range.setEnd(last.node,end-last.start);
        highlights.add(range);
        matches.push({range,hit:{id,start,value:result[0],row,col}});
      }
    }
    showMatch(scroll);
  }
  el('search').addEventListener('mousedown',e=>{if(e.button===0)e.preventDefault()});
  async function openFind(project=false){
    const origin=findReturn??editorPoint();
    TableEditing.clear();
    const field=document.activeElement;
    if(field instanceof HTMLTextAreaElement||field instanceof HTMLInputElement){
      const selected=field.value.slice(field.selectionStart??0,field.selectionEnd??0);
      if(selected&&!selected.includes('\n')&&!findPanel.contains(field))query.value=selected;
    }
    if(!await draftsReady())return;
    clearFormat();closeFind();findReturn=origin;
    const inDocument=currentState?.layout.activeView==='document';
    projectScope=project||!inDocument;
    (el('scope-document') as HTMLButtonElement).disabled=!inDocument;
    el('scope-document').setAttribute('aria-pressed',String(!projectScope));
    el('scope-project').setAttribute('aria-pressed',String(projectScope));
    for(const id of ['find-count','find-prev','find-next'])el(id).hidden=projectScope;
    el('replace-row').hidden=projectScope||isBrowseMode();
    el('results').hidden=!projectScope;
    query.placeholder=t(projectScope?'Search this project':'Find in document');
    el('search').setAttribute('aria-expanded','true');
    findPanel.hidden=false;query.focus();query.select();scan();
  }
  async function replaceMatches(all:boolean){
    if(isBrowseMode()||projectScope||findPanel.hidden||!await draftsReady())return;
    scan(false);
    const targets=all?matches:matches.slice(activeMatch,activeMatch+1);
    if(!targets.length)return;
    const replacement=replaceWith.value;
    const doc=currentState?.activeDocumentId;
    const hits=targets.map(m=>m.hit);
    const apply=async()=>{
      if(doc!==currentState?.activeDocumentId||isBrowseMode())return;
      await runAction(()=>api.edit({action:'replace',replacement,hits}));
      if(!all&&replacement.toLowerCase().includes(query.value.toLowerCase()))activeMatch++;
      scan();
    };
    if(all&&hits.length>=10){
      showPanel(pick('Replace All','全部替换'),'<p>'+pick('Replace all '+hits.length+' matches in this document?',
        '替换本文档中全部 '+hits.length+' 处匹配内容？')+'</p><p>'+esc(query.value)+' → '+
        esc(replacement||pick('(delete matches)','（删除匹配文字）'))+'</p>');
      const actions=panelActions();
      closePanel.focus();
      button(actions,pick('Replace All','全部替换'),()=>{panel.close();void apply()},'solid').id='confirm-replace';
      return;
    }
    await apply();
  }
  query.oninput=()=>{activeMatch=0;scan()};
  el('scope-document').onclick=()=>void openFind();
  el('scope-project').onclick=()=>void openFind(true);
  el('find-close').onclick=()=>closeFind(true,true);
  el('find-prev').onclick=()=>{activeMatch--;showMatch(true)};
  el('find-next').onclick=()=>{activeMatch++;showMatch(true)};
  el('find-one').onclick=()=>void replaceMatches(false);
  el('find-all').onclick=()=>void replaceMatches(true);
  findPanel.onkeydown=e=>{
    if(e.isComposing||e.key!=='Enter'||e.target instanceof HTMLButtonElement)return;
    e.preventDefault();
    if(projectScope){el('results').querySelector('button')?.click();return}
    if(e.target===replaceWith)void replaceMatches(false);
    else {activeMatch+=e.shiftKey?-1:1;showMatch(true)}
  };
  let ribbonStep=0,ribbonUntil=0;
  document.addEventListener('keydown',e=>{
    if(e.isComposing||currentState?.layout.activeView!=='document'||document.querySelector('dialog[open]'))return;
    const key=e.key.toLowerCase();
    if(e.key==='Escape'){ribbonStep=0;clearFormat();return}
    if(!formatBar.hidden&&!e.ctrlKey&&!e.metaKey&&binding('Ctrl+Shift+X')==='Ctrl+Shift+X'){
      if(Date.now()>ribbonUntil)ribbonStep=0;
      if(key==='alt'){ribbonStep=1;ribbonUntil=Date.now()+2800;return}
      if(ribbonStep===1&&key==='h'){
        e.preventDefault();ribbonStep=2;ribbonUntil=Date.now()+2800;return;
      }
      if(ribbonStep===2&&key==='4'){
        e.preventDefault();ribbonStep=0;void formatText('strike');return;
      }
    }
    ribbonStep=0;
    if(!e.ctrlKey||e.altKey||e.metaKey)return;
    if(key==='0'&&!e.shiftKey){
      e.preventDefault();
      if(wheelPreview)clearWheelPreview();
      changeZoom(100);return;
    }
    if(EditorInput.chord(e)==='Ctrl+F'){e.preventDefault();void openFind();return}
    if(isBrowseMode())return;
    if((!formatBar.hidden&&(document.activeElement===document.body||formatBar.contains(document.activeElement)))||(e.target as Element).matches('.adcn-textarea,.adcn-title-input')){
      const format=e.code==='Equal'||e.code==='NumpadAdd'?(e.shiftKey?'superscript':'subscript'):
        e.shiftKey?(key==='c'?'color':key==='h'?'background':key==='x'?'strike':e.code==='Minus'?'subscript':null):
        key==='i'?'italic':key==='b'?'bold':key==='u'?'underline':null;
      if(format){e.preventDefault();void formatText(format)}
    }
  });

  async function commitDraft(documentId:string,section:string,id:string,field:'body'|'conclusion',value:string):Promise<DesktopCommandResultLike>{
    const base=currentState;
    const revision=base?.documents.find(d=>d.id===documentId)?.revision??-1;
    const result=await api.commitDraft(documentId,revision,section,id,field,value);
    if('state' in result)return result;
    if(!base||base!==currentState||base.activeDocumentId!==documentId)
      return {ok:true,state:await api.getState()};
    const sections=base.sections.map(s=>s.id===section?
      {...s,blocks:s.blocks.map(b=>b.id===id?result.block:b)}:s);
    const documents=base.documents.map(doc=>doc.id===documentId?
      {...doc,revision:result.revision,updatedAt:result.updatedAt}:doc);
    const projects=base.projects.map(p=>p.id===base.activeProjectId?
      {...p,revision:result.projectRevision,updatedAt:result.projectUpdatedAt}:p);
    const dirty=new Set(base.dirtyDocuments);
    if(result.statusBar.saveStatus==='saved')dirty.delete(documentId);
    else dirty.add(documentId);
    // A partial draft response does not carry a fresh projection token.
    return {ok:true,state:{...base,renderTokens:undefined,sections,documents,projects,historyCursor:result.historyCursor,dirtyDocuments:[...dirty],statusBar:result.statusBar,lastError:null,canRedo:false}};
  }
  function wireImeDraftInput(
    el: HTMLInputElement | HTMLTextAreaElement,
    draftKey: string,
    initialValue: string,
    commitFn: (val: string) => Promise<DesktopCommandResultLike>,
    onSilentCommit?: (state: DesktopViewStateLike) => void,
  ){
    el.dataset.draftKey = draftKey;
    if(onSilentCommit&&el.matches('.adcn-textarea,.adcn-title-input'))refreshFormat.set(el,onSilentCommit);
    let previousText=initialValue,previousCaret=initialValue.length;
    el.addEventListener('beforeinput',()=>{
      previousText=el.value;
      previousCaret=el.selectionEnd??el.value.length;
    });
    el.addEventListener('input',event=>{
      if(draftKey.startsWith('cell:')){
        if(el.value===initialValue)editedCells.delete(el);else editedCells.add(el);
      }
      if(!replayingText){
        const type=(event as InputEvent).inputType;
        if(type==='historyUndo'&&previousText!==el.value){
          textRedos.push({key:draftKey,before:el.value,after:previousText,caret:previousCaret});
        }else if(type==='historyRedo'&&textRedos.at(-1)?.key===draftKey)textRedos.pop();
        else textRedos.length=0;
      }
      const mark=activeInsertion(el);
      if(mark)mark.atStart=(event as InputEvent).inputType==='historyUndo'&&el.value===mark.initial;
      previousText=el.value;
    });
    let isComposing = false;
    let lastCommitted = initialValue;

    const clearIdleTimer = (): void => {
      const t = activeIdleTimers.get(draftKey);
      if (t) {
        clearTimeout(t);
        activeIdleTimers.delete(draftKey);
      }
    };

    let pending=Promise.resolve();
    const flush = async (): Promise<void> => {
      pending=pending.catch(()=>{}).then(commit);
      return pending;
    };
    const commit = async (): Promise<void> => {
      clearIdleTimer();
      if(isComposing)return;
      if(el.matches('.adcn-title-input,.adcn-textarea,.table-header-input,.adcn-table-cell-input'))normalizeFieldValue(el);
      if (el.value !== lastCommitted) {
        const sent = el.value;
        const mark=activeInsertion(el);
        const prev=currentState?.historyCursor?.undo;
        const rewound=mark?.atStart&&sent===mark.initial?await rewindDraft(mark):undefined;
        const res=rewound??await commitFn(sent);
        const tx=res.state.historyCursor?.undo;
        if(mark&&!rewound&&res.ok&&tx&&tx!==prev)mark.edits.push(tx);
        currentState = res.state;
        if (res.ok) {
          el.removeAttribute('aria-invalid');
          lastCommitted = sent;
          if(el.value===sent)pendingDraftFlushes.delete(draftKey);
          onSilentCommit?.(res.state);
          if(!findPanel.hidden)scan(false);
        } else {
          el.setAttribute('aria-invalid','true');
          pendingDraftFlushes.set(draftKey, flush);
        }
        updateChromeFromState(res.state,res.ok?undefined:el);
      } else {
        pendingDraftFlushes.delete(draftKey);
        updateRedo();
        if(currentState)paintSaveStatus(currentState);
        el.removeAttribute('aria-invalid');
        if(!pendingDraftFlushes.size && errorBanner&&!currentState?.projects.some(p=>p.missing))errorBanner.hidden=true;
      }
    };

    let firstInput=0;
    const scheduleIdleSave = (): void => {
      if(!activeIdleTimers.has(draftKey))firstInput=performance.now();
      clearIdleTimer();
      const timer = setTimeout(() => {
        activeIdleTimers.delete(draftKey);
        if (isComposing) {
          return;
        }
        void (async () => {
          await flush();
          if(pendingDraftFlushes.size)return;
          const failed=await api.idleSave();
          if(failed&&failed.state.activeDocumentId===currentState?.activeDocumentId){
            currentState=failed.state;
            updateChromeFromState(failed.state);
          }else if(currentState)paintSaveStatus(currentState);
        })();
      }, Math.min(650,Math.max(0,2500-(performance.now()-firstInput))));
      activeIdleTimers.set(draftKey, timer);
    };

    el.addEventListener('compositionstart', () => {
      isComposing = true;
      pendingDraftFlushes.set(draftKey,flush);
      if(currentState)updateChromeFromState(currentState);
      clearIdleTimer();
    });
    el.addEventListener('compositionend', () => {
      isComposing = false;
      pendingDraftFlushes.set(draftKey, flush);
      scheduleIdleSave();
    });
    el.addEventListener('input', event => {
      if (!isComposing) {
        const clean=!pendingDraftFlushes.size;
        pendingDraftFlushes.set(draftKey, flush);
        if(clean&&currentState)updateChromeFromState(currentState);
        const type=(event as InputEvent).inputType;
        if(type==='historyUndo'||type==='historyRedo'||replayingText)void flush();
        else scheduleIdleSave();
      }
    });
    el.addEventListener('change', () => {
      if (!isComposing) {
        void flush();
      }
    });
    el.addEventListener('blur', () => {
      if (!isComposing && pendingDraftFlushes.has(draftKey)) {
        void flush();
      }
    });
    // A grid patch is already committed. Keep native input and its dirty baseline together.
    return (value:string,newKey?:string)=>{
      if(newKey)el.dataset.draftKey=draftKey=newKey;
      el.value=initialValue=lastCommitted=previousText=value;
      editedCells.delete(el);
    };
  }

  const documentMode=document.createElement('span');
  documentMode.className='editor-mode';
  documentMode.hidden=true;
  documentMode.setAttribute('role','status');
  const extensionMode=documentMode.cloneNode() as HTMLElement;
  statusBarEl?.before(documentMode);
  const tableDimensions=document.createElement('span');
  tableDimensions.id='table-dimensions';
  tableDimensions.hidden=true;
  tableDimensions.style.flex='none';
  statusBarEl?.after(tableDimensions);
  function updateTableDimensions(){
    const target=interaction.target;
    const id=interaction.single;
    const block=id?documentBlocks.get(id):undefined;
    const table=target?.kind==='cell'?target.owner:
      block?.classList.contains('table')?block.querySelector('table.adcn-table'):null;
    // Count logical tracks, since merged cells can span both rows and columns.
    const tracks=table?.firstElementChild;
    const active=!documentMode.hidden&&table instanceof HTMLTableElement&&table.isConnected&&tracks?.tagName==='COLGROUP';
    const counts=document.getElementById('document-counts');
    if(counts&&counts.hidden!==active)counts.hidden=active;
    if(tableDimensions.hidden===active)tableDimensions.hidden=!active;
    if(!active)return;
    const rows=table.rows.length,columns=tracks.childElementCount;
    const label=pick('Rows '+rows+' · Columns '+columns,rows+' 行 · '+columns+' 列');
    if(tableDimensions.textContent!==label)tableDimensions.textContent=label;
  }
  const editorFocus=EditorFocus.create(panel,interaction,(mode,nested)=>{
    const badge=nested?extensionMode:documentMode;
    documentMode.hidden=currentState?.layout.activeView!=='document'||nested;
    extensionMode.hidden=!nested;
    updateTableDimensions();
    if(!badge.hidden&&badge.dataset.mode!==mode){
      badge.dataset.mode=mode;
      badge.textContent=mode;
    }
  });
  const {requestModeUpdate}=editorFocus;
  type EditorPoint=EditorFocus.Point;
  function tagPoint(state:DesktopViewStateLike,id:string):EditorPoint{
    const pane=el('pane-center');
    return {doc:state.activeDocumentId!,mode:'Selected',ids:[id],anchor:id,primary:id,
      top:pane.scrollTop,left:pane.scrollLeft};
  }
  function editorPoint():EditorPoint|undefined{
    const doc=currentState?.activeDocumentId;
    if(!doc||isBrowseMode()||currentState?.layout.activeView!=='document')return;
    const pane=el('pane-center'),base={doc,top:pane.scrollTop,left:pane.scrollLeft};
    // Only draft fields have a restorable caret. Crop returns to its Tag.
    const target=interaction.target;
    if(target?.kind==='cell'&&!target.field){
      const cells=TableEditing.selection();
      if(cells)return {...base,mode:'Selected',ids:[],anchor:null,primary:cells.id,cells};
    }
    if(target?.kind==='draft'&&EditorFocus.textEditor(target.field)){
      const field=target.field;
      if(field.dataset.draftKey)return {...base,mode:'Editing',key:field.dataset.draftKey,untouched:atInsertion(field),
        start:field.selectionStart??0,end:field.selectionEnd??0,direction:field.selectionDirection??'none'};
    }
    if(interaction.ids.size)return {...base,mode:'Selected',...interaction.snapshot(),
      primary:interaction.block??interaction.section};
    return {...base,mode:'Idle'};
  }
  function restorePoint(point?:EditorPoint,scroll=true){
    if(!point||isBrowseMode()||point.doc!==currentState?.activeDocumentId||
      currentState.layout.activeView!=='document'||document.querySelector('dialog[open]'))return;
    resetEnter();
    const pane=el('pane-center');
    const target=point.mode==='Editing'?docView?.querySelector<HTMLInputElement|HTMLTextAreaElement>(
      '[data-draft-key="'+CSS.escape(point.key)+'"]'):null;
    const active=document.activeElement;
    if(active!==target&&active instanceof HTMLElement)active.blur();
    if(TableEditing.selection())TableEditing.clear();
    clearSelection();interaction.host=null;interaction.block=null;
    window.getSelection()?.removeAllRanges();
    if(target&&point.mode==='Editing'&&!target.closest('[hidden]')&&!target.readOnly){
      target.focus({preventScroll:true});
      if(active===target)editorFocus.focusIn(target);
      target.setSelectionRange(point.start,point.end,point.direction);
      if(point.untouched)trackInsertion(target);
      if(point.start!==point.end)rememberSelection();
    }else if(point.mode==='Selected'&&point.cells){
      const {id,keys}=point.cells;
      const table=docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(id)+'"] .adcn-table');
      if(table&&!table.closest('[hidden]'))TableEditing.restore(table,keys,point.cells);
    }else if(point.mode==='Selected'){
      const wanted=new Set(point.ids);
      const nodes=tagNodes().filter(n=>wanted.has(tagId(n))&&!n.closest('[hidden]'));
      const primary=nodes.find(n=>tagId(n)===point.primary)??nodes.at(-1);
      const section=primary?.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
      if(primary&&section){
        interaction.restore(point,new Set(nodes.map(tagId)));
        syncTagSelection(section,primary.dataset.block);
      }
    }
    if(scroll){pane.scrollLeft=point.left;pane.scrollTop=point.top}
  }
  // Only UI metadata is cached. The transaction stack owns the document itself.
  const viewHistory=new Map<string,{format?:boolean;before:EditorPoint;after?:EditorPoint;textRedo?:TextRedo[]}>();
  function historyKey(doc:string,tx:string){return doc+'|'+tx}
  function rememberBefore(point:EditorPoint|undefined,state:DesktopViewStateLike,format=false){
    const id=state.historyCursor?.undo;
    if(!point||!id||id===currentState?.historyCursor?.undo||point.doc!==state.activeDocumentId)return;
    viewHistory.set(historyKey(point.doc,id),{before:point,format});
    if(viewHistory.size>128)viewHistory.delete(viewHistory.keys().next().value!);
    return true;
  }


  function rememberAfter(state:DesktopViewStateLike,point?:EditorPoint){
    const id=state.historyCursor?.undo,doc=state.activeDocumentId;
    const entry=id&&doc?viewHistory.get(historyKey(doc,id)):undefined;
    if(entry&&currentState?.activeDocumentId===doc)entry.after=point??editorPoint();
  }
  const tagNodes=()=>Array.from(document.querySelectorAll<HTMLElement>('#doc-view .adcn-section-card:not(.preamble),#doc-view .adcn-block-item'));
  const tagId=(node:HTMLElement)=>node.dataset.block??node.dataset.section!;
  const canMergeText=(nodes:HTMLElement[])=>nodes.length>1&&nodes.every(n=>n.classList.contains('paragraph'));
  const selectedTags=()=>interaction.ids.size?tagNodes().filter(node=>interaction.ids.has(tagId(node))&&!node.closest('[hidden]')):[];
  function pruneHiddenSelection(){
    if(!interaction.ids.size)return;
    const visible=selectedTags();
    if(visible.length===interaction.ids.size)return;
    if(!visible.length){clearCanvasSelection();return}
    interaction.retain(new Set(visible.map(tagId)));
    const primary=visible.find(n=>tagId(n)===(interaction.block??interaction.section))??visible.at(-1)!;
    if(!interaction.anchor)interaction.setAnchor(tagId(primary));
    interaction.pressed=null;
    syncTagSelection(primary.closest<HTMLElement>('.adcn-section-card')!.dataset.section!,primary.dataset.block);
  }
  function syncOutlineSelection(){
    syncFileSelection();
    document.querySelectorAll<HTMLElement>('.adcn-outline-item').forEach(n=>n.classList.toggle('picked',interaction.ids.has(n.dataset.section!)));
  }
  function paintSelection(){
    for(const node of tagNodes()){
      const id=tagId(node);
      node.classList.toggle('picked',interaction.ids.has(id));
      if(node.classList.contains('table'))node.classList.toggle('table-tag-picked',interaction.ids.has(id));
    }
    syncOutlineSelection();requestModeUpdate();
  }
  function clearSelection(){
    if(interaction.ids.size){
      for(const node of document.querySelectorAll('#doc-view .picked,#doc-view .table-tag-picked,#outline-list .picked'))
        node.classList.remove('picked','table-tag-picked');
    }
    interaction.escape();syncFileSelection();requestModeUpdate();
  }
  function selectTag(event:MouseEvent,node:HTMLElement,section:string,block?:string){
    window.getSelection()?.removeAllRanges();
    event.stopPropagation();
    if(interaction.pressed&&event.ctrlKey&&!event.shiftKey){
      const active=document.activeElement;
      if(active instanceof HTMLTextAreaElement)active.blur();
    }
    interaction.select(tagId(node),event.shiftKey,event.ctrlKey||event.metaKey,start=>{
      const visible=tagNodes().filter(n=>!n.closest('[hidden]'));
      const from=visible.find(n=>tagId(n)===start);
      if(!from)return [];
      const nodes=visible.filter(n=>!!from.dataset.block!==!!block||!!n.dataset.block===!!block);
      const a=nodes.indexOf(from),b=nodes.indexOf(node);
      return b<0?[]:nodes.slice(Math.min(a,b),Math.max(a,b)+1).map(tagId);
    });
    syncTagSelection(section,block);
  }
  function syncTagSelection(section:string,block?:string){
    interaction.host=null;interaction.block=block??null;
    selectCard(section,interaction.ids.has(block??section));
    paintSelection();
    const count=interaction.ids.size;
    if(count>1&&!isBrowseMode())tip(pick(count+' tags selected · Drag to move · Ctrl+drag to copy · Delete to remove','已选中 '+count+' 个标签 · 拖动移动 · Ctrl+拖动复制 · Delete 删除'));
  }
  function paintClipboard(){
    const clip=currentState?.tagClipboard;
    const paste=el('paste-tags');
    paste.hidden=!clip||currentState?.layout.activeView!=='document'||isBrowseMode();
    const ids=new Set(clip?.cut&&clip.source===currentState?.activeDocumentId?clip.ids:[]);
    tagNodes().forEach(node=>node.classList.toggle('pending-cut',ids.has(tagId(node))));
    if(clip)paste.textContent=pick((clip.cut?'Move ':'Paste ')+clip.count+(clip.count===1?' tag':' tags'),(clip.cut?'移动 ':'粘贴 ')+clip.count+' 个标签');
  }
  let transferring=false;
  async function tagCommand(command:'copy'|'cut'|'paste'|'cancel',target?:HTMLElement){
    if(transferring||(isBrowseMode()&&command!=='copy'))return;
    const picked=selectedTags();
    const ids=picked.map(tagId);
    const doc=currentState?.activeDocumentId;
    const gap=command==='paste'?selectionInsertionPoint(target):undefined;
    if(command==='paste'&&!gap)return;
    transferring=true;
    try{
      if(!await draftsReady()||doc!==currentState?.activeDocumentId)return;
      const point=command==='paste'?editorPoint():undefined;
      const res=await api.edit(command==='paste'?{action:'pasteTags',at:gap?.section?.id,after:gap?.after}:
        command==='cancel'?{action:'cancelCut'}:{action:'collectTags',ids,cut:command==='cut'});
      if(!res.ok){tip(res.message??'Cannot transfer tags.');return}
      if(command==='paste'){
        if(!commitEdit(res,point,{
          prepare:()=>(document.activeElement as HTMLElement)?.blur(),
          settle:()=>selectInserted(res.insertedTags)
        },doc))return;
        tip('Tags pasted · Ctrl+Z to undo');
      }else{
        currentState=res.state;paintClipboard();
        if(command==='copy'&&doc&&ids.length===1&&picked[0]?.classList.contains('image')){
          const block=currentState.sections.find(s=>s.id===picked[0]!.closest<HTMLElement>('[data-section]')?.dataset.section)?.blocks.find(b=>b.id===ids[0]);
          if(!block||!await copyImage(doc,block)){tip('Tag copied. Could not copy the image to Windows.');return}
          tip('Image and Tag copied');return;
        }
        if(command!=='cancel')tip(pick(
          ids.length+(ids.length===1?' tag':' tags')+(command==='cut'?' ready to move · Ctrl+V to paste · Esc to cancel':' copied · Ctrl+V to paste'),
          '已'+(command==='cut'?'剪切 ':'复制 ')+ids.length+' 个标签 · Ctrl+V 粘贴'+(command==='cut'?' · Esc 取消':''),
        ));
      }
    }catch{tip('Could not transfer tags. Check the document and try again.')}
    finally{transferring=false}
  }
  el('paste-tags').onclick=()=>void tagCommand('paste');
  document.addEventListener('keydown',event=>{
    if(event.isComposing||event.altKey||document.querySelector('dialog[open]')||currentState?.layout.activeView!=='document')return;
    if((event.target as Element).closest('input,textarea,select,[contenteditable],.image-slot,#find-panel'))return;
    const browse=isBrowseMode();
    if(browse){
      if(event.defaultPrevented||event.metaKey||event.shiftKey)return;
      if(!event.ctrlKey){
        if(interaction.ids.size&&['ArrowUp','ArrowDown'].includes(event.key)){
          event.preventDefault();stepTag(event.key==='ArrowDown');
        }
        return;
      }
      const key=event.key.toLowerCase();
      if(key!=='a'&&key!=='c')return;
      if(key==='a'&&!interaction.ids.size){
        event.preventDefault();
        if(event.repeat)return;
        const selection=window.getSelection();
        const cards=docView?.querySelectorAll('.adcn-section-card:not([hidden])');
        selection?.removeAllRanges();
        if(selection&&cards?.length){
          const range=document.createRange();
          range.setStartBefore(cards[0]!);
          range.setEndAfter(cards[cards.length-1]!);
          selection.addRange(range);
        }
        return;
      }
      // Selected Tags use the same copy and select-all commands in both modes.
    }
    if(event.key==='Escape'&&currentState.tagClipboard?.cut){void tagCommand('cancel');return}
    if(!event.ctrlKey||event.metaKey||event.shiftKey)return;
    const key=event.key.toLowerCase();
    if(key==='a'&&currentState.activeDocumentId&&(browse||!isDocReadOnly())){
      const target=event.target as Element;
      // Text fields keep native Select All. The table owns its cell range.
      if(event.defaultPrevented||target.closest('[data-address],.adcn-table'))return;
      event.preventDefault();
      if(event.repeat||interaction.mode!=='Selected'||(contextMenuEl&&!contextMenuEl.hidden))return;
      const nodes=tagNodes().filter(n=>!n.closest('[hidden]'));
      const last=nodes.at(-1);
      if(!last)return;
      window.getSelection()?.removeAllRanges();
      if(!interaction.selectAll(nodes.map(tagId)))return;
      syncTagSelection(last.closest<HTMLElement>('.adcn-section-card')!.dataset.section!,last.dataset.block);
      return;
    }
    if(key==='m'&&currentState.activeDocumentId&&!isDocReadOnly()){
      const selected=selectedTags();
      if(!canMergeText(selected))return;
      event.preventDefault();
      if(!event.repeat){
        hideContextMenu();
        void reshapeTextTags(currentState.activeDocumentId,selected.map(tagId),true);
      }
    }else if(key==='v'&&currentState.tagClipboard){
      event.preventDefault();if(!event.repeat)void tagCommand('paste');
    }else if((key==='c'||key==='x')&&selectedTags().length&&!window.getSelection()?.toString()){
      event.preventDefault();if(!event.repeat)void tagCommand(key==='c'?'copy':'cut');
    }
  });
  function selectInserted(ids?:string[]){
    interaction.replace(ids??[]);
    const inserted=interaction.ids;
    const nodes=tagNodes().filter(node=>inserted.has(tagId(node)));
    paintSelection();
    const first=nodes[0];
    if(first){
      interaction.setAnchor(tagId(first));
      const card=first.closest<HTMLElement>('.adcn-section-card')!;
      expandPath(card);interaction.block=first.dataset.block??null;selectCard(card.dataset.section!);
      ViewportController.reveal(first);
    }
  }

  async function reshapeTextTags(documentId:string,ids:string[],merge:boolean){
    if(isDocReadOnly()||!await draftsReady()||currentState?.activeDocumentId!==documentId)return;
    const point=editorPoint();
    const result=await api.edit({action:merge?'mergeText':'splitText',documentId,ids});
    if(currentState?.activeDocumentId!==documentId)return;
    if(!result.ok){tip(result.message??'Could not update Text tags.');return}
    commitEdit(result,point,{
      prepare:()=>{clearSelection();interaction.block=ids[0]!},
      settle:()=>selectInserted([ids[0]!])
    },documentId);
  }

  async function dropBlocks(ids:string[],section:string,before:string|null,copy:boolean){
    if(isBrowseMode())return;
    const doc=currentState?.activeDocumentId;
    if(!await draftsReady()||doc!==currentState?.activeDocumentId)return;
    const blocks=currentState?.sections.find(s=>s.id===section)?.blocks??
      (section==='intro-'+doc?[]:undefined);
    if(!blocks)return;
    const index=EditorCommands.insertionIndex(blocks,before);
    if(index<0)return;
    const point=editorPoint();
    const result=await api.edit({action:'dragBlocks',ids,section,index,copy});
    if(!result.ok){tip(result.message??'Cannot drop here.');return}
    commitEdit(result,point,{settle:()=>selectInserted(result.insertedTags)},doc);
  }

  function pickTag(node:HTMLElement,section:string,block?:string){
    interaction.replace([tagId(node)]);
    paintSelection();
    interaction.host=null;
    interaction.block=block??null;
    selectCard(section,true);
  }

  function addSelectionBar(node:HTMLElement,section:string,block?:string){
    const label=block?pick('Select block','选择内容块'):pick('Select heading and its contents','选择标题及其内容');
    const bar=button(node,'',()=>{},'tag-bar',label+shortcutHints(pick(' · Ctrl+click to toggle · Shift+click for range · Delete to remove',' · Ctrl 点击多选 · Shift 连选 · Delete 删除')));
    bar.setAttribute('aria-label',label);
    bar.onclick=event=>selectTag(event,node,node.closest<HTMLElement>('.adcn-section-card')?.dataset.section??section,block);
    bar.title+=pick(' · Drag to move · Ctrl+drag to copy',' · 拖动移动 · Ctrl+拖动复制');
    const gutter=document.createElement('span');
    gutter.className='tag-gutter';
    gutter.setAttribute('aria-hidden','true');
    gutter.onclick=bar.onclick;
    node.append(gutter);
    for(const target of [bar,gutter])wireSheetDrag(target,block?'block':'heading',block??section);
  }

  function trackInsertion(field:DraftField){
    const doc=currentState?.activeDocumentId,tx=currentState?.historyCursor?.undo;
    if(doc&&tx)insertions.set(field,{doc,tx,initial:field.value,atStart:true,edits:[]});
  }
  function focusInsertion({draftKey,caret}:InsertionFocus){
    const field=docView?.querySelector<HTMLInputElement|HTMLTextAreaElement>(
      '[data-draft-key="'+CSS.escape(draftKey)+'"]');
    if(!field||field.closest('[hidden]'))return;
    field.focus({preventScroll:true});
    if(document.activeElement!==field)return;
    if(caret==='select')field.select();
    else field.setSelectionRange(caret,caret);
    trackInsertion(field);
    if(spread)layoutPages();
    ViewportController.reveal(field);
  }

  // Keep every tag, ID and drop target in the document. Defer only the bulky
  // KaTeX subtree, which has no editable fields or searchable body text.
  const formulaHtml=new Map<string,string>();
  function equationHtml(b:ViewBlock){
    const wrap=autoWrap;
    if(b.html&&wrap===(b.tags.wrapEquation!==false))return b.html;
    return displayHtml(b.tex??'',wrap);
  }
  function displayHtml(raw:string,wrap:boolean){
    const key=(wrap?'W:':'N:')+raw;
    const hit=formulaHtml.get(key);
    if(hit)return hit;
    const katex=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
    const renderOne=(tex:string)=>katex.renderToString(MathPunctuation.forRender(tex),{displayMode:true,output:'htmlAndMathml',
      strict:'ignore',trust:false,throwOnError:true,maxExpand:500,maxSize:25});
    try{
      const html=MathWrap.layout(raw,wrap,renderOne);
      if(html.length<65536){
        if(formulaHtml.size>=48)formulaHtml.delete(formulaHtml.keys().next().value!);
        formulaHtml.set(key,html);
      }
      return html;
    }catch{return '<span class="math-error">'+esc(raw)+'</span>'}
  }
  function updateDisplayMath(host:Element){
    for(const span of host.querySelectorAll<HTMLElement>('[data-display-tex]')){
      const tex=span.dataset.displayTex!;
      if(autoWrap&&MathWrap.wrap(tex)===tex)continue;
      span.innerHTML=displayHtml(tex,autoWrap);
    }
  }
  function renderBody(preview:HTMLElement,html:string){
    preview.innerHTML=html||'<span style="color:#94a3b8">(Empty)</span>';
    if(autoWrap&&html?.includes('data-display-tex='))updateDisplayMath(preview);
  }
  const formulaBlocks=new WeakMap<HTMLElement,ViewBlock>();
  const mathSizes=new Map<string,number>();
  function mountMath(node:HTMLElement){
    const block=formulaBlocks.get(node);
    if(!block||!node.classList.contains('math-pending'))return;
    node.classList.remove('math-pending');
    node.style.removeProperty('min-height');
    const content=document.createElement('div');
    content.className='equation-content';
    content.innerHTML=equationHtml(block);
    node.prepend(content);
  }
  function releaseMath(node:HTMLElement){
    if(node.classList.contains('math-pending'))return;
    const height=mathSizes.get(node.dataset.block!);
    if(!height)return;
    const formula=node.querySelector(':scope > .equation-content');
    if(!formula||window.getSelection()?.containsNode(formula,true))return;
    node.style.minHeight=height+'px';
    node.classList.add('math-pending');
    formula.remove();
  }
  const mathMeasure=new ResizeObserver(entries=>{
    for(const entry of entries){
      const node=entry.target as HTMLElement,height=entry.borderBoxSize[0]?.blockSize;
      if(height&&node.isConnected&&!node.classList.contains('math-pending'))mathSizes.set(node.dataset.block!,height);
    }
  });
  const nearbyMath=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const node=entry.target as HTMLElement;
      if(!node.isConnected||!formulaBlocks.has(node)||spread)continue;
      if(entry.isIntersecting)mountMath(node);else releaseMath(node);
    }
  },{root:el('pane-center'),rootMargin:'900px 0px'});
  type SectionView=DesktopViewStateLike['sections'][number];
  type HeadingView=Omit<SectionView,'blocks'>;
  const renderedHeadings=new WeakMap<HTMLElement,HeadingView>();
  // Remove stale tracks first so deleting a row never detaches its surviving neighbours.
  function syncTracks(parent:HTMLElement,nodes:HTMLElement[]){
    const keep=new Set<Element>(nodes);
    for(const node of Array.from(parent.children))if(!keep.has(node))node.remove();
    let cursor=parent.firstElementChild;
    for(const node of nodes){
      if(node!==cursor)parent.insertBefore(node,cursor);
      cursor=node.nextElementSibling;
    }
  }

  // The unchanged axis provides a stable cell ID for each surviving track.
  // Headers are strings and follow the corresponding column in the first body row.
  function priorTracks(previous:ViewBlock,next:ViewBlock){
    const rows=previous.rows!,cols=previous.headers!;
    const vertical=rows.length!==next.rows!.length;
    const horizontal=cols.length!==next.headers!.length;
    if(vertical===horizontal)return;
    const ids=(body:NonNullable<ViewBlock['rows']>)=>vertical
      ?body.map(row=>row[0]!.id):body[0]?.map(cell=>cell.id)??[];
    const before=ids(rows),after=ids(next.rows!);
    const index=new Map(before.map((id,i)=>[id,i]));
    if(index.size!==before.length||new Set(after).size!==after.length)return;
    const tracks=after.map(id=>index.get(id));
    return {
      row:(i:number)=>vertical&&i>=0?tracks[i]:i,
      col:(i:number)=>horizontal&&after.length?tracks[i]:i,
    };
  }

  type TablePatch=false|'cells'|'tracks';
  type CellDelta={block:string;keys:string[];checkResults:boolean};
  const tablePatches=new WeakMap<HTMLElement,(next:ViewBlock,delta?:CellDelta)=>TablePatch>();
  // Undo and redo touch the same addresses. Bound both transaction count and retained keys.
  const cellHistory=new Map<string,CellDelta>();
  function rememberCells(state:DesktopViewStateLike,delta:CellDelta){
    const tx=state.historyCursor?.undo,doc=state.activeDocumentId;
    if(!doc||!tx)return;
    const id=historyKey(doc,tx);
    if(delta.keys.length>2048||cellHistory.has(id)){
      cellHistory.delete(id);
      return;
    }
    cellHistory.set(id,delta);
    if(cellHistory.size>128)cellHistory.delete(cellHistory.keys().next().value!);
  }
  const renderedBlocks=new WeakMap<HTMLElement,ViewBlock>();
  const renderTokens=new WeakMap<ViewBlock,number>();
  const documentBlocks=new Map<string,HTMLElement>();
  const documentCards=new Map<string,HTMLElement>();
  const cardOrder=new WeakMap<HTMLElement,string[]>();
  function sameSurvivors(card:HTMLElement,blocks:ViewBlock[]){
    const before=cardOrder.get(card);
    if(!before)return false;
    let i=0;
    for(const block of blocks){
      if(!documentBlocks.has(block.id))continue;
      while(i<before.length&&!documentBlocks.has(before[i]!))i++;
      if(before[i++]!==block.id)return false;
    }
    return true;
  }
  let lastSelection=new Set<string>();
  let lastFilter=false;
  function forgetBlock(node:HTMLElement){
    if(formulaBlocks.has(node)){
      nearbyMath.unobserve(node);mathMeasure.unobserve(node);
      mathSizes.delete(node.dataset.block!);
    }
    node.remove();
  }
  function reuseBlock(node:HTMLElement,block:ViewBlock,deferMath:boolean,delta?:CellDelta){
    const prior=renderedBlocks.get(node);
    if(block.kind==='math'&&formulaBlocks.has(node)!==deferMath){
      if(!prior||!sameView({...prior,html:''},{...block,html:''}))return false;
      node.classList.toggle('windowed-math',deferMath);
      if(deferMath){
        formulaBlocks.set(node,block);
        nearbyMath.observe(node);mathMeasure.observe(node);
      }else{
        nearbyMath.unobserve(node);mathMeasure.unobserve(node);
        formulaBlocks.set(node,block);mountMath(node);formulaBlocks.delete(node);
        mathSizes.delete(block.id);
      }
      renderedBlocks.set(node,block);
      return true;
    }
    const token=renderTokens.get(block);
    if(prior&&token!==undefined&&renderTokens.get(prior)===token)return true;
    if(delta?.block===block.id)return !!tablePatches.get(node)?.(block,delta);
    if(sameView(prior,block)){
      renderedBlocks.set(node,block);
      return true;
    }
    return !!tablePatches.get(node)?.(block);
  }
  // IPC returns fresh plain objects. Compare only what's needed, without serializing HTML.
  function sameView(a:unknown,b:unknown):boolean{
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
    if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameView(v,b[i]));
    if(Array.isArray(b))return false;
    const left=a as Record<string,unknown>,right=b as Record<string,unknown>;
    for(const key in left)if(!sameView(left[key],right[key]))return false;
    for(const key in right)if(!(key in left))return false;
    return true;
  }
  docView!.addEventListener('input',event=>{
    const node=(event.target as Element).closest<HTMLElement>('.adcn-block-item,.adcn-section-card');
    if(node){wordCounts.delete(node);renderedHeadings.delete(node);renderedBlocks.delete(node)}
  },true);
  function createSectionCard(sec:HeadingView){
    const card = document.createElement('section');
    card.className = `adcn-section-card${sec.id === interaction.section ? ' selected' : ''}`;
    card.dataset.section=sec.id;
    card.dataset.level=String(sec.level);
    card.style.setProperty('--tone',tagTone('sec-h'+sec.level,tones[sec.level-1]!));
    card.addEventListener('click',event=>{
      if(!(event.ctrlKey||event.shiftKey))return;
      const target=event.target as Element;
      const block=target.closest<HTMLElement>('.adcn-block-item');
      if(sec.number&&target.closest('.adcn-title-preview')&&!target.closest('button,a')){
        event.preventDefault();event.stopImmediatePropagation();
        selectTag(event,card,sec.id);return;
      }
      const editingClick=event.ctrlKey&&!event.shiftKey&&block?.dataset.block===interaction.pressed&&target.matches('textarea.adcn-textarea');
      if(block&&!block.classList.contains('table')&&(editingClick||!target.closest('input,textarea,button,select,a,[data-address],.tag-gutter'))){
        event.preventDefault();event.stopImmediatePropagation();
        selectTag(event,block,sec.id,block.dataset.block);
      }
    },true);
    card.onclick=event=>{
      const target=event.target as Element;
      const block=target.closest<HTMLElement>('.adcn-block-item');
      if(target===card||target===interaction.target?.field||target.closest('[data-address]')||
        (!block&&target.closest('button,input,textarea')))return;
      clearSelection();
      if(block){
        if(!block.classList.contains('table')&&!target.closest('button,input,textarea,.adcn-rich-preview,[data-address]')){interaction.replace([tagId(block)]);block.classList.add('picked')}
        event.stopPropagation();
      }else if(!target.closest('.adcn-title-preview')){interaction.replace([sec.id]);card.classList.add('picked')}
      interaction.block=block?.dataset.block??null;
      selectCard(sec.id,true);
    };
    card.oncontextmenu=ev=>{
      ev.preventDefault();
      const target=ev.target as Element;
      const id=target.closest<HTMLElement>('.adcn-block-item')?.dataset.block;
      if(id)ev.stopPropagation();
      showContextMenu(ev.clientX,ev.clientY,sec.id,id,
        target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement?target:undefined);
    };
    card.addEventListener('dragover', (ev) => {
      if(isBrowseMode())return;
      ev.preventDefault();
      card.classList.add('drag-over');
    });
    card.addEventListener('dragleave', () => {
      card.classList.remove('drag-over');
    });
    card.addEventListener('drop', (ev) => {
      if(isBrowseMode())return;
      ev.preventDefault();
      card.classList.remove('drag-over');
      const tagId = ev.dataTransfer?.getData('application/x-adc-tag') || ev.dataTransfer?.getData('text/plain');
      const moved=ev.dataTransfer?.getData('application/x-adc-block');
      if(!moved&&(!tagId||!WIRED_TAG_IDS.has(tagId)))return;
      const target=ev.target as HTMLElement;
      const host=target.closest('.adcn-block-item')?.querySelector<HTMLTextAreaElement>('textarea.adcn-textarea') ??
        (target.closest('.adcn-title-preview,.adcn-section-head')?titleInput:null);
      if(!moved && host && ev.target!==host){
        const preview=target.closest('.adcn-title-preview,.adcn-rich-preview');
        if(preview)positionCaret(host,preview,ev.clientX,ev.clientY);
      }
      const blocks=currentState?.sections.find(s=>s.id===sec.id)?.blocks;
      if(!blocks)return;
      const before=ev.dataTransfer?.getData('application/x-adc-append')==='1'?null:
        ev.dataTransfer?.getData('application/x-adc-before')||
        InsertionResolver.content(card,undefined,currentState!.sections,currentState!.activeDocumentId!,
          pageAt(ev.clientX,ev.clientY),ev.clientY,spread)?.before||null;
      if(moved){
        const raw=ev.dataTransfer?.getData('application/x-adc-selection');
        let ids:string[]=[moved];
        if(raw){
          try{ids=JSON.parse(raw)}catch{return}
          if(!Array.isArray(ids)||!ids.includes(moved)||ids.some(id=>typeof id!=='string'))return;
        }
        void dropBlocks(ids,sec.id,before,ev.ctrlKey);
      }else if(tagId&&headingLevel(tagId)){
        const sections=currentState?.sections??[];
        const following=sections[sections.findIndex(s=>s.id===sec.id)+1];
        insertHeading(headingLevel(tagId)!,before??following?.id??null);
      }else if(tagId){
        const index=EditorCommands.insertionIndex(blocks,before);
        if(index<0)return;
        // Only inline math uses the pointer's text offset. Display math
        // belongs at the same block boundary as the other tools.
        if(tagId==='tag-math'&&host instanceof HTMLTextAreaElement){
          formula(sec.id,host,index,undefined,(tex,numbered)=>{
            void insertFromPanel(sec.id,index,()=>api.insertMathBlock(sec.id,tex,index,numbered));
          });
        }else addTag(tagId,sec.id,host,index);
      }
    });

    const head = document.createElement('div');
    head.className = 'adcn-section-head';

    const titleRow = document.createElement('div');
    titleRow.className = 'adcn-section-title-row';

    const titlePreview = document.createElement('div');
    titlePreview.className = 'adcn-title-preview';
    const numberButton=(parent:HTMLElement)=>{
      const n=button(parent,sec.number,()=>toggleFold(sec.id),'adcn-section-num');
      n.onmousedown=e=>e.preventDefault();
      return n;
    };
    numberButton(titleRow).tabIndex=-1;
    const previewNumber=numberButton(titlePreview);
    const renderTitle=(html:string)=>{
      titlePreview.innerHTML=html;
      titlePreview.prepend(previewNumber);
    };
    renderTitle(sec.titleHtml);

    const titleInput = document.createElement('input');
    titleInput.className = 'adcn-input adcn-title-input';
    titleInput.value = sec.titleText;
    let committed=sec;
    const syncCaption=()=>{
      const caption=outlineCaptions.get(sec.id);
      if(!caption||!titleInput.isConnected)return;
      if(titleInput.value===committed.titleText)caption.innerHTML=committed.titleHtml;
      else caption.textContent=titleInput.value;
    };
    titleInput.addEventListener('input',syncCaption);
    if(sec.formatRuns)formatsByField.set(titleInput,sec.formatRuns);
    titleInput.placeholder = 'Section title (supports $...$ inline math)';
    wireImeDraftInput(
      titleInput,
      `title:${sec.id}`,
      sec.titleText,
      (val) => api.updateSectionTitle(sec.id, val),
      (nextState) => {
        const updatedSec = nextState.sections.find((s) => s.id === sec.id);
        if (updatedSec) {
          formatsByField.set(titleInput,updatedSec.formatRuns??[]);
          renderTitle(updatedSec.titleHtml);
          committed=updatedSec;
          syncCaption();
        }
      },
    );
    draftFocus(titleInput,()=>sec.id,null);
    titlePreview.onclick=e=>{
      if((e.target as Element).closest('button,a'))return;
      if(e.detail>1){e.stopPropagation();return}
      if(window.getSelection()?.isCollapsed)selectTag(e,card,sec.id);
    };
    titlePreview.ondblclick=e=>editPreview(e,titleInput,titlePreview);
    titleRow.appendChild(titleInput);
    head.appendChild(titleRow);

    if(!sec.number)card.classList.add('preamble');
    card.appendChild(head);
    card.appendChild(titlePreview);
    if(sec.number)addSelectionBar(card,sec.id);
    wireHeading(titlePreview,sec.id);

    renderedHeadings.set(card,sec);
    return card;
  }
  function syncCaption(node:HTMLElement,block:ViewBlock){
    const existing=node.querySelector<HTMLElement>(':scope > .block-labels');
    const text=block.tags.showLabels?(block.tablePrefix??block.figurePrefix??'')+block.tags.labels.join(' · '):'';
    if(!text){existing?.remove();return}
    if(existing?.textContent===text)return;
    const label=existing??document.createElement('small');
    label.className='block-labels';label.textContent=text;
    if(!existing){
      if(block.kind==='table')node.prepend(label);
      else node.append(label);
    }
  }
  function createBlock({id:sectionId}:Pick<SectionView,"id">,blk:ViewBlock,documentId:string,loadedImages:Map<string,HTMLImageElement>,deferMath:boolean):HTMLElement{
      const blkEl = document.createElement('div');
      blkEl.className = `adcn-block-item ${blk.kind}${blk.id === interaction.block ? ' selected' : ''}`;
      blkEl.dataset.block=blk.id;
      // A surviving block can move to a new section without being re-mounted.
      const owner=()=>blkEl.closest<HTMLElement>('.adcn-section-card')?.dataset.section??sectionId;
      blkEl.dataset.kind=tagType(blk);
      if(blk.link){
        const link=blk.link;
        const ref=document.createElement('div');ref.className='reference-card';
        blkEl.append(ref);
        if(!link.kind){
          ref.classList.add('broken');
          ref.textContent=pick('Source tag unavailable','源标签不可用')+(link.name?' · '+link.name:'');
        }else{
          const preview=document.createElement('div');preview.className='reference-preview';ref.append(preview);
          if(link.kind==='image'){
            preview.textContent=t('Loading image…');
            void loadImage(preview,link.document,link.block);
          }
          else if(link.kind==='math')preview.innerHTML=equationHtml({...blk,tex:link.tex,html:''});
          else if(blk.html&&['paragraph','conclusion','table'].includes(link.kind))preview.innerHTML=blk.html;
          else preview.textContent=blk.text;
        }
      }else if(blk.record)recordView(blkEl,owner,blk,documentId);
      else if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
        const field = blk.kind === 'paragraph' ? 'body' : 'conclusion';

        const preview = document.createElement('div');
        preview.className = 'adcn-rich-preview';
        renderBody(preview,blk.html);

        const ta = document.createElement('textarea');
        ta.className = 'adcn-textarea';
        ta.value = blk.text;
        const align=(block:ViewBlock)=>{ta.style.textAlign=preview.style.textAlign=block.alignment??''};
        align(blk);
        ta.placeholder = blk.kind === 'conclusion' ? 'Enter a conclusion...' : 'Enter text, e.g. Gain $A_0$...';
        if(blk.formatRuns)formatsByField.set(ta,blk.formatRuns);
        wireImeDraftInput(
          ta,
          `blk:${blk.id}`,
          blk.text,
          (val) => commitDraft(documentId,owner(),blk.id,field,val),
          (nextState) => {
            const nextSec = nextState.sections.find((s) => s.id === owner());
            const nextBlk = nextSec?.blocks.find((b) => b.id === blk.id);
            if (nextBlk) {
              align(nextBlk);
              formatsByField.set(ta,nextBlk.formatRuns??[]);
              renderBody(preview,nextBlk.html);
              if(ta.value===nextBlk.text){
                blk=nextBlk;renderedBlocks.set(blkEl,nextBlk);
              }
            }
          },
        );
        draftFocus(ta,owner,blk.id);
        if(blk.kind==='paragraph')wireParagraph(ta,owner,blk.id);
        else wireSlash(ta,owner,blk.id);
        wireOrderedList(ta);
        preview.oncontextmenu=ev=>{if(!isBrowseMode())positionCaret(ta,preview,ev.clientX,ev.clientY)};
        preview.onclick=e=>{
          const link=(e.target as Element).closest<HTMLElement>('.eq-ref');
          if(link){followEquation(e,link);return}
          const selected=window.getSelection();
          if(e.detail>1){e.stopPropagation();return}
          if(!selected||selected.isCollapsed){selectTag(e,blkEl,owner(),blk.id);return}
          if(isBrowseMode())return;
          if(selected?.rangeCount&&!selected.isCollapsed){
            const span=selected.getRangeAt(0);
            if(!preview.contains(span.commonAncestorContainer))return;
            const start=sourceOffset(preview,span.startContainer,span.startOffset);
            const end=sourceOffset(preview,span.endContainer,span.endOffset);
            ta.focus({preventScroll:true});ta.setSelectionRange(start,end);rememberSelection();
          }
        };
        preview.ondblclick=e=>editPreview(e,ta,preview);
        blkEl.appendChild(ta);
        blkEl.appendChild(preview);
      } else if(blk.kind==='code'){
        const lang=document.createElement('select');
        lang.setAttribute('aria-label','Code language');
        lang.innerHTML=languageOptions(blk.language??'text');
        const editor=document.createElement('div');editor.className='source';
        const pre=document.createElement('pre');pre.setAttribute('aria-hidden','true');
        const area=document.createElement('textarea');
        area.setAttribute('aria-label','Source code');area.spellcheck=false;area.wrap='off';area.value=blk.text;
        const paint=()=>{
          pre.innerHTML=highlight(area.value,lang.value as Language)+'\n';
          area.style.height=Math.min(480,Math.max(86,area.value.split('\n').length*21+28))+'px';
          pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft;
        };
        wireImeDraftInput(area,'code:'+blk.id,blk.text,code=>api.edit({action:'code',section:owner(),block:blk.id,code,language:lang.value as Language}));
        lang.onchange=()=>{if(!isBrowseMode())void runAction(()=>api.edit({action:'code',section:owner(),block:blk.id,code:area.value,language:lang.value as Language}))};
        area.oninput=paint;area.onscroll=()=>{pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft};
        // Commit selection on click, after a possible group drag has been ruled out.
        EditorFocus.selectBeforeEdit(area);
        area.onfocus=()=>{clearSelection();interaction.block=blk.id;selectCard(owner());interaction.host=null};
        area.onclick=e=>{
          e.stopPropagation();
          if(document.activeElement===area&&!area.readOnly)return;
          if(isBrowseMode()&&area.selectionStart!==area.selectionEnd)return;
          selectTag(e,blkEl,owner(),blk.id);
        };
        area.onpaste=e=>{e.stopPropagation();if(isBrowseMode())e.preventDefault()};
        area.onkeydown=e=>{
          if(isBrowseMode())return;
          if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();document.execCommand('insertText',false,'    ')}
          if(e.key==='Enter'&&!e.isComposing&&area.selectionStart===area.value.length&&/(^|\n)\x60{3}$/.test(area.value)){
            e.preventDefault();area.value=area.value.slice(0,-3);area.dispatchEvent(new Event('input'));
            void insertTextTag(blk.id);
          }
        };
        const language=document.createElement('span');
        language.className='code-language';language.textContent=lang.selectedOptions[0]?.textContent??lang.value;
        editor.append(pre,area);blkEl.append(language,lang,editor);paint();
      } else if (blk.kind === 'table' && blk.headers && blk.rows) {

        const table = document.createElement('table');
        table.className = 'adcn-table';
        const thead = document.createElement('thead');
        const trH = document.createElement('tr');
        const tbody=document.createElement('tbody');
        const computed=new Map<string,(b:ViewBlock)=>void>();
        let bindings=new Map<string,ReturnType<typeof cellEditor>>();
        let bodyRows:HTMLTableRowElement[]=[];
        function cellEditor(initial:ViewBlock,row:number,col:number){
          let key=row+':'+col;
          const text=row<0?initial.headers![col]!:initial.rows![row]![col]!.text;
          const parent=document.createElement(row===-1?'th':'td');
          parent.dataset.address=key;parent.dataset.row=String(row);parent.dataset.col=String(col);
          const span=initial.spans?.[key];
          if(span){parent.rowSpan=span.rows;parent.colSpan=span.cols}
          const style=initial.cellStyles?.[key];
          if(style)TableEditing.paintStyle(parent,style);
          const input=document.createElement('textarea');
          input.rows=1;
          input.className=row<0?'table-header-input':'adcn-table-cell-input';
          input.value=text;
          const label=()=>input.setAttribute('aria-label',row<0?'Header '+(col+1):'Row '+(row+1)+', column '+(col+1));
          label();parent.append(input);
          const preview=(b:ViewBlock)=>{
            const html=b.cellMath?.[key],result=b.computed?.display[key];
            parent.style.backgroundColor=b.computed?.fills[key]??b.cellStyles?.[key]?.fill??'';
            parent.querySelector('.cell-preview')?.remove();
            if(!html&&!result&&row>=0)return;
            const display=document.createElement('div');
            display.className='cell-preview';
            if(result)display.textContent=result;
            else if(html)display.innerHTML=html;
            else display.textContent=input.value;
            display.title=input.value;
            input.after(display);
          };
          preview(initial);
          const watch=(b:ViewBlock)=>{
            if(input.value.startsWith('=')||b.cellStyles?.[key]?.rule)computed.set(key,preview);
            else computed.delete(key);
          };
          watch(initial);
          const resetText=wireImeDraftInput(input,'cell:'+blk.id+':'+key,text,
            val=>api.updateTableCellText(blk.id,row,col,val),
            next=>{
              const updated=next.sections.find(s=>s.id===owner())?.blocks.find(b=>b.id===blk.id);
              if(!updated?.computed||!input.isConnected)return;
              preview(updated);watch(updated);
              refreshResults(updated,new Set([key]));
              rememberCells(next,{block:blk.id,keys:[key],checkResults:true});
              TableEditing.update(table,updated.computed,updated.cellStyles);
              blk=updated;
              renderedBlocks.set(blkEl,updated);
            });
          return {parent,patch(next:ViewBlock,y?:number,x?:number){
            const previous=key;
            if(y!==undefined&&x!==undefined&&(y!==row||x!==col)){
              row=y;col=x;key=y+':'+x;
              parent.dataset.address=key;parent.dataset.row=String(y);parent.dataset.col=String(x);
              label();
            }
            if(y!==undefined){
              const span=next.spans?.[key];
              if(parent.rowSpan!==(span?.rows??1))parent.rowSpan=span?.rows??1;
              if(parent.colSpan!==(span?.cols??1))parent.colSpan=span?.cols??1;
            }
            const value=row<0?next.headers![col]!:next.rows![row]![col]!.text;
            const changed=value!==input.value;
            const old=blk.cellStyles?.[previous],style=next.cellStyles?.[key];
            if(!sameView(old,style))TableEditing.paintStyle(parent,style);
            if(previous!==key)resetText(value,'cell:'+next.id+':'+key);
            else if(changed)resetText(value);
            if(y!==undefined||changed||old?.rule!==style?.rule)watch(next);
            if(changed||blk.cellMath?.[previous]!==next.cellMath?.[key]||
               blk.computed?.display[previous]!==next.computed?.display[key])preview(next);
            else if(old?.fill!==style?.fill||blk.computed?.fills[previous]!==next.computed?.fills[key])
              parent.style.backgroundColor=next.computed?.fills[key]??style?.fill??'';
          }};
        }
        function reconcile(next:ViewBlock,tracks?:ReturnType<typeof priorTracks>){
          const covered=new Set<string>();
          let crossHeader=false;
          for(const [key,span] of Object.entries(next.spans??{})){
            const [r,c]=key.split(':').map(Number) as [number,number];
            if(r===-1&&span.rows>1)crossHeader=true;
            for(let y=r;y<Math.min(next.rows!.length,r+span.rows);y++)
              for(let x=c;x<Math.min(next.headers!.length,c+span.cols);x++)
                if(y!==r||x!==c)covered.add(y+':'+x);
          }
          const cells=new Map<string,ReturnType<typeof cellEditor>>();
          const rows:HTMLTableRowElement[]=[];
          for(let y=-1;y<next.rows!.length;y++){
            const oldRow=tracks?.row(y);
            const tr=y<0?trH:(oldRow!==undefined&&bodyRows[oldRow])||document.createElement('tr');
            if(y>=0)rows.push(tr);
            const nodes:HTMLTableCellElement[]=[];
            for(let x=0;x<next.headers!.length;x++){
              const key=y+':'+x;
              if(covered.has(key))continue;
              const oldCol=tracks?.col(x);
              const prior=oldRow===undefined||oldCol===undefined?undefined:bindings.get(oldRow+':'+oldCol);
              prior?.patch(next,y,x);
              const cell=prior??cellEditor(next,y,x);
              cells.set(key,cell);nodes.push(cell.parent);
            }
            syncTracks(tr,nodes);
          }

          bindings=cells;bodyRows=rows;
          if(crossHeader)thead.remove();
          else if(trH.parentNode!==thead){thead.append(trH);table.insertBefore(thead,tbody)}
          syncTracks(tbody,crossHeader?[trH,...rows]:rows);
        }
        table.append(tbody);
        reconcile(blk);
        const refreshTracks=wireMedia(blkEl,owner,blk,table,documentId);
        // Direct commands and history both enter here. Rebuild only for incompatible layouts.
        function refreshResults(next:ViewBlock,dirty:Set<string>){
          for(const [key,paint] of computed){
            if(!dirty.has(key)&&(blk.computed?.display[key]!==next.computed?.display[key]||
               blk.computed?.fills[key]!==next.computed?.fills[key]))paint(next);
          }
        }
        function patchTable(next:ViewBlock,delta?:CellDelta):TablePatch{
          if(!next.computed||!next.rows||!next.headers||next.kind!=='table'||next.link||
             !sameView(blk.tags,next.tags)||blk.tablePrefix!==next.tablePrefix||
             !renderedBlocks.has(blkEl))return false;
          const resized=next.headers.length!==blk.headers?.length||next.rows.length!==blk.rows?.length;
          if(resized){
            const tracks=priorTracks(blk,next);
            if(!tracks)return false;
            TableEditing.beforeReindex(table);
            computed.clear();
            reconcile(next,tracks);
            refreshTracks(next);
          }else{
            if(!sameView(blk.spans,next.spans)||!sameView(blk.size,next.size))return false;
            if(delta?.block===next.id){
              for(const key of delta.keys)bindings.get(key)?.patch(next);
              if(delta.checkResults&&computed.size)refreshResults(next,new Set(delta.keys));
            }else{
              // External snapshots and evicted history entries have no reliable write set.
              for(const cell of bindings.values())cell.patch(next);
            }
          }
          blk=next;
          renderedBlocks.set(blkEl,next);wordCounts.delete(blkEl);
          TableEditing.update(table,next.computed,next.cellStyles,resized?{spans:next.spans}:undefined);
          return resized?'tracks':'cells';
        }
        tablePatches.set(blkEl,patchTable);
        TableEditing.mount(table,{
          enqueue:enqueueDocument,
          memoryKey:JSON.stringify([documentId,blk.id]),
          pinSelection:key=>pinTable(table,key),
          axes:!!blk.tags.showCoordinates,readOnly:()=>isDocReadOnly(),data:blk.computed!,tip,show:showPanel,
          spans:blk.spans,styles:blk.cellStyles,paints,palette,popup,branch,place:placeMenu,history:menuHistory,get fit(){const media=mediaControls.get(blkEl);return media&&!media.locked()?media.fit:undefined},
          commit:async(keys,change)=>{
            if(!await draftsReady()||!blkEl.isConnected)return;
            const beforeInsert=change.op==='insert'?editorPoint():undefined;
            const base=blk;
            const res=await api.edit({action:'cells',block:blk.id,section:owner(),keys,change});
            if(!res.ok){tip(res.message||'Could not update cells.');return}
            if(!blkEl.isConnected||currentState?.activeDocumentId!==documentId)return;
            const section=res.state.sections.find(s=>s.id===owner());
            const next=section?.blocks.find(b=>b.id===blk.id);
            if(!section||!next){renderState(res.state);return}
            // Keep the surrounding document and measured math heights intact.
            let originalSelection=TableEditing.selection();
            if(originalSelection?.id!==blk.id)originalSelection=undefined;
            const insertRow=change.op==='insert'&&(change.side==='above'||change.side==='below');
            const start=insertRow&&originalSelection?.focus?originalSelection.focus
              :change.op==='fill'?table.querySelector('.cell-fill')?.closest<HTMLElement>('[data-address]')?.dataset.address
              :change.op==='merge'?table.querySelector<HTMLElement>('.cell-picked')?.dataset.address
              :originalSelection?.anchor??keys[0];

            const rangeEnd=change.op==='fill'&&change.axis==='row'&&start
              ?change.end+':'+start.split(':')[1]
              :keys[0]===start?keys.at(-1):keys[0];
            const finish=beginTableRefresh(table,start,{keys:originalSelection?.keys??keys,end:rangeEnd,insertRow});
            const point=beforeInsert?.mode==='Selected'&&beforeInsert.cells?.id===blk.id?beforeInsert:undefined;
            commitEdit(res,point,{patch:()=>{
              currentState=res.state;textRedos.length=0;
              const priorSpans=blk.spans;
              const delta=res.dirtyCells&&base===blk?{
                block:blk.id,keys:res.dirtyCells,
                checkResults:change.op==='erase'||change.op==='paste'||change.op==='fill'||
                  (change.op==='style'&&change.style.engineering!==undefined)
              }:undefined;
              const patched=change.op!=='transpose'&&patchTable(next,delta);
              if(delta&&patched==='cells')rememberCells(res.state,delta);
              const keepSelection=patched==='cells'&&change.op!=='fill';
              // Reflow above the source can move the selection even at a fixed scrollTop.
              const deleting=change.op==='deleteRows'||change.op==='deleteCols';
              let remap:((key:string)=>string)|undefined;
              const updated=patched?blkEl:createBlock(section,next,documentId,new Map(),false);
              if(!patched){
                TableEditing.clear();
                blkEl.replaceWith(updated);
                documentBlocks.set(next.id,updated);
              }
              const grid=updated.querySelector<HTMLTableElement>('.adcn-table')!;
              let selection=keys;
              if(deleting&&next.rows&&next.headers){
                // Keep the same grid position, clamped to the new bottom/right edge.
                const lastRow=next.rows.length-1,lastCol=next.headers.length-1;
                const clamp=(key:string)=>{
                  const [r,c]=key.split(':').map(Number) as [number,number];
                  return Math.min(r,lastRow)+':'+Math.min(c,lastCol);
                };
                selection=keys.map(clamp);
                remap=clamp;
                const destination=start&&clamp(start);
                if(originalSelection)originalSelection={...originalSelection,keys:selection,anchor:destination,
                  focus:originalSelection.focus&&clamp(originalSelection.focus)};
                if(destination&&!updated.querySelector('[data-address="'+destination+'"]')){
                  const [y,x]=destination.split(':').map(Number) as [number,number];
                  for(const [key,span] of Object.entries(next.spans??{})){
                    const [r,c]=key.split(':').map(Number) as [number,number];
                    if(y>=r&&y<r+span.rows&&x>=c&&x<c+span.cols){
                      selection.push(key);break;
                    }
                  }
                }
              }
              if(change.op==='fill'){
                const vertical=change.axis==='row';
                const all=new Set(keys);
                for(const k of keys){
                  const [r,c]=k.split(':').map(Number) as [number,number];
                  const start=vertical?r:c,step=change.end>start?1:-1;
                  for(let i=start+step;!all.has(vertical?i+':'+c:r+':'+i);i+=step){
                    all.add(vertical?i+':'+c:r+':'+i);
                    if(i===change.end)break;
                  }
                }
                selection=[...all];
              }
              if(change.op==='insert'){
                const anchor=keys[0]!;
                const [r,c]=anchor.split(':').map(Number) as [number,number];
                const span=priorSpans?.[anchor];
                const y=change.side==='below'?r+(span?.rows??1):r;
                const x=change.side==='right'?c+(span?.cols??1):c;
                selection=[y+':'+x];
                interaction.block=blk.id;
              }
              if(change.op==='transpose'){
                const swap=(key:string)=>{
                  const [r,c]=key.split(':').map(Number) as [number,number];
                  return (c-1)+':'+(r+1);
                };
                selection=keys.map(swap);
                remap=swap;
                originalSelection=undefined;
              }
              if(change.op==='insert')originalSelection=undefined;
              finish(grid,{
                keys:selection,point:originalSelection,remap,keepSelection,
                layout:spread,
                afterSelection:()=>{
                  if(!keepSelection&&interaction.block===blk.id)selectCard(section.id);
                  updateChromeFromState(res.state);
                  if(change.op!=='style'&&change.op!=='borders'&&change.op!=='resetColor'&&change.op!=='rule')updateCount();
                  if(!findPanel.hidden)scan(false);
                }
              });
            }},documentId);
          }
        });
      } else {
        if (blk.kind === 'image') {
          const existing=loadedImages.get(blk.id);
          if(existing)wireMedia(blkEl,owner,blk,existing,documentId);
          else {
            const message=document.createElement('span');message.className='image-loading';message.textContent=t('Loading image…');blkEl.append(message);
            void loadImage(blkEl,documentId,blk.id,img=>{
              message.remove();wireMedia(blkEl,owner,blk,img,documentId);
              if(interaction.block===blk.id)selectCard(owner());
            });
          }
        } else if(blk.kind==='math'&&deferMath){
          blkEl.classList.add('windowed-math');
          blkEl.style.minHeight=(mathSizes.get(blk.id)??52)+'px';
          blkEl.classList.add('math-pending');
          formulaBlocks.set(blkEl,blk);
        } else if(blk.kind==='math'){
          const content=document.createElement('div');
          content.className='equation-content';
          content.innerHTML=equationHtml(blk);
          blkEl.append(content);
        } else blkEl.innerHTML = blk.html;
        if(blk.kind==='math'){
          if(blk.equationNumber){
            const number=document.createElement('span');
            number.className='eq-number';number.textContent='('+blk.equationNumber+')';
            blkEl.append(number);
          }
          blkEl.ondblclick=e=>{if(!isBrowseMode()&&!(e.target as Element).closest('button'))editEquation(owner(),blk)};
        }
      }
      if(['image','table','code'].includes(blk.kind))syncCaption(blkEl,blk);
      addSelectionBar(blkEl,sectionId,blk.id);
      renderedBlocks.set(blkEl,blk);
      return blkEl;
  }
  const openedThisSession=new Set<string>();
  function renderState(state: DesktopViewStateLike,delta?:CellDelta,insertionFocus?:InsertionFocus): void {
    // Only a verified single-table history transaction may skip document layout.
    if(delta&&state.activeDocumentId===currentState?.activeDocumentId&&TableEditing.selection()?.id===delta.block){
      const node=docView?.querySelector<HTMLElement>('[data-block="'+CSS.escape(delta.block)+'"]');
      const section=node?.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
      const next=state.sections.find(s=>s.id===section)?.blocks.find(b=>b.id===delta.block);
      if(node&&next&&tablePatches.get(node)?.(next,delta)==='cells'){
        hideContextMenu();
        currentState=state;textRedos.length=0;
        updateChromeFromState(state);
        if(delta.checkResults)updateCount();
        if(!findPanel.hidden)scan(false);
        if(spread)layoutPages();
        return;
      }
    }
    if(wheelPreview&&state.activeDocumentId!==currentState?.activeDocumentId)clearWheelPreview();
    TableEditing.clear();hideContextMenu();
    if(document.getElementById('undo-delete')){el('notice').hidden=true;el('notice').replaceChildren()}
    const pane=el('pane-center');
    const sameDoc=!!state.activeDocumentId&&state.activeDocumentId===currentState?.activeDocumentId&&
      state.activeProjectId===currentState?.activeProjectId&&
      state.layout.activeView==='document'&&!pane.hidden;
    const revision=(s:DesktopViewStateLike)=>s.documents.find(doc=>doc.id===s.activeDocumentId)?.revision;
    cancelJump();clearTimeout(countTimer);
    if(!sameDoc||!currentState||revision(state)!==revision(currentState))textRedos.length=0;
    if(!sameDoc){
      nearbyMath.disconnect();mathMeasure.disconnect();
      documentCards.clear();documentBlocks.clear();
    }
    let returning:TabView|undefined;
    if(!sameDoc){
      const old=currentState;
      if(old?.activeDocumentId&&old.layout.activeView==='document'&&
         projectOpenTabs(old.activeProjectId).has(old.activeDocumentId)){
        tabViews.set(tabKey(old.activeProjectId,old.activeDocumentId),{
          ...ViewportController.capture(pane,spread),outline:sidebarScroll.scrollTop,
          point:findReturn??(tabOrigin?.doc===old.activeDocumentId?tabOrigin:editorPoint()),browsing:browseReturn,
          folds:[...(searchLayout?.folded??folded)],filters:[...(searchLayout?.filters??tagFilter)]
        });
      }
      if(state.activeDocumentId&&state.layout.activeView==='document'){
        const key=tabKey(state.activeProjectId,state.activeDocumentId);
        returning=tabViews.get(key);tabViews.delete(key);
      }
      tableSpace.remove();
      closeFind(false);folded.clear();tagFilter.clear();mathSizes.clear();formulaHtml.clear();
      interaction.reset();tabOrigin=undefined;browseReturn=returning?.browsing;resetEnter();
      returning?.folds.forEach(id=>folded.add(id));
      returning?.filters.forEach(id=>tagFilter.add(id));
    }
    const deferMath=state.windowed;
    clearFormat();
    const zoomChanged=viewZoom!==state.layout.zoomPercent;
    const scrollTop=sameDoc?pane.scrollTop:0;
    const scrollLeft=sameDoc?pane.scrollLeft:0;
    const propertiesTop=sameDoc?el('pane-right').scrollTop:0;
    // Rebuilding a table replaces its own scroll container independently of the page.
    const tableOffsets=new Map<string,number>();
    if(sameDoc)for(const view of pane.querySelectorAll<HTMLElement>('.table > .size-viewport')){
      if(view.scrollLeft)tableOffsets.set(view.parentElement!.dataset.block!,view.scrollLeft);
    }
    const outlineTop=sameDoc?sidebarScroll.scrollTop:0;
    // Retain loaded images while rebuilding, so their height is available before scrolling.
    const loadedImages=new Map<string,HTMLImageElement>();
    if(sameDoc)for(const img of Array.from(pane.querySelectorAll<HTMLImageElement>('.adcn-block-item.image img'))){
      const id=img.closest<HTMLElement>('[data-block]')?.dataset.block;
      if(id)loadedImages.set(id,img);
    }
    const field=interaction.target?.field;
    const activeEl=field&&EditorFocus.textEditor(field)?field:null;
    const activeDraftKey=activeEl?.dataset.draftKey;
    const activeSelStart = activeEl?.selectionStart ?? null;
    const activeSelEnd = activeEl?.selectionEnd ?? null;

    const firstLoad=!currentState;
    const home=state.layout.activeView==='home'||!state.activeDocumentId;
    if(home){
      unlockedDocs.clear();
      browseMode=true;
    }else if(!sameDoc){
      browseMode=!unlockedDocs.has(state.activeDocumentId!);
    }
    currentState = state;
    if(firstLoad){initPaint('color');initPaint('background')}
    if(firstLoad||!el('toolbox-list').childElementCount)renderTools();
    for (const timer of activeIdleTimers.values()) {
      clearTimeout(timer);
    }
    activeIdleTimers.clear();

    if (!interaction.section || !state.sections.some((s) => s.id === interaction.section)) {
      interaction.section = state.sections.find(s=>s.number)?.id ?? null;
    }

    showZoom(state.layout.zoomPercent);
    if(wheelPreview)paintZoomLabel(wheelPreview.percent);
    if (offlineStatus) {
      offlineStatus.innerHTML = icon('FlaskConical')+t(state.readOnly ? 'Offline · Read only' : 'Local library · Offline');
    }
    const retain=!!(sameDoc&&docView?.querySelector('.doc-heading'));
    if(!retain){documentCards.clear();documentBlocks.clear()}
    const mounted:HTMLElement[]=[];
    if(retain&&!findPanel.hidden)restoreCells();
    renderNavigation(state,home,retain);
    docView?.classList.toggle('large-doc',deferMath&&!home);
    if(home){
      docView?.replaceChildren();
      for(const node of observed)sizes.unobserve(node);
      observed.clear();
    }
    el('zoom-controls').hidden=home;
    if (!home && docView) {
        if (state.sections.length === 0) {
          const tip = document.createElement('p');tip.className='empty-sheet';
          tip.textContent = pick('Click or drag a tag to start.','点击或拖入标签开始编写。');
          tip.oncontextmenu=event=>{
            event.preventDefault();
            if(isBrowseMode())return;
            const items:[string,()=>void][]=[[t('Add content'),appendText],[t('Add heading'),()=>addTag('sec-h1')]];
            if(currentState?.tagClipboard)items.push([t('Paste tags here'),()=>void tagCommand('paste')]);
            popup(event.clientX,event.clientY,items);
          };
          docView.insertBefore(tip,docView.querySelector(':scope > .end'));
        }

        // Remove only IDs absent from the entire snapshot. A section split may
        // move an arbitrarily large table into a card that does not exist yet.
        const liveTags=new Set<string>(),sections=new Set<string>();
        for(const section of state.sections){
          sections.add(section.id);
          if(section.number)liveTags.add(section.id);
          for(const block of section.blocks)liveTags.add(block.id);
        }
        for(const [id,node] of documentBlocks)if(!liveTags.has(id)){
          forgetBlock(node);documentBlocks.delete(id);
        }
        let structureChanged=!retain||documentCards.size!==sections.size;
        for(const [id,card] of documentCards)if(!sections.has(id)){
          card.remove();documentCards.delete(id);
        }
        const selection=new Set(interaction.ids);
        if(interaction.block)selection.add(interaction.block);
        for(const n of docView.querySelectorAll<HTMLElement>('.adcn-block-item.picked,.adcn-block-item.selected,.table-tag-picked')){
          if(n.dataset.block)lastSelection.add(n.dataset.block);
        }
        let cursor=docView.querySelector<HTMLElement>('.doc-heading')!;
        for(const {blocks,...heading} of state.sections){
          const old=documentCards.get(heading.id);
          const card=old&&sameView(renderedHeadings.get(old),heading)?old:createSectionCard(heading);
          if(old!==card){
            structureChanged=true;
            old?.remove();documentCards.set(heading.id,card);mounted.push(card.firstElementChild as HTMLElement);
          }
          if(card!==cursor.nextElementSibling){structureChanged=true;cursor.after(card)}
          cursor=card;
          card.classList.toggle('selected',heading.id===interaction.section);
          card.classList.toggle('picked',interaction.ids.has(heading.id));
          const ordered=sameSurvivors(card,blocks);
          cardOrder.set(card,blocks.map(b=>b.id));
          let last:HTMLElement|null=null;
          for(const block of blocks){
            const token=state.renderTokens?.[block.id];
            if(typeof token==='number')renderTokens.set(block,token);
            const prior=documentBlocks.get(block.id);
            let node=prior;
            if(!node||!reuseBlock(node,block,deferMath,delta)){
              if(prior)forgetBlock(prior);
              node=createBlock(heading,block,state.activeDocumentId!,loadedImages,deferMath);
              documentBlocks.set(block.id,node);
              mounted.push(node);
              if(formulaBlocks.has(node)){nearbyMath.observe(node);mathMeasure.observe(node)}
            }
            if(node!==prior||lastSelection.has(block.id)||selection.has(block.id)){
              node.classList.toggle('selected',block.id===interaction.block);
              node.classList.toggle('picked',interaction.ids.has(block.id));
              if(block.kind==='table')node.classList.toggle('table-tag-picked',interaction.ids.has(block.id));
            }
            if(ordered&&prior===node){last=node;continue}
            if(last){if(last.nextElementSibling!==node)last.after(node)}
            else if(node.parentElement!==card||node.previousElementSibling?.classList.contains('adcn-block-item')){
              const first=card.querySelector(':scope > .adcn-block-item');
              if(first)first.before(node);else card.append(node);
            }
            last=node;
          }
        }
        lastSelection=selection;
        if(interaction.ids.size||interaction.block)interaction.retain(liveTags);
        if(interaction.host&&!interaction.host.isConnected)interaction.host=null;
        syncOutlineSelection();
        loadedImages.clear();
        if(!docView.querySelector(':scope > .end'))button(docView,icon('Plus')+t('Add content'),appendText,'dim end');
        if(structureChanged||lastFilter||folded.size||tagFilter.size)applyFold();
        updateCount(true);
        if(!retain||spread||viewZoom<100||layoutFrame||zoomChanged)layoutPages();
        if(state.activeDocumentId&&!openedThisSession.has(state.activeDocumentId)){
          openedThisSession.add(state.activeDocumentId);
          if(!state.readOnly&&state.sections.some(s=>s.blocks.some(b=>b.kind==='math')))
            refreshEquationViews(state);
        }
        if(!findPanel.hidden)requestAnimationFrame(()=>scan(false));
        if(interaction.section)selectCard(interaction.section);
        else el('properties').textContent=t('Select a section or block.');
    }
    paintClipboard();
    syncBrowseMode(retain?mounted:undefined);
    updateChromeFromState(state);
    if(sameDoc){
      pane.scrollTop=scrollTop;
      pane.scrollLeft=scrollLeft;
      sidebarScroll.scrollTop=outlineTop;
      el('pane-right').scrollTop=propertiesTop;
      for(const [id,x] of tableOffsets){
        const view=pane.querySelector<HTMLElement>('[data-block="'+CSS.escape(id)+'"] > .size-viewport');
        if(view)view.scrollLeft=x;
      }
    }

    if(!sameDoc&&!returning){pane.scrollTop=0;pane.scrollLeft=0}
    if(insertionFocus&&!isBrowseMode()){
      focusInsertion(insertionFocus);
    } else if(returning){
      if(isBrowseMode())browseReturn??=returning.point;
      else restorePoint(returning.point,false);
      restoreTabView(pane,returning);
    } else if (sameDoc && activeDraftKey && !isBrowseMode()) {
      const targetEl = document.querySelector(
        `[data-draft-key="${activeDraftKey}"]`,
      ) as HTMLInputElement | HTMLTextAreaElement | null;
      if (targetEl) {
        targetEl.focus({preventScroll:true});
        if (activeSelStart !== null && activeSelEnd !== null) {
          const s = Math.min(activeSelStart, targetEl.value.length);
          const e = Math.min(activeSelEnd, targetEl.value.length);
          targetEl.setSelectionRange(s, e);
        }
      }
    }
  }

  // Saving and toggling panels do not change document contents.
  async function updateWorkspace(action:()=>Promise<DesktopCommandResultLike>){
    const doc=currentState?.activeDocumentId;
    if(!await draftsReady()||doc!==currentState?.activeDocumentId)return;
    const res=await action();
    if(!res.ok){updateChromeFromState(res.state);if(res.message&&!res.state.lastError)tip(res.message);return}
    const state=res.state;
    if(state.activeDocumentId!==currentState?.activeDocumentId)return;
    currentState=state;
    syncSidebars(state,state.layout.activeView==='home');
    updateChromeFromState(state);
  }

  // Only a successful insert consumes the anchor and reveals its destination.
  function revealInsertion(state:DesktopViewStateLike,section:string){
    if(state.activeDocumentId!==currentState?.activeDocumentId)return;
    clearSelection();
    interaction.host=null;
    interaction.block=null;
    interaction.section=section;
    if(!folded.size&&!tagFilter.size)return;
    tagFilter.clear();
    let i=state.sections.findIndex(s=>s.id===section),level=Infinity;
    for(;i>=0;i--){
      const item=state.sections[i]!;
      if(item.level<level){folded.delete(item.id);level=item.level}
    }
  }
  function insertFromPanel(section:string,index:number|undefined,action:()=>Promise<ActionResult>){
    return runAction(action,section,true,{panel:{index},origin:panelReturn});
  }
  const commitEdit=EditorTransaction.create<ActionResult,DesktopViewStateLike,EditorPoint>({
    current:()=>currentState?.activeDocumentId,
    record:rememberBefore,
    render:res=>renderState(res.state,res.cellDelta,res.insertionFocus),
    finish:rememberAfter
  });
  async function runAction(actionFn:()=>Promise<ActionResult>,insertSection?:string,record=true,
      insertion?:InsertOrigin):Promise<void>{
    const prev=currentState?.activeDocumentId;
    if(!await draftsReady()||prev!==currentState?.activeDocumentId)return;
    extraStatusNote='';
    const point=record?(insertion?.origin??editorPoint()):undefined;
    const res = await actionFn();
    if(prev!==currentState?.activeDocumentId)return;
    if(!res.ok){
      updateChromeFromState(res.state);
      if(res.message&&!res.state.lastError)tip(res.message);
      return;
    }
    commitAction(res,insertSection,point,insertion);
  }
  function commitAction(res:ActionResult,insertSection?:string,point?:EditorPoint,insertion?:InsertOrigin){
    commitEdit(res,point,{
      prepare:()=>{if(insertSection)revealInsertion(res.state,insertSection)},
      settle:()=>{
        if(res.selectInserted&&!isBrowseMode()){
          const node=documentBlocks.get(res.selectInserted);
          if(node)selectCanvasTag(node);
        }
        if(insertion?.panel&&!res.insertionFocus&&insertion.origin===panelReturn){
          const blocks=res.state.sections.find(s=>s.id===insertSection)?.blocks;
          const id=blocks?.at(insertion.panel.index??-1)?.id;
          if(id)resumePanel(tagPoint(res.state,id),false);
        }
      }
    });
  }

  const savingEquations=new Set<string>();
  const renderButton=el('render-document') as HTMLButtonElement;
  const browseButton=el('btn-browse') as HTMLButtonElement;
  let browseReturn:EditorPoint|undefined;
  browseButton.addEventListener('mousedown',e=>{if(e.button===0)e.preventDefault()});
  function syncBrowseMode(mounted?:HTMLElement[]){
    const prior=el('adcn').hasAttribute('data-browse');
    const locked=isBrowseMode();
    el('adcn').toggleAttribute('data-browse',locked);
    browseButton.setAttribute('aria-pressed',String(browseMode));
    browseButton.classList.toggle('sel',browseMode);
    const label=t(browseMode?'Exit Browse Mode':'Browse Mode');
    browseButton.title=label;
    browseButton.setAttribute('aria-label',label);
    (el('btn-undo') as HTMLButtonElement).disabled=locked;
    for(const id of ['btn-save','save-menu']){
      (el(id) as HTMLButtonElement).disabled=!canSaveDocument();
    }
    renderButton.disabled=locked||savingEquations.has(currentState?.activeDocumentId??'');
    updateRedo();
    if(!findPanel.hidden)el('replace-row').hidden=projectScope||locked;
    for(const btn of el('toolbox-list').querySelectorAll<HTMLButtonElement>('button')){
      const tag=btn.dataset.tag;
      btn.disabled=locked||(!!tag&&!WIRED_TAG_IDS.has(tag));
      if(tag)btn.draggable=!btn.disabled;
    }
    for(const root of mounted&&prior===locked?mounted:docView?[docView]:[]){
      for(const field of root.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>(
        '.adcn-title-input,textarea.adcn-textarea,.adcn-table-cell-input,.table-header-input')){
        field.readOnly=locked;
        field.tabIndex=locked?-1:0;
      }
      for(const area of root.querySelectorAll<HTMLTextAreaElement>('.source textarea')){
        area.readOnly=locked;
      }
      for(const sel of root.querySelectorAll<HTMLSelectElement>('.code select')){
        sel.disabled=locked;
      }
    }
  }
  async function setBrowseMode(next:boolean,restore=true){
    if(browseMode===next)return;
    const origin=next?editorPoint():browseReturn;
    if(next){
      if(!await draftsReady())return;
      finishDrag();
      hideContextMenu();
      clearFormat();
      TableEditing.clear();
      document.querySelector('.image-slot')?.remove();
      if(document.activeElement instanceof HTMLElement&&document.activeElement.closest('#doc-view,#properties,#toolbox-list')){
        document.activeElement.blur();
      }
    }
    browseReturn=next?origin:undefined;
    // Browse changes write permissions, not an existing Tag selection.
    if(next&&origin?.mode!=='Selected')clearCanvasSelection();
    browseButton.blur();
    browseMode=next;
    if(currentState?.activeDocumentId){
      if(next)unlockedDocs.delete(currentState.activeDocumentId);
      else unlockedDocs.add(currentState.activeDocumentId);
    }
    syncBrowseMode();
    if(spread)schedulePages();
    if(currentState){
      if(currentState.layout.activeView==='document'&&interaction.section)selectCard(interaction.section);
      paintClipboard();
      updateChromeFromState(currentState);
    }
    // Tag selection is live in Browse. Only resume a suspended text caret.
    if(!next&&restore&&origin?.mode==='Editing'&&!interaction.ids.size)restorePoint(origin,false);
    tip(browseMode?'Browse mode enabled':'Browse mode exited');
  }
  docView?.addEventListener('dblclick',event=>{
    if(!isBrowseMode()||event.button!==0||!(event.target instanceof Element))return;
    if(!event.target.closest('.adcn-block-item,.adcn-section-card')||event.target.closest('button,a,.adcn-rich-preview,.adcn-title-preview'))return;
    if(event.target.closest('.ic-record,.math,.code,.image')){
      void setBrowseMode(false,false);
      if(event.target instanceof HTMLTextAreaElement&&!isDocReadOnly())event.target.focus({preventScroll:true});
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    void setBrowseMode(false);
  },true);
  browseButton.onclick=()=>void setBrowseMode(!browseMode);
  docView?.addEventListener('focusin',event=>{
    if(!isBrowseMode())return;
    const target=event.target as HTMLElement|null;
    if(target?.matches('.adcn-title-input,textarea.adcn-textarea,.adcn-table-cell-input,.table-header-input,.code select')){
      target.blur();
    }
  },true);

  renderButton.onclick=async()=>{
    if(isBrowseMode())return;
    const id=currentState?.activeDocumentId;
    if(id&&await draftsReady()&&currentState?.activeDocumentId===id)await resaveEquations(id);
  };
  function refreshEquationViews(state:DesktopViewStateLike){
    formulaHtml.clear();mathSizes.clear();
    for(const preview of docView!.querySelectorAll('.adcn-rich-preview:has([data-display-tex])'))updateDisplayMath(preview);
    const math=new Map(state.sections.flatMap(s=>s.blocks.filter(b=>b.kind==='math').map(b=>[b.id,b] as const)));
    for(const node of docView!.querySelectorAll<HTMLElement>('.adcn-block-item.math')){
      const block=math.get(node.dataset.block!);
      if(!block)continue;
      renderedBlocks.set(node,block);
      if(formulaBlocks.has(node))formulaBlocks.set(node,block);
      const content=node.querySelector<HTMLElement>(':scope > .equation-content');
      if(content)content.innerHTML=equationHtml(block);
      else{
        mountMath(node);
        nearbyMath.unobserve(node);
        nearbyMath.observe(node);
      }
    }
  }
  async function resaveEquations(id:string){
    if(savingEquations.has(id))return;
    savingEquations.add(id);
    renderButton.disabled=true;
    try{
      const result=await api.resaveEquations(id);
      if(currentState?.activeDocumentId!==id||currentState.layout.activeView!=='document'||result.state.activeDocumentId!==id)return;
      if(!result.ok){updateChromeFromState(result.state);if(!result.state.lastError)tip(result.message??'Could not re-render document.');return}
      const state=result.state;
      const revision=(s:DesktopViewStateLike)=>s.documents.find(d=>d.id===id)?.revision??0;
      if(revision(currentState)>revision(state))return;
      currentState=state;
      refreshEquationViews(state);
      updateChromeFromState(state);
      {
        const count=result.saved??0;
        tip(pick('Equations refreshed: '+count,'已刷新公式：'+count)+(result.skipped?pick(' · Skipped: ',' · 跳过：')+result.skipped:''));
      }
    }catch{tip('Could not re-render document.')}
    finally{savingEquations.delete(id);renderButton.disabled=isBrowseMode()||savingEquations.has(currentState?.activeDocumentId??'')}
  }
  async function refreshAndRender(): Promise<void> {
    const state = await api.getState();
    renderState(state);
  }

  win.__adcnRenderFromMain = refreshAndRender;

  // Empty space between blocks belongs to the section container, not its heading.
  // Require a click starting on the canvas so a drag out of a Tag keeps its selection.
  const blankCanvas=(target:Element)=>target.matches('#pane-center,#doc-view,.adcn-section-card,.empty-sheet,.page-layer,.page-paper')||
    !!target.closest('#doc-view > .doc-heading');
  let blankPress=false;
  el('pane-center').addEventListener('click',event=>{
    if(!blankPress||event.button!==0||!blankCanvas(event.target as Element)||!window.getSelection()?.isCollapsed)return;
    clearCanvasSelection();
  });
  function clearCanvasSelection(){
    if(isBrowseMode())browseReturn=undefined;
    clearSelection();
    interaction.block=null;
    interaction.host=null;
    showRightTab(true);
  }

  document.addEventListener('click', () => hideContextMenu());
  document.addEventListener('pointerdown',event=>{
    const target=event.target as Element;
    tabOrigin=undefined;
    blankPress=event.button===0&&blankCanvas(target);
    // The editor loses focus between pointerdown and the tag's click.
    const active=document.activeElement;
    interaction.pressed=null;
    if(event.button===0&&active?.matches('textarea.adcn-textarea,.adcn-title-input')){
      const from=active.closest<HTMLElement>('.adcn-block-item,.adcn-section-card:not(.preamble)');
      if(from&&(event.shiftKey||event.ctrlKey&&from.matches('.paragraph')&&target.closest('.adcn-block-item.paragraph')))
        interaction.pressed=tagId(from);
    }
    if(!target.closest('#adcn-context-menu')&&!menuOwner?.contains(target))hideContextMenu();
    if(target.closest('#pane-center')&&!target.closest('.adcn-section-card'))
      clearSelection();
  },true);

  document.addEventListener('adc-cell-selection',event=>{
    const table=event.target;
    if(!(table instanceof HTMLTableElement))return;
    const target=interaction.target;
    clearSelection();
    const sameTable=target?.kind==='cell'&&target.owner===table;
    interaction.cells(table,sameTable?target.field:undefined);
    const block=table.closest<HTMLElement>('.adcn-block-item')?.dataset.block;
    const section=table.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(!block||!section)return;
    const reveal=(event as CustomEvent<boolean>).detail;
    // Keep cell selection exclusive. Only rebuild Properties when its owner changes.
    if(!sameTable||interaction.block!==block){
      interaction.host=null;
      interaction.block=block;
      selectCard(section,reveal);
    }else if(reveal&&(!el('properties-tab').classList.contains('sel')||el('pane-right').hidden)){
      openProperties();
    }
  });
  document.addEventListener('adc-cell-clear',event=>{
    interaction.releaseCells((event as CustomEvent<HTMLTableElement>).detail);
    requestModeUpdate();
  });
  document.addEventListener('focusin',event=>{
    const input=event.target;
    if(!(input instanceof HTMLElement))return;
    if(!input.closest('dialog,#properties')&&input.closest('input,textarea,select,[contenteditable]')){
      clearSelection();
      if(input.matches('.adcn-table-cell-input,.table-header-input,.code select')){
        const block=input.closest<HTMLElement>('.adcn-block-item')!;
        interaction.block=block.dataset.block!;interaction.host=null;
        selectCard(block.closest<HTMLElement>('.adcn-section-card')!.dataset.section!);
      }
    }
    editorFocus.focusIn(input);
  });

  const headingOnlyDelete=(row:{id:string})=>!folded.has(row.id);
  let deleting=false;
  async function removeTags(selection:HTMLElement[]){
    if(isDocReadOnly()||selection.some(node=>!node.isConnected||node.closest('[hidden]')))return;
    const first=selection[0];
    const doc=currentState?.activeDocumentId;
    if(deleting||!currentState||!first||!doc)return;
    const section=first.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(!section)return;
    const point=editorPoint();
    // IDs survive the render, DOM nodes may not. Skip folded and filtered rows.
    let previous:string|undefined;
    if(point?.mode==='Selected'&&interaction.ids.has(tagId(first))){
      for(const node of tagNodes()){
        if(node===first)break;
        if(!node.closest('[hidden]'))previous=tagId(node);
      }
    }
    // Freeze the deletion scope before confirmation or flushing pending edits.
    const headingOnly:string[]=[];
    const ids=new Set(selection.map(tagId));
    let sections=0, branchLevel=0;
    for(const row of currentState.sections){
      if(branchLevel&&row.level<=branchLevel)branchLevel=0;
      if(!branchLevel&&ids.has(row.id)){
        if(headingOnlyDelete(row)){headingOnly.push(row.id);continue}
        branchLevel=row.level;
      }
      if(!branchLevel)continue;
      sections++;
      ids.add(row.id);
      for(const child of row.blocks)ids.add(child.id);
    }
    const blocks=ids.size-sections-headingOnly.length;
    const amount=(n:number,label:string)=>pick(n+' '+label+(n===1?'':'s'),n+' 个'+(label==='heading'?'标题':label==='section'?'章节':'内容块'));
    const summary=[headingOnly.length&&amount(headingOnly.length,'heading'),sections&&amount(sections,'section'),blocks&&amount(blocks,'block')].filter(Boolean).join(pick(' and ',' 和 '));
    const execute=async()=>{
      if(deleting||currentState?.activeDocumentId!==doc)return;
      deleting=true;
      try{
        if(!await draftsReady()||currentState?.activeDocumentId!==doc)return;
        const result=await api.edit({action:'deleteTags',documentId:doc,ids:[...ids],headingOnly});
        if(!result.ok){tip(result.message??'Could not delete selection.');return}
        if(!commitEdit(result,point,{
          prepare:()=>interaction.reset(),
          settle:()=>{
            if(previous){
              const node=tagNodes().find(n=>tagId(n)===previous&&!n.closest('[hidden]'));
              if(node)selectCanvasTag(node);
            }else if(point?.mode==='Selected')clearCanvasSelection();
          }
        },doc))return;
        const deleted=result.state.documents.find(d=>d.id===doc)!;
        tip(pick('Deleted '+summary+'.','已删除 '+summary+'。'));
        const notice=el('notice');
        clearTimeout(timer);
        timer=window.setTimeout(()=>notice.hidden=true,10000);
        const undo=button(notice,t('Undo'),()=>{
          undo.disabled=true;
          void enqueueDocument(()=>applyHistory('undo',{documentId:doc,revision:deleted.revision})).finally(()=>undo.disabled=false);
        });
        undo.id='undo-delete';
      }finally{deleting=false}
    };
    const hiddenContents=currentState.sections.some((row,i,rows)=>
      ids.has(row.id)&&folded.has(row.id)&&(row.blocks.length>0||(rows[i+1]?.level??0)>row.level));
    const allContent=currentState.sections.every(row=>
      (!row.number||ids.has(row.id))&&row.blocks.every(child=>ids.has(child.id)));
    if(allContent||hiddenContents||sections+headingOnly.length>=3||blocks>=10){
      const row=currentState.sections.find(item=>item.id===section);
      const single=!allContent&&selection.length===1&&row;
      showPanel(allContent?'Delete All Tags?':single?'Delete section?':'Delete Selected Tags?',
        allContent?'This will remove all headings and content from the document. Continue?':single?pick(
          '<p>Delete <strong>'+esc(single.titleText||single.number)+'</strong> and its contents? This removes '+summary+'.</p>',
          '<p>确定删除 <strong>'+esc(single.titleText||single.number)+'</strong> 及其内容？将移除 '+summary+'。</p>',
        ):pick(
          '<p>Delete '+summary+'?'+(sections?' This includes all content in the selected sections.':'')+'</p>',
          '<p>确定删除 '+summary+'？'+(sections?' 这将包含所选章节的全部内容。':'')+'</p>',
        ));
      const actions=panelActions();
      closePanel.focus();
      button(actions,t('Delete'),()=>{panel.close();void execute()},'danger').id='confirm-delete';
    }else await execute();
  }

  // Global Delete key guard: when editing text in input/textarea, never delete sections/blocks!
  document.addEventListener('keydown', (ev) => {
    if (isBrowseMode() || document.querySelector('dialog[open]') || currentState?.layout.activeView!=='document' || !plainDelete(ev)) {
      return;
    }
    if(contextMenuEl&&!contextMenuEl.hidden)return;
    const activeTag = document.activeElement?.tagName;
    if (!findPanel.hidden || activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      return;
    }
    if((ev.target as Element).closest?.('[contenteditable],.image-slot,[data-address]'))return;
    const picked=selectedTags();
    if(!picked.length||!window.getSelection()?.isCollapsed)return;
    if(picked.some(n=>!n.getClientRects().length))return;
    ev.preventDefault();
    void removeTags(picked);
  });

  // Native image and TSV paste into the active section
  document.addEventListener('paste', (ev) => {
    const activeTag = document.activeElement?.tagName;
    if(isBrowseMode()||document.querySelector('dialog[open]')||currentState?.layout.activeView!=='document')return;
    if ((activeTag === 'INPUT'||activeTag==='TEXTAREA')&&!document.activeElement?.matches('.adcn-textarea'))return;
    const text = ev.clipboardData?.getData('text/plain') ?? '';
    if(!ev.defaultPrevented&&!text.trim()&&!text.includes('\t')&&ev.clipboardData?.files.length&&
       Array.from(ev.clipboardData.files).some(file=>file.type.startsWith('image/'))){
      const gap=selectionInsertionPoint();
      if(!gap||!currentState.activeDocumentId)return;
      ev.preventDefault();
      const section=gap.section?.id??'intro-'+currentState.activeDocumentId;
      void runAction(()=>api.pasteImage(section,gap.index),section);
      return;
    }
    const fromTable=TableEditing.clipboardTable(text,ev.clipboardData?.getData('text/html')??'');
    if(!ev.defaultPrevented&&(text.includes('\t')||(fromTable&&text.trim()))){
      const gap=selectionInsertionPoint();
      if(!gap||!currentState.activeDocumentId)return;
      ev.preventDefault();
      const section=gap.section?.id??'intro-'+currentState.activeDocumentId;
      void runAction(()=>api.pasteExcelTable(section,fromTable?.tsv??text,gap.index,fromTable?.spans),section);
    }
  });

  document.getElementById('project-home')?.addEventListener('click', () => {
    void runAction(() => api.returnToHome());
  });
  for(const kind of ['project','doc']){
    const modal=el('create-'+kind) as HTMLDialogElement;
    const field=el('input-new-'+kind) as HTMLInputElement;
    modal.oncancel=()=>{suggestedDoc='';templateId=''};
    modal.querySelector('[data-close]')!.addEventListener('click',()=>{suggestedDoc='';templateId=''});
    modal.querySelector('form')!.onsubmit=async ev=>{
      ev.preventDefault();
      const name=field.value.trim();
      if(!name)return;
      if(kind==='project'){
        if(createButton.disabled||!parentFolder.value)return;
        createButton.disabled=true;
        try{
          const result=await api.createProject(name,parentFolder.value);
          if(!result.ok){el('folder-error').textContent=result.message??'Cannot create project.';return}
          modal.close();renderState(result.state);
          if(suggestedDoc){inputNewDoc!.value=suggestedDoc;suggestedDoc='';createDoc()}
        }finally{createButton.disabled=false}
        return;
      }
      const tpl=templateId;
      field.value='';modal.close();templateId='';
      void runAction(()=>tpl?api.fromTemplate(tpl,name):api.createDocument(name));
    };
  }
  document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
    void updateWorkspace(()=>api.toggleSidebar('left'));
  });
  document.getElementById('btn-toggle-right')?.addEventListener('click', () => {
    void updateWorkspace(()=>api.toggleSidebar('right'));
  });
  // Keep the editor nodes in place so zoom never replaces an IME draft, selection or undo stack.
  const pagePane=el('pane-center'),sheet=el('doc-view');
  sheet.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag||interaction.mode!=='Selected'||isDocReadOnly()||isBrowseMode())return;
    const target=e.target as Element;
    const block=target.closest<HTMLElement>('.adcn-block-item:is(.paragraph,.conclusion,.math,.image,.code)');
    if(!block||!interaction.ids.has(tagId(block))||
       target.closest('button,a,input,select,.eq-ref,.tag-gutter,.size-handle,[contenteditable]'))return;
    // Native scrollbars belong to the formula/preview/code viewport.
    if(target instanceof HTMLElement&&target.matches('.equation-content,.katex-display,textarea,.size-viewport')&&
       (e.offsetX>=target.clientWidth||e.offsetY>=target.clientHeight))return;
    const gutter=block.querySelector<HTMLElement>(':scope > .tag-gutter');
    if(gutter)beginSheetDrag(e,gutter,'block',tagId(block),true);
  });
  sheet.addEventListener('mousedown',e=>{
    if(!drag?.fromContent||e.button!==0)return;
    if(e.detail>1){finishDrag();return}
    e.preventDefault();
  },true);
  sheet.addEventListener('dragstart',e=>{if(drag?.fromContent)e.preventDefault()});
  // A shorter last row can clamp scrollTop before the caret or selection is restored.
  // Reserve only the missing space, releasing it as the reader scrolls back up.
  const tableSpace=document.createElement('div');
  tableSpace.className='table-scroll-space';
  tableSpace.setAttribute('aria-hidden','true');
  function reserveTableSpace(top:number){
    const extra=tableSpace.offsetHeight;
    const needed=Math.max(0,Math.ceil(top+pagePane.clientHeight-pagePane.scrollHeight+extra));
    if(needed===extra)return;
    if(!needed){tableSpace.remove();return}
    tableSpace.style.height=needed+'px';
    if(!extra)pagePane.append(tableSpace);
  }
  // Pin a cell in screen coordinates across both local reflow and table replacement.
  // Resolve by address again after layout. Never keep a detached cell for later scrolls.
  type TableRange=ViewportController.TableRange;
  // Capture before touching the DOM. Selection, toolbar and layout must settle
  // before the one final viewport correction, including during history replay.
  function beginTableRefresh(table:HTMLTableElement,start?:string,range?:TableRange){
    const restore=pinTable(table,start,range);
    const props=el('pane-right'),propsTop=props.scrollTop,top=pagePane.scrollTop;
    return (grid:HTMLTableElement,plan:{
      keys:string[];point?:TableEditing.CellSelection;keepSelection?:boolean;
      remap?:(key:string)=>string;layout?:boolean;afterSelection?:()=>void;
      history?:{from:number;to:number}
    })=>{
      if(!grid.isConnected||grid.closest('[hidden]'))return;
      if(plan.layout)layoutPages();
      if(!plan.keepSelection||plan.point&&!grid.contains(document.activeElement))
        TableEditing.restore(grid,plan.keys,plan.point);
      plan.afterSelection?.();
      props.scrollTop=propsTop;
      const h=plan.history;
      restore(grid,plan.remap,h&&Math.abs(h.from-top)<2?h.to:undefined);
    };
  }
  function pinTable(table:HTMLTableElement,preferred?:string,range?:TableRange){
    return ViewportController.pinTable(pagePane,()=>viewZoom,reserveTableSpace,table,preferred,range);
  }
  function trimTableSpace(){
    if(tableSpace.isConnected&&!pagePane.hidden)reserveTableSpace(pagePane.scrollTop);
  }
  pagePane.addEventListener('scroll',trimTableSpace,{passive:true});
  new ResizeObserver(trimTableSpace).observe(sheet);
  let pendingReflow:(()=>void)|undefined;
  pagePane.addEventListener('beforeinput',event=>{
    pendingReflow=undefined;
    const field=event.target;
    if(!(field instanceof HTMLTextAreaElement)||event.isComposing)return;
    if(field.selectionStart===field.selectionEnd&&!/^(delete|history|insertFrom)/.test(event.inputType))return;
    const table=field.closest<HTMLTableElement>('.adcn-table');
    if(table)pendingReflow=pinTable(table,field.closest<HTMLElement>('[data-address]')?.dataset.address);
  });
  pagePane.addEventListener('input',()=>{
    const restore=pendingReflow;
    pendingReflow=undefined;
    restore?.();
  });
  let viewZoom=100,spread=false,layoutFrame=0;
  const zoomOut=el('zoom-out'),zoomIn=el('zoom-in');
  const pageItems='.doc-heading,.adcn-section-card,.adcn-block-item,.image-slot,.empty-sheet,.end';
  const pageLayer=document.createElement('div');
  pageLayer.className='page-layer';pageLayer.setAttribute('aria-hidden','true');
  const observed=new Set<Element>();
  const sizes=new ResizeObserver(()=>schedulePages());
  let deferredPages=false;
  function schedulePages(){
    if(wheelPreview){deferredPages=true;return}
    if(!layoutFrame)layoutFrame=requestAnimationFrame(layoutPages);
  }
  function layoutPages(){
    cancelAnimationFrame(layoutFrame);layoutFrame=0;
    deferredPages=false;
    if(pagePane.hidden)return;
    const computed=getComputedStyle(pagePane);
    const available=pagePane.clientWidth-parseFloat(computed.paddingLeft)-parseFloat(computed.paddingRight);
    if(available<=0)return;
    const scale=viewZoom/100,gap=Math.ceil(16/scale);
    const width=Math.floor(Math.min(850,available));
    const wasSpread=spread;
    spread=scale<1&&(2*width+gap)*scale<=available;
    sheet.style.zoom=String(scale);
    sheet.style.width=width+'px';
    sheet.classList.toggle('spread',spread);
    if(!spread){
      if(wasSpread){
        nearbyMath.disconnect();
        for(const node of sheet.querySelectorAll<HTMLElement>('.adcn-block-item.math'))if(formulaBlocks.has(node))nearbyMath.observe(node);
      }
      pageLayer.remove();sheet.style.height='';
      for(const n of observed)sizes.unobserve(n);
      observed.clear();
      return;
    }
    // Paired pages require exact heights for all blocks before pagination.
    for(const node of sheet.querySelectorAll<HTMLElement>('.math-pending'))mountMath(node);
    const margin=Math.min(46,Math.max(35,Math.round(width*.055)));
    const pageHeight=Math.round(width*Math.SQRT2);
    sheet.style.setProperty('--spread-margin',margin+'px');
    sheet.style.setProperty('--text-width',(width-2*margin)+'px');
    const nodes=Array.from(sheet.querySelectorAll<HTMLElement>(pageItems));
    const current=new Set<Element>(nodes);
    for(const n of observed)if(!current.has(n)){sizes.unobserve(n);observed.delete(n)}
    for(const n of nodes)if(!observed.has(n)){sizes.observe(n);observed.add(n)}
    SpreadLayout.place(sheet,pageLayer,nodes,scale,width,gap,margin,pageHeight);
  }
  let paneWidth=0;
  new ResizeObserver(([entry])=>{
    if(entry&&entry.contentRect.width!==paneWidth){
      paneWidth=entry.contentRect.width;
      schedulePages();
    }
  }).observe(pagePane);
  new MutationObserver(()=>{if(spread)schedulePages()}).observe(sheet,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});

  function showZoom(percent:number){
    viewZoom=percent;
    paintZoomLabel(percent);
  }
  function paintZoomLabel(percent:number){
    btnZoom!.textContent=percent+'%';
    zoomOut.toggleAttribute('disabled',percent<=20);
    zoomIn.toggleAttribute('disabled',percent>=300);
  }
  function changeZoom(percent:number,x?:number,y?:number){
    if(pagePane.hidden||sheet.querySelector('.size-badge'))return;
    const next=Math.min(300,Math.max(20,percent));
    if(viewZoom===next){paintZoomLabel(next);return}
    const bounds=pagePane.getBoundingClientRect();
    const cx=x??(bounds.left+bounds.right)/2,cy=y??(bounds.top+bounds.bottom)/2;
    const under=document.elementFromPoint(cx,cy)?.closest<HTMLElement>(pageItems);
    const focused=document.activeElement?.closest<HTMLElement>(pageItems);
    const anchor=under&&sheet.contains(under)?under:focused&&sheet.contains(focused)?focused:sheet;
    const before=anchor.getBoundingClientRect(),ratio=next/viewZoom;
    showZoom(next);
    if(currentState)currentState.layout.zoomPercent=next;
    layoutPages();
    const after=anchor.getBoundingClientRect();
    if(pagePane.scrollTop>0||ratio>1)pagePane.scrollTop+=after.top+(cy-before.top)*ratio-cy;
    if(pagePane.scrollWidth>pagePane.clientWidth)pagePane.scrollLeft+=after.left+(cx-before.left)*ratio-cx;
    void api.setZoom(next).catch(()=>tip('Could not update zoom.'));
  }
  function nextZoom(base:number,direction:number){
    const snap=direction>0?Math.floor(base/10)+1:Math.ceil(base/10)-1;
    return Math.min(300,Math.max(20,snap*10));
  }
  function zoomStep(direction:number){
    changeZoom(nextZoom(viewZoom,direction));
  }
  zoomOut.onclick=()=>zoomStep(-1);
  zoomIn.onclick=()=>zoomStep(1);
  // Preview wheel bursts on the existing sheet. Commit CSS zoom, exact pagination
  // and the workspace preference once, before the next interaction or after idle.
  let wheelPreview:{percent:number;x:number;y:number}|undefined;
  let wheelTimer=0,wheelFrame=0;
  function clearWheelPreview(){
    window.clearTimeout(wheelTimer);
    cancelAnimationFrame(wheelFrame);
    wheelFrame=0;
    wheelPreview=undefined;
    if(deferredPages)schedulePages();
    sheet.style.transform='';
    sheet.style.transformOrigin='';
  }
  function finishWheelZoom(){
    if(!wheelPreview)return;
    const {percent,x,y}=wheelPreview;
    clearWheelPreview();
    changeZoom(percent,x,y);
  }
  function previewWheelZoom(){
    wheelFrame=0;
    if(!wheelPreview)return;
    const {percent,x,y}=wheelPreview;
    if(!sheet.style.transform){
      const box=sheet.getBoundingClientRect();
      sheet.style.transformOrigin=(x-box.left)*100/viewZoom+'px '+(y-box.top)*100/viewZoom+'px';
    }
    sheet.style.transform='translateZ(0) scale('+percent/viewZoom+')';
    paintZoomLabel(percent);
  }
  window.addEventListener('pointerdown',finishWheelZoom,true);
  window.addEventListener('keydown',finishWheelZoom,true);
  let wheelTotal=0,wheelTime=0;
  window.addEventListener('wheel',event=>{
    if(!event.ctrlKey){finishWheelZoom();return}
    if(pagePane.hidden||panel.open||drag?.active||!event.deltaY)return;
    event.preventDefault();
    const delta=event.deltaMode?Math.sign(event.deltaY)*100:event.deltaY;
    if(event.timeStamp-wheelTime>200||wheelTotal*delta<0)wheelTotal=0;
    wheelTime=event.timeStamp;wheelTotal+=delta;
    if(Math.abs(wheelTotal)<35)return;
    wheelTotal=0;
    const base=wheelPreview?.percent??viewZoom;
    const percent=nextZoom(base,-Math.sign(delta));
    if(percent===base||(!wheelPreview&&sheet.querySelector('.size-badge')))return;
    if(wheelPreview)wheelPreview.percent=percent;
    else wheelPreview={percent,x:event.clientX,y:event.clientY};
    if(!wheelFrame)wheelFrame=requestAnimationFrame(previewWheelZoom);
    window.clearTimeout(wheelTimer);
    wheelTimer=window.setTimeout(finishWheelZoom,140);
  },{passive:false,capture:true});

  btnZoom?.addEventListener('click',()=>changeZoom(viewZoom===100?125:100));
  const enqueueDocument=EditorCommands.documentQueue(()=>currentState?.activeDocumentId);
  function replayDocument(direction:EditorCommands.Direction){
    return enqueueDocument(()=>applyHistory(direction)).catch(()=>tip('Could not apply document history.'));
  }
  async function applyHistory(direction:EditorCommands.Direction,expected?:{documentId:string;revision:number}){
    const selection=TableEditing.selection();
    const doc=currentState?.activeDocumentId;
    const grid=selection&&docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(selection.id)+'"] .adcn-table');
    const finish=grid?beginTableRefresh(grid,selection?.anchor,selection):undefined;
    let previous:EditorPoint|undefined;
    let resume:EditorPoint|undefined;
    let restoreText:TextRedo[]|undefined;
    const pane=el('pane-center');
    let viewport:{anchor?:ViewAnchor;top:number;left:number}|undefined;
    await runAction(async()=>{
      const point=editorPoint();
      const result=direction==='undo'?await api.undo(expected):await api.redo();
      const cursor=result.state.historyCursor;
      const tx=direction==='undo'?cursor?.redo:cursor?.undo;
      if(result.ok&&tx&&doc&&doc===result.state.activeDocumentId){
        const entry=viewHistory.get(historyKey(doc,tx));
        if(entry){
          previous=direction==='undo'?entry.after:entry.before;
          if(direction==='undo'){
            entry.after??=point;
            if(point?.mode==='Editing'&&point.untouched&&textRedos.at(-1)?.key===point.key)
              entry.textRedo=textRedos.slice();
            resume=entry.before;
          }else {
            resume=entry.after;
            restoreText=entry.textRedo;
            delete entry.textRedo;
          }
        }
      }
      // Capture immediately before render. Rows added above the viewport
      // can move the visible content even when scrollTop is unchanged.
      if(resume&&!selection&&doc===currentState?.activeDocumentId)
        viewport=ViewportController.capture(pane,spread);
      const cellDelta=result.ok&&tx&&doc&&doc===result.state.activeDocumentId&&
        currentState?.historyCursor?.[direction]===tx?cellHistory.get(historyKey(doc,tx)):undefined;
      return cellDelta?{...result,cellDelta}:result;
    },undefined,false);
    if(resume&&!selection){
      // History owns the selection and caret, never a later user scroll.
      restorePoint(resume,false);
      if(viewport&&doc===currentState?.activeDocumentId){
        ViewportController.preserve(pane,ViewportController.historyView(viewport,previous,resume));
      }
      if(restoreText?.length&&redoTarget(restoreText.at(-1)!)){
        textRedos.push(...restoreText);updateRedo();
      }
      return;
    }
    if(!selection||doc!==currentState?.activeDocumentId||isBrowseMode())return;
    const table=docView?.querySelector<HTMLTableElement>('[data-block="'+CSS.escape(selection.id)+'"] .adcn-table');
    if(!table||table.closest('[hidden]'))return;
    // Re-selecting the same content after inserting above changes its row
    // address. Replay the transaction's selection, not the shifted live keys.
    const from=previous?.mode==='Selected'?previous.cells:undefined;
    const to=resume?.mode==='Selected'?resume.cells:undefined;
    if(!finish)return;
    if(from?.id===selection.id&&to?.id===selection.id&&previous&&resume){
      const last=table.rows.length-2;
      finish(table,{keys:to.keys,point:to,history:{from:previous.top,to:resume.top},
        remap:key=>{
          const [row,col]=key.split(':');
          return Math.min(Number(row),last)+':'+col;
        }
      });
    }else finish(table,{keys:selection.keys,point:selection,keepSelection:!!TableEditing.selection()});
  }
  // Formatting changes marks in document history without changing textarea
  // contents. New native typing takes priority until its draft has committed.
  function formatOwnsUndo(field:Element){
    const key=(field as HTMLElement).dataset.draftKey;
    const doc=currentState?.activeDocumentId,tx=currentState?.historyCursor?.undo;
    if(!key||!doc||!tx||pendingDraftFlushes.has(key))return false;
    const entry=viewHistory.get(historyKey(doc,tx));
    return entry?.format&&entry.before.mode==='Editing'&&entry.before.key===key;
  }
  function undoDocument(){
    if(isBrowseMode())return;
    const field=document.activeElement;
    const native=!field?.matches('.table-header-input,.adcn-table-cell-input')||editedCells.has(field);
    if(native&&!(field&&(atInsertion(field)||formatOwnsUndo(field)))&&isDocumentField()&&document.queryCommandEnabled('undo')&&document.execCommand('undo'))return;
    void replayDocument('undo');
  }
  // Browse Mode locks editing, not manual commits of existing drafts.
  function canSaveDocument(){
    return !!currentState?.activeDocumentId&&!currentState.readOnly;
  }
  function saveDocument(){
    if(canSaveDocument())void enqueueDocument(()=>updateWorkspace(()=>api.saveNow()))
      .catch(()=>tip('Could not save the document. Please try again.'));
  }
  const undoDocumentButton=el('btn-undo');
  undoDocumentButton.onmousedown=e=>e.preventDefault();
  undoDocumentButton.onclick=undoDocument;
  const saveButton=el('btn-save');
  saveButton.onmousedown=e=>{if(e.button===0)e.preventDefault()};
  saveButton.onclick=()=>{saveButton.blur();saveDocument()};
  async function exportDocument(format:'Word'|'Markdown'|'PDF'){
    exportButton.focus();
    if(!await draftsReady())return;
    exportButton.disabled=true;
    extraStatusNote=pick('| Exporting '+format+'…','| 正在导出 '+format+'…');
    if(currentState)updateChromeFromState(currentState);
    let result:Awaited<ReturnType<RendererApi['exportPdf']>>;
    try{
      result=await (format==='PDF'?api.exportPdf(autoWrap):format==='Word'?api.exportWord(autoWrap):api.exportMarkdown());
    }catch{
      result={ok:false,error:t('Could not prepare the document. Check attachments and try again.')};
    }finally{
      exportButton.disabled=false;
      extraStatusNote='';
      if(currentState)updateChromeFromState(currentState);
    }
    if(result.canceled)return;
    const message=result.ok
      ?pick(format+' exported: '+result.outputPath,format+' 导出成功：'+result.outputPath)
      :pick(format+' export failed: '+result.error,format+' 导出失败：'+result.error);
    extraStatusNote='| '+message;
    if(result.ok){
      const notice=el('notice');
      clearTimeout(timer);
      const title=document.createElement('strong'),path=document.createElement('span');
      title.textContent=pick(format+' exported successfully',format+' 导出成功');
      path.textContent=result.outputPath??'';
      const open=document.createElement('button');
      open.className='open-export';
      open.title=t('Open file and show in Explorer');
      open.append(title,path);
      open.onclick=async()=>{
        notice.hidden=true;
        const error=await api.openExport(result.outputPath!).catch(()=>t('Could not open the export.'));
        if(error)tip(error);
      };
      notice.replaceChildren(open);
      notice.classList.add('export-success');
      notice.hidden=false;
      button(notice,'×',()=>notice.hidden=true,'',t('Dismiss'));
      timer=window.setTimeout(()=>notice.hidden=true,6000);
    }
    else showPanel(pick(format+' export failed',format+' 导出失败'),'<p>'+esc(result.error??t('Check the destination and try again.'))+'</p>');
    if(currentState)updateChromeFromState(currentState);
  }
  dropdown(exportButton,[
    ['Word (.docx)',()=>void exportDocument('Word')],
    ['Markdown (.md)',()=>void exportDocument('Markdown')],
    ['PDF (.pdf)',()=>void exportDocument('PDF')],
  ]);

  void refreshAndRender();
})();
