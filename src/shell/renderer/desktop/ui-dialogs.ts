import {shortcutHints} from './core-shortcuts.js';
import {shellState} from './core-view-state.js';
import {type EditorPoint, editorPoint} from './interaction-point.js';
import {contextMenuEl, el, t} from './runtime.js';
import {esc} from './ui-icons.js';

export function scrollContent(content:HTMLElement){
  const wrapper=document.createElement('div');
  wrapper.className='tag-scroll';wrapper.append(content);return wrapper;
}

export function hideContextMenu(restoreFocus=false): void {
  const owner=menuState.menuOwner??menuState.returnCell;
  menuState.menuOwner?.setAttribute('aria-expanded','false');
  menuState.menuOwner=undefined;
  menuState.returnCell=undefined;
  if (contextMenuEl) {
    contextMenuEl.hidden = true;
    contextMenuEl.innerHTML = '';
  }
  if(restoreFocus&&owner?.isConnected&&document.activeElement!==owner&&!TableEditing.refocusCell(owner))owner.focus({preventScroll:true});
}

export const panelState={
  panelReturn: (undefined) as EditorPoint|undefined,
};

export const panel = el('panel') as HTMLDialogElement;

export const details = el('details');

export function clearDocumentDrag(){
  shellState.draggedDoc='';
  document.querySelectorAll('.adcn-project-item[data-drop=copy]').forEach(n=>n.removeAttribute('data-drop'));
  document.querySelectorAll('.over').forEach(n=>n.classList.remove('over'));
}

export function tip(msg:string) {
  msg=shortcutHints(t(msg));
  if(panel.open){
    let warning=details.querySelector<HTMLElement>('.form-error');
    if(!warning){warning=document.createElement('p');warning.className='form-error';warning.setAttribute('role','alert');details.append(warning)}
    warning.textContent=msg;warning.scrollIntoView({block:'nearest'});return;
  }
  el('notice').classList.remove('export-success');
  el('notice').textContent = msg;
  el('notice').hidden = false;
  clearTimeout(shellState.timer);
  shellState.timer = window.setTimeout(()=>el('notice').hidden=true,3000);
}

export function button(parent:HTMLElement,html:string,action:()=>void,cls='',hint='') {
  const b = document.createElement('button');
  b.type='button'; b.innerHTML=html; b.className=cls; b.title=hint;
  b.onclick=action; parent.append(b); return b;
}

const panelHandle=panel.querySelector<HTMLElement>(':scope > .row')!;

let panelDrag:{pointer:number;x:number;y:number}|undefined;

function movePanel(x:number,y:number){
  const rect=panel.getBoundingClientRect();
  panel.style.margin='0';
  panel.style.inset=Math.max(0,Math.min(y,innerHeight-rect.height))+'px auto auto '+
    Math.max(0,Math.min(x,innerWidth-rect.width))+'px';
}

function constrainPanel(){
  if(!panel.open||!panel.style.inset)return;
  const rect=panel.getBoundingClientRect();movePanel(rect.left,rect.top);
}

export const panelFooter=el('panel-actions');

export const closePanel=panelFooter.querySelector<HTMLButtonElement>('[data-close]')!;

export function panelActions(cancel=true){
  closePanel.textContent=t(cancel?'Cancel':'Close');
  return panelFooter;
}

export function showPanel(title:string,html:string,movable=false) {
  if(!panel.open){
    panelState.panelReturn=editorPoint();
    // A native dialog returns focus to the previous element on close.
    // Release a grid here so it cannot reclaim keys after a successful insert.
    if(panelState.panelReturn?.mode==='Selected'&&panelState.panelReturn.cells){
      const active=document.activeElement;
      if(active instanceof HTMLElement&&active.closest('#doc-view [data-address]'))active.blur();
      TableEditing.clear();
    }
  }
  panel.classList.toggle('movable',movable);
  panelHandle.title=movable?t('Drag to move'):'';
  panel.style.margin='';panel.style.inset='';panelDrag=undefined;
  panel.querySelector('h2')!.textContent=t(title); details.innerHTML=html;
  panelFooter.replaceChildren(closePanel);
  panelActions(false);
  const embedded=details.querySelector('.actions');
  if(embedded){
    panelActions().append(...embedded.children);
    embedded.remove();
  }
  panel.showModal(); details.querySelector<HTMLElement>('input,textarea')?.focus();
}

// Flyouts remain inside the parent menu so outside-click and focus handling
// see a single tree. Fixed positioning keeps long menus independently scrollable.
export const branchOpener=new WeakMap<HTMLButtonElement,()=>HTMLElement>();

export function collapseBranch(menu:HTMLElement){
  menu.querySelector<HTMLElement>(':scope > .flyout')?.remove();
  menu.querySelector('[aria-haspopup="menu"][aria-expanded="true"]')?.setAttribute('aria-expanded','false');
}

