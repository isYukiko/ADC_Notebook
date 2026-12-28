import type {DesktopViewStateLike} from './contracts.js';
import {runTransition} from './core-commands.js';
import {navigationPending} from './core-history-log.js';
import {type EditorPoint, editorPoint} from './interaction-point.js';
import {api, el, pick, sessionState, tabKey, unlockedDocs} from './runtime.js';
import {button} from './ui-dialogs.js';
import {esc, icon} from './ui-icons.js';
import {navigationState} from './ui-project-list.js';

export type TabView={
  anchor?:ViewportController.ViewAnchor;outline:number;point?:EditorPoint;browsing?:EditorPoint;
  top:number;left:number;folds:string[];filters:string[];
  layout?:{width:number;zoom:number;heights:Map<string,number>};
};
type ProjectView={tabs:Map<string,TabView|undefined>;last?:string;homeTop:number};
type Project=DesktopViewStateLike['projects'][number];

// Each open project owns its document tabs. Copies can share all document IDs.
const views=new Map<string,ProjectView>();
let stripKey='';

export function projectView(id:string|null){
  return id?views.get(id):undefined;
}

export function ensureProjectView(id:string|null,documentId?:string){
  const view:ProjectView=projectView(id)??{tabs:new Map(),homeTop:0};
  if(id){
    if(documentId){
      // A Home visit remembers scrolling, but only opening a document orders a tab.
      if(!view.last)views.delete(id);
      view.tabs.set(documentId,undefined);
      view.last=documentId;
    }
    views.set(id,view);
  }
  return view;
}

function forgetProject(id:string){
  for(const doc of views.get(id)?.tabs.keys()??[])unlockedDocs.delete(tabKey(id,doc));
  views.delete(id);
}

// Only the Home sidebar may select a project that has no open document.
export function visitProject(target:Project){
  const resume=target.missing?undefined:views.get(target.id)?.last;
  if(target.id===sessionState.currentState?.activeProjectId){
    if(!resume||sessionState.currentState.layout.activeView!=='home')return;
    return runTransition(()=>api.openDocument(resume));
  }
  return runTransition(()=>api.switchProject(target.id,!resume,resume));
}

function openProjects(state:DesktopViewStateLike){
  const byId=new Map(state.projects.map(p=>[p.id,p]));
  return [...views.keys()].map(id=>byId.get(id)).filter((p):p is Project=>
    !!p&&!!views.get(p.id)?.last&&(p.id===state.activeProjectId||(!p.missing&&p.documentCount>0)));
}

function resumeProject(id:string){
  const doc=views.get(id)?.last;
  if(!doc)return Promise.resolve({ok:false,state:sessionState.currentState!});
  return api.switchProject(id,false,doc);
}

// Both the project close button and the last document close use this path.
export async function leaveProject(id:string){
  const state=sessionState.currentState!;
  const tabs=openProjects(state);
  const i=tabs.findIndex(p=>p.id===id);
  const next=tabs[i+1]??tabs[i-1];
  if(i<0||id!==state.activeProjectId||!next)return {ok:false,state};
  const result=await resumeProject(next.id);
  return {...result,prepare:()=>forgetProject(id)};
}

export function renderProjectTabs(state:DesktopViewStateLike){
  const live=new Set(state.projects.map(p=>p.id));
  for(const id of views.keys())if(!live.has(id))forgetProject(id);
  const tabs=openProjects(state);
  const key=JSON.stringify([UiI18n.isZh(),state.activeProjectId,tabs.map(p=>[p.id,p.name,p.missing])]);
  if(key===stripKey)return;
  stripKey=key;
  el('doc-tag-list').toggleAttribute('data-multiple-projects',tabs.length>1);
  const strip=el('project-tabs');
  strip.setAttribute('aria-label',pick('Open Projects','已打开的项目'));
  strip.replaceChildren();
  for(const p of tabs){
    const active=p.id===state.activeProjectId;
    const tab=document.createElement('div');
    tab.className='project-tab';
    strip.append(tab);
    const change=button(tab,icon(active?'FolderOpen':'Folder')+'<span class="tab-name">'+esc(p.name)+'</span>',
      ()=>{if(!active)void runTransition(()=>resumeProject(p.id))},
      'project-switch',p.name);
    change.setAttribute('aria-label',p.name);
    if(active)change.setAttribute('aria-current','page');
    const label=pick('Close Project','关闭项目')+' · '+p.name;
    const close=tabs.length>1?button(tab,icon('X'),()=>{
      if(navigationPending())return;
      if(active)void runTransition(()=>leaveProject(p.id));
      else{
        forgetProject(p.id);
        renderProjectTabs(sessionState.currentState!);
      }
    },'project-close',label):undefined;
    close?.setAttribute('aria-label',label);
    // Save the caret before native button focus. Closing another tab keeps the editor focused.
    tab.onpointerdown=e=>{
      if(e.button!==0)return;
      if(active?change.contains(e.target as Node):close?.contains(e.target as Node))e.preventDefault();
      else navigationState.tabOrigin=editorPoint();
    };
  }
  const selected=strip.querySelector<HTMLElement>('[aria-current]')?.parentElement;
  if(selected){
    const box=selected.getBoundingClientRect(),port=strip.getBoundingClientRect();
    if(box.right>port.right)strip.scrollLeft+=box.right-port.right;
    else if(box.left<port.left)strip.scrollLeft+=box.left-port.left;
  }
}
