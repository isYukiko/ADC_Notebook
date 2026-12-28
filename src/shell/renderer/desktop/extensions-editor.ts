import type {Input, ViewBlock} from './contracts.js';
import {persist, stored} from './core-preferences.js';
import {shortcutHints} from './core-shortcuts.js';
import {extensionScreenshot} from './extensions-groups.js';
import {trackExtensionText} from './extensions-history.js';
import {extensionKey} from './extensions-library.js';
import {layoutProfile, profileFields, profileFor, specProfile} from './extensions-profiles.js';
import {editorFocus, enterField, extensionMode, requestModeUpdate} from './interaction-focus.js';
import {isDocReadOnly, pick, plainDelete, sessionState, t} from './runtime.js';
import {imageControls, loadImage} from './tags-image-controls.js';
import {button, details, panel, panelFooter, tip} from './ui-dialogs.js';
import {bindEditorMenu} from './ui-editor-menu.js';
import {icon, tones} from './ui-icons.js';
import {standardColors} from './ui-palette.js';
import {showSortMode} from './ui-project-list.js';
import {tags} from './ui-tool-schema.js';

export function simulationPanel(host:HTMLElement,input:Input,block?:ViewBlock,editing=false,
    commitTag?:(session:ExtensionDraft.Session,target:HTMLElement)=>Promise<boolean|undefined>){
  const fields={...input.fields};

  const pending=new Set<Promise<void>>();
  const binding=new WeakMap<HTMLElement,ExtensionDraft.FieldBinding>();
  const shotBytes=(items:ExtensionDraft.FieldBinding['items'])=>
    items.reduce((bytes,item)=>bytes+(typeof item.source==='number'?0:item.source.byteLength),0);
  host.classList.add('simulation-panel');
  const profile=profileFor(input.extensionName);
  const profileCatalog=profile?[...profile.sections.flat(),...profile.extras]:[];
  const specialized=profile&&input.fieldLayout?.some(x=>x.key.startsWith('custom-profile-'))?profile:undefined;
  const layout=new Map((input.fieldLayout??[]).map((x,i)=>[x.key,{...x,index:i}]));
  function seedGroup(part:number,prefix:string,index=1){
    if(!specialized)return;
    const owner=prefix+(part===1?'Corner':'Analysis '+index);
    if(Array.from(layout.values()).some(entry=>entry.custom?.owner===owner))return;
    for(const entry of profileFields(specialized,part,prefix,index))layout.set(entry.key,{...entry,index:layout.size});
  }
  let syncSelection=()=>{},syncActions=()=>{};
  const parts=new EditorCommands.SelectionMachine<HTMLElement>(isDocReadOnly);
  let dragged:HTMLElement|undefined,marker:HTMLElement|undefined;
  let closeImage:(()=>void)|undefined;
  function resetImage(){closeImage?.();closeImage=undefined}
  function paintParts(){
    resetImage();
    for(const node of host.querySelectorAll('.sim-selected'))node.classList.remove('sim-selected');
    for(const node of parts.ids)node.classList.add('sim-selected');
    syncSelection();requestModeUpdate();
  }
  function select(node:HTMLElement){parts.replace([node]);paintParts()}
  function clearPart(){parts.clear();paintParts()}
  function focusPart(node:HTMLElement,reveal=true){
    const target=node.querySelector<HTMLElement>('.sim-field-head')??node;
    target.focus({preventScroll:true});
    if(parts.single!==node)select(node);
    if(reveal)target.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function returnPartFocus(){
    if(parts.single&&!host.inert)focusPart(parts.single,false);
  }
  function visibleParts(){
    return Array.from(host.querySelectorAll<HTMLElement>('.sim-field,.sim-heading'))
      .filter(n=>!n.closest('[hidden],.sim-fold-hidden')&&n.getClientRects().length);
  }
  function restoreParts(point:ReturnType<typeof parts.snapshot>,reveal=false){
    const live=new Set(visibleParts());
    const focus=point.ids.find(n=>live.has(n));
    if(focus)focusPart(focus,reveal);
    else if(document.activeElement instanceof HTMLElement&&host.contains(document.activeElement))document.activeElement.blur();
    parts.restore(point,live);paintParts();
  }
  function removeParts(nodes:HTMLElement[],before=parts.snapshot()){
    const visible=visibleParts();
    const removed=new Set(nodes);
    const affected=visible.filter(n=>removed.has(n));
    if(!affected.length)return;
    const previous=visible[visible.indexOf(affected[0]!)-1];
    const after={ids:previous?[previous]:[],anchor:previous??null};
    const apply=(deleted:boolean,reveal=false)=>{
      for(const n of affected)n.hidden=deleted;
      applyFolds();
      restoreParts(deleted?after:before,reveal);
    };
    const commit=()=>{remember(()=>apply(false),()=>apply(true));apply(true,true)};
    if(affected.length===1){commit();return}
    const prompt=document.createElement('dialog');
    prompt.className='extension-confirm';
    prompt.innerHTML='<h2>'+t('Delete Selected Tags?')+'</h2><p>'+pick('Remove '+affected.length+' visible tags from this extension?','从此扩展中移除 '+affected.length+' 个可见标签？')+'</p><div class="actions"></div>';
    const row=prompt.querySelector<HTMLElement>('.actions')!;
    const cancel=button(row,t('Cancel'),()=>prompt.close(),'outline');
    cancel.dataset.close='';
    button(row,t('Delete'),()=>prompt.close('delete'),'danger');
    prompt.onclose=()=>{
      prompt.remove();
      if(!panel.open||!host.isConnected)return;
      if(prompt.returnValue==='delete')commit();
      else restoreParts(before);
    };
    panel.append(prompt);prompt.showModal();cancel.focus();
  }
  const clearMarker=()=>{marker?.removeAttribute('data-insert');marker=undefined};
  const color:Record<string,string>={Module:'#2769de',Library:'#7156cd','Testbench Path':'#00857f',Cellview:'#bb6817',Config:'#517097',Process:'#8452c9',VDD:'#127fae',Temperature:'#d36b32',Comment:'#bb4380','Design Variable':'#098778',Analysis:'#286adf','Run Options':'#8051c8',Outputs:'#13885e'};
  let undoButton:HTMLButtonElement,redoButton:HTMLButtonElement;
  const history=EditorCommands.history((undo,redo)=>{
    undoButton.disabled=!undo;redoButton.disabled=!redo;
  });
  const {remember}=history;
  function focusText(node:HTMLElement,field:EditorFocus.Field){
    applyFolds(node);
    if(parts.single!==node)select(node);
    field.focus({preventScroll:true});
    if(document.activeElement===field&&parts.target?.field!==field)editorFocus.focusIn(field);
  }
  function replay(direction:EditorCommands.Direction){
    if(host.inert)return;
    const top=host.scrollTop,left=host.scrollLeft;
    if(!history.replay(direction))return;
    // Image history repaints the live size and alignment controls. Dispose
    // them only if the selected screenshot no longer belongs to this field.
    if(closeImage&&!parts.single?.querySelector('.shot-selected'))resetImage();
    const status=host.parentElement?.querySelector('.sim-save-one');
    if(status)status.textContent=t('Save Tag');
    if([...parts.ids].some(n=>!host.contains(n)||n.hidden))clearPart();
    applyFolds();syncRemovals();syncSelection();
    if(!closeImage&&parts.single&&!parts.single.contains(document.activeElement)&&!host.parentElement?.querySelector('.sim-settings :focus'))focusPart(parts.single,false);
    host.scrollTop=top;host.scrollLeft=left;
  }
  function rememberPosition(node:HTMLElement){
    const point=parts.snapshot();
    const beforeBytes=Array.from(node.querySelectorAll<HTMLElement>('.sim-field')).reduce((bytes,wrap)=>
      bytes+2*wrap.querySelector('textarea')!.value.length+shotBytes(binding.get(wrap)!.items),0);
    const swap=EditorCommands.swap(()=>({parent:node.parentElement,next:node.nextSibling}),({parent,next})=>{
      if(parent)parent.insertBefore(node,next);else node.remove();
      applyFolds();restoreParts(point);
    });
    remember(swap,swap,undefined,{beforeBytes});
  }
  function rememberStyle(node:HTMLElement){
    remember(EditorCommands.swap(()=>{
      const {width,allowImages,level}=node.dataset;
      return {width,allowImages,level,tone:node.style.getPropertyValue('--field-tone')};
    },({tone,...style})=>{
      for(const [key,value] of Object.entries(style)){
        if(value===undefined)delete node.dataset[key];else node.dataset[key]=value;
      }
      node.style.setProperty('--field-tone',tone);focusPart(node,false);syncSelection();
    }));
  }
  function setFolded(wrap:HTMLElement,folded:boolean){
    wrap.classList.toggle('sim-folded',folded);
    const fold=wrap.querySelector('.sim-fold')!;
    fold.setAttribute('aria-expanded',String(!folded));
    fold.setAttribute('aria-label',(folded?pick('Expand ','展开 '):pick('Collapse ','折叠 '))+wrap.dataset.label);
  }
  function decorate(wrap:HTMLElement,caption:HTMLElement,name:string,title:string){
    const pref=layout.get(name);

    wrap.dataset.original=title;
    wrap.style.setProperty('--field-tone',pref?.color&&/^#[a-f0-9]{6}$/i.test(pref.color)?pref.color:color[title]??'#527099');
    if(pref?.width)wrap.dataset.width=pref.width;
    title=pref?.label||title;
    caption.textContent=title;
    wrap.dataset.field=name;
    if(pref?.custom)wrap.dataset.custom='true';
    wrap.dataset.label=title;
    const head=document.createElement('div');head.className='sim-field-head';
    caption.replaceWith(head);head.append(caption);
    const foldButton=button(head,icon('ChevronDown'),toggle,'sim-fold',title);
    function toggle(){
      const was=wrap.classList.contains('sim-folded');
      if(editing){
        const before=parts.snapshot();
        remember(()=>{setFolded(wrap,was);restoreParts(before)},()=>{setFolded(wrap,!was);focusPart(wrap,false)});
      }
      setFolded(wrap,!was);
      if(editing)focusPart(wrap);
    }
    setFolded(wrap,!!pref?.collapsed);
    if(!editing)return;
    wrap.addEventListener('focusin',e=>{if(e.target===head||e.target instanceof HTMLTextAreaElement)select(wrap)});
    wrap.addEventListener('click',e=>{
      if(!(e.target as Element).closest('button,textarea,input,select,.sim-shot'))focusPart(wrap);
      else if(parts.single!==wrap)select(wrap);
    });
    head.tabIndex=0;foldButton.tabIndex=-1;
    head.draggable=true;
    head.title=pick('Drag to reorder · Delete to remove','拖动排序 · Delete 删除');
    head.onmousedown=e=>{if(!(e.target as Element).closest('button'))head.focus({preventScroll:true})};
    head.ondragstart=e=>{
      if(!e.dataTransfer)return;
      e.stopPropagation();dragged=wrap;select(wrap);
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('application/x-sim-field',title);
    };
    head.ondragend=()=>{clearMarker();dragged=undefined};
    function side(e:DragEvent){
      const b=wrap.getBoundingClientRect(),a=dragged!.getBoundingClientRect();
      const sameLine=a.top<b.bottom&&a.bottom>b.top;
      return sameLine?e.clientX<b.left+b.width/2:e.clientY<b.top+b.height/2;
    }
    wrap.ondragover=e=>{
      if(!dragged||dragged.parentElement!==wrap.parentElement||dragged===wrap)return;
      e.preventDefault();e.stopPropagation();clearMarker();marker=wrap;
      wrap.dataset.insert=side(e)?'before':'after';
    };
    wrap.ondragleave=e=>{if(marker===wrap&&!wrap.contains(e.relatedTarget as Node|null))clearMarker()};
    wrap.ondrop=e=>{
      if(!dragged||dragged.parentElement!==wrap.parentElement||dragged===wrap)return;
      e.preventDefault();e.stopPropagation();
      const before=side(e);
      if((before?wrap.previousSibling:wrap.nextSibling)!==dragged){
        rememberPosition(dragged);
        if(before)wrap.before(dragged);else wrap.after(dragged);
      }
      clearMarker();dragged=undefined;syncSelection();
    };
    const remove=()=>removeParts([wrap]);
    const del=button(head,icon('Trash2'),remove,'sim-remove',pick('Remove ','移除 ')+title);
    del.tabIndex=-1;
    del.addEventListener('click',e=>e.stopPropagation());
    del.setAttribute('aria-label',pick('Remove ','移除 ')+title);
    head.onkeydown=e=>{
      if(e.target!==head)return;
      if(plainDelete(e))remove();
      else if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}
      else if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&['ArrowUp','ArrowDown'].includes(e.key)){
        const nodes=children(wrap.parentElement!).filter(n=>!n.hidden);
        const up=e.key==='ArrowUp',other=nodes[nodes.indexOf(wrap)+(up?-1:1)];
        if(other){rememberPosition(wrap);if(up)other.before(wrap);else other.after(wrap);syncSelection();head.focus()}
      }else return;
      e.preventDefault();e.stopPropagation();
    };
    wrap.hidden=!!pref?.removed;
  }
  const children=(parent:HTMLElement)=>Array.from(parent.querySelectorAll<HTMLElement>(':scope > .sim-field'));
  function titleOf(parent:HTMLElement){
    return parent.querySelector<HTMLElement>(parent===host?':scope > .sim-heading > span':':scope > .row > strong')!;
  }
  function setTitle(parent:HTMLElement,custom?:string){
    const h=titleOf(parent);
    if(custom!==undefined)parent.dataset.customTitle=custom;
    h.textContent=parent.dataset.customTitle||parent.dataset.defaultTitle||'';
    if(parent===host)h.parentElement!.dataset.label=h.textContent;
  }
  function initTools(){
    const tools=document.createElement('div');tools.className='sim-tools';
    tools.innerHTML='<strong>'+t('Tools')+'</strong><div class="sim-settings">'+
      '<strong>'+t('Properties')+'</strong>'+
      '<label>'+t('Name')+'<input maxlength="64" id="sim-name"></label>'+
      '<label>'+pick('Width','宽度')+'<select id="sim-width"><option value="">'+t('Auto')+'</option>'+
      [2,3,4,6].map(n=>'<option value="'+n+'">'+Math.round(n/6*100)+'%</option>').join('')+'</select></label>'+
      '<div class="sim-palette" role="group" aria-label="'+t('Color')+'"></div></div>';
    host.after(tools);
    const controls=document.createElement('span');controls.className='sim-history';
    tools.querySelector('strong')!.append(controls);
    function historyButton(direction:EditorCommands.Direction,label:string,hint:string){
      const btn=button(controls,icon('Undo2'),()=>replay(direction),'sim-'+direction,shortcutHints(t(hint)));
      btn.setAttribute('aria-label',t(label));btn.disabled=true;
      btn.onmousedown=e=>e.preventDefault();
      return btn;
    }
    undoButton=historyButton('undo','Undo','Undo (Ctrl+Z)');
    redoButton=historyButton('redo','Redo','Redo (Ctrl+Y or Ctrl+Shift+Z)');
    host.addEventListener('focusout',history.separate);
    tools.addEventListener('focusout',history.separate);

    const library=document.createElement('div');library.className='sim-library';
    library.innerHTML='<div class="sim-new"><input maxlength="64" placeholder="'+t('New Tag Name')+'" aria-label="'+t('New Tag Name')+'"><button type="button" aria-label="'+t('Create Tag')+'">'+icon('Plus')+'</button></div>'+
      '<details open><summary>TagLib</summary><div class="sim-options sim-custom"></div></details>';
    tools.querySelector('.sim-settings')!.before(library);
    const levels=document.createElement('div');levels.className='sim-levels';
    library.prepend(levels);
    for(const n of [1,2,3]){
      const [text,,tone]=tags['sec-h'+n]!;
      const b=button(levels,text,()=>{
        if(parts.single?.classList.contains('sim-heading'))applyLevel(parts.single,n);
      },'adcn-tag-btn',text);
      b.dataset.level=String(n);b.style.setProperty('--tone',tone);
      b.draggable=true;
      b.ondragstart=e=>e.dataTransfer?.setData('application/x-sim-level',String(n));
    }
    levels.insertAdjacentHTML('beforebegin','<strong>'+t('Headings')+'</strong>');
    function applyLevel(h:HTMLElement,n:number){
      if(!baseline.has(h))snapshot(h)();
      rememberStyle(h);h.dataset.level=String(n);h.style.setProperty('--field-tone',tones[n-1]!);applyFolds();select(h);
    }
    host.addEventListener('dragover',e=>{
      if(e.dataTransfer?.types.includes('application/x-sim-level')&&(e.target as Element).closest('.sim-heading'))e.preventDefault();
    });
    host.addEventListener('drop',e=>{
      const h=(e.target as Element).closest<HTMLElement>('.sim-heading');
      const n=Number(e.dataTransfer?.getData('application/x-sim-level'));
      if(h&&[1,2,3].includes(n)){e.preventDefault();e.stopPropagation();applyLevel(h,n)}
    });
    const custom=library.querySelector<HTMLElement>('.sim-custom')!;
    const draft=library.querySelector('input')!;
    type Template={title:string;color:string;width:string;allowImages?:boolean};
    const template=(title:string):Template=>({title,color:'#0070c0',width:''});
    const key=extensionKey('sim-taglib-v2',input.extensionName);
    const legacy=stored<(string|Template)[]>(extensionKey('sim-field-templates',input.extensionName),[]).map(x=>typeof x==='string'?template(x):x);
    const defaults=Object.entries(color).filter(([title])=>!legacy.some(x=>x.title===title)).map(([title,color])=>({
      title,color,width:['Design Variable','Comment','Outputs','Testbench Path'].includes(title)?'6':
        ['Process','VDD','Temperature'].includes(title)?'2':'3',
      allowImages:['Design Variable','Analysis','Outputs'].includes(title)
    }));
    const libraryDefaults=profile?[...profile.sections,profile.extras].flatMap(section=>section.map(([title,width,,images],i)=>({
      title,width:String(width),allowImages:!!images,color:tones[i%tones.length]!
    }))):defaults;
    let templates=stored<Template[]>(key,[...legacy,...libraryDefaults.filter(x=>!legacy.some(y=>y.title===x.title))]);
    let source:Template|undefined;
    function update(next:Template[]){
      if(!persist(key,next))return false;
      const previous=templates;
      function restore(list:Template[]){
        if(!persist(key,list))return false;
        templates=list;renderTemplates();cancelEdit();return true;
      }
      // Template objects are shared between versions. Only the order arrays are copied.
      remember(()=>restore(previous),()=>restore(next),undefined,{beforeBytes:previous.length*8,afterBytes:next.length*8});
      templates=next;renderTemplates();syncActions();return true;
    }
    function insert(parent:HTMLElement,style:Template,at?:HTMLElement,before=false,right=false){
      const selection=parts.snapshot();
      // Measure before moving any fields. A Simulation row has six grid tracks.
      const originalWidth=at?.dataset.width;
      const start=at&&!before?Math.round((at.getBoundingClientRect().left-parent.getBoundingClientRect().left)/Math.max(1,parent.getBoundingClientRect().width)*6):0;
      const remaining=6-start;
      const current=at?Number(fieldWidth(at)):0;
      let width=style.width;
      if(at&&!before){
        const free=remaining-current;
        if(right){
          if(free>=2)width=String(Math.min(Number(width)||free,free));
          else if(remaining>=4){
            const left=remaining===6?Math.min(4,current===6?3:current):2;
            at.dataset.width=String(left);width=String(remaining-left);
          }else{
            // Start a new pair when fewer than four tracks are available.
            at.dataset.width='4';width='2';
          }
        }else if(!width&&free>=2)width=String(free);
      }
      const {title}=style;
      let node=children(parent).find(x=>x.hidden&&x.dataset.label===title);
      const old=node&&{next:node.nextSibling,tone:node.style.getPropertyValue('--field-tone'),width:node.dataset.width,allow:node.dataset.allowImages,folded:node.classList.contains('sim-folded')};
      if(!node){
        field(parent,'custom-'+crypto.randomUUID(),title,pick('Text or Ctrl+V to paste a screenshot','文字或 Ctrl+V 粘贴截图'),true,true);
        node=parent.lastElementChild as HTMLElement;
        node.dataset.custom='true';
      }
      const inserted=node,pairedWidth=at?.dataset.width;
      // Restoring a slot from the palette creates a blank entry. Only Undo restores its old content.
      const slot=binding.get(inserted)!;
      const text=inserted.querySelector('textarea')!.value;
      const frames=Array.from(inserted.querySelectorAll<HTMLElement>('.sim-shot'));
      const removed=slot.items.splice(0);
      frames.forEach(frame=>frame.remove());
      slot.resetText?.('');
      remember(()=>{
        if(at)at.dataset.width=originalWidth??'';
        if(old){
          parent.insertBefore(inserted,old.next);inserted.hidden=true;
          inserted.dataset.width=old.width??'';inserted.dataset.allowImages=old.allow;
          inserted.style.setProperty('--field-tone',old.tone);
          slot.resetText?.(text);slot.items.push(...removed);inserted.append(...frames);
          setFolded(inserted,old.folded);
        }else inserted.remove();
        restoreParts(selection);
      },()=>{
        if(at)at.dataset.width=pairedWidth??'';
        slot.items.length=0;frames.forEach(frame=>frame.remove());slot.resetText?.('');
        place(false);
      },undefined,{beforeBytes:2*text.length+shotBytes(removed)});
      const place=(reveal=true)=>{
        inserted.dataset.allowImages=String(style.allowImages??true);inserted.dataset.width=width;
        inserted.style.setProperty('--field-tone',style.color);
        if(at){if(before)at.before(inserted);else at.after(inserted)}
        else{
          const last=children(parent).filter(x=>x!==inserted).at(-1);
          if(last)last.after(inserted);
          else titleOf(parent).parentElement!.after(inserted);
        }
        inserted.hidden=false;
        applyFolds(inserted);
        setFolded(inserted,false);
        select(inserted);
        if(reveal)inserted.scrollIntoView({block:'nearest'});
        inserted.querySelector('textarea')!.focus({preventScroll:true});
      };
      place();
    }
    function menu(e:MouseEvent,items:[string,()=>void][],anchor?:HTMLElement){
      e.preventDefault();e.stopPropagation();
      const box=document.createElement('div');box.className='sim-tag-menu';box.popover='auto';tools.append(box);
      for(const [label,fn] of items)button(box,label,()=>{box.hidePopover();fn()},label===t('Delete')?'danger':'');
      box.ontoggle=()=>{
        if(!box.matches(':popover-open')){box.remove();anchor?.setAttribute('aria-expanded','false')}
      };
      anchor?.setAttribute('aria-expanded','true');
      box.showPopover();
      const rect=anchor?.getBoundingClientRect();
      const x=rect?rect.right-box.offsetWidth:e.clientX,y=rect?rect.bottom+4:e.clientY;
      box.style.left=Math.max(4,Math.min(x,innerWidth-box.offsetWidth-6))+'px';
      box.style.top=Math.max(4,Math.min(y,innerHeight-box.offsetHeight-6))+'px';
      return box;
    }
    // A heading is a layout slot. Its fields and repeated groups stay in place.
    function setHeadingRemoved(h:HTMLElement,removed:boolean){
      h.hidden=removed;
      applyFolds();
      if(removed){
        h.classList.remove('sim-selected');
        if(parts.ids.has(h))clearPart();
        syncSelection();
      }else select(h);
    }
    function removeHeading(h:HTMLElement){removeParts([h])}
    const restore=button(library,t('Restore Heading'),()=>{},'outline sim-restore-heading');
    levels.after(restore);
    restore.onclick=e=>{
      const hidden=Array.from(host.querySelectorAll<HTMLElement>('.sim-heading[hidden]'));
      menu(e,hidden.map(h=>{
        const group=h.closest('.sim-group');
        const suffix=group&&groups.children.length>1?' · '+(Array.from(groups.children).indexOf(group)+1):'';
        return [h.dataset.label!+suffix,()=>{
          remember(()=>setHeadingRemoved(h,true),()=>setHeadingRemoved(h,false));
          setHeadingRemoved(h,false);
          applyFolds(h);h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
        }];
      }),restore);
    };
    host.addEventListener('keydown',e=>{
      if(!plainDelete(e)||!(e.target instanceof HTMLElement)||!e.target.matches('.sim-heading'))return;
      e.preventDefault();e.stopPropagation();removeHeading(e.target);
    });
    // Right-click must not focus another member and collapse a range before contextmenu.
    const partAt=(e:MouseEvent)=>(e.target as Element).closest<HTMLElement>('.sim-field,.sim-heading');
    const modified=(e:MouseEvent)=>!(e.target===document.activeElement&&EditorFocus.textEditor(document.activeElement))&&
      (e.ctrlKey||e.metaKey||e.shiftKey);
    host.addEventListener('mousedown',e=>{
      if(e.button===0&&modified(e)&&partAt(e)&&!(e.target as Element).closest('button,.sim-shot')){
        e.preventDefault();e.stopPropagation();return;
      }
      if(e.button!==2||parts.ids.size<2)return;
      const node=partAt(e);
      if(node&&parts.ids.has(node)){e.preventDefault();e.stopPropagation()}
    },true);
    host.addEventListener('click',e=>{
      if(!modified(e)||(e.target as Element).closest('button,.sim-shot'))return;
      const node=partAt(e);
      if(!node)return;
      e.preventDefault();e.stopPropagation();
      window.getSelection()?.removeAllRanges();
      const rows=visibleParts();
      parts.select(node,e.shiftKey,e.ctrlKey||e.metaKey,start=>{
        const a=rows.indexOf(start),b=rows.indexOf(node);
        return a<0||b<0?[]:rows.slice(Math.min(a,b),Math.max(a,b)+1);
      });
      const snapshot=parts.snapshot();
      const owner=parts.ids.has(node)?node:snapshot.ids.at(-1);
      if(owner)focusPart(owner,false);
      else if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
      parts.restore(snapshot,new Set(rows));paintParts();
    },true);
    bindEditorMenu(host,e=>{
      const node=partAt(e);
      if(!node)return;
      const multiple=parts.ids.size>1&&parts.ids.has(node);
      if(!multiple)focusPart(node,false);
      const selected=parts.snapshot();
      const popup=menu(e,[[t('Delete'),()=>removeParts(selected.ids,selected)]]);
      popup.onmousedown=event=>event.preventDefault();
    });
    const sortKey=extensionKey('sim-taglib-sort',input.extensionName);
    const modes={manual:t('Manual Order'),asc:t('Name A–Z'),desc:t('Name Z–A')};
    let sort=stored<keyof typeof modes>(sortKey,'manual');
    const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
    const summary=library.querySelector('summary')!;
    const row=document.createElement('div');row.className='sim-lib-row';
    const details=summary.parentElement!;details.before(row);row.append(details);
    const trigger=button(row,'',()=>{},'sim-lib-sort',t('Sort TagLib'));
    trigger.setAttribute('aria-label',t('Sort TagLib'));
    trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');
    trigger.onclick=e=>{
      e.stopPropagation();e.preventDefault();
      const keys=Object.keys(modes) as (keyof typeof modes)[];
      const list=menu(e,keys.map(mode=>[modes[mode],()=>{
        if(mode!==sort&&persist(sortKey,mode)){sort=mode;renderTemplates()}
      }]),trigger);
      list.setAttribute('role','menu');
      list.querySelectorAll('button').forEach((b,i)=>{
        b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked',String(keys[i]===sort));
      });
    };
    function renderTemplates(){
      showSortMode(trigger,sort,t('Sort TagLib')+' · '+modes[sort]);
      custom.replaceChildren();
      const ordered=sort==='manual'?templates:[...templates].sort((a,b)=>
        collator.compare(a.title,b.title)*(sort==='desc'?-1:1));
      ordered.forEach(style=>{
        const {title}=style;
        const tile=document.createElement('div');tile.className='sim-template';custom.append(tile);
        const item=button(tile,'',()=>{
          const anchor=parts.single?.classList.contains('sim-field')&&host.contains(parts.single)&&!parts.single.hidden?parts.single:undefined;
          const missing=Array.from(host.querySelectorAll<HTMLElement>('.sim-field[hidden]')).find(x=>x.dataset.label===title);
          insert(anchor?.parentElement??missing?.parentElement??host,style,anchor);
        });
        item.textContent=title;item.title=title;
        if(style.allowImages??true){
          const badge=document.createElement('span');badge.className='sim-image-badge';
          badge.title=t('Allows Images');badge.innerHTML=icon('Image');item.append(badge);
        }
        tile.style.setProperty('--field-tone',style.color);
        item.draggable=true;
        item.ondragstart=e=>{source=style;e.dataTransfer?.setData('application/x-sim-template',title)};
        item.ondragend=()=>{source=undefined;clearMarker()};
        item.ondragover=e=>{
          if(sort!=='manual'||!source||source===style)return;
          e.preventDefault();clearMarker();marker=tile;
          tile.dataset.insert=templates.indexOf(source)<templates.indexOf(style)?'after':'before';
        };
        item.ondragleave=e=>{if(marker===tile&&!tile.contains(e.relatedTarget as Node|null))clearMarker()};
        item.ondrop=e=>{
          if(sort!=='manual'||!source||source===style)return;
          e.preventDefault();
          const next=templates.filter(x=>x!==source);
          next.splice(templates.indexOf(style),0,source);
          source=undefined;clearMarker();update(next);
        };
        item.oncontextmenu=e=>menu(e,[
          [t('Properties'),()=>editTemplate(style)],
          [t('Delete'),()=>{if(update(templates.filter(x=>x!==style))&&editingStyle===style)cancelEdit()}]
        ]);
      });
    }
    function create(){
      const title=draft.value.trim();
      if(!title){draft.focus();return}
      if(!hasTemplate(title)){
        if(!update([template(title),...templates]))return;
      }
      library.querySelector('details')!.open=true;
      draft.value='';library.scrollTop=0;
    }
    library.querySelector<HTMLButtonElement>('.sim-new button')!.onclick=create;
    draft.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();create()}};
    renderTemplates();
    function destination(e:DragEvent){
      const target=e.target as HTMLElement;
      const parent=target.closest<HTMLElement>('.sim-analysis,.sim-group')??host;
      let at=target.closest<HTMLElement>('.sim-field');
      if(!at){
        // Use the nearest visible field when dropping in the grid gap.
        let best=Infinity;
        for(const node of children(parent)){
          if(node.hidden||!node.getClientRects().length)continue;
          const b=node.getBoundingClientRect();
          const distance=Math.hypot(Math.max(b.left-e.clientX,0,e.clientX-b.right),Math.max(b.top-e.clientY,0,e.clientY-b.bottom));
          if(distance<best){best=distance;at=node}
        }
      }
      if(!at)return {parent,at:undefined,before:false,right:false};
      const rect=at.getBoundingClientRect();
      const right=e.clientY>=rect.top&&e.clientY<=rect.bottom&&
        e.clientX>=rect.left+rect.width*(rect.width < parent.clientWidth * .8 ? .5 : .75);
      const before=!right&&(e.clientY<rect.top||e.clientY<=rect.bottom&&
        (rect.width<parent.clientWidth*.8?e.clientX<rect.left+rect.width/2:e.clientY<rect.top+rect.height/2));
      return {parent,at,before,right};
    }
    host.addEventListener('dragover',e=>{
      if(!source)return;
      e.preventDefault();e.stopPropagation();
      const {parent,at,before,right}=destination(e);
      if(e.dataTransfer)e.dataTransfer.dropEffect='copy';
      clearMarker();marker=at??parent;
      marker.dataset.insert=right?'right':before?'before':'after';
    },true);
    host.addEventListener('drop',e=>{
      if(!source)return;
      e.preventDefault();e.stopPropagation();
      const {parent,at,before,right}=destination(e);
      const style=source;source=undefined;clearMarker();
      insert(parent,style,at,before,right);
    },true);

    const name=tools.querySelector<HTMLInputElement>('#sim-name')!;
    const setName=trackExtensionText(name,history,()=>parts.single,replay,focusText,rename);
    const width=tools.querySelector<HTMLSelectElement>('#sim-width')!;
    const fieldWidth=ExtensionDraft.fieldWidth;
    const palette=tools.querySelector<HTMLElement>('.sim-palette')!;
    const settings=tools.querySelector<HTMLElement>('.sim-settings')!;
    const allow=document.createElement('input');allow.type='checkbox';allow.role='switch';allow.id='sim-allow-images';
    const check=document.createElement('label');check.className='sim-check';check.append(allow,' '+pick('Allow Images','允许添加图片'));settings.append(check);
    allow.onchange=()=>{if(parts.single){rememberStyle(parts.single);parts.single.dataset.allowImages=String(allow.checked);syncActions();returnPartFocus()}};
    let editingStyle:Template|undefined;
    const saveTemplate=button(settings,t('Add to TagLib'),()=>{
      if(!parts.single||!parts.single.classList.contains('sim-field'))return;
      const style={title:parts.single.dataset.label!,color:parts.single.style.getPropertyValue('--field-tone'),width:fieldWidth(parts.single),allowImages:allow.checked};
      if(hasTemplate(style.title)||!update([style,...templates]))return;
      library.querySelector('details')!.open=true;
      library.scrollTop=0;
      tip(pick('Saved to TagLib','已保存到 TagLib'));
    },'outline sim-save-template');
    const hasTemplate=(label:string,except?:Template)=>templates.some(x=>x!==except&&x.title.trim().toLowerCase()===label.trim().toLowerCase());
    // Compare only editable properties. Typing content, folding or moving a tag is not a property edit.
    type Shot=NonNullable<Input['screenshots']>[number];
    const baseline=new WeakMap<HTMLElement,string>();
    const imageBaseline=new WeakMap<Shot,string>();
    const imageState=(shot:Shot)=>JSON.stringify([shot.alignment??'center',shot.size]);
    const defaultImageState=JSON.stringify(['center',null]);
    const properties=(node:HTMLElement)=>JSON.stringify([node.dataset.label,node.dataset.level,
      node.style.getPropertyValue('--field-tone'),fieldWidth(node),node.dataset.allowImages]);
    function snapshot(node:HTMLElement){
      const value=properties(node);
      const images=binding.get(node)?.items.map(shot=>[shot,imageState(shot)] as const)??[];
      return ()=>{
        baseline.set(node,value);
        for(const [shot,state] of images)imageBaseline.set(shot,state);
      };
    }
    function dirty(node:HTMLElement){
      if(!baseline.has(node))snapshot(node)();
      if(baseline.get(node)!==properties(node))return true;
      return binding.get(node)?.items.some(shot=>(imageBaseline.get(shot)??defaultImageState)!==imageState(shot))??false;
    }
    let saving=false,feedbackTimer=0;
    let lastSaved:HTMLElement|undefined;
    const saveOne=button(settings,t('Save Tag'),async()=>{
      if(!parts.single||!commitTag||saveOne.disabled)return;
      history.separate();
      const target=parts.single,markSaved=snapshot(target);
      clearTimeout(feedbackTimer);saving=true;saveOne.textContent=t('Saving…');saveOne.disabled=true;
      try{
        if(await commitTag(session,target)){
          markSaved();lastSaved=target;
          saveOne.textContent=t('Tag Saved');
          clearTimeout(feedbackTimer);
          feedbackTimer=window.setTimeout(()=>{saveOne.textContent=t('Save Tag')},1400);
        }
      }catch{tip('Could not save the selected tag.')}
      finally{saving=false;syncActions()}
    },'solid sim-save-one');
    syncActions=()=>{
      const node=parts.single&&host.contains(parts.single)&&!parts.single.hidden?parts.single:undefined;
      const modified=!!node&&dirty(node);
      saveOne.disabled=saving||!modified;
      if(!saving&&(modified||lastSaved!==node||saveOne.textContent===t('Saving…')))saveOne.textContent=t('Save Tag');
      saveTemplate.disabled=!node||!node.classList.contains('sim-field')||hasTemplate(node.dataset.label??'');
    };
    for(const node of host.querySelectorAll<HTMLElement>('.sim-heading,.sim-field'))snapshot(node)();
    const pair=document.createElement('div');pair.className='sim-tag-actions';
    pair.append(saveTemplate,saveOne);settings.append(pair);
    const actions=document.createElement('div');actions.className='row sim-template-actions';settings.append(actions);
    function cancelEdit(){editingStyle=undefined;sync()}
    let draftColor='';
    function editTemplate(style:Template){
      clearPart();
      editingStyle=style;draftColor=style.color;
      name.value=style.title;width.value=style.width;allow.checked=style.allowImages??true;
      sync();name.focus();name.select();
    }
    button(actions,t('Cancel'),cancelEdit,'outline');
    button(actions,t('Save'),()=>{
      const title=name.value.trim();
      if(!title||hasTemplate(title,editingStyle)){name.focus();tip('Enter a unique tag name.');return}
      const next={title,color:draftColor,width:width.value,allowImages:allow.checked};
      if(update(templates.map(x=>x===editingStyle?next:x)))cancelEdit();
    },'solid');
    host.addEventListener('click',e=>{
      if(!(e.target as Element).closest('.sim-field,.sim-heading,button')){
        clearPart();
      }
    });
    let nameOwner:HTMLElement|undefined;
    function sync(){
      restore.hidden=!host.querySelector('.sim-heading[hidden]');
      if(parts.single)editingStyle=undefined;
      const current=parts.single&&host.contains(parts.single)&&!parts.single.hidden?parts.single:undefined;
      const heading=current?.classList.contains('sim-heading')??false;
      for(const b of levels.querySelectorAll('button'))b.setAttribute('aria-pressed',String(heading&&b.dataset.level===current?.dataset.level));
      settings.hidden=!current&&!editingStyle;
      settings.querySelector('strong')!.textContent=editingStyle?'TagLib · '+t('Properties'):t('Properties');
      actions.hidden=!editingStyle;
      width.parentElement!.hidden=check.hidden=heading;
      syncActions();
      saveTemplate.hidden=heading||!!editingStyle;saveOne.hidden=!!editingStyle;
      if(current){
        allow.checked=current.dataset.allowImages==='true';
        if(document.activeElement!==name||nameOwner!==current)setName(current.dataset.label??'');
        width.value=fieldWidth(current);
      }
      nameOwner=current;
      palette.querySelectorAll('button').forEach(b=>{
        b.setAttribute('aria-pressed',String(b.dataset.color===(editingStyle?draftColor:current?.style.getPropertyValue('--field-tone'))?.trim().toLowerCase()));
      });
    }
    function rename(node:HTMLElement,value:string){
      const title=value.trim()||node.dataset.original!;
      node.dataset.label=title;
      if(node.classList.contains('sim-heading')){
        node.querySelector('span')!.textContent=title;
        if(node.dataset.original==='Testpath')host.dataset.customTitle=title;
      }else{
        node.querySelector('label')!.textContent=title;
        node.querySelector('textarea,input')!.setAttribute('aria-label',title);
        node.querySelector('.sim-remove')!.setAttribute('aria-label',pick('Remove ','移除 ')+title);
      }
      syncActions();
    }
    width.onchange=()=>{if(parts.single){rememberStyle(parts.single);parts.single.dataset.width=width.value;width.value=fieldWidth(parts.single);syncActions();returnPartFocus()}};
    for(const [colorName,hex] of standardColors){
      const swatch=button(palette,'',()=>{
        if(editingStyle){draftColor=hex;sync()}else if(parts.single){rememberStyle(parts.single);parts.single.style.setProperty('--field-tone',hex);sync();returnPartFocus()}
      },'',t(colorName));
      swatch.dataset.color=hex;swatch.style.setProperty('--swatch',hex);
      swatch.setAttribute('aria-label',t(colorName));
    }
    syncSelection=sync;
    const dispatch=EditorInput.nestedHandler({
      host,state:parts,name,visible:visibleParts,paint:paintParts,focus:focusPart,
      remove:removeParts,replay,save:()=>editorFocus.nested()?.save?.(),
      localUndo:target=>!!target.closest('.sim-new,.sim-layout-editor,.sim-dims')||!!editingStyle&&target===name,
      isHeader:target=>target.matches('.sim-field-head,.sim-heading'),
      edit:current=>{
        if(current.classList.contains('sim-heading')){enterField(name);name.select();return}
        const field=current.querySelector('textarea');
        if(current.classList.contains('sim-folded'))current.querySelector<HTMLButtonElement>('.sim-fold')?.click();
        if(field)enterField(field);
      }
    });
    editorFocus.attach({host,state:parts,dispatch});
    panelFooter.prepend(extensionMode);

    sync();
  }

  function orderFields(parent:HTMLElement,owner:string){
    parent.dataset.owner=owner;
    for(const entry of layout.values()){
      if(entry.custom?.owner===owner&&entry.key.startsWith('custom-'))
        field(parent,entry.key,entry.label||'Text',pick('Text or Ctrl+V to paste a screenshot','文字或 Ctrl+V 粘贴截图'),true,true);
    }
    const nodes=children(parent);
    const rank=(el:HTMLElement)=>layout.get(el.dataset.field!)?.index??Infinity;
    if(nodes.length&&layout.size){
      const anchor=nodes.at(-1)!.nextSibling;
      nodes.sort((a,b)=>rank(a)-rank(b)).forEach(el=>parent.insertBefore(el,anchor));
    }
    const savedTitle=layout.get(nodes[0]?.dataset.field??'')?.title;
    if(parent===host)parent.dataset.defaultTitle='Testpath';
    if(savedTitle||parent===host)setTitle(parent,savedTitle??parent.dataset.customTitle??'');
  }

  // Folding only affects presentation. The hidden flag denotes a deleted field.
  function applyFolds(reveal?:HTMLElement){
    // Each repeated Interactive starts at the same outline depth. Its Analyses
    // heading may be a peer or an ancestor, even though it lives inside the grid.
    function walk(parent:HTMLElement,collapsed:HTMLElement[]){
      for(const node of Array.from(parent.children) as HTMLElement[]){
        if(node.classList.contains('sim-groups')){
          for(const group of Array.from(node.children))walk(group as HTMLElement,[...collapsed]);
          continue;
        }
        if(!node.matches('.sim-heading,.sim-field,.sim-caption,.sim-list'))continue;
        if(node.hidden)continue;
        const level=Number(node.dataset.level);
        if(level){
          while(collapsed.length&&Number(collapsed.at(-1)!.dataset.level)>=level)collapsed.pop();
        }
        if(reveal&&(node===reveal||node.contains(reveal))){
          for(const h of collapsed)setHeadingExpanded(h,true);
        }
        node.classList.toggle('sim-fold-hidden',collapsed.length>0);
        if(level&&node.getAttribute('aria-expanded')==='false')collapsed.push(node);
      }
    }
    walk(host,[]);
    if(reveal)walk(host,[]);
    if([...parts.ids].some(n=>n.closest('[hidden],.sim-fold-hidden')))clearPart();
  }
  function setHeadingExpanded(h:HTMLElement,expanded:boolean){
    h.setAttribute('aria-expanded',String(expanded));
    h.querySelector('.sim-heading-fold')!.setAttribute('aria-expanded',String(expanded));
  }
  function section(title:string,parent=host,key=title){
    const h=document.createElement('div');h.className='wide sim-heading';
    const saved=input.headings?.[key],caption=document.createElement('span');
    h.hidden=!!saved?.removed;
    h.dataset.headingKey=key;h.dataset.original=title;h.dataset.label=saved?.title||title;
    const level=saved?.level??(title==='Analyses'?2:1);
    h.dataset.level=String(level);
    h.style.setProperty('--field-tone',saved?.color||tones[level-1]!);
    const fold=button(h,icon('ChevronDown'),()=>{},'sim-heading-fold',pick('Collapse or expand heading','折叠或展开标题'));
    fold.setAttribute('aria-label',fold.title);
    caption.textContent=h.dataset.label;h.append(caption);parent.append(h);
    setHeadingExpanded(h,true);
    caption.title=editing?pick('Double-click or press Space to collapse or expand','双击或按空格键折叠或展开'):
      pick('Double-click to collapse or expand','双击折叠或展开');
    function toggle(){
      if(editing)focusPart(h,false);
      setHeadingExpanded(h,h.getAttribute('aria-expanded')==='false');
      applyFolds();
    }
    fold.onclick=e=>{e.stopPropagation();if(e.detail<2)toggle()};
    h.ondblclick=e=>{
      e.stopPropagation();
      if(e.ctrlKey||e.shiftKey||e.metaKey||(e.target as Element).closest('button'))return;
      e.preventDefault();
      toggle();
    };
    if(editing){
      h.tabIndex=0;fold.tabIndex=-1;
      h.onfocus=()=>select(h);
      h.onclick=e=>{if(!(e.target as Element).closest('button'))focusPart(h)};
      h.onkeydown=e=>{
        if(e.target!==h||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
        if(e.key==='Enter'){e.preventDefault();select(h)}
        if(e.key===' '){e.preventDefault();e.stopPropagation();if(!e.repeat)toggle()}
      };
    }
    return h;
  }
  function field(parent:HTMLElement,name:string,label:string,hint='',wide=false,paste=false){
    if(!editing&&layout.get(name)?.title)parent.dataset.customTitle=layout.get(name)!.title;
    if(!editing&&layout.get(name)?.removed)return;
    const value=fields[name]??'';
    const wrap=document.createElement('div');wrap.className='sim-field'+(wide?' wide':'');parent.append(wrap);
    const caption=document.createElement('label');caption.textContent=label;wrap.append(caption);
    const items=(input.screenshots??[]).filter(x=>x.key===name).map(x=>({...x}));
    wrap.dataset.allowImages=String(layout.get(name)?.allowImages??(paste||items.length>0));
    binding.set(wrap,{name,items});
    decorate(wrap,caption,name,label);
    if(editing){
      const control=document.createElement('textarea');
      control.value=value;control.placeholder=profileCatalog.find(x=>x[0]===wrap.dataset.label)?.[2]??hint;control.name=name;
      control.rows=1;control.tabIndex=-1;
      EditorFocus.selectBeforeEdit(control,()=>focusPart(wrap,false));
      binding.get(wrap)!.resetText=trackExtensionText(control,history,()=>wrap,replay,focusText);
      control.setAttribute('aria-label',wrap.dataset.label!);wrap.append(control);
      {
        control.onpaste=e=>{
          if(wrap.dataset.allowImages!=='true')return;
          const file=Array.from(e.clipboardData?.files??[]).find(f=>f.type==='image/png'||f.type==='image/jpeg'||f.type==='image/svg+xml');
          if(!file)return;
          e.preventDefault();
          const {selectionStart,selectionEnd,selectionDirection}=control;
          const restoreCaret=()=>{
            focusText(wrap,control);
            control.setSelectionRange(selectionStart,selectionEnd,selectionDirection);
          };
          const task=extensionScreenshot(file).then(source=>{
            if(!wrap.isConnected)return;
            const item={key:name,source};
            items.push(item);const frame=preview(item,new Blob([new Uint8Array(source)],{type:'image/png'}));
            remember(()=>{items.splice(items.indexOf(item),1);frame.remove();restoreCaret()},
              ()=>{items.push(item);wrap.append(frame);restoreCaret()},undefined,{afterBytes:source.byteLength});
          }).catch(()=>tip('Could not read the screenshot.'));
          pending.add(task);void task.finally(()=>pending.delete(task));
        };
      }
    }else{
      if(!value&&!items.length){wrap.remove();return}
      const text=document.createElement('div');text.textContent=value;wrap.append(text);
    }
    function preview(item:typeof items[number],file?:Blob){
      const frame=document.createElement('div');frame.className='sim-shot';wrap.append(frame);
      frame.dataset.align=item.alignment??'center';
      const holder=document.createElement('div');frame.append(holder);
      holder.className='sim-photo';
      const ready=(img:HTMLImageElement)=>{
        if(item.size){img.style.width=item.size.widthPx+'px';img.style.aspectRatio=item.size.widthPx+' / '+item.size.heightPx}
        holder.replaceChildren(img);
        if(frame.hasAttribute('data-open'))img.click();
      };
      function showControls(img:HTMLImageElement,reveal:boolean){
        focusPart(wrap,false);
        select(wrap);
        const tools=details.querySelector<HTMLElement>('.sim-settings')!;
        const close=imageControls(tools,frame,img,item,swap=>remember(()=>{
          swap();
          if(closeImage!==close)showControls(img,false);
        }),syncActions);
        closeImage=close;
        if(reveal)tools.lastElementChild?.scrollIntoView({block:'nearest'});
      }
      if(editing)holder.onclick=e=>{
        e.stopPropagation();
        const img=holder.querySelector('img');
        if(img&&e.target===img)showControls(img,true);
      };
      if(file){
        const image=new Image(),url=URL.createObjectURL(file);
        image.onload=()=>{URL.revokeObjectURL(url);ready(image)};image.onerror=()=>URL.revokeObjectURL(url);image.src=url;
      }else if(block&&sessionState.currentState?.activeDocumentId){
        holder.textContent=t('Image unavailable');
        void loadImage(holder,sessionState.currentState.activeDocumentId,block.id+'~shot'+item.source,ready);
      }
      if(editing)button(frame,'×',()=>{
        const index=items.indexOf(item),next=frame.nextSibling;
        remember(()=>{items.splice(index,0,item);wrap.insertBefore(frame,next);select(wrap)},
          ()=>{items.splice(index,1);frame.remove();select(wrap)},undefined,{beforeBytes:shotBytes([item])});
        resetImage();items.splice(index,1);frame.remove();
      },'outline',t('Remove Screenshot'));
      return frame;
    }
    items.forEach(item=>preview(item));
  }
  if(!block&&!Object.hasOwn(fields,'View'))fields.View='maestro';
  const pathHeader=section('Testpath');
  if(input.headings?.Testpath)host.dataset.customTitle=pathHeader.dataset.label;
  field(host,'Module','Module','OTA');field(host,'Library','Library','analogLib');
  field(host,'Test','Testbench Path','lib / tb_ota / schematic',true);
  field(host,'View','Cellview','maestro');field(host,'Config','Config','config');
  orderFields(host,'Module');
  const hint=pick('Text or Ctrl+V to paste a screenshot','输入文字或按 Ctrl+V 粘贴截图');
  const header=section('Interactive');
  const groups=document.createElement('div');groups.className='wide sim-groups';host.append(groups);
  const syncRemovals=()=>Array.from(groups.children).forEach(g=>{
    const remove=g.querySelector<HTMLButtonElement>('.remove-interactive');
    if(remove)remove.hidden=groups.children.length===1;
  });
  // Stable draft keys keep partial saves independent of unsaved removals and renumbering.
  const groupLabel=specialized===layoutProfile?'Routing Group':specialized===specProfile?'Condition Set':specialized?'Reproduction':'Interactive';
  let lastGroup=0;
  function interactive(n:number){
    const added=!n;
    if(added)n=lastGroup+1;
    lastGroup=n;
    const prefix=n===1?'':'Interactive '+n+' · ';
    const group=document.createElement('div');group.className='sim-group';groups.append(group);
    const heading=document.createElement('div');heading.className='wide row sim-caption';heading.append(document.createElement('strong'));group.append(heading);
    if(editing)button(heading,'×',()=>{rememberPosition(group);group.remove();syncRemovals();syncSelection()},'outline remove-interactive',pick('Remove ','移除 ')+groupLabel);
    if(added)seedGroup(1,prefix);
    field(group,prefix+'Comment','Comment','',true);
    field(group,prefix+'Corner','Process','TT');
    field(group,prefix+'Supply','VDD','1.8 V');
    field(group,prefix+'Temperature','Temperature','27 °C');
    field(group,prefix+'Variables','Design Variable',hint,true,true);
    orderFields(group,prefix+'Corner');
    const header=section('Analyses',group,prefix+'Analyses');
    if(added&&specialized){
      header.dataset.label=specialized.titles[2];
      header.querySelector('span')!.textContent=specialized.titles[2];
    }
    const resultLabel=specialized===layoutProfile?'Extraction':specialized===specProfile?'Result':specialized?'Fix':'Analysis';
    const list=document.createElement('div');list.className='wide sim-list';group.append(list);
    let lastAnalysis=0;
    function add(i:number){
      const fresh=!i;
      if(fresh)i=lastAnalysis+1;
      lastAnalysis=i;
      const card=document.createElement('div');card.className='sim-analysis';list.append(card);
      const head=document.createElement('div');head.className='wide row sim-caption';head.append(document.createElement('strong'));card.append(head);
      if(editing)button(head,'×',()=>{rememberPosition(card);card.remove();syncSelection()},'outline',pick('Remove ','移除 ')+resultLabel);
      if(fresh||added)seedGroup(2,prefix,i);
      field(card,prefix+'Analysis '+i,'Analysis',hint,false,true);
      field(card,prefix+'Run Options '+i,'Run Options','stop=10u maxstep=1n');
      field(card,prefix+'Outputs '+i,'Outputs',hint,true,true);
      orderFields(card,prefix+'Analysis '+i);
      if(fresh){
        const before=parts.snapshot(),field=card.querySelector<HTMLTextAreaElement>('.sim-field:not([hidden]) textarea');
        remember(()=>{card.remove();lastAnalysis--;restoreParts(before)},
          ()=>{list.append(card);lastAnalysis++;field?.focus({preventScroll:true})});
        field?.focus();
        card.scrollIntoView({block:'nearest'});
      }
    }
    if(editing)button(header,'+',()=>{setHeadingExpanded(header,true);applyFolds();add(0)},'outline',pick('Add ','添加 ')+resultLabel).setAttribute('aria-label',pick('Add ','添加 ')+resultLabel);
    if(added&&specialized)add(1);
    else for(let i=1;Object.hasOwn(fields,prefix+'Analysis '+i);i++)add(i);
    if(added){
      const point=parts.snapshot();
      remember(()=>{group.remove();lastGroup--;restoreParts(point)},()=>{groups.append(group);lastGroup++;restoreParts(point)});
      syncRemovals();syncSelection();group.scrollIntoView({block:'nearest'});
    }
  }
  if(editing)button(header,'+',()=>{setHeadingExpanded(header,true);applyFolds();interactive(0)},'outline',pick('Add ','添加 ')+groupLabel).setAttribute('aria-label',pick('Add ','添加 ')+groupLabel);
  if(!Object.hasOwn(fields,'Analysis 1')&&(fields.Analyses||fields.Options||fields.Outputs)){
    fields['Analysis 1']=fields.Analyses||'';fields['Run Options 1']=fields.Options||'';fields['Outputs 1']=fields.Outputs||'';
  }
  interactive(1);
  for(let n=2;Object.hasOwn(fields,'Interactive '+n+' · Corner');n++)interactive(n);
  syncRemovals();
  if(!editing&&fields.Conclusion)field(host,'Conclusion','Conclusion','',true);
  if(!editing)return;
  const session=ExtensionDraft.create(host,groups,input,!!block,binding,pending);
  initTools();
  return session;
}
