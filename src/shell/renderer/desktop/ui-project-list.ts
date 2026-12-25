import type {EditorPoint} from './interaction-point.js';
import {homeView} from './runtime.js';

export const navigationState={
  tabOrigin: (undefined) as EditorPoint|undefined,
  homeDocAnchorId: (null) as string|null,
};

export const selectedHomeDocs=new Set<string>();

export function syncHomeDocSelection(){
  if(!homeView)return;
  homeView.querySelectorAll<HTMLElement>('[data-home-doc]').forEach(node=>{
    const picked=selectedHomeDocs.has(node.dataset.homeDoc!);
    node.classList.toggle('picked',picked);
    node.setAttribute('aria-selected',String(picked));
  });
}

export const sortPaths={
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
