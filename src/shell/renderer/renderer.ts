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
    switchProject: (id: string) => Promise<DesktopCommandResultLike>;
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
      Promise<DesktopCommandResultLike|{ok:true;block:ViewBlock;revision:number;updatedAt:string;projectRevision:number;projectUpdatedAt:string;statusBar:DesktopViewStateLike['statusBar']}>;
    idleSave:()=>Promise<DesktopCommandResultLike|null>;
    updateBlockInlineText: (
      blockId: string,
      field: 'body' | 'conclusion',
      rawText: string,
    ) => Promise<DesktopCommandResultLike>;
    saveImageAs(doc:string,block?:string):Promise<{outputPath?:string;canceled?:boolean;error?:string}>;
    readImage: (doc: string, block?: string) => Promise<string | null>;
    pasteImage: (section:string,index:number,data?:Uint8Array)=>Promise<DesktopCommandResultLike>;
    insertImage: (section: string, index?: number) => Promise<DesktopCommandResultLike>;
    pasteExcelTable: (sectionId: string, rawTsv: string, index?: number) => Promise<DesktopCommandResultLike>;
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
    libraryRoot:string;
    offlineOnly: boolean;
    readOnly: boolean;
    canRedo: boolean;
    deletedDocuments:{id:string;name:string}[];
    unavailableFolders:string[];
    projects: Array<{ missing:boolean;folder:string; id: string; name: string; revision: number; createdAt:string;updatedAt:string;documentCount: number }>;
    tagClipboard?:import('../desktop-session').DesktopViewState['tagClipboard'];
    activeProjectId: string | null;
    activeDocumentId: string | null;
    files:string[];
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
    'tag-conclusion','tag-pvt','tag-sim','tag-script','tag-file','tag-debug','tag-spec',
  ]);

  let selectedSectionId: string | null = null;
  let selectedBlockId: string | null = null;
  let currentState: DesktopViewStateLike | null = null;
  const unlockedDocs = new Set<string>();
  let browseMode = true;
  const isBrowseMode = () => browseMode && currentState?.layout.activeView === 'document';
  const isDocReadOnly = () => !!currentState?.readOnly || isBrowseMode();
  let extraStatusNote = '';
  let nextFocusTarget: { draftKey: string; caretOffset: number; reveal?:boolean } | null = null;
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
  const icon = (name: string) => '<svg class="lucide" aria-hidden="true"><use href="#ic-'+name+'"/></svg>';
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
  let lastHost: HTMLTextAreaElement | HTMLInputElement | null = null;

  function tip(msg:string) {
    msg=t(msg);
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
    },'solid');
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
      },'solid');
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
  type SheetDrag={ids?:string[];copy?:boolean;headings?:{pane:HTMLElement;items:DropRow[];sections:DesktopViewStateLike['sections']};handle:HTMLElement;pointer:number;kind:'heading'|'block'|'tag';value:string;
    x:number;y:number;shift:boolean;active:boolean;titleAnchor?:Range;titleRange?:Range};
  let drag:SheetDrag|undefined;
  let frame=0,previousTime=0,pauseEdgeUntil=0;
  let marked:HTMLElement|undefined;
  const ghost=document.createElement('div');
  ghost.className='drag-label';ghost.hidden=true;document.body.append(ghost);
  function wireSheetDrag(handle:HTMLElement,kind:SheetDrag['kind'],value:string){
    handle.classList.add('sheet-drag');
    handle.ondragstart=e=>e.preventDefault();
    handle.addEventListener('pointerdown',e=>{
      if(isBrowseMode()||e.button!==0||!e.isPrimary||drag||(e.target as Element).closest('.adcn-section-num'))return;
      drag={handle,pointer:e.pointerId,kind,value,x:e.clientX,y:e.clientY,shift:e.shiftKey,active:false};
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
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('lostpointercapture',e=>{
      if(drag?.handle===handle&&drag.pointer===e.pointerId)finishDrag();
    });
  }
  function scrollPane(d:SheetDrag){
    const left=el('pane-left'),bounds=left.getBoundingClientRect();
    if(!left.hidden&&d.x>=bounds.left&&d.x<bounds.right)return left;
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
  function insertionIndex(rows:HTMLElement[],x:number,y:number){
    const page=pageAt(x,y);
    const index=rows.findIndex(row=>{
      if(row.hidden)return false;
      const n=spread?Number(row.dataset.page):0;
      if(n!==page)return n>page;
      const box=row.getBoundingClientRect();
      return y<box.top+box.height/2;
    });
    return index===-1?rows.length:index;
  }
  function outlineTarget(d:SheetDrag){
    const row=document.elementFromPoint(d.x,d.y)?.closest('.outline-row');
    return row?.querySelector<HTMLElement>('.adcn-outline-item');
  }
  function hit(d:SheetDrag){
    const pane=scrollPane(d);
    if(pane===el('pane-left')){
      const id=outlineTarget(d)?.dataset.section;
      return id?docView?.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(id)+'"]'):null;
    }
    const target=document.elementFromPoint(d.x,d.y);
    if(!target||!pane.contains(target))return null;
    if(target.closest('.adcn-section-card'))return target;
    // The selection bar travels outside the card. Project gutter and gap hits onto the page.
    const page=pageAt(d.x,d.y);
    const cards=Array.from(pane.querySelectorAll<HTMLElement>('.adcn-section-card:not([hidden])'));
    let nearest:HTMLElement|undefined,distance=Infinity;
    for(const card of cards){
      const nodes=spread?[card,...card.querySelectorAll<HTMLElement>('.adcn-block-item:not([hidden])')]:[card];
      for(const n of nodes){
        if(spread&&Number(n.dataset.page)!==page)continue;
        const box=n.getBoundingClientRect(),gap=Math.max(box.top-d.y,d.y-box.bottom,0);
        if(gap<distance){nearest=card;distance=gap}
        if(!distance)return nearest;
      }
    }
    return nearest;
  }
  function headingDrop(d:SheetDrag):HeadingDrop|undefined{
    const pane=scrollPane(d),outline=pane===el('pane-left');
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
    if(!items.length)return;
    const paged=spread&&!outline,page=paged?pageAt(d.x,d.y):0;
    let lo=0,hi=items.length;
    while(lo<hi){
      const mid=(lo+hi)>>1,node=items[mid]!.node;
      const n=paged?Number(node.dataset.page):0;
      const title=node.classList.contains('adcn-section-card')?
        node.querySelector<HTMLElement>('.adcn-title-preview')!:node;
      const box=(title.offsetHeight?title:node).getBoundingClientRect();
      if(n<page||(n===page&&box.top+box.height/2<=d.y))lo=mid+1;
      else hi=mid;
    }
    const next=items[lo],mark=(next??items.at(-1)!).node;
    return {before:next?.id??null,position:next?'before':'after',mark,
      label:folded.has(d.value)?pick('Move section and contents','移动章节及内容'):pick('Move heading only','仅移动标题')};
  }
  function paintDrag(d:SheetDrag){
    clearMark();
    if(d.kind==='heading'){
      const drop=headingDrop(d);
      const label=drop?.label??pick('Move heading','移动标题');
      ghost.textContent=d.copy?pick(label.replace('Move','Copy'),label.replace('移动','复制')):label;
      if(drop){
        marked=drop.mark;
        marked.dataset.drop=drop.position;
      }
      return;
    }
    if(d.kind==='block'){
      const count=d.ids?.length??1;
      ghost.textContent=pick((d.copy?'Copy ':'Move ')+(count===1?'block':count+' blocks'),(d.copy?'复制 ':'移动 ')+count+' 个块');
    }
    const target=hit(d);
    if(!target)return;
    const outline=outlineTarget(d);
    if(outline){marked=outline;marked.dataset.drop='after';return}
    const card=target.closest<HTMLElement>('.adcn-section-card')!;
    const rows=Array.from(card.querySelectorAll<HTMLElement>('.adcn-block-item'));
    const visible=rows.filter(row=>!row.hidden);
    const next=visible[insertionIndex(visible,d.x,d.y)];
    marked=next??visible.at(-1)??card;
    marked.dataset.drop=next?'before':'after';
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
      d.active=true;previousTime=performance.now();pauseEdgeUntil=0;
      document.body.classList.add('sheet-dragging');
      if(d.kind==='heading')document.body.classList.add('moving-heading');
      ghost.textContent=d.kind==='block'?'Move block':d.handle.textContent?.trim().slice(0,45)||'Move';
      ghost.hidden=false;
      frame=requestAnimationFrame(followDrag);
    }
    d.x=e.clientX;d.y=e.clientY;d.shift=e.shiftKey;d.copy=e.ctrlKey;
    paintDrag(d);
    ghost.style.left=Math.min(innerWidth-ghost.offsetWidth-6,d.x+14)+'px';
    ghost.style.top=Math.min(innerHeight-ghost.offsetHeight-6,d.y+15)+'px';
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
    d.x=e.clientX;d.y=e.clientY;
    if(d.titleRange){
      const range=d.titleRange;
      const input=d.handle.closest('section')!.querySelector<HTMLInputElement>('.adcn-title-input')!;
      const start=sourceOffset(d.handle,range.startContainer,range.startOffset);
      const end=sourceOffset(d.handle,range.endContainer,range.endOffset);
      finishDrag();
      input.focus({preventScroll:true});input.setSelectionRange(start,end);rememberSelection();
      return;
    }
    if(d.kind==='heading'){
      d.shift=e.shiftKey;
      const drop=d.active?headingDrop(d):undefined;
      finishDrag();
      if(drop)void moveHeading(d.value,drop,e.ctrlKey);
      return;
    }
    const target=d.active?hit(d):null;
    finishDrag();
    if(!target)return;
    const destination=target.closest<HTMLElement>('.adcn-section-card')!;
    const append=!!outlineTarget(d);
    if(folded.delete(destination.dataset.section!))applyFold();
    const dataTransfer=new DataTransfer();
    if(d.ids)dataTransfer.setData('application/x-adc-selection',JSON.stringify(d.ids));
    if(append)dataTransfer.setData('application/x-adc-append','1');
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
        selectedSectionId=source;selectedBlockId=null;

      }
      return result;
    });
    if(doc!==currentState?.activeDocumentId||selectedSectionId!==source)return;
    const card=docView?.querySelector<HTMLElement>('[data-section="'+CSS.escape(source)+'"]');
    card?.querySelector('.adcn-title-preview')?.scrollIntoView({block:'nearest'});
    el('outline-list').querySelector('[data-section="'+CSS.escape(source)+'"]')?.scrollIntoView({block:'nearest'});
  }
  function updateCount(){
    const counter=document.getElementById('word-count');
    if(!counter)return;
    const text=Array.from(document.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>(
      '#doc-view .adcn-title-input,#doc-view textarea,#doc-view .adcn-table-cell-input,#doc-view .table-header-input')).map(field=>field.value);
    for(const sec of currentState?.sections??[])for(const b of sec.blocks){
      if(b.record||b.kind==='math')text.push(b.text);

    }
    const count=text.join(' ').match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}_])+/gu)?.length??0;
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
  function renderNavigation(s:DesktopViewStateLike,home:boolean,retain=false){
    const active=s.documents.find(d=>d.id===s.activeDocumentId);
    el('adcn').toggleAttribute('data-home',home);
    el('pane-center').hidden=home;
    syncSidebars(s,home);
    document.querySelector('nav')!.hidden=home;
    el('new-project').hidden=el('open-project').hidden=!home;el('project-home').hidden=home;
    el('project-home').querySelector('span')!.textContent=s.statusBar.projectName;
    el('total').textContent=String(s.projects.length);
    el('project-list').replaceChildren();el('doc-tag-list').replaceChildren();
    const sort=stored<string>('sort','manual');
    const trigger=el('project-sort');
    const modes={manual:t('Manual Order'),asc:t('Name A–Z'),desc:t('Name Z–A'),recent:t('Recently Updated'),new:t('Newest First')};
    trigger.title=t('Sort Projects')+' · '+modes[sort as keyof typeof modes];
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
        },'solid');
      },'outline');
    }
    if(!offline.hidden)button(offline,t('Retry'),()=>void runAction(()=>api.reopenLibrary()),'outline');
    for(const p of projects) {
      const chosen=p.id===s.activeProjectId;
      const projectButton=button(el('project-list'),icon(chosen?'FolderOpen':'Folder')+esc(p.name)+'<small>'+p.documentCount+'</small>',
        ()=>void runAction(async()=>{const r=await api.switchProject(p.id);return r.ok?api.returnToHome():r}),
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
    const docSort=stored<string>('doc-sort','manual');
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
        '<button id="doc-sort" aria-label="'+esc(t('Sort Documents'))+'"><svg viewBox="0 0 32 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 14 5 4l4 10M2.5 11h5M12 9h8m-3-3 3 3-3 3M24 4h7l-7 10h7"/></svg></button>'+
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
      docSortTrigger.title=t('Sort Documents')+' · '+modes[docSort as keyof typeof modes];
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
    for(const id of [...openTabs])if(!validDocIds.has(id))openTabs.delete(id);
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
        target.setAttribute('aria-label',d.name);
        const close=button(tab,icon('X'),()=>{
          unlockedDocs.delete(d.id);
          if(active!==d){
            openTabs.delete(d.id);
            tab.remove();
            return;
          }
          void runAction(async()=>{
            const saved=await api.saveNow();
            if(!saved.ok)return saved;
            const tabs=visible(),index=tabs.indexOf(d);
            const next=tabs[index+1]??tabs[index-1];
            const result=await (next?api.openDocument(next.id):api.returnToHome());
            if(result.ok)openTabs.delete(d.id);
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
                if(operation==='delete'){openTabs.delete(doc.id);selectedHomeDocs.delete(doc.id)}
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
              button(panelActions(),t('Move to Recycle Bin'),()=>{panel.close();runBatch('delete')},'solid');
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
          button(panelActions(),t('Move to Recycle Bin'),()=>{panel.close();update('delete')},'solid');
        }]]);
      };
      target.draggable=true;
      target.title=d.name+(canReorder?'':pick(' · Select Manual Order to reorder',' · 切换到手动排序后可调整顺序'));
      target.onkeydown=e=>{
        if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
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
    outlineCaptions.clear();
    outlineList!.replaceChildren();
    for(const [index,item] of s.outline.entries()){
      const row=document.createElement('div');
      row.className='outline-row';
      outlineList!.append(row);
      const b=button(row, '<span>'+item.number+'</span><span class="outline-caption">'+item.titleHtml+'</span>',()=>{
        jumpToSection(item.sectionId);
      },'tree adcn-outline-item'+(item.sectionId===selectedSectionId?' sel':''));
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
      if((s.outline[index+1]?.level??0)>item.level)
        button(row,'',()=>toggleFold(item.sectionId),'outline-fold');
      b.dataset.a='goto';b.dataset.section=item.sectionId;
      row.style.marginLeft=(item.level-1)*13+'px';
      outlineCaptions.set(item.sectionId,b.querySelector<HTMLElement>('.outline-caption')!);
      b.style.setProperty('--tone',tones[item.level-1]!);
    }
    el('files-list').textContent=s.files.join('\n')||t('No files linked');
  }
  // A long smooth scroll crosses hundreds of unmeasured rows. Jump directly
  // and anchor the destination while nearby equations and text acquire size.
  let jumpFrame=0;
  function cancelJump(){cancelAnimationFrame(jumpFrame);jumpFrame=0}
  for(const type of ['wheel','pointerdown','keydown'])window.addEventListener(type,cancelJump,{capture:true,passive:true});
  function jumpTo(target:HTMLElement,block:'start'|'center'){
    cancelJump();
    if(!docView?.classList.contains('large-doc')||spread){
      target.scrollIntoView({block,behavior:'smooth'});
      return;
    }
    anchorJump(()=>target.isConnected&&!target.closest('[hidden]'),()=>{
      target.scrollIntoView({block,behavior:'instant',inline:'nearest'});
    });
  }
  function anchorJump(valid:()=>boolean,place:()=>void){
    cancelJump();
    const deadline=performance.now()+350;
    const align=()=>{
      if(!valid())return;
      place();
      if(performance.now()<deadline)jumpFrame=requestAnimationFrame(align);
    };
    align();
  }
  function jumpToSection(id:string){
    const card=Array.from(document.querySelectorAll<HTMLElement>('.adcn-section-card')).find(c=>c.dataset.section===id);
    if(card)jumpTo(card,'start');
  }
  function reveal(id:string) {
    const card=docView?.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(id)+'"]');
    if(card)expandPath(card);
    jumpToSection(id);
    selectedBlockId=null;selectCard(id);
  }
  function openProperties(){
    el('properties-tab').click();
    if(el('pane-right').hidden)el('btn-toggle-right').click();
  }
  function selectCard(id:string){
    selectedSectionId=id;
    document.querySelectorAll<HTMLElement>('.adcn-outline-item').forEach(b=>b.classList.toggle('sel',b.dataset.section===id));
    const section=currentState?.sections.find(x=>x.id===id);
    const pane=el('properties');
    if(!section){pane.textContent=t('Select a section or block.');return}
    const block=section.blocks.find(b=>b.id===selectedBlockId);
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
    let last=read(),idle=0,composing=false,needsSave=false;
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
        needsSave=edit.action==='properties';
      }
      if(edit!==draft||composing)return;
      if(needsSave){
        const result=await api.saveNow();
        if(!result.ok&&!result.state.projects.some(p=>p.missing&&p.id===result.state.activeProjectId)){
          updateChromeFromState(result.state);tip('Save failed. Press Ctrl+S to retry.');return
        }
        state=result.state;
        needsSave=false;
      }
      if(edit!==draft||composing)return;
      clear();
      if(name)details.querySelector('.form-error')?.remove();
      if(!state){if(currentState)updateChromeFromState(currentState);return}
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
        pane.scrollTop=top;
        return;
      }
      if(pendingDraftFlushes.size||(!name&&!controls[0]?.isConnected&&document.activeElement?.matches('[data-draft-key]'))){
        currentState=state;updateChromeFromState(state);return;
      }
      const focus=controls.find(c=>c===document.activeElement);
      const caret=focus instanceof HTMLInputElement?focus.selectionStart:null;
      const raw=focus?.value;
      renderState(state);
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
    'tag-file':['Path','Folder','#9c7522'],'tag-spec':['Spec','SlidersHorizontal','#0e8a81'],'tag-debug':['Debug','Bug','#c94366']
  };
  let removedGroups:Group[]|undefined;
  function deleteGroup(groups:Group[],group:Group){
    if(isBrowseMode())return;
    if(persist('groups',groups.filter(g=>g!==group))){
      removedGroups=groups;renderTools();tip('Group removed. Existing entries are unchanged.');
    }
  }
  function renderTools() {
    const box=el('toolbox-list');box.replaceChildren();
    const ids=Object.keys(tags);
    for(const [groupTitle,keys] of [
      ['Headings',ids.slice(0,4)],['Content',ids.slice(4,10)],['IC Design',ids.slice(10)]
    ] as const){
      box.insertAdjacentHTML('beforeend','<div class="label">'+t(groupTitle)+'</div>');
      const grid=document.createElement('div');grid.className='grid';box.append(grid);
      if(keys.length===4)grid.style.gridTemplateColumns='repeat(4,1fr)';
      for(const id of keys){
        const [rawName,svg,color]=tags[id]!;
        const name=t(rawName);
        const heading=id.startsWith('sec-');
        const b=button(grid,heading?name:icon(svg)+name,()=>addTag(id), 'adcn-tag-btn',name);
        if(heading)b.id='btn-add-'+rawName.toLowerCase();
        b.setAttribute('aria-label',name);b.dataset.tag=id;b.style.setProperty('--tone',color);
        b.disabled=isBrowseMode()||!WIRED_TAG_IDS.has(id);b.draggable=!b.disabled;
        if(!WIRED_TAG_IDS.has(id))b.title=name+pick(' · Unavailable',' · 暂不可用');
        if(WIRED_TAG_IDS.has(id)){
          wireSheetDrag(b,'tag',id);
          if(groupTitle==='Content'){
            b.oncontextmenu=e=>e.preventDefault();
          }else{
            b.oncontextmenu=e=>{
              e.preventDefault();
              if(isBrowseMode())return;
              popup(e.clientX,e.clientY,[[pick('Insert '+name,'插入 '+name),()=>addTag(id)]]);
            };
          }
        }
      }
    }
    box.insertAdjacentHTML('beforeend','<div class="label">'+t('Tag groups')+'<span class="space"></span></div>');
    const groups=stored<Group[]>('groups',[starter]);
    groups.forEach((group,i)=>{
      const line=document.createElement('div');line.className='group-row';box.append(line);
      const id='group-'+i;
      WIRED_TAG_IDS.add(id);
      const tag=button(line,icon('Boxes')+esc(t(group.name)),()=>addTag(id),'tag');
      tag.disabled=isBrowseMode();tag.draggable=!tag.disabled;tag.dataset.tag=id;tag.style.borderLeft='3px solid '+group.color;
      wireSheetDrag(tag,'tag',id);
      tag.oncontextmenu=e=>{
        e.preventDefault();
        if(isBrowseMode())return;
        popup(e.clientX,e.clientY,[[t('Insert group'),()=>addTag(id)],[t('Edit'),()=>groupEditor(groups,i)],[t('Duplicate'),()=>groupEditor(groups,-1,{...group,name:group.name+' copy'})],
          [t('Delete'),()=>{deleteGroup(groups,group)}]]);
      };
      tag.onkeydown=e=>{if(e.key==='Delete'&&!isBrowseMode()){e.stopPropagation();deleteGroup(groups,group)}};
      tag.title=t('Click to insert · Right-click to edit, duplicate or delete');
    });
    const newGroupBtn=button(box,t('+ New group'),()=>groupEditor(groups,-1),'outline');
    newGroupBtn.disabled=isBrowseMode();
    if(removedGroups){
      const undoGroupBtn=button(box,t('Undo deletion'),()=>{
        if(isBrowseMode())return;
        if(persist('groups',removedGroups)){removedGroups=undefined;renderTools()}
      },'outline');
      undoGroupBtn.disabled=isBrowseMode();
    }
  }
  const schema:Record<string,string[]>={
    sim:['Module','Revision','Library','Cell','View','Test','Run','History','Corner','Temperature','Supply','Result','Conclusion'],
    pvt:['Planned','Results','Notes'],script:['Path','Version','Language','Purpose','Parameters','Notes'],
    math:['TeX'],table:['Headers'],code:['Language','Code'],
    file:['Name','Path','Notes'],spec:['Parameter','Unit','Minimum','Typical','Maximum','Conditions','Notes'],
    debug:['Issue','Status','Symptoms','Cause','Fix','Verification'],paragraph:['Text'],conclusion:['Text'],custom:[]
  };
  const labelFor=(key:string)=>t(tags['tag-'+key]?.[0]??(key==='custom'?'Custom fields':key));
  const tagType=(block:ViewBlock)=>block.record?.type??block.kind;
  function tagName(block:ViewBlock){
    return block.link?pick('Tag Reference','标签引用'):labelFor(tagType(block));
  }
  function recordForm(section:string,input:Input,index?:number,block?:ViewBlock){
    if(isBrowseMode())return;
    const {type,fields}=input;
    const form=document.createElement('form');form.className='ic-fields';
    showPanel(labelFor(type),'');
    details.append(form);
    const keys=type==='custom'?Object.keys(fields):schema[type]!;
    for(const key of keys){
      if(key==='Results'){
        const box=document.createElement('div');box.className='wide pvt-grid';
        box.innerHTML=pick('<p>Paste six columns from Excel into the first cell. Leave unused limits empty.</p>','<p>可将 Excel 中的六列数据粘贴到首个单元格，未使用的限值留空即可。</p>')+
          '<table><thead><tr>'+pick(['Parameter','Unit','Min','Max','Value','Corner'].map(x=>'<th>'+x+'</th>').join(''),['参数','单位','最小值','最大值','实测值','工艺角'].map(x=>'<th>'+x+'</th>').join(''))+'</tr></thead><tbody></tbody></table>';
        const body=box.querySelector('tbody')!;
        function row(values:string[]=[]){
          const tr=body.insertRow();
          for(let i=0;i<6;i++){
            const cell=document.createElement('input');cell.value=values[i]??'';
            cell.onpaste=e=>{
              const t=e.clipboardData?.getData('text/plain')??'';
              if(!t.includes('\t'))return;
              e.preventDefault();
              const rows=t.replace(/\r/g,'').replace(/\n+$/,'').split('\n');
              if(/^parameter\t/i.test(rows[0]!))rows.shift();
              if(rows.some(s=>s.split('\t').length!==6)){tip('Paste six columns.');return}
              if(!Array.from(tr.querySelectorAll('input')).some(x=>x.value))tr.remove();
              rows.forEach(line=>row(line.split('\t')));
            };
            tr.insertCell().append(cell);
          }
          button(tr.insertCell(),'×',()=>tr.remove(),'',pick('Remove result','移除此行'));
        }
        if(fields.Results)fields.Results.split('\n').forEach(line=>row(line.split('\t')));else row();
        button(box,pick('+ Result','+ 添加结果'),()=>row(),'outline');
        form.append(box);continue;
      }
      const label=document.createElement('label');
      label.textContent=key==='Result'?pick('Result path','结果路径'):key==='Planned'?pick('Planned points','计划点数'):key==='Notes'&&type==='pvt'?pick('Notes / linked script','备注 / 关联脚本'):key;
      const wide=['Conclusion','Path','Result','Notes','Symptoms','Fix','Verification','Cause','Purpose','Text'].includes(key);
      if(wide)label.className='wide';
      const field=document.createElement(key==='Language'||key==='Status'?'select':wide&&!['Path','Result'].includes(key)?'textarea':'input');
      field.name=key;
      if(key==='Language')field.innerHTML=languageOptions('python');
      if(key==='Status')field.innerHTML=['Open','Investigating','Resolved','Verified'].map(v=>'<option value="'+v+'">'+esc(t(v))+'</option>').join('');
      if(fields[key]!==undefined&&(!(field instanceof HTMLSelectElement)||fields[key]))field.value=fields[key]!;
      if(field instanceof HTMLInputElement&&key==='Path')field.placeholder=pick('Windows or Linux path · text only','Windows 或 Linux 路径 · 纯文本保存');
      label.append(field);form.append(label);
    }
    const actions=panelActions();
    const save=async(browse=false)=>{
      const values:Record<string,string>=Object.create(null);
      form.querySelectorAll<HTMLInputElement>('input[name],textarea[name],select[name]').forEach(field=>values[field.name]=field.value);
      if(type==='pvt')values.Results=Array.from(form.querySelectorAll('tbody tr')).map(tr=>Array.from(tr.querySelectorAll('input')).map(el=>el.value).join('\t')).join('\n');
      if(!browse&&['file','script'].includes(type)&&!values.Path?.trim()){tip('Enter a path or import a file.');return}
      if(!await draftsReady())return;
      const result=await api.ic({action:'record',section,index,block:block?.id,input:{type,fields:values},browse});
      if(result.code==='CANCELED')return;
      if(!result.ok){tip(result.message??'Check input.');return}
      panel.close();renderState(result.state);
    };
    if(type==='script')button(actions,pick('Import version…','导入版本…'),()=>void save(true),'outline');
    button(actions,t('Save'),()=>void save(),'solid');
    form.onsubmit=e=>{e.preventDefault();void save()};
    form.querySelector<HTMLElement>('input,textarea')?.focus();
  }
  function recordView(box:HTMLElement,section:string,b:ViewBlock){
    const input=b.record!;
    const {type,fields}=input;
    box.classList.add('ic-record');
    box.style.setProperty('--accent',tags['tag-'+type]?.[2]??'#347ac1');
    const title=document.createElement('div');title.className='row';
    title.innerHTML='<strong>'+esc(labelFor(type))+'</strong>';
    title.title=pick('Double-click to edit','双击编辑');
    box.ondblclick=e=>{
      if(!isBrowseMode()&&!(e.target as Element).closest('button'))recordForm(section,input,undefined,b);
    };
    box.append(title);
    const summary=document.createElement('div');
    summary.innerHTML=Object.entries(fields).filter(([key,val])=>key!=='Results'&&val).map(([key,val])=>'<div><b>'+esc(key)+'</b> '+esc(val)+'</div>').join('');
    box.append(summary);
    if(b.metrics){
      const table=document.createElement('table');
      const valid=b.metrics.filter(x=>['PASS','FAIL'].includes(x.status));
      const worst=new Map<string,(typeof valid)[number]>();
      for(const row of valid){
        const key=JSON.stringify([row.parameter,row.unit]);
        if(row.margin!==undefined&&row.margin<(worst.get(key)?.margin??Infinity))worst.set(key,row);
      }
      const total=document.createElement('p');
      total.textContent='Valid '+valid.length+' / '+fields.Planned+' · Failed '+valid.filter(x=>x.status==='FAIL').length+' · Errors '+b.metrics.filter(x=>x.status==='ERROR').length+' · Unchecked '+b.metrics.filter(x=>x.status==='unchecked').length+
        Array.from(worst.values()).map(x=>'\nLowest margin: '+x.parameter+' @ '+(x.corner||'—')+' · '+x.margin+' '+x.unit).join('');
      table.innerHTML='<tr><th>Parameter</th><th>Min</th><th>Max</th><th>Value</th><th>Corner</th><th>Margin</th><th>Status</th></tr>'+
        b.metrics.map(x=>'<tr class="status-'+x.status+'">'+[x.parameter+' '+x.unit,x.lowerLimit,x.upperLimit,x.rawValue,x.corner,x.margin===undefined?'':String(+x.margin.toPrecision(6)),x.status].map(s=>'<td>'+esc(s||'—')+'</td>').join('')+'</tr>').join('');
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
    {type:'pvt',fields:{Results:'Gain\tdB\t\t\t\tTT'}},{type:'conclusion',fields:{Text:''}}]};
  function groupEditor(groups:Group[],at:number,seed?:Group){
    if(isBrowseMode())return;
    const old=groups[at]??seed;
    showPanel('Tag group','<label>'+t('Name')+'<input id="group-name"></label><input type="color" id="group-color"><p>'+pick('Choose blocks in order. Set optional defaults, one Field=Value per line.','按顺序添加内容块，可设置默认字段（每行一条 Field=Value）。')+'</p><div id="parts"></div>');
    const name=el('group-name') as HTMLInputElement,color=el('group-color') as HTMLInputElement;
    name.value=old?.name??'';color.value=old?.color??'#3272ce';
    const part=(item:Input)=>{
      const row=document.createElement('div');row.className='part row';
      const select=document.createElement('select');
      for(const k of Object.keys(schema))select.add(new Option(labelFor(k),k));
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
    },'outline');
    button(actions,t('Save group'),()=>{
      try{
        const items=Array.from(details.querySelectorAll('.part')).map(row=>{
          const type=row.querySelector('select')!.value;
          const fields:Record<string,string>=Object.create(null);
          for(const line of row.querySelector('textarea')!.value.split('\n').filter(x=>x.trim())){
            const cut=line.indexOf('='),key=line.slice(0,cut).trim();
            if(cut<1||!key||type!=='custom'&&!schema[type]!.includes(key))throw Error('Use Field=Value, or select Custom fields.');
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

  const mediaControls=new WeakMap<HTMLElement,{properties:(pane:HTMLElement)=>void;reset:()=>void;fit?:()=>void;fitMenu?:(trigger:HTMLButtonElement)=>void;alignmentBar?:(parent:HTMLElement,menu:boolean)=>void}>();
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
  function wireMedia(node:HTMLElement,section:string,block:ViewBlock,content:HTMLImageElement|HTMLTableElement){
    const table=content instanceof HTMLTableElement?content:null;
    const image=content instanceof HTMLImageElement?content:null;
    const frame=document.createElement('div');frame.className='size-frame';
    const viewport=scrollContent(frame);viewport.classList.add('size-viewport');
    frame.append(content);node.prepend(viewport);
    const columns=document.createElement('colgroup');
    const rows=table?Array.from(table.rows):[];
    if(table){
      for(const _ of block.headers??[])columns.append(document.createElement('col'));
      table.prepend(columns);
    }
    let saved=block.size??null;
    const fallback='center';
    let alignment=table?fallback:block.alignment;
    let propertyBar:HTMLElement|undefined;
    function paintAlignment(){
      const active=alignment??fallback;
      frame.dataset.align=active;
      propertyBar?.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.align===active)));
    }
    function alignmentBar(parent:HTMLElement,menu:boolean){
      const bar=document.createElement('div');
      bar.className='media-align'+(menu?' menu-row menu-break':'');
      bar.setAttribute('role','group');bar.setAttribute('aria-label',t('Alignment'));
      parent.append(bar);
      if(!menu)propertyBar=bar;
      for(const pos of ['left','center','right'] as const){
        const title=t(pos==='center'?'Center':'Align '+pos);
        const start=pos==='left'?3:pos==='right'?11:7;
        const svg='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">'+
          '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M3 5h18 M'+start+' 10h10 M3 15h18 M'+start+' 20h10"/></svg>';
        const btn=button(bar,menu?title:svg,()=>{
          if(menu)hideContextMenu();
          if(alignment===pos||isDocReadOnly())return;
          alignment=pos;paintAlignment();
          persist({action:'alignMedia',section,block:block.id,alignment:pos});
        },'',title);
        btn.setAttribute('aria-label',title);btn.dataset.align=pos;
        btn.setAttribute('aria-pressed',String(pos===(alignment??fallback)));
        btn.disabled=isDocReadOnly();
        btn.onmousedown=e=>e.preventDefault();
      }
    }
    paintAlignment();
    let col=0,row=0;
    let refresh:(size:MediaSize)=>void=()=>{};
    function measure():MediaSize{
      if(saved)return saved;
      if(image)return {kind:'image',widthPx:image.offsetWidth||image.naturalWidth,heightPx:image.offsetHeight||image.naturalHeight,lockAspect:true};
      return {kind:'table',columnWidthsPx:Array.from(columns.children,c=>Math.max(32,(c as HTMLElement).offsetWidth)),
        rowHeightsPx:rows.map(tr=>Math.max(24,tr.offsetHeight))};
    }
    function dimensions(s:MediaSize){
      return s.kind==='image'?[s.widthPx,s.heightPx] as const:
        [sumPixels(s.columnWidthsPx),sumPixels(s.rowHeightsPx)] as const;
    }
    function paint(size:MediaSize|null){
      frame.classList.toggle('sized',!!size);
      if(image){
        image.style.width=size?.kind==='image'?size.widthPx+'px':'';
        image.style.height=size?.kind==='image'?size.heightPx+'px':'';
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
    function save(size:MediaSize|null){
      if(isDocReadOnly())return;
      paint(size);
      if(JSON.stringify(saved)===JSON.stringify(size))return;
      saved=size;
      refresh(measure());
      persist({action:'resize',section,block:block.id,size});
    }
    function persist(command:Extract<Command,{action:'resize'|'alignMedia'}>){
      renderedBlocks.delete(node);
      textRedos.length=0;
      const commit=async()=>{
        const result=await api.edit(command);
        if(!result.ok){
          const previous=result.state.sections.find(s=>s.id===section)?.blocks.find(b=>b.id===block.id);
          if(command.action==='resize'){saved=previous?.size??null;paint(saved);refresh(measure())}
          else{alignment=previous?.alignment;paintAlignment()}
          tip(result.message??'Could not update layout.');
        }
        const final=result.ok?await api.saveNow():result;
        if(result.ok&&!final.ok)tip(final.message??'Could not save layout.');
        if(node.isConnected){currentState=final.state;updateChromeFromState(final.state)}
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
      if(base.kind==='table')return {...base,
        columnWidthsPx:axis==='height'?base.columnWidthsPx:scaleTracks(base.columnWidthsPx,w,32),
        rowHeightsPx:axis==='width'?base.rowHeightsPx:scaleTracks(base.rowHeightsPx,h,24)};
      if(base.lockAspect){
        const ratio=image?.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight:base.widthPx/base.heightPx;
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
      return {...base,[prop]:values};
    }
    // Read intrinsic column widths in one layout pass, then measure wrapped
    // row heights at the final widths. Browser table layout handles spans.
    function fitMenu(trigger:HTMLButtonElement){
      const r=trigger.getBoundingClientRect();
      popup(r.left,r.bottom+4,[[t('AutoFit Contents'),()=>fit()],[t('Fit Widths'),()=>fit('col')],[t('Fit Heights'),()=>fit('row')]]);
    }
    function fit(axis:'both'|'col'|'row'='both',index?:number){
      if(!table||isDocReadOnly()||!viewport.clientWidth)return;
      const base=measure();
      if(base.kind!=='table')return;
      const widths=[...base.columnWidthsPx],heights=[...base.rowHeightsPx];
      const next={...base,columnWidthsPx:widths,rowHeightsPx:heights};
      const available=viewport.clientWidth-(block.tags.showCoordinates?39:1);
      frame.classList.add('fit-preview');
      try{
        if(axis!=='row'){
          paint(null);
          frame.classList.add('sized','fit-width');
          const natural=Array.from(columns.children,c=>clampPx((c as HTMLElement).offsetWidth+3,32));
          frame.classList.remove('fit-width');
          if(index!==undefined)widths[index]=Math.min(natural[index]!,Math.max(32,available));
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
      save(next);
    }
    function handle(parent:HTMLElement,axis:'corner'|'col'|'row',index=0){
      const grip=button(parent,'',()=>{},'size-handle size-'+axis,t(axis==='corner'?'Resize '+block.kind:axis==='col'?'Resize column':'Resize row'));
      grip.tabIndex=-1;grip.setAttribute('aria-label',grip.title);
      grip.onclick=e=>e.stopPropagation();
      if(table){
        grip.title+=pick(' · Double-click to AutoFit',' · 双击自动适应');
        grip.ondblclick=e=>{
          e.preventDefault();e.stopPropagation();
          if(isDocReadOnly())return;
          if(axis==='corner')fit();else fit(axis,index);
        };
      }
      grip.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary||isDocReadOnly())return;
        e.preventDefault();e.stopPropagation();
        if(axis==='col')col=index;
        if(axis==='row')row=index;
        const base=measure(),[width,height]=dimensions(base);
        const zoom=viewZoom/100;
        const available=viewport.clientWidth;
        let next:MediaSize|null=null;
        const badge=document.createElement('span');badge.className='size-badge';node.append(badge);
        grip.setPointerCapture(e.pointerId);
        const move=(event:PointerEvent)=>{
          if(event.pointerId!==e.pointerId)return;
          const dx=(event.clientX-e.clientX)/zoom,dy=(event.clientY-e.clientY)/zoom;
          if(axis==='corner'){
            // A centered frame grows on both sides. Right alignment anchors the opposite edge.
            const right=Math.max(width,(width+available)/2)+dx;
            const target=frame.dataset.align==='right'?width-dx:
              frame.dataset.align==='center'&&available>0?(right<available?2*right-available:right):width+dx;
            const byHeight=image&&Math.abs(dy/height)>Math.abs((target-width)/width);
            next=resize(base,target,height+dy,byHeight?'height':'both');
          }else if(base.kind==='table'){
            const delta=frame.dataset.align==='right'?-dx:frame.dataset.align==='center'&&width<available?2*dx:dx;
            next=track(base,axis,index,axis==='col'?base.columnWidthsPx[index]!+delta:base.rowHeightsPx[index]!+dy);
          }
          if(!next)return;
          paint(next);refresh(next);
          badge.textContent=dimensions(next).join(' × ')+' px';
        };
        const finish=(apply:boolean)=>{
          grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
          window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',cancel);
          if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);
          badge.remove();
          if(apply&&next)save(next);else{paint(saved);refresh(base)}
        };
        const cancel=()=>finish(false);
        const escape=(key:KeyboardEvent)=>{if(key.key==='Escape'){key.stopImmediatePropagation();key.preventDefault();cancel()}};
        grip.onpointermove=move;grip.onpointerup=()=>finish(true);
        grip.onpointercancel=grip.onlostpointercapture=cancel;
        window.addEventListener('keydown',escape,true);window.addEventListener('blur',cancel);
      };
    }
    handle(frame,'corner');
    if(table){
      Array.from(rows[0]!.cells).forEach(cell=>handle(cell,'col',Number(cell.dataset.col)+cell.colSpan-1));
      rows.forEach((tr,i)=>{const cell=Array.from(tr.cells).find(c=>c.rowSpan===1);if(cell)handle(cell,'row',i)});
      table.addEventListener('pointerdown',e=>{
        const cell=(e.target as Element).closest('td,th') as HTMLTableCellElement|null;
        if(cell){col=Number(cell.dataset.col);row=Number(cell.dataset.row)+1}
      });
    }
    function properties(pane:HTMLElement){
      const box=document.createElement('div');box.className='size-controls';
      pane.querySelector('.sep')!.after(box);
      box.innerHTML='<div class="label">'+t('Size (px)')+'</div>';
      box.addEventListener('focusin',()=>node.classList.add('picked'));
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
      if(table){
        const axes=document.createElement('div');axes.className='size-grid size-actions';box.append(axes);
        const auto=button(axes,t('AutoFit')+' '+icon('ChevronDown'),()=>{},'outline',t('AutoFit'));
        auto.setAttribute('aria-haspopup','menu');
        auto.onclick=e=>{e.stopPropagation();fitMenu(auto)};
        button(axes,t('Reset Size'),()=>save(null),'outline');
      }else button(box,t('Reset Size'),()=>save(null),'outline');
      const title=document.createElement('div');title.className='label';title.textContent=t('Alignment');
      if(image){box.append(title);alignmentBar(box,false)}
      refresh(measure());
      if(isDocReadOnly()){
        box.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>{control.disabled=true});
      }
    }
    mediaControls.set(node,{properties,reset:()=>save(null),...(table?{fit:()=>fit(),fitMenu}:{alignmentBar})});
  }

  function showImageSlot(section:string,index:number){
    const card=Array.from(document.querySelectorAll<HTMLElement>('.adcn-section-card'))
      .find(node=>node.dataset.section===section);
    if(!card||isDocReadOnly())return;
    document.querySelector('.image-slot')?.remove();
    document.querySelectorAll('.picked').forEach(node=>node.classList.remove('picked'));
    selectedBlockId=null;lastHost=null;selectCard(section);
    folded.delete(section);tagFilter.clear();applyFold();
    const slot=document.createElement('div');
    slot.className='image-slot row';slot.tabIndex=0;
    slot.setAttribute('role','group');slot.setAttribute('aria-label',t('Paste an image'));
    slot.innerHTML=icon('Image')+'<span>'+t('Paste an image')+' <kbd>Ctrl+V</kbd></span><span class="space"></span>';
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
        selectedBlockId=result.state.sections.find(s=>s.id===section)?.blocks[index]?.id??null;
        renderState(result.state);
      }catch{tip('Could not insert the image. Try again.')}
      finally{busy=false;if(slot.isConnected)slot.focus({preventScroll:true})}
    };
    button(slot,t('Choose file…'),()=>void insert(true),'outline');
    button(slot,'×',()=>slot.remove(),'',t('Cancel'));
    slot.onclick=e=>{e.stopPropagation();if(!(e.target as Element).closest('button'))slot.focus()};
    slot.onkeydown=e=>{
      if(e.ctrlKey&&e.key.toLowerCase()==='v'){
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
    card.insertBefore(slot,card.querySelectorAll('.adcn-block-item').item(index));
    if(spread)layoutPages();
    slot.focus({preventScroll:true});slot.scrollIntoView({block:'nearest'});
  }

  function appendText(){
    if(isBrowseMode())return;
    void runAction(async()=>{
      const last=currentState!.sections.at(-1)!;
      const result=await api.insertParagraph(last.id,'');
      if(result.ok){
        const block=result.state.sections.at(-1)?.blocks.at(-1);
        if(block){
          // Only unfold the path to the new paragraph, preserving other collapsed branches.
          const card=docView?.querySelector<HTMLElement>('[data-section="'+CSS.escape(last.id)+'"]');
          if(card)expandPath(card);
          selectedSectionId=last.id;selectedBlockId=block.id;
          nextFocusTarget={draftKey:'blk:'+block.id,caretOffset:0,reveal:true};
        }
      }
      return result;
    });
  }
  function addTag(id:string,section=selectedSectionId,host=lastHost,index?:number) {
    if(isBrowseMode())return;
    if(tagFilter.size){tagFilter.clear();applyFold()}
    if(id.startsWith('sec-')){
      const level=Number(id.at(-1)) as 1|2|3|4;
      const list=currentState?.sections??[];
      const idx=list.findIndex(x=>x.id===section);
      // The nearest preceding ancestor must belong to the selected branch.
      const parent=level===1?null:list.slice(0,idx+1).reverse().find(x=>x.number&&x.level<level);
      if(parent && parent.level!==level-1){tip('Add a parent heading first.');return}
      if(level>1&&!parent){tip('Add a parent heading first.');return}
      const before=new Set(list.map(item=>item.id));
      void runAction(()=>api.insertSection({parentSectionId:parent?.id??null,level,titleText:'New section'})).then(()=>{
        const list=Array.from(document.querySelectorAll<HTMLInputElement>('.adcn-title-input'));
        const field=list.find(t=>t.value==='New section'&&t.closest('section')?.dataset.level===String(level)&&
          !before.has(t.closest('section')!.dataset.section!));
        if(field){focusInserted(field);if(document.activeElement===field)field.select()}
      });
      return;
    }
    // Plain Markdown can consist entirely of unnumbered introductory blocks.
    section??=currentState?.sections[0]?.id??null;
    if(!section){tip('Add a section first.');return}
    if(id==='tag-math'){formula(section,host,index);return}
    if(id.startsWith('group-')){
      const group=stored<Group[]>('groups',[starter])[Number(id.slice(6))];
      if(group)void runAction(()=>api.ic({action:'group',section,index,items:group.items}));
      return;
    }
    if(['tag-sim','tag-pvt','tag-script','tag-file','tag-spec','tag-debug'].includes(id)){
      recordForm(section,{type:id.slice(4),fields:{}},index);return;
    }
    if(id==='tag-code'){
      showPanel('Insert code','<label>'+t('Language')+'<select>'+languageOptions('matlab')+'</select></label>',true);
      button(panelActions(),t('Insert code'),()=>{
        const language=details.querySelector('select')!.value as Language;
        panel.close();insertCode(section,language,'',index);
      },'solid');return;
    }
    if(id==='tag-image'){
      if(index===undefined)void runAction(()=>api.insertImage(section));
      else showImageSlot(section,index);
      return;
    }
    if(id==='tag-table'){
      showPanel('Insert table','<label>'+pick('Paste Excel cells with headers in the first row','粘贴 Excel 表格内容（首行为表头）')+'</label><textarea rows="6" placeholder="'+pick('Parameter&#9;Spec','参数&#9;指标')+'"></textarea>');
      button(panelActions(),t('Insert table'),()=>{
        const text=details.querySelector('textarea')!.value;
        if(text.trim()){panel.close();void runAction(()=>api.pasteExcelTable(section,text,index))}
      },'solid');return;
    }
    void runAction(()=>id==='tag-conclusion'
      ?api.insertConclusion(section,'',index)
      :api.insertParagraph(section,'',index)).then(()=>{
      const cards=Array.from(document.querySelectorAll<HTMLElement>('.adcn-section-card'));
      const blocks=cards.find(c=>c.dataset.section===section)?.querySelectorAll('.adcn-block-item');
      const field=blocks?.item(index??blocks.length-1)?.querySelector('textarea');
      if(field)focusInserted(field);
    });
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
  function formula(section:string,host:HTMLInputElement|HTMLTextAreaElement|null,index?:number,existing?:{id:string;tex:string;numbered?:boolean}){
    if(isBrowseMode())return;
    const target=host?.isConnected&&host.closest('section')?.dataset.section===section?host:null;
    const start=target?.selectionStart??0,end=target?.selectionEnd??start;
    showPanel(existing?'Edit equation':'Insert equation','<div class="math-presets" id="math-presets"></div><label>'+t('Markdown Math')+'</label><textarea id="tex" rows="3" placeholder="'+pick('Example: A_0 or \\frac{V_{ref}}{2}','例如：A_0 或 \\frac{V_{ref}}{2}')+'"></textarea><div id="math-view"></div>',true);
    if(!target){
      el('math-view').insertAdjacentHTML('afterend',
        '<div class="dialog-math-opts">'+
          numberControl('dialog-number',existing?.numbered)+
        '</div>');
    }
    const input=el('tex') as HTMLTextAreaElement;
    input.value=MathPunctuation.tex(existing?.tex??target?.value.slice(start,end)??'');
    const source=()=>{
      const raw=MathPunctuation.tex(input.value).trim();
      const marker=raw.startsWith('$$')?'$$':'$';
      return raw.startsWith(marker)&&raw.endsWith(marker)&&raw.length>=marker.length*2
        ?raw.slice(marker.length,-marker.length).trim():raw;
    };
    const actions=panelActions();
    const apply=button(actions,t(existing?'Save equation':target?'Inline':'Display'),()=>{
      const tex=source();
      panel.close();
      if(target){
        target.focus();target.setSelectionRange(start,end);
        if(!document.execCommand('insertText',false,'$'+tex+'$')){
          target.setRangeText('$'+tex+'$',start,end,'end');
          target.dispatchEvent(new Event('input',{bubbles:true}));
        }
      }else {
        const numbered=(el('dialog-number') as HTMLInputElement).checked;
        void runAction(()=>existing?api.editMathBlock(existing.id,tex,numbered):api.insertMathBlock(section,tex,index,numbered));
      }
    },'solid');
    const katexApi=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
    const preview=()=>{
      const tex=source();
      apply.disabled=true;
      if(!tex){el('math-view').textContent='';return}
      const renderOpts={displayMode:!target,trust:false,throwOnError:true,maxExpand:500,maxSize:25};
      try{
        if(!target&&autoWrap){
          const wrapped=MathWrap.wrap(tex);
          try{katexApi.render(wrapped,el('math-view'),renderOpts)}
          catch{katexApi.render(tex,el('math-view'),renderOpts)}
        }else{
          katexApi.render(tex,el('math-view'),renderOpts);
        }
        apply.disabled=false;
      }catch{el('math-view').textContent=t('Check the formula syntax.')}
    };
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
          try{katexApi.render(item.label,btn,{displayMode:false,strict:'ignore',trust:false,throwOnError:false})}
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
    input.oninput=preview;input.addEventListener('compositionend',preview);preview();
    panel.onclose=()=>{panel.onclose=null;if(target?.isConnected)target.focus()};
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
  function insertCode(section:string,language:Language,code:string,index?:number,block?:string){
    if(isBrowseMode())return;
    void runAction(async()=>{
      const result=await api.edit({action:'code',section,language,code,index,block});
      const list=result.state.sections.find(s=>s.id===section)?.blocks;
      const id=block??list?.[index??list.length-1]?.id;
      if(result.ok&&id)nextFocusTarget={draftKey:'code:'+id,caretOffset:code.length};
      return result;
    });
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
    // Inspect inert markup only. Never mount clipboard HTML or load external images.
    const template=document.createElement('template');
    template.innerHTML=data.getData('text/html');
    const html=template.content;
    const table=html.querySelector('table');
    if(table){
      const tsv=text.includes('\t')?text:Array.from(table.rows,row=>Array.from(row.cells,
        cell=>cell.textContent?.replace(/[\r\n\t]+/g,' ').trim()).join('\t')).join('\n');
      if(tsv)return {kind:'table',tsv};
    }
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
    return Array.from(data.files).find(file=>file.type.startsWith('image/'))??null;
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
      .map(([id,[rawName,svg,color]])=>({id,name:t(rawName),rawName,svg,color}));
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
      const index=currentState?.sections.find(s=>s.id===section)?.blocks.findIndex(b=>b.id===block)??-1;
      if(index<0)return;
      if(heading&&id.startsWith('sec-')){heading(Number(id.at(-1)) as 1|2|3|4);return}
      if(id==='tag-conclusion'&&heading&&!ta.value){
        void runAction(async()=>{
          const result=await api.edit({action:'convert',section,block,kind:'conclusion'});
          if(result.ok)nextFocusTarget={draftKey:'blk:'+block,caretOffset:0};
          return result;
        });return;
      }
      addTag(id,section,ta,index+1);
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

  function wireSlash(ta:HTMLTextAreaElement,section:string,block:string,heading?:(level:1|2|3|4)=>void){
    ta.addEventListener('keydown',e=>{
      if(e.key!=='/'||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||ta.readOnly||ta.selectionStart!==ta.selectionEnd)return;
      if(ta.selectionStart&&!/\s/.test(ta.value[ta.selectionStart-1]!))return;
      const prefix=ta.value.slice(0,ta.selectionStart);
      if((prefix.match(/(?<!\\)\${1,2}/g)?.length??0)%2)return;
      e.preventDefault();e.stopPropagation();quickTags(ta,section,block,heading);
    });
  }

  function wireParagraph(ta:HTMLTextAreaElement,section:string,block:string){
    function insert(value:BodyContent|File,start=ta.selectionStart,end=ta.selectionEnd){
      const source=ta.value;
      const ids=new Set(currentState?.sections.map(s=>s.id));
      ta.readOnly=true;
      void runAction(async()=>{
        const content:BodyContent=value instanceof File
          ?{kind:'image',data:new Uint8Array(await value.arrayBuffer())}:value;
        const res=await api.edit({action:'body',section,block,source,start,end,content});
        if(res.ok){
          const target=res.state.sections.find(s=>!ids.has(s.id));
          if(target)nextFocusTarget={draftKey:'title:'+target.id,caretOffset:target.titleText.length};
          else {
            const blocks=res.state.sections.find(s=>s.id===section)?.blocks;
            const index=currentState?.sections.find(s=>s.id===section)?.blocks.findIndex(b=>b.id===block)??-1;
            const pos=index+Number(start>0);
            if(content.kind==='code'&&blocks?.[pos])nextFocusTarget={draftKey:'code:'+blocks[pos]!.id,caretOffset:content.code.length};
            else if(end<source.length&&blocks?.[pos+1])nextFocusTarget={draftKey:'blk:'+blocks[pos+1]!.id,caretOffset:0};
          }
        }
        return res;
      }).catch(()=>tip('Could not insert clipboard content.')).finally(()=>{ta.readOnly=false});
    }
    wireSlash(ta,section,block,level=>insert({kind:'heading',level,title:''}));
    ta.addEventListener('keydown',e=>{
      if(e.isComposing||e.shiftKey||e.ctrlKey||e.altKey||ta.readOnly||ta.selectionStart!==ta.selectionEnd)return;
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
  function draftFocus(input:HTMLInputElement|HTMLTextAreaElement,section:string,block:string|null) {
    input.onfocus=()=>{document.querySelectorAll('.picked').forEach(n=>n.classList.remove('picked'));lastHost=input;selectedBlockId=block;selectCard(section)};
    input.addEventListener('keydown',e=>{
      if(!(e instanceof KeyboardEvent)||e.isComposing)return;
      if(e.key==='Escape')input.blur();
      if(e.ctrlKey&&e.altKey&&e.code==='KeyR'&&input instanceof HTMLTextAreaElement){
        e.preventDefault();equationPicker(input);return;
      }
      if(e.altKey&&e.code==='Equal'){e.preventDefault();formula(section,input)}
      if(e.key==='Enter'&&!e.shiftKey&&input instanceof HTMLInputElement){
        e.preventDefault();addTag('tag-paragraph',section);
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
  const shortcuts=()=>showPanel('Keyboard Shortcuts',pick(
    '<p>Type / to find a tag. Ctrl+drag to copy blocks or headings.</p><p>Click a heading or paragraph to edit. Select text to format it with the toolbar or shortcuts. Click outside to preview. Use $A_0$ for inline math.</p><p>Ctrl + 0 Reset document zoom to 100%<br>Ctrl + F Find and replace<br>Ctrl + B Bold · Ctrl + U Underline · Ctrl + I Italic<br>Ctrl + Shift + = Superscript · Ctrl + = Subscript<br>Alt, H, 4 Strikethrough · Ctrl + Shift + X also works<br>Ctrl + Shift + C Text color · Ctrl + Shift + H Highlight<br>Ctrl + K Search project<br>Alt + = Insert equation<br>Ctrl + Alt + R Insert equation reference in text or conclusion<br>Type $$equation$$ on its own line and press Enter. Enable Number equation in Properties. Click a reference to jump to its equation.<br>Ctrl + Z Undo<br>Ctrl + Y or Ctrl + Shift + Z Redo<br>Ctrl + S Save all pending edits and properties<br>Ctrl + V Paste an image, Excel or Markdown table, $$equation$$ or fenced code in a paragraph<br>Delete Remove selection</p><p>Type 1. followed by a space for a numbered list. Press Enter for the next item, or Enter on an empty item to finish.</p><p>Start a paragraph line with #, ##, ### or #### and press Space or Enter to create a heading.</p><p>Type <code>&#96;&#96;&#96;python</code> in an empty paragraph and press Enter to start code. Type <code>&#96;&#96;&#96;</code> on a new line to finish. Click the colored bar to select a heading or block. Ctrl+click toggles tags. Shift+click selects a range. Ctrl+C copies, Ctrl+X prepares a move, Ctrl+V pastes after the selected tag. Headings include their contents. Esc cancels a pending move. Press Delete to remove selected tags together. Use Undo in the deletion notice to restore them, or Esc to clear the selection. Right-click a tag for actions. Click its right margin to select or drag there to move. Right-click an image or its Home preview and choose Save image as… to save the original file. Drag Image into a section and press Ctrl+V to paste a screenshot, or Esc to cancel.</p><p>Drag a heading, its colored bar or its outline row. The blue line shows the insertion point. Collapse a heading before dragging to move its contents with it. Right-click a block to save adjacent blocks as a tag group.</p>',
    '<p>输入 / 可快速查找并插入标签；按住 Ctrl 拖动可复制内容块或标题。</p><p>点击标题或正文即可编辑，选中文字可通过工具栏或快捷键设置格式，点击空白处返回预览；行内公式使用 $A_0$。</p><p>Ctrl + 0 恢复 100% 缩放<br>Ctrl + F 当前文档查找与替换<br>Ctrl + B 加粗 · Ctrl + U 下划线 · Ctrl + I 斜体<br>Ctrl + Shift + = 上标 · Ctrl + = 下标<br>依次按 Alt、H、4 删除线（也支持 Ctrl + Shift + X）<br>Ctrl + Shift + C 文字颜色 · Ctrl + Shift + H 高亮背景<br>Ctrl + K 搜索整个项目<br>Alt + = 插入公式<br>Ctrl + Alt + R 在正文或结论中插入公式引用<br>单独一行输入 $$公式$$ 并按 Enter 可创建独立公式；在属性中开启“显示公式编号”后，点击引用即可跳转。<br>Ctrl + Z 撤销<br>Ctrl + Y 或 Ctrl + Shift + Z 重做<br>Ctrl + S 保存所有待提交编辑与属性<br>Ctrl + V 在正文中粘贴图片、Excel/Markdown 表格、$$公式$$ 或代码块<br>Delete 删除选中内容</p><p>输入 “1. ” 创建有序列表，按 Enter 续号，空项按 Enter 结束。</p><p>行首输入 #、##、### 或 #### 后按空格或 Enter 可直接创建对应级别标题。</p><p>空段落输入 <code>&#96;&#96;&#96;python</code> 并按 Enter 可创建代码块。点击左侧色条或右侧空白区可选中/拖动标题或内容块；支持 Ctrl 多选、Shift 连选，Ctrl+C 复制、Ctrl+X 剪切移动、Ctrl+V 粘贴到选中项之后，Esc 取消剪切或清除选中。右键图片或首页封面可选择“另存原图…”。</p><p>拖动标题、色条或大纲项时蓝线指示插入位置；先折叠标题再拖动可连同子内容一起移动。右键内容块可将相邻块保存为标签组。</p>',
  ));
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
        selectedSectionId=null;selectedBlockId=null;lastHost=null;tagFilter.clear();extraStatusNote='';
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
          'Use <code>$...$</code> for inline equations inside text, headings or tables, and <code>$$...$$</code> (or the Math tag / <code>Alt+=</code>) for display equations. Click Copy to copy any TeX snippet.',
          '正文、标题或表格中使用 <code>$...$</code> 输入行内公式；独立公式可使用 <code>$$...$$</code>、Math 标签或快捷键 <code>Alt+=</code>。点击“复制”可直接复制对应代码。'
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
            try{katexApi.render(it.tex,sym,{displayMode:false,strict:'ignore',trust:false,throwOnError:false})}catch{sym.textContent=it.tex}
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
          try{katexApi.render(it.tex,preview,{displayMode:!!it.display,strict:'ignore',trust:false,throwOnError:false})}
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
          [t('Keyboard Shortcuts'),shortcuts],
          [t('Markdown Math Reference'),openMathReference],
        ],child);
      });
    }
    placeMenu(menu,rect.right-menu.offsetWidth,rect.bottom+5);
  });
  dropdown(el('save-menu'),[['Save',()=>el('btn-save').click()],['Save as Template…',saveTemplate]]);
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
  closePanel.onclick=()=>details.querySelector('#doc-fields')?void finishProperties():panel.close();
  panel.addEventListener('cancel',event=>{
    if(details.querySelector('#doc-fields')){event.preventDefault();void finishProperties()}
  });
  panel.addEventListener('keydown',event=>{
    if(event.ctrlKey&&event.key.toLowerCase()==='s'&&details.querySelector('#doc-fields')){
      event.preventDefault();void updateWorkspace(()=>api.saveNow());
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
    el(a).onclick=()=>show(true);el(b).onclick=()=>show(false);
  }
  tabs('outline-tab','files-tab','outline-list','files-list');
  tabs('tools-tab','properties-tab','toolbox-list','properties');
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
        selectedTags().forEach(node=>node.classList.remove('picked'));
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
      document.querySelectorAll('.picked').forEach(node=>node.classList.remove('picked'));
      if((e.target as Element).closest('#doc-view'))(e.target as HTMLElement).blur();
    }
    if(e.ctrlKey&&!e.altKey&&currentState?.layout.activeView==='document'&&
       ((!e.shiftKey&&e.key.toLowerCase()==='y')||(e.shiftKey&&e.key.toLowerCase()==='z'))){
      if(isBrowseMode()){e.preventDefault();return}
      if(isTextField()&&!isDocumentField())return;
      e.preventDefault();redo();return;
    }
    if(e.ctrlKey&&!e.shiftKey&&e.key.toLowerCase()==='z'&&currentState?.layout.activeView==='document'&&
       !(e.target as Element).closest('input:not([type=checkbox]),textarea,[contenteditable]')){
      e.preventDefault();if(!isBrowseMode())void runAction(()=>api.undo());
    }
    if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();void openFind(true)}
    if(e.ctrlKey&&e.key.toLowerCase()==='f'&&currentState?.layout.activeView==='home'){e.preventDefault();void openFind(true)}
    if(e.ctrlKey&&e.key.toLowerCase()==='s'){
      e.preventDefault();
      if(!isBrowseMode())el('btn-save').click();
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

  document.addEventListener('keydown',event=>{
    if(!contextMenuEl||contextMenuEl.hidden||event.isComposing)return;
    if(event.key==='Tab'){hideContextMenu();return}
    if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
    event.preventDefault();event.stopImmediatePropagation();
    const current=document.activeElement;
    const menu=current?.closest<HTMLElement>('.context')??contextMenuEl;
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
  },true);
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
        else if(field&&document.activeElement===field&&document.queryCommandEnabled('undo'))document.execCommand('undo');
        else void runAction(()=>api.undo());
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
      selectedBlockId=blockId??null;selectCard(sectionId);
      if(node&&!node.classList.contains('picked'))pickTag(node,sectionId,blockId);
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
    const addDelete=()=>action(multi?'Delete Selected Tags':block?'Delete Block':'Delete Section',
      ()=>void removeTags(multi?selected:[node])).classList.add('menu-break');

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
    action('Copy'+noun,()=>void tagCommand('copy'),transfer);
    action('Cut'+noun,()=>void tagCommand('cut'),transfer);
    action('Paste Here',()=>void tagCommand('paste',node),transfer).disabled=!currentState?.tagClipboard;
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
        action(pick('Edit '+labelFor(record.type),'编辑 '+labelFor(record.type)),()=>recordForm(sectionId,record,undefined,block));
        const path=record.fields.Path||record.fields.Result;
        if(path)more.push(['Copy Path',()=>void copyText(path)]);
        if(block.versions?.length)more.push([pick('Versions ('+block.versions.length+')','历史版本 ('+block.versions.length+')'),()=>scriptVersions(block)]);
        if(record.type==='pvt'&&record.fields.Results)more.push(['Copy Results',()=>void copyText(record.fields.Results!)]);
      }else if(block?.kind==='math'){
        action('Edit Equation',()=>formula(sectionId,null,undefined,{id:block.id,tex:block.tex??'',numbered:block.tags.numberEquation}));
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
      if(media?.alignmentBar)branch(action('Alignment',()=>{}),child=>media.alignmentBar!(child,true));
      if(media){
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
    if(currentState?.canRedo&&!pendingDraftFlushes.size)void runAction(()=>api.redo());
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
      const block=selectedBlockId,section=selectedSectionId;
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
  // Autosave runs after the edit IPC has returned. Refresh only the save indicator.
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
    indicator.textContent=failed?pick('Save Failed','保存失败'):pending?pick('Saving…','保存中…'):
      state.activeProjectId?t('Saved'):t('Ready');
    if(failed){
      const message=(saveFailure?.project===state.activeProjectId&&saveFailure?.message)||state.lastError||
        t('Save failed. Press Ctrl+S to retry.');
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
    if (statusBarEl) {
      const s = state.statusBar;
      const browsePill=state.layout.activeView==='document'&&browseMode?'<span class="browse-pill">'+esc(t('Browse Mode'))+'</span>':'';
      statusBarEl.innerHTML='<span id="save-indicator" aria-live="polite"></span>'+browsePill+'<span class="export-status">'+esc(extraStatusNote.split(':')[0]??'')+'</span><span class="space"></span>'+
        (state.layout.activeView==='home'?t('Project Home'):pick(s.sectionCount+' sections '+s.blockCount+' blocks',s.sectionCount+' 个章节 · '+s.blockCount+' 个块'));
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
    el(kind==='color'?'ink':'shade').style.setProperty('--paint',color);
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
  function palette(tool:HTMLElement,kind:Paint,apply:(value:string)=>void){
      paintOptions.replaceChildren();
      paintOptions.setAttribute('aria-label',tool.getAttribute('aria-label')+' options');
      for(const [name,value] of standardColors){
        const label=t(name);
        const option=button(paintOptions,'',()=>{
          paintOptions.hidePopover();
          setPaint(kind,value);persist('paint-'+kind,value);
          apply(value);
        },'',label);
        option.setAttribute('aria-label',label);
        option.setAttribute('aria-pressed',String(value===(tool.style.getPropertyValue('--paint')||paints[kind])));
        option.style.setProperty('--paint',value);
      }
      paintOptions.onmousedown=e=>e.preventDefault();
      if(!paintOptions.matches(':popover-open'))paintOptions.showPopover();
      const rect=tool.getBoundingClientRect();
      paintOptions.style.left=Math.max(6,Math.min(innerWidth-paintOptions.offsetWidth-6,
        rect.left+(rect.width-paintOptions.offsetWidth)/2))+'px';
      paintOptions.style.top=(rect.bottom+6)+'px';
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
    centerText.setAttribute('aria-pressed',String(field.style.textAlign==='center'));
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
      const first=marks[0];
      const mixed=marks.some(m=>m!==first);
      btn.setAttribute('aria-pressed',mixed?'mixed':String(!!first));
      if(paint)btn.style.setProperty('--paint',!mixed&&first?first.split(':')[1]!:paints[kind]);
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
  centerText.onclick=()=>void formatText('center');
  async function formatText(format:Format|'center',size?:number,chosen?:string){
    if(isBrowseMode())return;
    rememberSelection();
    const range=selection;
    if(!range)return;
    const active=formatButtons.find(btn=>btn.dataset.format===format)?.getAttribute('aria-pressed')==='true';
    const color=format==='color'||format==='background'?chosen??(active?undefined:paints[format]):undefined;
    if(!await draftsReady())return;
    const section=document.activeElement?.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    const res=format==='center'
      ?section&&'block' in range?await api.edit({action:'centerText',section,block:range.block}):null
      :await api.edit({action:'format',...range,format,color,size});
    if(!res)return;
    if(!res.ok){tip(res.message||'Select text first.');return}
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
  function closeFind(restore=true){
    cancelJump();
    searchVersion++;
    el('search').setAttribute('aria-expanded','false');
    el('results').replaceChildren();
    findPanel.hidden=true;
    CSS.highlights.delete('adc-match');CSS.highlights.delete('adc-active');
    restoreCells();
    if(restore)restoreSearchLayout();else searchLayout=undefined;
    matches=[];activeMatch=0;
  }
  // Leave modal cancellation to the native dialog (including select menus).
  // Consume Escape before editor shortcuts can also cancel an underlying layer.
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.isComposing||event.defaultPrevented||document.querySelector('dialog[open]'))return;
    const notice=el('notice');
    if(paintOptions.matches(':popover-open'))paintOptions.hidePopover();
    else if(contextMenuEl&&!contextMenuEl.hidden){
      const owner=menuOwner;
      hideContextMenu();owner?.focus({preventScroll:true});
    }else if(closeQuickTags)closeQuickTags();
    else if(!findPanel.hidden)closeFind();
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
  function expandPath(card:HTMLElement){
    let level=Number(card.dataset.level);
    for(let cur:Element|null=card;cur;cur=cur.previousElementSibling){
      if(cur instanceof HTMLElement&&Number(cur.dataset.level)<=level){
        folded.delete(cur.dataset.section!);level=Number(cur.dataset.level)-1;
      }
    }
    tagFilter.clear();applyFold();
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
  async function openFind(project=false){
    TableEditing.clear();
    const field=document.activeElement;
    if(field instanceof HTMLTextAreaElement||field instanceof HTMLInputElement){
      const selected=field.value.slice(field.selectionStart??0,field.selectionEnd??0);
      if(selected&&!selected.includes('\n')&&!findPanel.contains(field))query.value=selected;
    }
    if(!await draftsReady())return;
    clearFormat();closeFind();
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
  el('find-close').onclick=()=>closeFind();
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
    if(!formatBar.hidden&&!e.ctrlKey&&!e.metaKey){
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
    if(!e.ctrlKey||e.altKey)return;
    if(key==='0'&&!e.shiftKey&&!e.metaKey){
      e.preventDefault();
      if(wheelPreview)clearWheelPreview();
      changeZoom(100);return;
    }
    if(key==='f'){e.preventDefault();void openFind();return}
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
    return {ok:true,state:{...base,sections,documents,projects,statusBar:result.statusBar,lastError:null,canRedo:false}};
  }
  function wireImeDraftInput(
    el: HTMLInputElement | HTMLTextAreaElement,
    draftKey: string,
    initialValue: string,
    commitFn: (val: string) => Promise<DesktopCommandResultLike>,
    onSilentCommit?: (state: DesktopViewStateLike) => void,
  ): void {
    el.dataset.draftKey = draftKey;
    if(onSilentCommit&&el.matches('.adcn-textarea,.adcn-title-input'))refreshFormat.set(el,onSilentCommit);
    let previousText=initialValue,previousCaret=initialValue.length;
    el.addEventListener('beforeinput',()=>{
      previousText=el.value;
      previousCaret=el.selectionEnd??el.value.length;
    });
    el.addEventListener('input',event=>{
      if(!replayingText){
        const type=(event as InputEvent).inputType;
        if(type==='historyUndo'&&previousText!==el.value){
          textRedos.push({key:draftKey,before:el.value,after:previousText,caret:previousCaret});
        }else if(type==='historyRedo'&&textRedos.at(-1)?.key===draftKey)textRedos.pop();
        else textRedos.length=0;
      }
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
        const res = await commitFn(sent);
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

    const scheduleIdleSave = (): void => {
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
      }, 1200);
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
    el.addEventListener('input', () => {
      if (!isComposing) {
        const clean=!pendingDraftFlushes.size;
        pendingDraftFlushes.set(draftKey, flush);
        if(clean&&currentState)updateChromeFromState(currentState);
        scheduleIdleSave();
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
  }

  let rangeAnchor:HTMLElement|null=null;
  const tagNodes=()=>Array.from(document.querySelectorAll<HTMLElement>('#doc-view .adcn-section-card:not(.preamble),#doc-view .adcn-block-item'));
  const tagId=(node:HTMLElement)=>node.dataset.block??node.dataset.section!;
  const selectedTags=()=>tagNodes().filter(node=>node.classList.contains('picked'));
  function syncOutlineSelection(){
    const ids=new Set(selectedTags().filter(n=>!n.dataset.block).map(tagId));
    document.querySelectorAll<HTMLElement>('.adcn-outline-item').forEach(n=>n.classList.toggle('picked',ids.has(n.dataset.section!)));
  }
  function selectTag(event:MouseEvent,node:HTMLElement,section:string,block?:string){
    window.getSelection()?.removeAllRanges();
    event.stopPropagation();
    const picked=selectedTags();
    if(event.shiftKey&&rangeAnchor?.isConnected&&picked.length){
      const anchor=rangeAnchor;
      const nodes=tagNodes().filter(n=>!n.closest('[hidden]')&&
        (!!anchor.dataset.block!==!!block||!!n.dataset.block===!!block));
      const a=nodes.indexOf(anchor),b=nodes.indexOf(node);
      if(a>=0&&b>=0){
        if(!event.ctrlKey)picked.forEach(n=>n.classList.remove('picked'));
        nodes.slice(Math.min(a,b),Math.max(a,b)+1).forEach(n=>n.classList.add('picked'));
      }else pickTag(node,section,block);
    }else if(event.ctrlKey||event.metaKey){
      node.classList.toggle('picked');rangeAnchor=node;
    }else pickTag(node,section,block);
    lastHost=null;selectedBlockId=block??null;selectCard(section);
    syncOutlineSelection();
    const count=selectedTags().length;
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
    if(transferring||isBrowseMode())return;
    const picked=selectedTags();
    const ids=picked.map(tagId);
    const doc=currentState?.activeDocumentId;
    const anchor=target??picked.at(-1);
    const at=anchor?.closest<HTMLElement>('.adcn-section-card')?.dataset.section??currentState?.sections.at(-1)?.id;
    const after=anchor?.dataset.block;
    transferring=true;
    try{
      if(!await draftsReady()||doc!==currentState?.activeDocumentId)return;
      const res=await api.edit(command==='paste'?{action:'pasteTags',at,after}:
        command==='cancel'?{action:'cancelCut'}:{action:'collectTags',ids,cut:command==='cut'});
      if(!res.ok){tip(res.message??'Cannot transfer tags.');return}
      if(command==='paste'){
        (document.activeElement as HTMLElement)?.blur();
        renderState(res.state);
        selectInserted(res.insertedTags);
        tip('Tags pasted · Ctrl+Z to undo');
      }else{
        currentState=res.state;paintClipboard();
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
    if(isBrowseMode()||event.isComposing||event.altKey||document.querySelector('dialog[open]')||currentState?.layout.activeView!=='document')return;
    if((event.target as Element).closest('input,textarea,select,[contenteditable],.image-slot,#find-panel'))return;
    if(event.key==='Escape'&&currentState.tagClipboard?.cut){void tagCommand('cancel');return}
    if(!event.ctrlKey||event.shiftKey)return;
    const key=event.key.toLowerCase();
    if(key==='v'&&currentState.tagClipboard){
      event.preventDefault();if(!event.repeat)void tagCommand('paste');
    }else if((key==='c'||key==='x')&&selectedTags().length&&!window.getSelection()?.toString()){
      event.preventDefault();if(!event.repeat)void tagCommand(key==='c'?'copy':'cut');
    }
  });
  function selectInserted(ids?:string[]){
    const inserted=new Set(ids);
    const nodes=tagNodes().filter(node=>inserted.has(tagId(node)));
    nodes.forEach(node=>node.classList.add('picked'));
    syncOutlineSelection();
    const first=nodes[0];
    if(first){
      rangeAnchor=first;
      const card=first.closest<HTMLElement>('.adcn-section-card')!;
      expandPath(card);selectedBlockId=first.dataset.block??null;selectCard(card.dataset.section!);
      first.scrollIntoView({block:'nearest'});
    }
  }

  async function dropBlocks(ids:string[],section:string,index:number,copy:boolean){
    if(isBrowseMode())return;
    const doc=currentState?.activeDocumentId;
    if(!await draftsReady()||doc!==currentState?.activeDocumentId)return;
    const result=await api.edit({action:'dragBlocks',ids,section,index,copy});
    if(!result.ok){tip(result.message??'Cannot drop here.');return}
    if(doc!==currentState?.activeDocumentId)return;
    renderState(result.state);
    selectInserted(result.insertedTags);
  }

  function pickTag(node:HTMLElement,section:string,block?:string){
    rangeAnchor=node;
    document.querySelectorAll('.picked').forEach(item=>item.classList.remove('picked'));
    node.classList.add('picked');
    lastHost=null;
    selectedBlockId=block??null;
    selectCard(section);
  }

  function addSelectionBar(node:HTMLElement,section:string,block?:string){
    const label=block?pick('Select block','选择内容块'):pick('Select heading and its contents','选择标题及其内容');
    const bar=button(node,'',()=>{},'tag-bar',label+pick(' · Ctrl+click to toggle · Shift+click for range · Delete to remove',' · Ctrl 点击多选 · Shift 连选 · Delete 删除'));
    bar.setAttribute('aria-label',label);
    bar.onclick=event=>selectTag(event,node,section,block);
    bar.title+=pick(' · Drag to move · Ctrl+drag to copy',' · 拖动移动 · Ctrl+拖动复制');
    const gutter=document.createElement('span');
    gutter.className='tag-gutter';
    gutter.setAttribute('aria-hidden','true');
    gutter.onclick=bar.onclick;
    node.append(gutter);
    for(const target of [bar,gutter])wireSheetDrag(target,block?'block':'heading',block??section);
  }

  function focusInserted(field:HTMLElement){
    const pane=el('pane-center').getBoundingClientRect();
    const row=field.closest('.adcn-block-item,.adcn-section-card')??field;
    const top=row.getBoundingClientRect().top;
    // Never jump to a distant insertion in a previously selected section.
    if(top<pane.top-60||top>pane.bottom+90)return;
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'nearest',inline:'nearest'});
  }

  // Keep every tag, ID and drop target in the document. Defer only the bulky
  // KaTeX subtree, which has no editable fields or searchable body text.
  const formulaHtml=new Map<string,string>();
  function equationHtml(b:ViewBlock){
    const wrap=autoWrap;
    if(b.html&&wrap===(b.tags.wrapEquation!==false))return b.html;
    const raw=b.tex??'';
    const key=(wrap?'W:':'')+raw;
    const hit=formulaHtml.get(key);
    if(hit)return hit;
    const katex=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
    const renderOne=(tex:string)=>katex.renderToString(tex,{displayMode:true,output:'htmlAndMathml',
      strict:'ignore',trust:false,throwOnError:true,maxExpand:500,maxSize:25});
    try{
      // Render with KaTeX HTML+MathML (matching Edit equation, small docs and PDF)
      // so big operators (\sum, \int, etc.) and spacing stay identical everywhere.
      let html:string;
      if(wrap){
        const wrapped=MathWrap.wrap(raw);
        try{html=renderOne(wrapped)}catch{html=renderOne(raw)}
      }else{
        html=renderOne(raw);
      }
      if(html.length<65536){
        if(formulaHtml.size>=48)formulaHtml.delete(formulaHtml.keys().next().value!);
        formulaHtml.set(key,html);
      }
      return html;
    }catch{return '<span class="math-error">'+esc(raw)+'</span>'}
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
      if(!node.isConnected||spread)continue;
      if(entry.isIntersecting)mountMath(node);else releaseMath(node);
    }
  },{root:el('pane-center'),rootMargin:'900px 0px'});
  type SectionView=DesktopViewStateLike['sections'][number];
  type HeadingView=Omit<SectionView,'blocks'>;
  const renderedHeadings=new WeakMap<HTMLElement,HeadingView>();
  const renderedBlocks=new WeakMap<HTMLElement,ViewBlock>();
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
    if(node){renderedHeadings.delete(node);renderedBlocks.delete(node)}
  },true);
  function createSectionCard(sec:HeadingView){
    const card = document.createElement('section');
    card.className = `adcn-section-card${sec.id === selectedSectionId ? ' selected' : ''}`;
    card.dataset.section=sec.id;
    card.dataset.level=String(sec.level);
    card.style.setProperty('--tone',tones[sec.level-1]!);
    card.addEventListener('click',event=>{
      if(!(event.ctrlKey||event.shiftKey))return;
      const target=event.target as Element;
      const block=target.closest<HTMLElement>('.adcn-block-item');
      if(block&&!target.closest('input,textarea,button,select,a,[data-address],.tag-gutter')){
        event.preventDefault();event.stopImmediatePropagation();
        selectTag(event,block,sec.id,block.dataset.block);
      }
    },true);
    card.onclick=event=>{
      const target=event.target as Element;
      const block=target.closest<HTMLElement>('.adcn-block-item');
      if(!block&&target.closest('button,input,textarea'))return;
      document.querySelectorAll('.picked').forEach(n=>n.classList.remove('picked'));
      if(block){
        if(!target.closest('button,input,textarea,.adcn-rich-preview,[data-address]'))block.classList.add('picked');
        event.stopPropagation();
      }else if(!target.closest('.adcn-title-preview'))card.classList.add('picked');
      selectedBlockId=block?.dataset.block??null;
      selectCard(sec.id);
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
      const rows=Array.from(card.querySelectorAll<HTMLElement>('.adcn-block-item'));
      const index=ev.dataTransfer?.getData('application/x-adc-append')==='1'?rows.length:insertionIndex(rows,ev.clientX,ev.clientY);
      if(moved){
        const raw=ev.dataTransfer?.getData('application/x-adc-selection');
        let ids:string[]=[moved];
        if(raw){
          try{ids=JSON.parse(raw)}catch{return}
          if(!Array.isArray(ids)||!ids.includes(moved)||ids.some(id=>typeof id!=='string'))return;
        }
        void dropBlocks(ids,sec.id,index,ev.ctrlKey);
      }else if(tagId)addTag(tagId,sec.id,host,index);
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
    draftFocus(titleInput,sec.id,null);
    titlePreview.onclick=e=>{
      if((e.target as Element).closest('.adcn-section-num')||isBrowseMode())return;
      positionCaret(titleInput,titlePreview,e.clientX,e.clientY);titleInput.focus();
    };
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
      blkEl.className = `adcn-block-item ${blk.kind}${blk.id === selectedBlockId ? ' selected' : ''}`;
      blkEl.dataset.block=blk.id;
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
      }else if(blk.record)recordView(blkEl,sectionId,blk);
      else if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
        const field = blk.kind === 'paragraph' ? 'body' : 'conclusion';

        const preview = document.createElement('div');
        preview.className = 'adcn-rich-preview';
        preview.innerHTML = blk.html || '<span style="color:#94a3b8">(Empty)</span>';

        const ta = document.createElement('textarea');
        ta.className = 'adcn-textarea';
        ta.value = blk.text;
        const align=(block:ViewBlock)=>{ta.style.textAlign=preview.style.textAlign=block.alignment==='center'?'center':''};
        align(blk);
        ta.placeholder = blk.kind === 'conclusion' ? 'Enter a conclusion...' : 'Enter text, e.g. Gain $A_0$...';
        if(blk.formatRuns)formatsByField.set(ta,blk.formatRuns);
        wireImeDraftInput(
          ta,
          `blk:${blk.id}`,
          blk.text,
          (val) => commitDraft(documentId,sectionId,blk.id,field,val),
          (nextState) => {
            const nextSec = nextState.sections.find((s) => s.id === sectionId);
            const nextBlk = nextSec?.blocks.find((b) => b.id === blk.id);
            if (nextBlk) {
              align(nextBlk);
              formatsByField.set(ta,nextBlk.formatRuns??[]);
              preview.innerHTML = nextBlk.html || '<span style="color:#94a3b8">(Empty)</span>';
            }
          },
        );
        draftFocus(ta,sectionId,blk.id);
        if(blk.kind==='paragraph')wireParagraph(ta,sectionId,blk.id);
        else wireSlash(ta,sectionId,blk.id);
        wireOrderedList(ta);
        preview.oncontextmenu=ev=>{if(!isBrowseMode())positionCaret(ta,preview,ev.clientX,ev.clientY)};
        preview.onclick=e=>{
          const link=(e.target as Element).closest<HTMLElement>('.eq-ref');
          if(link){followEquation(e,link);return}
          if(isBrowseMode())return;
          const selected=window.getSelection();
          if(selected?.rangeCount&&!selected.isCollapsed){
            const span=selected.getRangeAt(0);
            if(!preview.contains(span.commonAncestorContainer))return;
            const start=sourceOffset(preview,span.startContainer,span.startOffset);
            const end=sourceOffset(preview,span.endContainer,span.endOffset);
            ta.focus({preventScroll:true});ta.setSelectionRange(start,end);rememberSelection();
          }else {positionCaret(ta,preview,e.clientX,e.clientY);ta.focus()}
        };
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
        wireImeDraftInput(area,'code:'+blk.id,blk.text,code=>api.edit({action:'code',section:sectionId,block:blk.id,code,language:lang.value as Language}));
        lang.onchange=()=>{if(!isBrowseMode())void runAction(()=>api.edit({action:'code',section:sectionId,block:blk.id,code:area.value,language:lang.value as Language}))};
        area.oninput=paint;area.onscroll=()=>{pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft};
        area.onfocus=()=>{selectedBlockId=blk.id;selectCard(sectionId);lastHost=null};
        area.onpaste=e=>{e.stopPropagation();if(isBrowseMode())e.preventDefault()};
        area.onkeydown=e=>{
          if(isBrowseMode())return;
          if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();document.execCommand('insertText',false,'    ')}
          if(e.key==='Enter'&&!e.isComposing&&area.selectionStart===area.value.length&&/(^|\n)\x60{3}$/.test(area.value)){
            e.preventDefault();area.value=area.value.slice(0,-3);area.dispatchEvent(new Event('input'));
            addTag('tag-paragraph',sectionId,null,Array.from(blkEl.parentElement!.querySelectorAll('.adcn-block-item')).indexOf(blkEl)+1);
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
        const covered=new Set<string>();
        let crossHeader=false;
        for(const [key,span] of Object.entries(blk.spans??{})){
          const [r,c]=key.split(':').map(Number) as [number,number];
          if(r===-1&&span.rows>1)crossHeader=true;
          for(let y=r;y<Math.min(blk.rows.length,r+span.rows);y++)
            for(let x=c;x<Math.min(blk.headers.length,c+span.cols);x++)
              if(y!==r||x!==c)covered.add(y+':'+x);
        }
        const computed=new Map<string,(b:ViewBlock)=>void>();
        function cellEditor(tr:HTMLTableRowElement,text:string,row:number,col:number){
          const key=row+':'+col;
          if(covered.has(key))return;
          const parent=document.createElement(row===-1?'th':'td');
          tr.append(parent);
          parent.dataset.address=key;parent.dataset.row=String(row);parent.dataset.col=String(col);
          const span=blk.spans?.[key];
          if(span){parent.rowSpan=span.rows;parent.colSpan=span.cols}
          const style=blk.cellStyles?.[key];
          if(style){
            if(style.borders!==undefined){
              parent.style.borderStyle=[1,2,4,8].map(bit=>style.borders!&bit?'solid':'none').join(' ');
            }
            if(style.fill)parent.style.backgroundColor=style.fill;
            if(style.color)parent.style.color=style.color;
            if(style.align)parent.style.textAlign=style.align;
            if(style.size)parent.style.fontSize=style.size+'px';
            if(style.bold!==undefined)parent.style.fontWeight=style.bold?'700':'400';
            if(style.italic)parent.style.fontStyle='italic';
            parent.style.textDecoration=[style.underline?'underline':'',style.strike?'line-through':''].join(' ').trim();
          }
          const input=document.createElement('textarea');
          input.rows=1;
          input.className=row<0?'table-header-input':'adcn-table-cell-input';
          input.value=text;
          input.setAttribute('aria-label',row<0?'Header '+(col+1):'Row '+(row+1)+', column '+(col+1));
          parent.append(input);
          const preview=(b:ViewBlock)=>{
            const html=b.cellMath?.[key],result=b.computed?.display[key];
            parent.style.backgroundColor=b.computed?.fills[key]??style?.fill??'';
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
          preview(blk);
          if(text.startsWith('=')||style?.rule)computed.set(key,preview);
          wireImeDraftInput(input,'cell:'+blk.id+':'+key,text,
            val=>api.updateTableCellText(blk.id,row,col,val),
            next=>{
              const updated=next.sections.find(s=>s.id===sectionId)?.blocks.find(b=>b.id===blk.id);
              if(!updated?.computed)return;
              preview(updated);
              if(input.value.startsWith('=')||style?.rule)computed.set(key,preview);else computed.delete(key);
              computed.forEach((paint,k)=>{if(k!==key)paint(updated)});
              TableEditing.update(table,updated.computed);
            });
        }
        blk.headers.forEach((title,c)=>cellEditor(trH,title,-1,c));
        const tbody = document.createElement('tbody');
        if(crossHeader)tbody.append(trH);
        else{thead.append(trH);table.append(thead)}
        blk.rows.forEach((row,i)=>{
          const tr=document.createElement('tr');
          row.forEach((cell,j)=>cellEditor(tr,cell.text,i,j));
          tbody.append(tr);
        });
        table.append(tbody);
        wireMedia(blkEl,sectionId,blk,table);
        TableEditing.mount(table,{
          axes:!!blk.tags.showCoordinates,readOnly:()=>isDocReadOnly(),data:blk.computed!,tip,show:showPanel,
          styles:blk.cellStyles,paints,palette,popup,branch,place:placeMenu,history:menuHistory,fit:()=>mediaControls.get(blkEl)?.fit?.(),
          fitMenu:trigger=>mediaControls.get(blkEl)?.fitMenu?.(trigger),
          commit:async(keys,change)=>{
            if(!await draftsReady()||!blkEl.isConnected)return;
            const res=await api.edit({action:'cells',block:blk.id,section:sectionId,keys,change});
            if(!res.ok){tip(res.message||'Could not update cells.');return}
            if(!blkEl.isConnected||currentState?.activeDocumentId!==documentId)return;
            const section=res.state.sections.find(s=>s.id===sectionId);
            const next=section?.blocks.find(b=>b.id===blk.id);
            if(!section||!next){renderState(res.state);return}
            // Keep the surrounding document and measured math heights intact.
            const pane=el('pane-center'),props=el('pane-right');
            const top=pane.scrollTop,left=pane.scrollLeft,propsTop=props.scrollTop;
            const x=blkEl.querySelector('.size-viewport')!.scrollLeft;
            currentState=res.state;textRedos.length=0;
            const updated=createBlock(section,next,documentId,new Map(),false);
            TableEditing.clear();
            blkEl.replaceWith(updated);
            updated.querySelector('.size-viewport')!.scrollLeft=x;
            if(selectedBlockId===blk.id)selectCard(section.id);
            TableEditing.restore(updated.querySelector<HTMLTableElement>('.adcn-table')!,keys);
            updateChromeFromState(res.state);
            if(change.op!=='style'&&change.op!=='borders'&&change.op!=='resetColor'&&change.op!=='rule')updateCount();
            if(!findPanel.hidden)scan(false);
            pane.scrollTop=top;pane.scrollLeft=left;props.scrollTop=propsTop;
          }
        });
      } else {
        if (blk.kind === 'image') {
          const existing=loadedImages.get(blk.id);
          if(existing)wireMedia(blkEl,sectionId,blk,existing);
          else {
            const message=document.createElement('span');message.className='image-loading';message.textContent=t('Loading image…');blkEl.append(message);
            void loadImage(blkEl,documentId,blk.id,img=>{
              message.remove();wireMedia(blkEl,sectionId,blk,img);
              if(selectedBlockId===blk.id)selectCard(sectionId);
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
          content.innerHTML=blk.html;
          blkEl.append(content);
        } else blkEl.innerHTML = blk.html;
        if(blk.kind==='math'){
          if(blk.equationNumber){
            const number=document.createElement('span');
            number.className='eq-number';number.textContent='('+blk.equationNumber+')';
            blkEl.append(number);
          }
          const edit=()=>formula(sectionId,null,undefined,{id:blk.id,tex:blk.tex??'',numbered:blk.tags.numberEquation});
          blkEl.ondblclick=e=>{if(!isBrowseMode()&&!(e.target as Element).closest('button'))edit()};
        }
      }
      if(['image','table','code'].includes(blk.kind))syncCaption(blkEl,blk);
      addSelectionBar(blkEl,sectionId,blk.id);
      renderedBlocks.set(blkEl,blk);
      return blkEl;
  }
  const openedThisSession=new Set<string>();
  function renderState(state: DesktopViewStateLike): void {
    if(wheelPreview&&state.activeDocumentId!==currentState?.activeDocumentId)clearWheelPreview();
    TableEditing.clear();hideContextMenu();
    if(document.getElementById('undo-delete')){el('notice').hidden=true;el('notice').replaceChildren()}
    const pane=el('pane-center');
    const sameDoc=!!state.activeDocumentId&&state.activeDocumentId===currentState?.activeDocumentId&&
      state.layout.activeView==='document'&&!pane.hidden;
    const revision=(s:DesktopViewStateLike)=>s.documents.find(doc=>doc.id===s.activeDocumentId)?.revision;
    cancelJump();clearTimeout(countTimer);
    if(!sameDoc||!currentState||revision(state)!==revision(currentState))textRedos.length=0;
    nearbyMath.disconnect();mathMeasure.disconnect();
    if(!sameDoc){
      closeFind(false);folded.clear();tagFilter.clear();mathSizes.clear();formulaHtml.clear();
      lastHost=null;rangeAnchor=null;
    }
    const deferMath=state.windowed;
    clearFormat();
    const scrollTop=sameDoc?pane.scrollTop:0;
    const scrollLeft=sameDoc?pane.scrollLeft:0;
    const propertiesTop=sameDoc?el('pane-right').scrollTop:0;
    // Rebuilding a table replaces its own scroll container independently of the page.
    const tableOffsets=new Map<string,number>();
    if(sameDoc)for(const view of pane.querySelectorAll<HTMLElement>('.table > .size-viewport')){
      if(view.scrollLeft)tableOffsets.set(view.parentElement!.dataset.block!,view.scrollLeft);
    }
    const outlineTop=sameDoc?el('pane-left').scrollTop:0;
    // Retain loaded images while rebuilding, so their height is available before scrolling.
    const loadedImages=new Map<string,HTMLImageElement>();
    if(sameDoc)for(const img of Array.from(pane.querySelectorAll<HTMLImageElement>('.adcn-block-item.image img'))){
      const id=img.closest<HTMLElement>('[data-block]')?.dataset.block;
      if(id)loadedImages.set(id,img);
    }
    const activeEl = document.activeElement as (HTMLInputElement | HTMLTextAreaElement | null);
    const activeDraftKey = activeEl?.readOnly ? null : activeEl?.dataset?.draftKey ?? null;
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

    if (!selectedSectionId || !state.sections.some((s) => s.id === selectedSectionId)) {
      selectedSectionId = state.sections.find(s=>s.number)?.id ?? null;
    }

    showZoom(state.layout.zoomPercent);
    if(wheelPreview)paintZoomLabel(wheelPreview.percent);
    if (offlineStatus) {
      offlineStatus.innerHTML = icon('FlaskConical')+t(state.readOnly ? 'Offline · Read only' : 'Local library · Offline');
    }
    const retain=!!(sameDoc&&docView?.querySelector('.doc-heading'));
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
          tip.textContent = t('Choose H1 to start writing.');
          tip.oncontextmenu=event=>{
            event.preventDefault();
            if(isBrowseMode())return;
            const items:[string,()=>void][]=[[t('Add heading'),()=>addTag('sec-h1')]];
            if(currentState?.tagClipboard)items.push([t('Paste tags here'),()=>void tagCommand('paste')]);
            popup(event.clientX,event.clientY,items);
          };
          docView.appendChild(tip);
        }

        const cards=new Map<string,HTMLElement>();
        if(retain)for(const node of docView.querySelectorAll<HTMLElement>('.adcn-section-card'))cards.set(node.dataset.section!,node);
        let cursor=docView.querySelector<HTMLElement>('.doc-heading')!;
        for(const {blocks,...heading} of state.sections){
          const old=cards.get(heading.id);
          const card=old&&sameView(renderedHeadings.get(old),heading)?old:createSectionCard(heading);
          card.classList.toggle('selected',heading.id===selectedSectionId);
          card.classList.remove('picked');
          const children=new Map<string,HTMLElement>();
          if(old)for(const child of old.querySelectorAll<HTMLElement>(':scope > .adcn-block-item')){
            children.set(child.dataset.block!,child);
          }
          let last:HTMLElement|null=null;
          for(const block of blocks){
            const prior=children.get(block.id);
            const reusable=prior&&(block.kind!=='math'||formulaBlocks.has(prior)===deferMath)&&
              sameView(renderedBlocks.get(prior),block);
            const node=prior&&reusable?prior:createBlock(heading,block,state.activeDocumentId!,loadedImages,deferMath);
            node.classList.toggle('selected',block.id===selectedBlockId);
            node.classList.remove('picked');
            if(prior&&prior!==node)prior.remove();
            children.delete(block.id);
            if(last){if(last.nextElementSibling!==node)last.after(node)}
            else if(node.parentElement!==card||node.previousElementSibling?.classList.contains('adcn-block-item')){
              const first=card.querySelector(':scope > .adcn-block-item');
              if(first)first.before(node);else card.append(node);
            }
            last=node;
          }
          for(const removed of children.values())removed.remove();
          if(card!==cursor.nextElementSibling)cursor.after(card);
          cursor=card;
          if(old&&old!==card)old.remove();
          cards.delete(heading.id);
        }
        for(const removed of cards.values())removed.remove();
        if(rangeAnchor&&!rangeAnchor.isConnected)rangeAnchor=null;
        if(lastHost&&!lastHost.isConnected)lastHost=null;
        loadedImages.clear();
        if(deferMath){
          const live=new Set<string>();
          for(const node of docView.querySelectorAll<HTMLElement>('.adcn-block-item.math')){
            live.add(node.dataset.block!);
            nearbyMath.observe(node);mathMeasure.observe(node);
          }
          for(const id of mathSizes.keys())if(!live.has(id))mathSizes.delete(id);
        }
        button(docView,icon('Plus')+t(state.sections.length?'Add content':'Add section'),state.sections.length?appendText:()=>addTag('sec-h1'),'dim end');
        applyFold();updateCount();layoutPages();
        if(state.activeDocumentId&&!openedThisSession.has(state.activeDocumentId)){
          openedThisSession.add(state.activeDocumentId);
          if(!state.readOnly&&state.sections.some(s=>s.blocks.some(b=>b.kind==='math')))
            void resaveEquations(state.activeDocumentId,true);
        }
        if(!findPanel.hidden)requestAnimationFrame(()=>scan(false));
        if(selectedSectionId)selectCard(selectedSectionId);
        else el('properties').textContent=t('Select a section or block.');
    }
    paintClipboard();
    syncBrowseMode();
    updateChromeFromState(state);
    if(sameDoc){
      pane.scrollTop=scrollTop;
      pane.scrollLeft=scrollLeft;
      el('pane-left').scrollTop=outlineTop;
      el('pane-right').scrollTop=propertiesTop;
      for(const [id,x] of tableOffsets){
        const view=pane.querySelector<HTMLElement>('[data-block="'+CSS.escape(id)+'"] > .size-viewport');
        if(view)view.scrollLeft=x;
      }
    }

    if (nextFocusTarget) {
      if (isBrowseMode()) {
        nextFocusTarget = null;
      } else {
      const targetEl = document.querySelector(
        `[data-draft-key="${nextFocusTarget.draftKey}"]`,
      ) as HTMLInputElement | HTMLTextAreaElement | null;
      if (targetEl) {
        if(nextFocusTarget.reveal){
          targetEl.focus({preventScroll:true});
          if(spread)layoutPages();
          targetEl.scrollIntoView({block:'nearest',inline:'nearest'});
        }else focusInserted(targetEl);
        const pos = Math.min(nextFocusTarget.caretOffset, targetEl.value.length);
        targetEl.setSelectionRange(pos, pos);
        // An untouched, newly focused field has no native edit to undo yet.
        const undoInsertion=(event:Event)=>{
          const key=event as KeyboardEvent;
          if(key.ctrlKey&&!key.shiftKey&&!key.isComposing&&key.key.toLowerCase()==='z'){
            key.preventDefault();void runAction(()=>api.undo());
          }
        };
        targetEl.addEventListener('keydown',undoInsertion);
        const clearUndo=()=>targetEl.removeEventListener('keydown',undoInsertion);
        targetEl.addEventListener('input',clearUndo,{once:true});
        targetEl.addEventListener('blur',clearUndo,{once:true});
      }
      nextFocusTarget = null;
      }
    } else if (activeDraftKey && !isBrowseMode()) {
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
    if(!await draftsReady())return;
    const res=await action();
    if(!res.ok){updateChromeFromState(res.state);if(res.message&&!res.state.lastError)tip(res.message);return}
    const state=res.state;
    if(state.activeDocumentId!==currentState?.activeDocumentId)return;
    currentState=state;
    syncSidebars(state,state.layout.activeView==='home');
    updateChromeFromState(state);
  }

  async function runAction(actionFn: () => Promise<DesktopCommandResultLike>): Promise<void> {
    if(!await draftsReady())return;
    extraStatusNote='';
    const prev=currentState?.activeDocumentId;
    const res = await actionFn();
    if(!res.ok){
      nextFocusTarget=null;updateChromeFromState(res.state);
      if(res.message&&!res.state.lastError)tip(res.message);
      return;
    }
    if(prev!==res.state.activeDocumentId || res.state.layout.activeView==='home'){
      el('pane-center').scrollTop=0;tagFilter.clear();lastHost=null;selectedBlockId=null;
    }
    renderState(res.state);
  }

  const savingEquations=new Set<string>();
  const renderButton=el('render-document') as HTMLButtonElement;
  const browseButton=el('btn-browse') as HTMLButtonElement;
  function syncBrowseMode(){
    const locked=isBrowseMode();
    el('adcn').toggleAttribute('data-browse',locked);
    browseButton.setAttribute('aria-pressed',String(browseMode));
    browseButton.classList.toggle('sel',browseMode);
    const label=t(browseMode?'Exit Browse Mode':'Browse Mode');
    browseButton.title=label;
    browseButton.setAttribute('aria-label',label);
    for(const id of ['btn-undo','btn-save','save-menu']){
      (el(id) as HTMLButtonElement).disabled=locked;
    }
    renderButton.disabled=locked||savingEquations.has(currentState?.activeDocumentId??'');
    updateRedo();
    if(!findPanel.hidden)el('replace-row').hidden=projectScope||locked;
    for(const btn of el('toolbox-list').querySelectorAll<HTMLButtonElement>('button')){
      const tag=btn.dataset.tag;
      btn.disabled=locked||(!!tag&&!WIRED_TAG_IDS.has(tag));
      if(tag)btn.draggable=!btn.disabled;
    }
    if(docView){
      for(const field of docView.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>(
        '.adcn-title-input,textarea.adcn-textarea,.adcn-table-cell-input,.table-header-input')){
        field.readOnly=locked;
        field.tabIndex=locked?-1:0;
      }
      for(const area of docView.querySelectorAll<HTMLTextAreaElement>('.source textarea')){
        area.readOnly=locked;
      }
      for(const sel of docView.querySelectorAll<HTMLSelectElement>('.code select')){
        sel.disabled=locked;
      }
    }
  }
  async function setBrowseMode(next:boolean){
    if(browseMode===next)return;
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
    browseMode=next;
    if(currentState?.activeDocumentId){
      if(next)unlockedDocs.delete(currentState.activeDocumentId);
      else unlockedDocs.add(currentState.activeDocumentId);
    }
    syncBrowseMode();
    if(spread)schedulePages();
    if(currentState){
      if(currentState.layout.activeView==='document'&&selectedSectionId)selectCard(selectedSectionId);
      paintClipboard();
      updateChromeFromState(currentState);
    }
    tip(browseMode?'Browse mode enabled':'Browse mode exited');
  }
  docView?.addEventListener('dblclick',event=>{
    if(!isBrowseMode()||event.button!==0||!(event.target instanceof Element))return;
    if(!event.target.closest('.adcn-block-item,.adcn-section-card')||event.target.closest('button,a'))return;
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
    if(id&&await draftsReady()&&currentState?.activeDocumentId===id)await resaveEquations(id,false);
  };
  function refreshEquationViews(state:DesktopViewStateLike){
    formulaHtml.clear();mathSizes.clear();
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
  async function resaveEquations(id:string,automatic:boolean){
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
      if(!automatic||result.skipped){
        const count=result.saved??0;
        tip(pick('Equations saved: '+count,'已保存公式：'+count)+(result.skipped?pick(' · Skipped: ',' · 跳过：')+result.skipped:''));
      }
    }catch{tip('Could not re-render document.')}
    finally{savingEquations.delete(id);renderButton.disabled=isBrowseMode()||savingEquations.has(currentState?.activeDocumentId??'')}
  }
  async function refreshAndRender(): Promise<void> {
    const state = await api.getState();
    renderState(state);
  }

  win.__adcnRenderFromMain = refreshAndRender;

  document.addEventListener('click', () => hideContextMenu());
  document.addEventListener('pointerdown',event=>{
    const target=event.target as Element;
    if(!target.closest('#adcn-context-menu')&&!menuOwner?.contains(target))hideContextMenu();
    if(target.closest('#pane-center')&&!target.closest('.adcn-section-card'))
      document.querySelectorAll('.picked').forEach(node=>node.classList.remove('picked'));
  },true);

  document.addEventListener('focusin',event=>{
    const input=event.target as Element;
    if(!input.closest('#properties')&&input.closest('input,textarea,select,[contenteditable]')){
      document.querySelectorAll('.picked').forEach(node=>node.classList.remove('picked'));
      if(input.matches('.adcn-table-cell-input,.table-header-input,.code select')){
        const block=input.closest<HTMLElement>('.adcn-block-item')!;
        selectedBlockId=block.dataset.block!;lastHost=null;
        selectCard(block.closest<HTMLElement>('.adcn-section-card')!.dataset.section!);
      }
    }
  });

  let deleting=false;
  async function removeTags(selection:HTMLElement[]){
    if(isBrowseMode())return;
    const first=selection[0];
    const doc=currentState?.activeDocumentId;
    if(deleting||!currentState||!first||!doc)return;
    const section=first.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(!section)return;
    const block=first.dataset.block;
    // Include hidden descendants of a selected heading once, even with mixed selections.
    const ids=new Set(selection.map(tagId));
    let sections=0, branchLevel=0;
    for(const row of currentState.sections){
      if(branchLevel&&row.level<=branchLevel)branchLevel=0;
      if(!branchLevel&&ids.has(row.id))branchLevel=row.level;
      if(!branchLevel)continue;
      sections++;
      ids.add(row.id);
      for(const child of row.blocks)ids.add(child.id);
    }
    const blocks=ids.size-sections;
    const amount=(n:number,label:string)=>pick(n+' '+label+(n===1?'':'s'),n+' 个'+(label==='section'?'章节':'内容块'));
    const summary=[sections&&amount(sections,'section'),blocks&&amount(blocks,'block')].filter(Boolean).join(pick(' and ',' 和 '));
    const execute=async()=>{
      if(deleting||currentState?.activeDocumentId!==doc)return;
      deleting=true;
      try{
        if(!await draftsReady()||currentState?.activeDocumentId!==doc)return;
        const result=await api.edit({action:'deleteTags',documentId:doc,ids:[...ids]});
        if(!result.ok){tip(result.message??'Could not delete selection.');return}
        selectedBlockId=null;lastHost=null;rangeAnchor=null;
        renderState(result.state);
        const deleted=result.state.documents.find(d=>d.id===doc)!;
        tip(pick('Deleted '+summary+'.','已删除 '+summary+'。'));
        const notice=el('notice');
        clearTimeout(timer);
        timer=window.setTimeout(()=>notice.hidden=true,10000);
        const undo=button(notice,t('Undo'),()=>{
          undo.disabled=true;
          void runAction(async()=>{
            const res=await api.undo({documentId:doc,revision:deleted.revision});
            if(res.ok){
              selectedSectionId=section;selectedBlockId=block??null;
              tip(pick('Restored '+summary+'.','已恢复 '+summary+'。'));
            }
            return res;
          }).finally(()=>undo.disabled=false);
        });
        undo.id='undo-delete';
      }finally{deleting=false}
    };
    const hiddenContents=currentState.sections.some((row,i,rows)=>
      ids.has(row.id)&&folded.has(row.id)&&(row.blocks.length>0||(rows[i+1]?.level??0)>row.level));
    if(hiddenContents||sections>=3||blocks>=10){
      const row=currentState.sections.find(item=>item.id===section);
      const single=selection.length===1&&row;
      showPanel(single?'Delete section?':'Delete Selected Tags?',
        single?pick(
          '<p>Delete <strong>'+esc(single.titleText||single.number)+'</strong> and its contents? This removes '+summary+'.</p>',
          '<p>确定删除 <strong>'+esc(single.titleText||single.number)+'</strong> 及其内容？将移除 '+summary+'。</p>',
        ):pick(
          '<p>Delete '+summary+'?'+(sections?' This includes all content under the selected headings.':'')+'</p>',
          '<p>确定删除 '+summary+'？'+(sections?' 这将包含所选标题下的全部内容。':'')+'</p>',
        ));
      const actions=panelActions();
      closePanel.focus();
      button(actions,t('Delete'),()=>{panel.close();void execute()},'danger').id='confirm-delete';
    }else await execute();
  }

  // Global Delete key guard: when editing text in input/textarea, never delete sections/blocks!
  document.addEventListener('keydown', (ev) => {
    if (isBrowseMode() || document.querySelector('dialog[open]') || currentState?.layout.activeView!=='document' || ev.isComposing || ev.key !== 'Delete') {
      return;
    }
    if(contextMenuEl&&!contextMenuEl.hidden)return;
    const activeTag = document.activeElement?.tagName;
    if (!findPanel.hidden || ev.repeat || activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      return;
    }
    if((ev.target as Element).closest?.('[contenteditable],.image-slot,[data-address]'))return;
    const picked=selectedTags();
    if(!picked.length)return;
    ev.preventDefault();
    void removeTags(picked);
  });

  // Native clipboard TSV paste into active section
  document.addEventListener('paste', (ev) => {
    const activeTag = document.activeElement?.tagName;
    if(isBrowseMode()||document.querySelector('dialog[open]')||currentState?.layout.activeView!=='document')return;
    if ((activeTag === 'INPUT'||activeTag==='TEXTAREA')&&!document.activeElement?.matches('.adcn-textarea'))return;
    const text = ev.clipboardData?.getData('text/plain') ?? '';
    const fromTable=/<table[\s>]/i.test(ev.clipboardData?.getData('text/html')??'');
    if ((text.includes('\t') || (fromTable&&text.trim())) && selectedSectionId) {
      ev.preventDefault();
      const section=selectedSectionId;
      void runAction(() => api.pasteExcelTable(section,text));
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
  document.getElementById('btn-undo')?.addEventListener('click', () => {
    if(isBrowseMode())return;
    void runAction(() => api.undo());
  });
  document.getElementById('btn-save')?.addEventListener('click', () => {
    if(isBrowseMode())return;
    void updateWorkspace(()=>api.saveNow());
  });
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
