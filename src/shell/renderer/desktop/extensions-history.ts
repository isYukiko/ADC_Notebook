import {InputGroups, sample} from './core-input-history.js';

type Field = HTMLInputElement | HTMLTextAreaElement;
type History = ReturnType<typeof EditorCommands.history>;

// The Properties input is shared by many tags. Capture its owner with the
// value and range so replay works after switching tags or leaving the field.
export function trackExtensionText(field:Field, history:History, owner:()=>HTMLElement|undefined,
    replay:(direction:EditorCommands.Direction)=>void,
    focus:(node:HTMLElement,field:Field)=>void,
    change?:(node:HTMLElement,value:string)=>void){
  const groups=new InputGroups();
  let previous=sample(field),composing=false,pasting=false;
  function restore(node:HTMLElement,point:ReturnType<typeof sample>){
    return ()=>{
      focus(node,field);
      previous=point;
      field.value=point.value;
      change?.(node,point.value);
      field.setSelectionRange(point.start,point.end,point.direction);
    };
  }
  function record(type:string){
    const node=owner(),before=previous,after=sample(field);
    previous=after;
    if(!node||before.value===after.value)return;
    const group=groups.next(type,before,after);
    history.remember(restore(node,before),restore(node,after),node,{
      group,beforeBytes:2*before.value.length,afterBytes:2*after.value.length
    });
    change?.(node,after.value);
  }
  field.addEventListener('beforeinput',event=>{
    if(composing||!owner())return;
    const type=(event as InputEvent).inputType;
    if(type==='historyUndo'||type==='historyRedo'){
      event.preventDefault();
      replay(type==='historyUndo'?'undo':'redo');
      return;
    }
    previous=sample(field);
  });
  field.addEventListener('paste',()=>{
    pasting=true;
    history.separate();
    queueMicrotask(()=>{pasting=false});
  });
  field.addEventListener('compositionstart',()=>{
    previous=sample(field);
    composing=true;
  });
  field.addEventListener('compositionend',()=>{
    composing=false;
    record('composition');
  });
  field.addEventListener('input',event=>{
    if(!composing)record(pasting?'insertFromPaste':(event as InputEvent).inputType||'insertText');
  });
  return (value:string)=>{
    field.value=value;
    previous=sample(field);
  };
}
