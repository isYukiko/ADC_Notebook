import {DesktopViewStateLike} from './contracts.js';
import {stored} from './core-preferences.js';
import {el, pick} from './runtime.js';
import {dragState, setOutlineWidth} from './ui-workspace.js';

export function syncSidebars(s:DesktopViewStateLike,home:boolean){
  if(dragState.widthLibrary!==s.libraryRoot){
    dragState.widthLibrary=s.libraryRoot;
    setOutlineWidth(stored('outline-width',0));
  }
  el('pane-left').hidden=home||!s.layout.leftOutlineOpen;
  el('pane-right').hidden=home||!s.layout.rightToolboxOpen;
  for(const side of ['left','right']){
    const pane=el('pane-'+side),control=el('btn-toggle-'+side);
    control.setAttribute('aria-controls',pane.id);
    control.setAttribute('aria-expanded',String(!pane.hidden));
    control.title=pick(
      (pane.hidden?'Show ':'Hide ')+(side==='left'?'Outline and Files':'Tools and Properties'),
      (pane.hidden?'显示':'隐藏')+(side==='left'?'大纲与文件':'工具与属性'),
    );
    control.setAttribute('aria-label',control.title);
  }
}
