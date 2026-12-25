import {DesktopViewStateLike} from './contracts.js';
import {tagFilter} from './core-view-state.js';
import {tagTone} from './extensions-library.js';
import {wireHeading} from './interaction-drag.js';
import {jumpTo, jumpToSection} from './interaction-navigation.js';
import {pickTag, selectTag, syncOutlineSelection, tagNodes} from './interaction-selection.js';
import {documentBlocks} from './render-reuse.js';
import {el, interaction, outlineCaptions, outlineList, pick, t} from './runtime.js';
import {showContextMenu} from './ui-context-menu.js';
import {button} from './ui-dialogs.js';
import {toggleFold} from './ui-folding.js';
import {tones} from './ui-icons.js';
import {expandPath} from './ui-search.js';
import {tags} from './ui-tools.js';

export const outlineRows=new Map<string,{row:HTMLElement;key:string}>();

export function renderDocumentOutline(s:DesktopViewStateLike){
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

export function renderFiles(s:DesktopViewStateLike){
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

export function filterFiles(){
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

export function syncFileSelection(){
  if(el('files-list').hidden)return;
  for(const [id,row] of fileRows){
    const selected=interaction.ids.has(id);
    if(row.classList.contains('sel')!==selected)row.classList.toggle('sel',selected);
    if(row.getAttribute('aria-pressed')!==String(selected))row.setAttribute('aria-pressed',String(selected));
  }
}

// A long smooth scroll crosses hundreds of unmeasured rows. Jump directly
// and anchor the destination while nearby equations and text acquire size.
export const {anchorJump,cancelJump}=ViewportController;
