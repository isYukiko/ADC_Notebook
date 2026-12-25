import {draftsReady} from './core-drafts.js';
import {saveDocument} from './core-history.js';
import {EditorPoint, restorePoint} from './interaction-focus.js';
import {documentCommand} from './runtime.js';
import {closePanel, details, panel, panelFooter} from './ui-dialogs.js';

const finishProperties=async()=>{
  if(await draftsReady()&&panel.open&&details.querySelector('#doc-fields'))panel.close();
};

export const panelState={
  panelReturn: (undefined) as EditorPoint|undefined,
};

export function resumePanel(point=panelState.panelReturn,scroll=true){
  const origin=panelState.panelReturn;
  const resume=()=>{if(!panel.open&&panelState.panelReturn===origin)restorePoint(point,scroll)};
  if(panel.open)panel.addEventListener('close',resume,{once:true});
  else resume();
}

export function bindUiDialogEvents(){
  document.querySelectorAll<HTMLElement>('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog')!.close());
  closePanel.onclick=()=>{
    if(details.querySelector('#doc-fields')){void finishProperties();return}
    panel.close();resumePanel();
  };
  panel.addEventListener('cancel',event=>{
    if(details.querySelector('#doc-fields')){event.preventDefault();void finishProperties()}
    else if(!event.defaultPrevented)resumePanel();
  });
  panel.addEventListener('keydown',event=>{
    if(event.isComposing||event.defaultPrevented)return;
    const equation=details.querySelector<HTMLTextAreaElement>('#tex');
    if(equation&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){
      const inActions=panelFooter.contains(event.target as Node);
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(event.repeat)return;
        if(inActions)closePanel.click();
        else closePanel.focus();
        return;
      }
      if(inActions&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
        event.preventDefault();event.stopPropagation();
        if(event.key==='ArrowUp'){equation.focus();return}
        const buttons=Array.from(panelFooter.querySelectorAll<HTMLButtonElement>('button:enabled:not([hidden])'));
        const index=buttons.indexOf(event.target as HTMLButtonElement);
        const step=event.key==='ArrowLeft'?-1:1;
        if(index>=0)buttons[(index+step+buttons.length)%buttons.length]!.focus();
        return;
      }
    }
    if(!event.isComposing&&!event.metaKey&&documentCommand(event)==='save'&&details.querySelector('#doc-fields')){
      event.preventDefault();if(!event.repeat)saveDocument();
    }
  });
  // A modal backdrop targets the dialog itself, just like its padding. Only
  // dismiss a click that started and ended outside, never a drag or text selection.
  for(const dialog of document.querySelectorAll<HTMLDialogElement>('dialog')){
    let backdrop=false;
    const outside=(event:MouseEvent)=>{
      if(event.target!==dialog)return false;
      const r=dialog.getBoundingClientRect();
      return event.clientX<r.left||event.clientX>=r.right||event.clientY<r.top||event.clientY>=r.bottom;
    };
    dialog.addEventListener('pointerdown',event=>{
      backdrop=event.isPrimary&&event.button===0&&outside(event);
    },true);
    dialog.addEventListener('pointercancel',()=>{backdrop=false});
    dialog.addEventListener('click',event=>{
      const dismiss=backdrop&&outside(event);
      backdrop=false;
      if(!dismiss||!dialog.open)return;
      event.preventDefault();event.stopPropagation();
      // Use the existing Cancel path, including property validation and template cleanup.
      dialog.querySelector<HTMLButtonElement>('[data-close]')!.click();
    },true);
  }
}