export function branch(trigger:HTMLButtonElement,build:(menu:HTMLElement)=>void){
  GridTools.submenu(trigger);
  trigger.setAttribute('aria-expanded','false');
  const parent=trigger.closest<HTMLElement>('.context')!;
  const open=()=>{
    const visible=parent.querySelector<HTMLElement>(':scope > .flyout');
    if(visible&&trigger.getAttribute('aria-expanded')==='true')return visible;
    collapseBranch(parent);
    const child=document.createElement('div');
    child.className='context flyout';parent.append(child);
    trigger.setAttribute('aria-expanded','true');
    build(child);
    const bounds=parent.getBoundingClientRect(),item=trigger.getBoundingClientRect();
    const right=bounds.right-1,left=bounds.left-child.offsetWidth+1;
    // Reserve room for a third level when Tag Actions itself has children.
    const reserve=child.querySelector('[aria-haspopup="menu"]')?child.offsetWidth:0;
    const startRight=right+child.offsetWidth<=innerWidth-8&&
      (right+child.offsetWidth+reserve<=innerWidth-8||left-reserve<4);
    const x=startRight?right:left;
    placeMenu(child,x,item.top-7);
    return child;
  };
  branchOpener.set(trigger,open);
  trigger.onmousedown=e=>e.preventDefault();
  trigger.onclick=e=>{e.stopPropagation();open()};
}

function watchBranches(menu:HTMLElement){
  let timer=0;
  menu.onpointerover=e=>{
    clearTimeout(timer);
    const item=(e.target as Element).closest('button');
    if(!item||item.closest('.context')!==menu||e.pointerType==='touch')return;
    const open=branchOpener.get(item);
    const change=()=>{
      if(!item.isConnected||!item.matches(':hover'))return;
      if(open)open();else collapseBranch(menu);
    };
    // Briefly tolerate diagonal travel towards an already open child.
    if(menu.querySelector(':scope > .flyout'))timer=window.setTimeout(change,150);
    else change();
  };
  menu.onscroll=()=>{if(menu.scrollTop)collapseBranch(menu)};
}

export function popup(x:number,y:number,items:MenuChoices,menu=el('adcn-context-menu')){
  menu.replaceChildren();
  for(const [title,fn,tone] of items){
    const entry=button(menu,esc(title),()=>{},tone??(/^(?:Delete|删除)/.test(title)?'danger':''));
    entry.onclick=event=>{event.stopPropagation();hideContextMenu();fn()};
  }
  menu.hidden=false;
  placeMenu(menu,x,y);
}

export function placeMenu(menu:HTMLElement,x:number,y:number){
  // Only the root owns the return point. Opening a flyout must not replace it.
  if(menu===contextMenuEl){
    const active=document.activeElement;
    menuState.returnCell=active?.matches('[data-address],[data-cell-ready]')?
      active.closest<HTMLElement>('#doc-view [data-address].cell-picked')??undefined:undefined;
  }
  menu.setAttribute('role','menu');
  watchBranches(menu);
  menu.querySelectorAll('button:not([role])').forEach(b=>b.setAttribute('role','menuitem'));
  menu.scrollTop=0;
  menu.style.maxHeight=Math.max(60,innerHeight-18)+'px';
  menu.style.left=Math.max(4,Math.min(x,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=Math.max(4,Math.min(y,innerHeight-menu.offsetHeight-8))+'px';
}

export function bindUiDialogs(){
  // Load local math faces while Home is visible, before measuring a long
  // document. Fallback fonts remain available if a file cannot be read.
  void Promise.allSettled(['16px NotebookTeX','italic 16px NotebookVariables'].map(face=>document.fonts.load(face)));
  panelHandle.onpointerdown=e=>{
    if(!panel.classList.contains('movable')||e.button!==0||!e.isPrimary||(e.target as Element).closest('button'))return;
    e.preventDefault();
    const rect=panel.getBoundingClientRect();
    panelDrag={pointer:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
    panelHandle.setPointerCapture(e.pointerId);
  };
  panelHandle.onpointermove=e=>{
    if(panelDrag?.pointer===e.pointerId)movePanel(e.clientX-panelDrag.x,e.clientY-panelDrag.y);
  };
  panelHandle.onlostpointercapture=()=>{panelDrag=undefined};
  window.addEventListener('resize',constrainPanel);
  new ResizeObserver(constrainPanel).observe(panel);
  window.addEventListener('wheel',event=>{
    if(!panel.open||!panel.classList.contains('movable')||event.ctrlKey||!event.deltaY)return;
    const rect=panel.getBoundingClientRect();
    if(event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom){
      if((event.target as Element).closest('select'))return;
      for(let n=event.target as HTMLElement;n&&panel.contains(n);n=n.parentElement!){
        if(n.scrollHeight>n.clientHeight+1&&/auto|scroll/.test(getComputedStyle(n).overflowY)&&
          (event.deltaY<0?n.scrollTop>0:n.scrollTop+n.clientHeight<n.scrollHeight-1))return;
      }
    }
    event.preventDefault();
    const page=el('pane-center');
    page.scrollTop+=event.deltaY*(event.deltaMode===1?18:event.deltaMode===2?page.clientHeight:1);
  },{passive:false,capture:true});
}

export type MenuChoices=Array<[string,()=>void,'danger'?]>;

export const menuState={
  menuOwner: (undefined) as HTMLElement|undefined,
  returnCell: (undefined) as HTMLElement|undefined,
};
