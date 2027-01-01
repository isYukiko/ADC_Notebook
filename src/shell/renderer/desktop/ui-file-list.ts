import {listedInFiles} from '../../../tags/identity.js';
import {tagFilter} from './core-view-state.js';
import type {DesktopViewStateLike} from './contracts.js';
import {el, interaction, pick, t} from './runtime.js';

export const fileRows=new Map<string,HTMLButtonElement>();

// Files and Filter share the same set of content tags. Headings live in Outline.
export function* fileBlocks(state?:DesktopViewStateLike|null){
  for(const section of state?.sections??[]){
    for(const block of section.blocks)if(listedInFiles(block))yield block;
  }
}

// Property edits can bypass the document renderer.
export function syncFileCaption(id:string,caption:string){
  const row=fileRows.get(id);
  if(!row)return;
  const detail=caption.trim()||row.dataset.filename;
  const text=row.dataset.prefix+(detail?' · '+detail:'');
  if(row.textContent!==text)row.textContent=row.title=text;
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
  const message=fileRows.size?pick('No matching files','没有匹配的文件'):t('No items to display');
  if(empty.textContent!==message)empty.textContent=message;
}

export function syncFileSelection(){
  if(el('files-list').hidden)return;
  for(const [id,row] of fileRows){
    const selected=interaction.ids.has(id);
    if(row.classList.contains('sel')!==selected)row.classList.toggle('sel',selected);
    if(row.getAttribute('aria-pressed')!==String(selected))row.setAttribute('aria-pressed',String(selected));
  }
}
