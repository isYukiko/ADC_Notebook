// Focus belongs to a single window. The main editor survives renders, but a
// nested session is scoped to the lifetime of its own dialog.
namespace EditorFocus {
  export type Field=HTMLInputElement|HTMLTextAreaElement;
  export type Point={doc:string;top:number;left:number} & (
    {mode:'Idle'} |
    {mode:'Selected';ids:string[];anchor:string|null;primary:string|null;cells?:TableEditing.CellSelection} |
    {mode:'Editing';key:string;start:number;end:number;direction:'forward'|'backward'|'none'}
  );
  export function textEditor(field:Element|null):field is HTMLTextAreaElement|HTMLInputElement{
    return (field instanceof HTMLTextAreaElement||
      (field instanceof HTMLInputElement&&field.selectionStart!==null))&&!field.disabled&&!field.readOnly&&!field.hasAttribute('data-cell-ready');
  }
  export function leaveField(field:HTMLInputElement|HTMLTextAreaElement){
    const pos=field.selectionEnd;
    if(pos!==null)field.setSelectionRange(pos,pos);
    field.blur();
    window.getSelection()?.removeAllRanges();
  }

  // A textarea with no separate preview (Code or an Extension field) must
  // not receive the caret on the first click. Keep keyboard focus and drag
  // selection native once the user is editing.
  export function selectBeforeEdit(field:HTMLTextAreaElement,select?:()=>void){
    field.addEventListener('mousedown',event=>{
      if(event.button!==0)return;
      // A modified Code click belongs to the Tag selection, even in browse mode.
      if(!select&&(event.ctrlKey||event.shiftKey||event.metaKey)&&
         (field.readOnly||field!==document.activeElement)){
        event.preventDefault();
        return;
      }
      if(event.detail>1||field===document.activeElement||field.readOnly)return;
      event.preventDefault();
      select?.();
    });
  }

  export interface Nested {
    host:HTMLElement;
    state:EditorCommands.SelectionMachine<HTMLElement>;
    dispatch:(event:KeyboardEvent)=>void;
    save?:()=>void;
  }

  export function create(panel:HTMLDialogElement,main:EditorCommands.Interaction,
      paint:(mode:EditorCommands.Mode,nested:boolean)=>void){
    // Equations share focus tracking but keep their own native dialog shortcuts.
    type Session=Nested|{host:HTMLTextAreaElement;state:EditorCommands.SelectionMachine<HTMLElement>};
    let session:Session|undefined;
    const activeSession=()=>panel.open&&session?.host.isConnected?session:undefined;
    function nested(){
      const child=activeSession();
      return child&&'dispatch' in child?child:undefined;
    }
    function attachEquation(input:HTMLTextAreaElement){
      const state=new EditorCommands.SelectionMachine<HTMLElement>();
      state.replace([input]);
      attach({host:input,state});
      if(document.activeElement===input)focusIn(input);
    }
    // Focus events are inputs to the machine. Neither keyboard dispatch nor
    // the status indicator needs to reconstruct a mode from DOM styling.
    function focusIn(field:HTMLElement){
      const child=activeSession();
      if(child){
        const tag=child.state.single;
        if(tag&&textEditor(field)&&(tag.contains(field)||field.id==='sim-name'))
          child.state.edit('draft',field);
      }else if(field.closest('#doc-view')){
        const table=field.closest('[data-address]')?.closest('table');
        if(table)main.cells(table,textEditor(field)?field:undefined);
        else if(textEditor(field)&&field.dataset.draftKey)main.edit('draft',field);
      }
      requestModeUpdate();
    }
    let pending=false;
    function requestModeUpdate(){
      if(pending)return;
      pending=true;
      queueMicrotask(()=>{
        pending=false;
        const child=activeSession();
        paint((child?.state??main).mode,!!child&&'dispatch' in child);
      });
    }
    function attach(child:Session){
      session=child;
      panel.addEventListener('close',()=>{
        if(session===child)session=undefined;
        requestModeUpdate();
      },{once:true});
      requestModeUpdate();
    }
    document.addEventListener('focusout',event=>{
      const field=event.target;
      if(!(field instanceof HTMLElement))return;
      main.blur(field);
      session?.state.blur(field);
      requestModeUpdate();
    },true);
    document.addEventListener('adc-cell-edit',event=>{
      if(event.target instanceof HTMLTextAreaElement&&event.target===document.activeElement)focusIn(event.target);
    });
    panel.addEventListener('close',()=>{
      // Capture close on both the editor panel and its confirmation dialogs.
      const selection=window.getSelection();
      if(session&&selection&&!selection.isCollapsed)selection.removeAllRanges();
      requestModeUpdate();
    },true);
    return {attach,attachEquation,nested,focusIn,requestModeUpdate};
  }
}
