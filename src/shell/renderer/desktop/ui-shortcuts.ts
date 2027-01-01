import {binding, bindings, setBindings, shortcutHints} from './core-shortcuts.js';
import {pick} from './runtime.js';
import {button, details, panel, panelActions, showPanel} from './ui-dialogs.js';

const shortcutTitles=Array.from(document.querySelectorAll<HTMLElement>('[title]'))
  .filter(node=>/Ctrl|Alt, H/.test(node.title)).map(node=>({node,title:node.title}));

function refreshShortcuts(){
  for(const {node,title} of shortcutTitles)node.title=shortcutHints(title);
  document.querySelectorAll('.image-slot kbd,.image-placeholder kbd').forEach(k=>k.textContent=binding('Ctrl+V'));
}

export function customizeShortcuts(){
  showPanel(pick('Customize Shortcuts','自定义快捷键'),'');
  ShortcutSettings.render(details,panelActions(),bindings,button,draft=>{
    setBindings(draft);refreshShortcuts();panel.close();
  });
}

export function bindUiShortcuts(){
  refreshShortcuts();
}
