import {DesktopViewStateLike} from './contracts.js';
import {DraftField, updateRedo} from './core-history.js';
import {requestModeUpdate} from './interaction-focus.js';
import {documentBlocks, documentCards, renderedBlocks, wordCounts} from './render-reuse.js';
import {
  api,
  docView,
  el,
  interaction,
  isBrowseMode,
  pendingDraftFlushes,
  pick,
  sessionState,
  statusBarEl,
  t
} from './runtime.js';
import {loadImage} from './tags-images.js';
import {button, showPanel} from './ui-dialogs.js';
import {esc} from './ui-icons.js';
import {changeLocation, showFolder} from './ui-projects.js';
import {expandPath} from './ui-search.js';
import {shortcutHints} from './ui-shortcuts.js';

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
    countTimer=window.setTimeout(updateCount,180);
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

// Checkpoint failures and manual saves update only the indicator.
let saveFailure:{project:string;message?:string}|undefined;

export function paintSaveStatus(state:DesktopViewStateLike){
  const indicator=document.getElementById('save-indicator');
  const status=state.statusBar.saveStatus;
  const failed=status==='error';
  const pending=!!pendingDraftFlushes.size||status==='dirty'||status==='saving';
  el('doc-tag-list').toggleAttribute('data-unsaved',pending||failed);
  if(!indicator)return;
  indicator.dataset.state=failed?'error':pending?'saving':'saved';
  const label=failed?pick('Save Failed','保存失败'):pending?pick('Unsaved','未保存'):
    state.activeProjectId?t('Saved'):t('Ready');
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
  }
}

let lastStatusMarkup='';
export function updateChromeFromState(state: DesktopViewStateLike,failedField?:HTMLElement): void {
  updateRedo();
  updateError(state,failedField);
  requestModeUpdate();
  if (statusBarEl) {
    const s = state.statusBar;
    const browsePill=state.layout.activeView==='document'&&sessionState.browseMode?'<span class="browse-pill">'+esc(t('Browse Mode'))+'</span>':'';
    const markup='<span id="save-indicator" aria-live="polite"></span>'+browsePill+'<span class="export-status">'+esc(sessionState.extraStatusNote.split(':')[0]??'')+'</span><span class="space"></span><span id="document-counts">'+
      (state.layout.activeView==='home'?t('Project Home'):pick(s.sectionCount+' sections '+s.blockCount+' blocks',s.sectionCount+' 个章节 · '+s.blockCount+' 个块'))+'</span>';
    // Keep the live save indicator and its focus across unchanged revisions.
    if(markup!==lastStatusMarkup||!statusBarEl.firstElementChild){
      statusBarEl.innerHTML=markup;
      lastStatusMarkup=markup;
    }
    if(statusBarEl.title!==sessionState.extraStatusNote)statusBarEl.title=sessionState.extraStatusNote;
    paintSaveStatus(state);
  }
}

export function bindErrorNotice(){
  if(errorBanner){
    errorBanner.onmousedown=e=>e.preventDefault();
    errorBanner.onmouseenter=pauseError;
    errorBanner.onmouseleave=scheduleError;
    errorBanner.addEventListener('focusin',pauseError);
    errorBanner.addEventListener('focusout',()=>queueMicrotask(scheduleError));
  }
  api.onSaveStatus((project,status,message)=>{
    if(sessionState.currentState?.activeProjectId!==project)return;
    sessionState.currentState.statusBar.saveStatus=status;
    if(status==='error')saveFailure={project,message};
    else if(status==='saved')saveFailure=undefined;
    paintSaveStatus(sessionState.currentState);
  });
}

function createModeIndicator(){
  const badge=document.createElement('span');
  badge.className='editor-mode';
  badge.hidden=true;
  badge.setAttribute('role','status');
  return badge;
}

export const documentMode=createModeIndicator();
export const extensionMode=createModeIndicator();

const tableDimensions=document.createElement('span');

export function updateTableDimensions(){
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

export function attachStatusIndicators(){
  statusBarEl?.before(documentMode);
  tableDimensions.id='table-dimensions';
  tableDimensions.hidden=true;
  tableDimensions.style.flex='none';
  statusBarEl?.after(tableDimensions);
}
