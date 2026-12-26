import type {DesktopViewStateLike} from './contracts.js';
import {pickTag, selectTag} from './interaction-block-actions.js';
import {wireHeading} from './interaction-drag-source.js';
import {jumpTo, jumpToSection} from './interaction-navigation.js';
import {syncOutlineSelection, tagNodes} from './interaction-selection.js';
import {documentBlocks} from './render-reuse.js';
import {el, interaction, outlineCaptions, outlineList, t} from './runtime.js';
import {showContextMenu} from './ui-context-menu.js';
import {button} from './ui-dialogs.js';
import {fileBlocks, fileRows, filterFiles, syncFileCaption} from './ui-file-list.js';
import {expandPath, toggleFold} from './ui-folding.js';
import {tones} from './ui-icons.js';
import {filterKey, tagName, tagTone, tagType, tags} from './ui-tool-schema.js';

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

export function renderFiles(s:DesktopViewStateLike){
  const list=el('files-list');
  const live=new Set<string>();
  const filenames=new Map(s.files.map(file=>[file.block,file.name]));
  const counts=new Map<string,number>();
  let cursor=list.firstElementChild;
  for(const block of fileBlocks(s)){
    const id=block.id,kind=filterKey(block),tool='tag-'+tagType(block),name=tagName(block);
    const index=(counts.get(kind)??0)+1;
    counts.set(kind,index);
    const prefix=name+' '+index;
    const tone=block.record?.extensionStyle?.color??tagTone(tool,tags[tool]?.[2]??'#347ac1');
    live.add(id);
    let row=fileRows.get(id);
    if(!row){
      row=button(list,'',()=>jumpToFile(id),'tree file-entry');
      row.dataset.a='goto-file';
      fileRows.set(id,row);
    }
    if(row.dataset.kind!==kind)row.dataset.kind=kind;
    if(row.dataset.prefix!==prefix)row.dataset.prefix=prefix;
    const filename=filenames.get(id)??'';
    if(row.dataset.filename!==filename)row.dataset.filename=filename;
    syncFileCaption(id,block.tags.labels.join(' · '));
    if(row.style.getPropertyValue('--tone')!==tone)row.style.setProperty('--tone',tone);
    if(row!==cursor)list.insertBefore(row,cursor);
    cursor=row.nextElementSibling;
  }
  for(const [id,row] of fileRows)if(!live.has(id)){row.remove();fileRows.delete(id)}
  filterFiles();
}

function jumpToFile(id:string){
  const block=documentBlocks.get(id);
  const card=block?.closest<HTMLElement>('.adcn-section-card');
  if(!block||!card||fileRows.get(id)?.hidden)return;
  if(TableEditing.selection())TableEditing.clear();
  if(block.closest('[hidden]'))expandPath(card,true);
  fileRows.get(id)?.blur();
  pickTag(block,card.dataset.section!,id);
  jumpTo(block,'center');
}
