import type {DesktopViewStateLike} from './contracts.js';
import type {DraftField} from './core-history-log.js';
import {shortcutHints} from './core-shortcuts.js';
import {requestModeUpdate} from './interaction-focus.js';
import {documentBlocks, documentCards, renderedBlocks, wordCounts} from './render-reuse.js';
import {
  api,
  docView,
  el,
  homeView,
  interaction,
  isBrowseMode,
  pendingDraftFlushes,
  pick,
  sessionState,
  offlineStatus,
  t
} from './runtime.js';
import {loadImage} from './tags-image-controls.js';
import {button, showPanel, tip} from './ui-dialogs.js';
import {expandPath} from './ui-folding.js';
import {updateHistoryButtons} from './ui-history-controls.js';
import {esc,icon} from './ui-icons.js';

export async function showFolder(id:string){
  const error=await api.showFolder(id);
  if(error)tip(error);
}

export const errorBanner = document.getElementById('adcn-error-banner');

function words(text:string){
  return text.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}_])+/gu)?.length??0;
}

export function updateCount(reuse=false){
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
  const text=pick(count.toLocaleString('en-US')+(count===1?' word':' words'),count.toLocaleString('zh-CN')+' 字');
  if(counter.textContent!==text)counter.textContent=text;
}

export let countTimer=0;

export const coverObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
    if(!entry.isIntersecting||!entry.target.isConnected)continue;
    const cover=entry.target as HTMLElement;
    coverObserver.unobserve(cover);
    void loadImage(cover,cover.dataset.coverDoc!);
  }
},{rootMargin:'240px'});

export function bindWordCount(){
  document.addEventListener('input',event=>{
    if(!docView?.contains(event.target as Node))return;
    clearTimeout(countTimer);
    countTimer=window.setTimeout(()=>updateCount(true),180);
  });
}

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
    button(errorBanner,t('Change storage location…'),()=>requestLocationChange(missing.id),'outline');
  }else{
    errorBanner.textContent=state.lastError?t(state.lastError):null;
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

// Patching the markers keeps cover previews, scroll position and keyboard focus intact.
export function paintHomeDrafts(){
  const dirty=new Set(sessionState.currentState?.dirtyDocuments);
  homeView?.querySelectorAll<HTMLElement>('[data-home-doc]').forEach(node=>{
    const unsaved=dirty.has(node.dataset.homeDoc!);
    node.toggleAttribute('data-dirty',unsaved);
    if(unsaved)node.setAttribute('aria-description',t('Unsaved'));
    else node.removeAttribute('aria-description');
  });
}

let saveFailure:{project:string;message?:string}|undefined;

export function paintSaveStatus(state:DesktopViewStateLike){
  const indicator=document.getElementById('save-indicator');
  const status=state.statusBar.saveStatus;
  const failed=status==='error';
  const pending=!!pendingDraftFlushes.size||status==='dirty'||status==='saving';
  el('doc-tag-list').toggleAttribute('data-unsaved',pending||failed);
  if(!indicator)return;
  indicator.dataset.state=failed?'error':pending?'saving':'saved';
  const count=state.layout.activeView==='home'?state.dirtyDocuments?.length??0:0;
  const summary=count?pick(count+(count===1?' unsaved document':' unsaved documents'),count+' 个文档未保存'):'';
  const label=failed?pick('Save Failed','保存失败')+(summary?' · '+summary:''):
    summary||(pending?t('Unsaved'):state.activeProjectId?t('Saved'):t('Ready'));
  if(indicator.textContent!==label)indicator.textContent=label;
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
    if(count&&!state.readOnly)indicator.title=shortcutHints(pick(
      'Press Ctrl+S to save all documents in this project.','按 Ctrl+S 保存当前项目的全部文档。'));
  }
}

const browsePill=document.querySelector<HTMLElement>('#editor-status .browse-pill')!;
const exportStatus=document.querySelector<HTMLElement>('#adcn-statusbar .export-status')!;
const counts=el('document-counts');

export function updateChromeFromState(state: DesktopViewStateLike,failedField?:HTMLElement): void {
  updateHistoryButtons();
  updateError(state,failedField);
  requestModeUpdate();
  const s=state.statusBar;
  const browse=state.layout.activeView==='document'&&sessionState.browseMode;
  if(browsePill.hidden===browse)browsePill.hidden=!browse;
  if(browse&&browsePill.textContent!==t('Browse Mode'))browsePill.textContent=t('Browse Mode');
  if(exportStatus.title!==sessionState.extraStatusNote){
    exportStatus.title=sessionState.extraStatusNote;
    exportStatus.textContent=sessionState.extraStatusNote.split(':')[0]??'';
  }
  const summary=state.layout.activeView==='home'?t('Project Home'):
    pick(s.sectionCount+' sections '+s.blockCount+' blocks',s.sectionCount+' 个章节 · '+s.blockCount+' 个块');
  if(counts.textContent!==summary)counts.textContent=summary;
  paintSaveStatus(state);
}

let requestLocationChange:(id:string)=>void;

export function bindStatusBar(onChangeLocation:(id:string)=>void){
  requestLocationChange=onChangeLocation;
  offlineStatus?.addEventListener('click',()=>{
    const id=sessionState.currentState?.activeProjectId;
    if(id)void showFolder(id);
  });
  if(errorBanner){
    errorBanner.onmousedown=e=>e.preventDefault();
    errorBanner.onmouseenter=pauseError;
    errorBanner.onmouseleave=scheduleError;
    errorBanner.addEventListener('focusin',pauseError);
    errorBanner.addEventListener('focusout',()=>queueMicrotask(scheduleError));
  }
  api.onTemplateDock?.(name=>{
    document.getElementById('template-dock')?.remove();
    if(!name)return;
    const title=pick('Restore template','恢复模板窗口')+' · '+name;
    const dock=button(el('editor-status'),icon('LayoutTemplate')+'<span>'+esc(name)+'</span>',
      ()=>void api.restoreExtension(),'',title);
    dock.id='template-dock';
    dock.setAttribute('aria-label',title);
  });
  api.onSaveStatus((project,status,message)=>{
    const state=sessionState.setSaveStatus(project,status);
    if(!state)return;
    if(status==='error')saveFailure={project,message};
    else if(status==='saved')saveFailure=undefined;
    paintSaveStatus(state);
  });
}
