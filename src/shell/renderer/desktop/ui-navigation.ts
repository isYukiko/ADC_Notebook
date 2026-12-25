import {DesktopCommandResultLike, DesktopViewStateLike} from './contracts.js';
import {runAction} from './core-commands.js';
import {persist, stored, wave} from './core-preferences.js';
import {documentDragType, shellState} from './core-view-state.js';
import {EditorPoint, editorPoint} from './interaction-focus.js';
import {api, docView, el, homeView, pick, sessionState, t, unlockedDocs} from './runtime.js';
import {saveImageAs} from './tags-images.js';
import {hideContextMenu} from './ui-context-menu.js';
import {button, clearDocumentDrag, panel, panelActions, popup, showPanel, tip} from './ui-dialogs.js';
import {category, esc, icon, tones} from './ui-icons.js';
import {bindMenu} from './ui-menus.js';
import {renderDocumentOutline} from './ui-outline.js';
import {changeLocation, openProject, projectDialog, showFolder} from './ui-projects.js';
import {properties} from './ui-properties.js';
import {archiveProject} from './ui-settings.js';
import {syncSidebars} from './ui-sidebar.js';
import {coverObserver} from './ui-status.js';
import {saveTemplate} from './ui-templates.js';
import {createDoc, newDocumentMenu, sidebarScroll} from './ui-workspace.js';

// Session-only navigation state belongs to an open tab, never to an edit transaction.
export type ViewAnchor=ViewportController.ViewAnchor;

export function restoreTabView(pane:HTMLElement,view:TabView){
  sidebarScroll.scrollTop=view.outline;
  ViewportController.preserve(pane,view);
}

export type TabView={anchor?:ViewAnchor;outline:number;point?:EditorPoint;browsing?:EditorPoint;top:number;left:number;folds:string[];filters:string[]};

export const navigationState={
  tabOrigin: (undefined) as EditorPoint|undefined,
  homeDocAnchorId: (null) as string|null,
};

export const tabViews=new Map<string,TabView>();

export const tabKey=(project:string|null,doc:string)=>JSON.stringify([project,doc]);

const openTabsByProject=new Map<string,Set<string>>();

export function projectOpenTabs(projectId:string|null){
  if(!projectId)return new Set<string>();
  let tabs=openTabsByProject.get(projectId);
  if(!tabs){tabs=new Set<string>();openTabsByProject.set(projectId,tabs)}
  return tabs;
}

export const selectedHomeDocs=new Set<string>();

let selectedHomeProjectId:string|null=null;

export function syncHomeDocSelection(){
  if(!homeView)return;
  homeView.querySelectorAll<HTMLElement>('[data-home-doc]').forEach(node=>{
    const picked=selectedHomeDocs.has(node.dataset.homeDoc!);
    node.classList.toggle('picked',picked);
    node.setAttribute('aria-selected',String(picked));
  });
}

const sortPaths={
  manual:'M8 2v14M5 5l3-3 3 3M5 13l3 3 3-3M15 4h12M15 9h12M15 14h12',
  asc:'M1 14 5 4l4 10M2.5 11h5M12 9h8m-3-3 3 3-3 3M24 4h7l-7 10h7',
  desc:'M1 4h7L1 14h7M12 9h8m-3-3 3 3-3 3M23 14l4-10 4 10M24.5 11h5',
  recent:'M9 2v5h5M9 7a7.2 7.2 0 1 1 .7 6M16 5v4l3 2',
  new:'M9 4h14v12H9zM9 8h14M12 2v4M20 2v4M14 12h4M16 10v4'
};

export function showSortMode(trigger:HTMLElement,mode:keyof typeof sortPaths,label:string){
  trigger.title=label;
  trigger.setAttribute('aria-description',label);
  if(trigger.dataset.sortMode===mode)return;
  trigger.dataset.sortMode=mode;
  trigger.innerHTML='<svg viewBox="0 0 32 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+sortPaths[mode]+'"/></svg>';
}

let navigationKey='';

