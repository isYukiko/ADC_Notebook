import {runAction, runTransition} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {folded, tagFilter} from './core-view-state.js';
import {anchorJump, cancelJump, reveal} from './interaction-navigation.js';
import {type EditorPoint, editorPoint} from './interaction-point.js';
import {restorePoint} from './interaction-restore.js';
import {mountPendingInline} from './render-math.js';
import {layoutPages, spread, viewZoom} from './render-zoom.js';
import {api, el, homeView, isBrowseMode, pick, sessionState, t, windowedView} from './runtime.js';
import {button, closePanel, panel, panelActions, showPanel} from './ui-dialogs.js';
import {applyFold, expandPath} from './ui-folding.js';
import {clearFormat} from './ui-format-selection.js';
import {esc, icon} from './ui-icons.js';
import {navigationState, selectedHomeDocs, syncHomeDocSelection} from './ui-project-list.js';

export const findPanel=el('find-panel');

const query=el('find-q') as HTMLInputElement,replaceWith=el('find-to') as HTMLInputElement;

type Hit=import('../../desktop-session').TextHit;

let matches:{hit:Hit;range:Range;title:boolean}[]=[],activeMatch=0,replaceable=0;

export function restoreCells(){
  document.querySelectorAll<HTMLElement>('.find-cell').forEach(cell=>{
    const input=cell.parentElement?.querySelector('textarea');if(input)input.hidden=false;cell.remove();
  });
}

export let projectScope=false,searchVersion=0;

export let searchLayout:{folded:Set<string>;filters:Set<string>}|undefined;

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

export let findReturn:EditorPoint|undefined;

export function closeFind(restore=true,resume=false){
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

function showMatch(scroll:boolean){
  CSS.highlights.delete('adc-active');
  const count=matches.length;
  activeMatch=count?(activeMatch+count)%count:0;
  el('find-count').textContent=(count?activeMatch+1:0)+' / '+count;
  for(const id of ['find-prev','find-next'])(el(id) as HTMLButtonElement).disabled=!count;
  (el('find-one') as HTMLButtonElement).disabled=!count||!!matches[activeMatch]?.title;
  (el('find-all') as HTMLButtonElement).disabled=!replaceable;
  el('find-all').textContent=pick('Replace All','全部替换')+' ('+replaceable+')';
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
  if(windowedView()&&!spread&&!pre){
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
      void runTransition(()=>api.openDocument(row.id)).then(applied=>{
        if(applied&&row.section&&sessionState.currentState?.activeDocumentId===row.id)reveal(row.section);
      });
    },'file');
  }catch{if(version===searchVersion)results.textContent=t('Search failed. Try again.')}
}

export function scan(scroll=true){
  if(findPanel.hidden)return;
  if(projectScope){void projectResults();return}
  matches=[];replaceable=0;restoreCells();
  const highlights=new Highlight();
  CSS.highlights.set('adc-match',highlights);
  const needle=query.value;
  if(!needle){restoreSearchLayout();showMatch(false);return}
  mountPendingInline(el('doc-view'));
  const pattern=new RegExp(needle.replace(/[.*+?^$()|[\]\\]/g,'\\$&'),'gi');
  const fields=document.querySelectorAll<HTMLElement>('#pane-center .adcn-title-preview,#pane-center .field-title,#pane-center .adcn-rich-preview,#pane-center .source pre,#pane-center .adcn-table th,#pane-center .adcn-table td');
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
      const title=field.classList.contains('field-title');
      if(!title)replaceable++;
      matches.push({range,title,hit:{id,start,value:result[0],row,col}});
    }
  }
  showMatch(scroll);
}

export async function openFind(project=false){
  const origin=findReturn??editorPoint();
  TableEditing.clear();
  const field=document.activeElement;
  if(field instanceof HTMLTextAreaElement||field instanceof HTMLInputElement){
    const selected=field.value.slice(field.selectionStart??0,field.selectionEnd??0);
    if(selected&&!selected.includes('\n')&&!findPanel.contains(field))query.value=selected;
  }
  if(!await draftsReady())return;
  clearFormat();closeFind();findReturn=origin;
  const inDocument=sessionState.currentState?.layout.activeView==='document';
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
  const targets=(all?matches:matches.slice(activeMatch,activeMatch+1)).filter(m=>!m.title);
  if(!targets.length)return;
  const replacement=replaceWith.value;
  const doc=sessionState.currentState?.activeDocumentId;
  const hits=targets.map(m=>m.hit);
  const apply=async()=>{
    if(doc!==sessionState.currentState?.activeDocumentId||isBrowseMode())return;
    if(!await runAction(()=>api.edit({action:'replace',replacement,hits})))return;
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

export function bindUiSearch(dismissQuickTags:()=>boolean){
  // Leave modal cancellation to the native dialog (including select menus).
  // Consume Escape before editor shortcuts can also cancel an underlying layer.
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.isComposing||event.defaultPrevented)return;
    if(document.querySelector('dialog[open]'))return;
    const notice=el('notice');
    if(!dismissQuickTags()){
      if(!findPanel.hidden)closeFind(true,true);
      else if(!homeView?.hidden&&selectedHomeDocs.size){selectedHomeDocs.clear();navigationState.homeDocAnchorId=null;syncHomeDocSelection()}
      else{
        // Passive notices must not take Escape away from an editor or a pending cut.
        notice.hidden=true;
        return;
      }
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
  el('search').addEventListener('mousedown',e=>{if(e.button===0)e.preventDefault()});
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
}
