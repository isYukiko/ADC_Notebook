import {folded, tagFilter} from './core-view-state.js';
import {pruneHiddenSelection} from './interaction-selection.js';
import {type SectionView, renderStateFlags} from './render-reuse.js';
import {schedulePages, spread} from './render-zoom.js';
import {el, pick, sessionState, t} from './runtime.js';
import {filterFiles} from './ui-file-list.js';
import {labelFor, tagType} from './ui-tool-schema.js';

export function toggleFold(id:string){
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
  for(const section of sessionState.currentState?.sections??[]){
    while(path.length&&path.at(-1)!.level>=section.level)path.pop();
    path.push(section);
    if(section.blocks.some(block=>tagFilter.has(tagType(block))))
      for(const parent of path)matches.add(parent.id);
  }
  if(matches.size)return matches;
  tagFilter.clear();
}

export function applyFold(){
  const matches=matchingSections();
  filterFiles();
  renderStateFlags.lastFilter=!!matches||!!folded.size;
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

export function expandPath(card:HTMLElement,keepFilter=false){
  let level=Number(card.dataset.level);
  for(let cur:Element|null=card;cur;cur=cur.previousElementSibling){
    if(cur instanceof HTMLElement&&Number(cur.dataset.level)<=level){
      folded.delete(cur.dataset.section!);level=Number(cur.dataset.level)-1;
    }
  }
  if(!keepFilter)tagFilter.clear();
  applyFold();
}
