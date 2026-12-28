import {api, contextMenuEl, isBrowseMode, t} from './runtime.js';
import {button, hideContextMenu, placeMenu} from './ui-dialogs.js';

// Resolve the owner before Chromium can focus an inactive Code field or crop frame.
// A live editor keeps its native selection. All other targets belong to the host.
export function bindEditorMenu(root:HTMLElement,route:(event:MouseEvent)=>void,
    inline?:(field:HTMLInputElement)=>void){
  root.addEventListener('mousedown',event=>{
    if(event.button===2&&(event.target as Element).closest('input,textarea,.size-frame'))
      event.preventDefault();
  },true);
  root.addEventListener('contextmenu',event=>{
    const field=document.activeElement;
    if(field!==event.target||!EditorFocus.textEditor(field)||isBrowseMode()){
      route(event);return;
    }
    event.preventDefault();event.stopPropagation();
    const dialog=field.closest('dialog');
    // A modal can only interact with its own descendants.
    const menu=dialog?document.createElement('div'):contextMenuEl!;
    if(dialog){
      menu.className='sim-tag-menu';
      menu.popover='auto';
      menu.ontoggle=()=>{if(!menu.matches(':popover-open'))menu.remove()};
      dialog.append(menu);
    }
    const row=document.createElement('div');
    row.className='menu-row';row.dataset.textMenu='';
    menu.replaceChildren(row);
    const start=field.selectionStart!,end=field.selectionEnd!,direction=field.selectionDirection;
    function action(label:string,run:()=>void){
      const entry=button(row,t(label),()=>{});
      entry.onmousedown=e=>e.preventDefault();
      entry.onclick=e=>{
        e.stopPropagation();
        if(dialog)menu.hidePopover();else hideContextMenu();
        if(!EditorFocus.textEditor(field)||!field.isConnected)return;
        field.focus({preventScroll:true});
        field.setSelectionRange(start,end,direction??'none');
        run();
      };
      return entry;
    }
    action('Copy',()=>{if(start===end)field.select();document.execCommand('copy')});
    action('Cut',()=>document.execCommand('cut')).disabled=start===end;
    action('Paste',()=>void api.paste());
    action('Select All',()=>field.select());
    if(inline&&field instanceof HTMLInputElement&&field.matches('.adcn-title-input'))
      action('Inline Equation…',()=>inline(field));
    if(dialog)menu.showPopover();else menu.hidden=false;
    placeMenu(menu,event.clientX,event.clientY);
  },true);
}
