import {contextMenuEl, t} from './runtime.js';
import {type MenuChoices, hideContextMenu, menuState, popup} from './ui-dialogs.js';

export function bindMenu(trigger:HTMLElement,open:()=>void){
  trigger.setAttribute('aria-haspopup','menu');
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-controls','adcn-context-menu');
  const show=()=>{
    hideContextMenu();
    open();
    menuState.menuOwner=trigger;
    trigger.setAttribute('aria-expanded','true');
  };
  trigger.onclick=event=>{
    event.stopPropagation();
    if(menuState.menuOwner===trigger)hideContextMenu();else show();
  };
  trigger.onkeydown=event=>{
    if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
    event.preventDefault();show();
    const buttons=contextMenuEl?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    (event.key==='ArrowDown'?buttons?.[0]:buttons?.[buttons.length-1])?.focus();
  };
}

export function dropdown(trigger:HTMLElement,items:MenuChoices){
  bindMenu(trigger,()=>{
    const rect=trigger.getBoundingClientRect();
    popup(rect.left,rect.bottom+5,items.map(([label,fn])=>[t(label),fn]));
  });
}
