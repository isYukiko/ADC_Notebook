// Keep the original chord as the command ID so every editor keeps its own scope checks.
export const {commands,loadShortcuts}=ShortcutSettings;

export let bindings=loadShortcuts();

export function setBindings(next:typeof bindings){bindings=next}

export const binding=(id:string)=>bindings.get(id)??id;

export function shortcutHints(text:string){
  return text.replace(/(?:Ctrl\s*\+\s*(?:(?:Alt|Shift)\s*\+\s*)?[A-Z0=](?![A-Za-z])|Alt\s*\+\s*=|\bDelete\b(?= to remove| 删除| Remove| 移除)|Alt, H, 4|(?:Type|输入) \/)/g,raw=>{
    if(raw.endsWith(' /'))return raw.slice(0,-1)+binding('/');
    if(raw==='Alt, H, 4')return binding('Ctrl+Shift+X')==='Ctrl+Shift+X'?raw:binding('Ctrl+Shift+X');
    return binding(raw.replace(/\s/g,''));
  });
}
