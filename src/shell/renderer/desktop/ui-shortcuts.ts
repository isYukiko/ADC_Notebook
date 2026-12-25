import {pick} from './runtime.js';
import {button, details, panel, panelActions, showPanel} from './ui-dialogs.js';

// Keep the original chord as the command ID so every editor keeps its own scope checks.
export const {commands,loadShortcuts}=ShortcutSettings;

export let bindings=loadShortcuts();

export const binding=(id:string)=>bindings.get(id)??id;

export function shortcutHints(text:string){
  return text.replace(/(?:Ctrl\s*\+\s*(?:(?:Alt|Shift)\s*\+\s*)?[A-Z0=](?![A-Za-z])|Alt\s*\+\s*=|\bDelete\b(?= to remove| 删除| Remove| 移除)|Alt, H, 4|(?:Type|输入) \/)/g,raw=>{
    if(raw.endsWith(' /'))return raw.slice(0,-1)+binding('/');
    if(raw==='Alt, H, 4')return binding('Ctrl+Shift+X')==='Ctrl+Shift+X'?raw:binding('Ctrl+Shift+X');
    return binding(raw.replace(/\s/g,''));
  });
}

const shortcutTitles=Array.from(document.querySelectorAll<HTMLElement>('[title]'))
  .filter(node=>/Ctrl|Alt, H/.test(node.title)).map(node=>({node,title:node.title}));

function refreshShortcuts(){
  for(const {node,title} of shortcutTitles)node.title=shortcutHints(title);
  document.querySelectorAll('.image-slot kbd').forEach(k=>k.textContent=binding('Ctrl+V'));
}

export function customizeShortcuts(){
  showPanel(pick('Customize Shortcuts','自定义快捷键'),'');
  ShortcutSettings.render(details,panelActions(),bindings,button,draft=>{
    bindings=draft;refreshShortcuts();panel.close();
  });
}

export function bindUiShortcuts(){
  refreshShortcuts();
}
