// One capture path for physical keys and remapped commands. Native inputs and
// cells handle their own editing. Only unconsumed canvas keys reach navigation.
namespace EditorInput {
  export function chord(e:KeyboardEvent){
    const key=e.code==='Equal'||e.code==='NumpadAdd'?'=':e.code==='Minus'?'-':e.code==='Slash'?'/':
      /^(Key[A-Z]|Digit\d)$/.test(e.code)?e.code.slice(-1):e.key.length===1?e.key.toUpperCase():e.key;
    return (e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+key;
  }
  // Both editors receive canonical shortcuts after remapping.
  export const documentCommand=(e:KeyboardEvent)=>EditorCommands.resolve(chord(e),id=>id);
  export function plainDelete(e:KeyboardEvent){
    return e.key==='Delete'&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey&&!e.isComposing&&!e.repeat&&!e.defaultPrevented;
  }

  export class EnterSequence {
    private pending?:{doc:string;time:number};
    reset(){this.pending=undefined}
    accept(doc:string,time:number){
      const last=this.pending;
      if(last?.doc===doc&&time>=last.time&&time-last.time<=500){
        this.reset();return true;
      }
      this.pending={doc,time};
      return false;
    }
  }

  type NestedActions={
    host:HTMLElement;
    state:EditorCommands.SelectionMachine<HTMLElement>;
    name:HTMLInputElement;
    visible:()=>HTMLElement[];
    paint:()=>void;
    focus:(node:HTMLElement,reveal?:boolean)=>void;
    edit:(node:HTMLElement)=>void;
    remove:(nodes:HTMLElement[])=>void;
    replay:(direction:EditorCommands.Direction)=>void;
    save:()=>void;
    localUndo:(target:HTMLElement)=>boolean;
    isHeader:(target:HTMLElement)=>boolean;
  };

  export function nestedHandler(actions:NestedActions){
    const {host,state:parts,name,visible,paint,focus}=actions;
    return (e:KeyboardEvent)=>{
      if(host.inert||!(e.target instanceof HTMLElement))return;
      const target=e.target;
      const command=documentCommand(e);
      if(command){
        if(command!=='save'&&actions.localUndo(target))return;
        consume(e);
        if(command==='save'){if(!e.repeat)actions.save()}
        else actions.replay(command);
        return;
      }
      const input=EditorFocus.textEditor(target);
      const mode=parts.mode;
      const header=actions.isHeader(target);
      if(!input&&!target.isContentEditable&&chord(e)==='Ctrl+A'){
        consume(e);
        if(e.repeat)return;
        window.getSelection()?.removeAllRanges();
        if(mode==='Selected'){
          const rows=visible();
          const owner=rows.find(node=>parts.ids.has(node));
          if(owner&&!header)focus(owner,false);
          if(parts.selectAll(rows))paint();
        }
        return;
      }
      if(e.key==='Tab'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&parts.ids.size&&
          (header||input&&host.contains(target))){
        const next=parts.adjacent(visible(),!e.shiftKey);
        if(next){consume(e);focus(next)}
        return;
      }
      if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!parts.ids.size)return;
      const current=parts.single;
      if(e.key==='Escape'){
        if(input&&target!==name&&!host.contains(target))return;
        if(!input&&!header&&target!==document.body&&!host.contains(target))return;
        consume(e);
        if(input)EditorFocus.leaveField(target);
        else {target.blur();window.getSelection()?.removeAllRanges()}
        parts.escape(input?current:undefined);
        paint();
        if(parts.single)focus(parts.single);
        return;
      }
      if(!header||mode!=='Selected')return;
      if(plainDelete(e)){
        consume(e);actions.remove([...parts.ids]);
      }else if(e.key==='Enter'){
        consume(e);if(!e.repeat&&current)actions.edit(current);
      }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        consume(e);
        const next=parts.adjacent(visible(),e.key==='ArrowDown');
        if(next)focus(next);
      }
    };
  }

  function consume(event:KeyboardEvent){
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  type Options={
    panel:HTMLDialogElement;
    overlayKey:(event:KeyboardEvent)=>boolean;
    bindings:()=>ReadonlyMap<string,string>;
    commands:()=>readonly string[];
    paste:()=>void;
    nested:()=>EditorFocus.Nested|undefined;
    documentDialog:()=>boolean;
    selection:EditorCommands.Interaction;
    documentId:()=>string|null|undefined;
    blocked:(jump:boolean)=>boolean;
    canInsert:()=>boolean;
    step:(down:boolean)=>void;
    jump:(end:boolean)=>void;
    insert:(anchor?:string,above?:boolean)=>void;
    openBlockDialog:(node:HTMLElement)=>void;
    editImage:(node:HTMLElement)=>void;
    editTable:(node:HTMLElement)=>void;
  };

  export function install(options:Options){
    const {panel,selection}=options;
    const binding=(id:string)=>options.bindings().get(id)??id;
    function enterField(field:EditorFocus.Field,preventScroll=false){
      enterTarget=field;
      field.focus({preventScroll});
    }
    // Only consecutive, distinct Enter presses on the idle canvas may append text.
    const sequence=new EnterSequence();
    const resetEnter=()=>sequence.reset();
    let enterTarget:HTMLTextAreaElement|HTMLInputElement|undefined;
    window.addEventListener('blur',()=>{resetEnter();enterTarget=undefined});
    window.addEventListener('keyup',event=>{if(event.key==='Enter')enterTarget=undefined},true);
    document.addEventListener('pointerdown',resetEnter,true);
    document.addEventListener('focusin',resetEnter,true);
    window.addEventListener('keydown',event=>{
      // One physical press may change editor state only once. Preserve native text repeats.
      if(event.repeat&&!event.isComposing&&['Escape','Enter','Delete'].includes(event.key)){
        const target=event.target;
        const typing=target instanceof HTMLElement&&(target.isContentEditable||EditorFocus.textEditor(target));
        resetEnter();
        if(event.key==='Escape'||!typing||(event.key==='Enter'&&target===enterTarget)){
          consume(event);return;
        }
      }
      if(event.key==='Enter'&&!event.repeat)enterTarget=undefined;
      if(event.key!=='Enter'||event.repeat||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)resetEnter();
      // Floating controls own physical keys before remapping or cell capture.
      if(options.overlayKey(event)){
        resetEnter();consume(event);return;
      }
      route(event);
    },true);
    // Translate only changed bindings before table capture and focused controls run.
    const routedKeys=new WeakSet<KeyboardEvent>();
    function route(e:KeyboardEvent){
      if(e.isComposing||e.metaKey||e.defaultPrevented||!(e.target instanceof Element))return;
      const nested=options.nested();
      if(nested){
        // A confirmation or popover owns the keyboard until it closes.
        if(panel.querySelector(':popover-open')||Array.from(document.querySelectorAll('dialog[open]')).some(d=>d!==panel)){
          const key=chord(e);
          if((key==='Ctrl+A'||key===binding('Ctrl+A'))&&!EditorFocus.textEditor(e.target)&&!e.target.closest('[contenteditable]')){
            consume(e);
            window.getSelection()?.removeAllRanges();
          }
          if(key===binding('Ctrl+S'))e.preventDefault();
          return;
        }
      }else if(panel.open&&!options.documentDialog())return;
      if(!routedKeys.has(e)&&(e.ctrlKey||e.altKey||/^F\d+$/.test(e.key)||['Tab','Delete','/'].includes(e.key)))remapShortcut(e,e.target);
      if(!e.cancelBubble&&!e.defaultPrevented)nested?.dispatch(e);
    }
    function remapShortcut(e:KeyboardEvent,target:Element){
      const bindings=options.bindings();
      const pressed=chord(e);
      // Older profiles may have assigned F2 before cell editing reserved it.
      if(pressed==='F2'&&target.closest('.adcn-table [data-address]'))return;
      if(bindings.get(pressed)===pressed)return;
      const id=options.commands().find(action=>binding(action)===pressed);
      if(!id&&!bindings.has(pressed))return;
      if(document.querySelector('dialog[open]')&&!panel.open)return;
      const action=id??pressed;
      // The table owns Alt+Enter. Tag insertion bindings only apply on the canvas.
      if(action==='Alt+Enter'||action==='Alt+Shift+Enter'||pressed==='Alt+Enter'||pressed==='Alt+Shift+Enter'){
        if(panel.open||!options.documentId()||!target.matches('body,#doc-view,#pane-center,#doc-view .tag-bar,#doc-view .paragraph textarea.adcn-textarea'))return;
      }
      if((action==='Tab'||action==='/')&&!target.matches('textarea.adcn-textarea'))return;
      if(action==='Delete'&&target.closest('textarea,input,select,[contenteditable]'))return;
      if(!id){
        e.stopImmediatePropagation();
        if(pressed!=='/'&&pressed!=='Tab')e.preventDefault();
        return;
      }
      consume(e);
      const parts=id.split('+'),key=parts.pop()!;
      const code=key==='='?'Equal':key==='-'?'Minus':key==='/'?'Slash':key==='0'?'Digit0':key.length===1?'Key'+key:key;
      const routed=new KeyboardEvent('keydown',{bubbles:true,cancelable:true,repeat:e.repeat,code,
        key:key.length===1?key.toLowerCase():key,ctrlKey:parts.includes('Ctrl'),altKey:parts.includes('Alt'),shiftKey:parts.includes('Shift')});
      routedKeys.add(routed);
      if(!target.dispatchEvent(routed))return;
      // Synthetic key events have no native editing default.
      const native:Record<string,string>={'Ctrl+A':'selectAll','Ctrl+C':'copy','Ctrl+X':'cut','Ctrl+Z':'undo','Ctrl+Y':'redo','Ctrl+Shift+Z':'redo'};
      if(id==='Ctrl+V')options.paste();
      else if(native[id])document.execCommand(native[id]!);
    }

    document.addEventListener('keydown',event=>{
      const {key,altKey,shiftKey}=event;
      if(key!=='Enter'&&key!=='ArrowUp'&&key!=='ArrowDown')return;
      const doc=options.documentId();
      const jump=key!=='Enter'&&event.ctrlKey&&!shiftKey&&!altKey;
      if(!doc||event.defaultPrevented||event.isComposing||(event.ctrlKey&&!jump)||event.metaKey||
         (shiftKey&&!altKey)||options.blocked(jump)||document.querySelector('dialog[open],:popover-open')){
        resetEnter();return;
      }
      const target=event.target;
      if(!(target instanceof HTMLElement))return;
      if(selection.target?.kind==='cell'){resetEnter();return}
      const mode=selection.mode;
      const editing=selection.target?.field===target&&target.matches('#doc-view .paragraph textarea.adcn-textarea');
      if(!editing&&!target.matches('body,#doc-view,#pane-center,#doc-view .tag-bar')){
        resetEnter();return;
      }
      if(jump){
        resetEnter();
        if(mode==='Editing')return;
        event.preventDefault();
        if(!event.repeat)options.jump(key==='ArrowDown');
        return;
      }
      if(mode!=='Idle')resetEnter();
      if(key!=='Enter'){
        if(mode==='Selected'&&!altKey){event.preventDefault();options.step(key==='ArrowDown')}
        return;
      }
      if(event.repeat)return;
      if(mode==='Idle'){
        if(altKey||!window.getSelection()?.isCollapsed){resetEnter();return}
        event.preventDefault();
        if(options.canInsert()&&sequence.accept(doc,event.timeStamp))options.insert();
        return;
      }
      if(mode==='Selected'&&!selection.single)return;
      if(mode==='Selected'&&altKey&&!shiftKey){
        event.preventDefault();options.insert(selection.single);return;
      }
      if(mode==='Editing'&&(!editing||!altKey))return;
      const node=editing?target.closest<HTMLElement>('.adcn-block-item'):
        document.querySelector<HTMLElement>('#doc-view .adcn-block-item[data-block="'+CSS.escape(selection.single!)+'"]');
      if(!node&&mode==='Selected'&&!altKey){
        const title=document.querySelector<HTMLInputElement>('#doc-view .adcn-section-card[data-section="'+CSS.escape(selection.single!)+'"] .adcn-title-input');
        if(title){
          event.preventDefault();enterField(title,true);
          title.setSelectionRange(title.value.length,title.value.length);
          title.scrollIntoView({block:'nearest',inline:'nearest'});
        }
        return;
      }
      if(!node)return;
      if(node.matches('.paragraph,.conclusion')){
        event.preventDefault();
        if(altKey){if(node.matches('.paragraph'))options.insert(node.dataset.block,shiftKey);return}
        const field=node.querySelector<HTMLTextAreaElement>('textarea.adcn-textarea');
        if(field){
          enterField(field,true);
          field.setSelectionRange(field.value.length,field.value.length);
          field.scrollIntoView({block:'nearest',inline:'nearest'});
        }
      }else if(!altKey&&node.matches('.table')){
        event.preventDefault();
        options.editTable(node);
      }else if(!altKey&&node.matches('.image')){
        event.preventDefault();
        options.editImage(node);
      }else if(!altKey&&node.matches('.code,.ic-record,.math')){
        event.preventDefault();
        if(node.matches('.ic-record,.math'))options.openBlockDialog(node);
        else{
          const field=node.querySelector('textarea');
          if(field)enterField(field,true);
        }
      }
    });
    return {enterField,resetEnter};
  }
}