export function renderNavigation(s:DesktopViewStateLike,home:boolean,retain=false){
  const active=s.documents.find(d=>d.id===s.activeDocumentId);
  el('adcn').toggleAttribute('data-home',home);
  el('pane-center').hidden=home;
  syncSidebars(s,home);
  document.querySelector('nav')!.hidden=home;
  el('new-project').hidden=el('open-project').hidden=!home;el('project-home').hidden=home;
  const projectLabel=el('project-home').querySelector('span')!;
  if(projectLabel.textContent!==s.statusBar.projectName)projectLabel.textContent=s.statusBar.projectName;
  const total=el('total'),count=String(s.projects.length);
  if(total.textContent!==count)total.textContent=count;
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
      if(shellState.draggedDoc&&e.dataTransfer?.types.includes(documentDragType)){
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
      if(shellState.draggedDoc&&e.dataTransfer?.types.includes(documentDragType)){
        const doc=shellState.draggedDoc,source=s.activeProjectId;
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
        shellState.suggestedDoc=name;el('new-project').click();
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
    selectedHomeDocs.clear();navigationState.homeDocAnchorId=null;
  }else{
    for(const id of [...selectedHomeDocs])if(!validDocIds.has(id))selectedHomeDocs.delete(id);
    if(navigationState.homeDocAnchorId&&!validDocIds.has(navigationState.homeDocAnchorId))
      navigationState.homeDocAnchorId=selectedHomeDocs.size?[...selectedHomeDocs].at(-1)!:null;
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
      target.addEventListener('pointerdown',e=>{if(e.button===0)navigationState.tabOrigin=editorPoint()});
      target.setAttribute('aria-label',d.name);
      target.toggleAttribute('data-dirty',active!==d&&!!s.dirtyDocuments?.includes(d.id));
      const close=button(tab,icon('X'),()=>{
        void runAction(async()=>{
          const saved=await api.closeDocument(d.id);
          if(!saved)return {ok:false,state:sessionState.currentState!};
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
          const anchorIndex=navigationState.homeDocAnchorId?ids.indexOf(navigationState.homeDocAnchorId):-1;
          const start=anchorIndex>=0?anchorIndex:index;
          const [lo,hi]=start<=index?[start,index]:[index,start];
          if(!e.ctrlKey&&!e.metaKey)selectedHomeDocs.clear();
          for(let k=lo;k<=hi;k++)selectedHomeDocs.add(ids[k]!);
          if(anchorIndex<0)navigationState.homeDocAnchorId=d.id;
        }else if(e.ctrlKey||e.metaKey){
          if(selectedHomeDocs.has(d.id))selectedHomeDocs.delete(d.id);
          else selectedHomeDocs.add(d.id);
          navigationState.homeDocAnchorId=d.id;
        }else{
          selectedHomeDocs.clear();
          selectedHomeDocs.add(d.id);
          navigationState.homeDocAnchorId=d.id;
        }
        syncHomeDocSelection();
      };
      target.ondblclick=e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey)return;
        e.preventDefault();
        selectedHomeDocs.clear();
        selectedHomeDocs.add(d.id);
        navigationState.homeDocAnchorId=d.id;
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
        navigationState.homeDocAnchorId=d.id;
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
      shellState.draggedDoc=d.id;e.dataTransfer.effectAllowed='copyMove';
      e.dataTransfer.setData(documentDragType,d.id);
      e.dataTransfer.setData('text/plain',d.name);
    };
    target.ondragend=clearDocumentDrag;
    target.ondragover=e=>{if(canReorder&&shellState.draggedDoc&&e.dataTransfer){e.preventDefault();e.dataTransfer.dropEffect='move';target.classList.add('over')}};
    target.ondragleave=()=>target.classList.remove('over');
    target.ondrop=e=>{
      e.preventDefault();if(!canReorder||!shellState.draggedDoc||d.id===shellState.draggedDoc)return;
      const baseList=home?homeDocs:s.documents;
      const order=baseList.map(doc=>doc.id).filter(id=>id!==shellState.draggedDoc);
      order.splice(i,0,shellState.draggedDoc);clearDocumentDrag();
      void runAction(()=>api.reorderDocuments(order));
    };
  });
  renderDocumentOutline(s);
}

export function bindUiNavigation(){
  homeView?.addEventListener('click',event=>{
    if((event.target as Element).closest('[data-home-doc],button,a,input,select,textarea'))return;
    if(!selectedHomeDocs.size)return;
    selectedHomeDocs.clear();navigationState.homeDocAnchorId=null;syncHomeDocSelection();
  });
}
