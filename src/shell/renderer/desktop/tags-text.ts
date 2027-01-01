import {annotation} from '../../../tags/identity.js';
import type {ViewBlock} from './contracts.js';
import {focusHeading, focusResult, revealInsertion, runAction} from './core-commands.js';
import {refreshFormat} from './core-formats.js';
import {paintField,patchField} from './render-field.js';
import {commitDraft, wireImeDraftInput} from './core-drafts.js';
import {formatsByField} from './core-formats.js';
import {customTools, extensionStyle} from './extensions-library.js';
import {selectTag} from './interaction-block-actions.js';
import {addTag, insertHeading, insertTextTag, insertionPoint} from './interaction-insert.js';
import {editorPoint} from './interaction-point.js';
import {clearSelection, selectCard} from './interaction-selection.js';
import {renderBody} from './render-math.js';
import {renderedBlocks} from './render-reuse.js';
import {editorPolicy, api, el, interaction, isBrowseMode, isDocReadOnly, pick, sessionState, t} from './runtime.js';
import {editPreview, positionCaret, sourceOffset} from './tags-caret.js';
import {equationPicker, followEquation, formula} from './tags-equation.js';
import {type Language, languages} from './tags-language.js';
import {normalizeFieldValue} from './tags-math-input.js';
import {button, hideContextMenu, tip} from './ui-dialogs.js';
import {type BodyContent, paragraphInsert, rememberSelection} from './ui-format-selection.js';
import {esc, icon} from './ui-icons.js';
import {builtinTools, contentTools, headingLevel, headingTools, supportsTool, tagTone, tags, toolName, annotationColor} from './ui-tool-schema.js';

function codeLanguage(name:string){
    const key=name.toLowerCase().replace(/[\s_-]/g,'');
    const aliases:Record<string,Language>={sv:'systemverilog',v:'verilog',va:'veriloga',vams:'verilogams',py:'python',sh:'bash',m:'matlab',spectrenetlist:'spectre',scs:'spectre',il:'skill',ocn:'ocean'};
    const lang=Object.hasOwn(aliases,key)?aliases[key]! : Object.hasOwn(languages,key)?key as Language:'text';
    return lang;
}

function clipboardBlock(data:DataTransfer):BodyContent|File|null {
  const text=data.getData('text/plain').replace(/\r\n?/g,'\n');
  const fenced=/^\s*\x60{3}([^\n\x60]*)\n([\s\S]*?)\n?\x60{3}\s*$/.exec(text);
  if(fenced)return {kind:'code',language:codeLanguage(fenced[1]!),code:fenced[2]!};
  const image=Array.from(data.files).find(file=>file.type.startsWith('image/'));
  const grid=TableEditing.clipboardTable(text,data.getData('text/html'),{image:!!image});
  if(grid)return {kind:'table',...grid};
  if(image&&!text.trim()&&!text.includes('\t'))return image;
  // Inspect inert markup only. Never mount clipboard HTML or load external images.
  const template=document.createElement('template');
  template.innerHTML=data.getData('text/html');
  const html=template.content;
  const pre=html.querySelector('pre')??(!text||text.trim()===html.querySelector('code')?.textContent?.trim()?html.querySelector('code'):null);
  if(pre){
    const lang=/language-([\w-]+)/i.exec(pre.className+' '+pre.querySelector('code')?.className);
    return {kind:'code',language:codeLanguage(lang?.[1]??''),code:text||pre.textContent||''};
  }
  const display=/^\s*(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])\s*$/.exec(text);
  const tex=display?.[1]??display?.[2]??html.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
  if(tex?.trim()&&!tex.includes('$$')&&!/^\s*\$(?!\$)/.test(text))return {kind:'math',tex:tex.trim()};
  const rows=text.trim().split('\n');
  if(rows.length>=2&&rows.every(row=>row.includes('|'))){
    const cells=rows.map(row=>row.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim()));
    if(cells[1]!.every(x=>/^:?-{3,}:?$/.test(x))&&cells.every(row=>row.length===cells[0]!.length))
      return {kind:'table',tsv:cells.filter((_,i)=>i!==1).map(row=>row.join('\t')).join('\n')};
  }
  if(text.includes('\t')&&!text.trimEnd().split('\n').every(row=>!row.trimStart().includes('\t')))
    return {kind:'table',tsv:text};
  return image??null;
}

export let closeQuickTags: (()=>void)|undefined;

function quickTags(ta:HTMLTextAreaElement,section:string,block:string,
  heading?:(level:1|2|3|4)=>void){
  const caret=ta.selectionStart;
  const box=ta.getBoundingClientRect();
  const menu=document.createElement('div');
  menu.id='quick-tags';menu.className='context';
  menu.innerHTML='<input type="search" placeholder="'+esc(t('Find a Tag'))+'" aria-label="'+esc(t('Find a Tag'))+'" autocomplete="off"><div role="listbox"></div>';
  el('adcn').append(menu);
  const query=menu.querySelector('input')!,list=menu.querySelector('div')!;
  const options=[...headingTools(),...contentTools].map(id=>{
    const [rawName,svg,color]=tags[id]!;
    return {id,name:toolName(id),rawName,svg,color:tagTone(id,color)};
  });
  if(editorPolicy().extensions){
    for(const {id,key:rawName} of [...builtinTools.map(id=>({id,key:tags[id]![0]})),...customTools()]){
      const {name,icon:svg,color}=extensionStyle(rawName);
      options.push({id,name,rawName,svg,color});
    }
  }
  const close=(restore=false)=>{
    closeQuickTags=undefined;
    menu.remove();
    document.removeEventListener('pointerdown',outside,true);
    window.removeEventListener('blur',dismiss);
    if(restore&&ta.isConnected){ta.focus({preventScroll:true});ta.setSelectionRange(caret,caret)}
  };
  closeQuickTags=()=>close(true);
  const dismiss=()=>close();
  function outside(event:PointerEvent){if(!menu.contains(event.target as Node))close()}
  document.addEventListener('pointerdown',outside,true);
  window.addEventListener('blur',dismiss);
  function choose(id:string){
    close(true);
    if(!ta.isConnected)return;
    const point=insertionPoint(block);
    if(!point||point.section?.id!==section)return;
    if(id==='tag-field'&&!ta.closest('.field-card')&&heading&&!ta.value){
      void runAction(async()=>{
        const result=await api.edit({action:'convert',section,block,kind:'field',fieldColor:annotationColor()});
        return result.ok?{...result,selectInserted:block}:result;
      });return;
    }
    const level=headingLevel(id);
    if(level){
      if(heading)heading(level);
      else insertHeading(level,point.before);
      return;
    }
    addTag(id,section,ta,point.index);
  }
  let active=0;
  function mark(next:number){
    const rows=list.querySelectorAll('button');
    if(!rows.length)return;
    active=(next+rows.length)%rows.length;
    rows.forEach((b,i)=>b.setAttribute('aria-selected',String(i===active)));
    rows[active]!.scrollIntoView({block:'nearest'});
  }
  function filter(){
    const q=query.value.trim().toLowerCase();
    list.replaceChildren();
    for(const {id,name,rawName,svg,color} of options){
      const alias=id==='tag-math'?'equation formula':id.startsWith('sec-')?'heading '+id.at(-1):'';
      if(![name,rawName,id,alias].some(s=>s.toLowerCase().includes(q)))continue;
      const b=button(list,icon(svg)+esc(name),()=>choose(id));
      b.dataset.tag=id;b.style.setProperty('--tone',color);
      b.setAttribute('role','option');b.onmousedown=e=>e.preventDefault();
    }
    if(!list.childElementCount)list.textContent=t('No tags found');
    mark(0);
  }
  query.oninput=filter;
  query.onkeydown=e=>{
    e.stopPropagation();
    if(e.isComposing)return;
    if(e.key==='Tab'||(e.key==='Backspace'&&!query.value)){
      e.preventDefault();close(true);return;
    }
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();mark(active+(e.key==='ArrowDown'?1:-1))}
    if(e.key===' '&&!query.value){
      e.preventDefault();close(true);document.execCommand('insertText',false,'/ ');return;
    }
    if(e.key==='Enter'||(e.key==='/'&&!query.value)){
      e.preventDefault();
      const choice=list.querySelector<HTMLButtonElement>('button[aria-selected=true]');
      if(e.key==='Enter'&&choice)choice.click();
      else {close(true);document.execCommand('insertText',false,'/'+query.value)}
    }
  };
  hideContextMenu();
  menu.style.left=Math.max(6,Math.min(box.left,innerWidth-260))+'px';
  menu.style.top=Math.max(6,Math.min(box.bottom+4,innerHeight-330))+'px';
  filter();query.focus({preventScroll:true});
}

function wireSlash(ta:HTMLTextAreaElement,owner:()=>string,block:string,heading?:(level:1|2|3|4)=>void){
  ta.addEventListener('keydown',e=>{
    if(e.key!=='/'||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||ta.readOnly||ta.selectionStart!==ta.selectionEnd)return;
    if(ta.selectionStart&&!/\s/.test(ta.value[ta.selectionStart-1]!))return;
    const prefix=ta.value.slice(0,ta.selectionStart);
    if((prefix.match(/(?<!\\)\${1,2}/g)?.length??0)%2)return;
    e.preventDefault();e.stopPropagation();quickTags(ta,owner(),block,heading);
  });
}

function wireParagraph(ta:HTMLTextAreaElement,owner:()=>string,block:string){
  function insert(value:BodyContent|File,start=ta.selectionStart,end=ta.selectionEnd){
    const source=ta.value,section=owner(),origin=editorPoint();
    const ids=new Set(sessionState.currentState?.sections.map(s=>s.id));
    ta.readOnly=true;
    void runAction(async()=>{
      const content:BodyContent=value instanceof File
        ?{kind:'image',data:new Uint8Array(await value.arrayBuffer())}:value;
      const res=await api.edit({action:'body',section,block,source,start,end,content});
      if(res.ok){
        const target=res.state.sections.find(s=>!ids.has(s.id));
        if(target){
          // An inline heading conversion continues the active typing session.
          return focusHeading(res,target.id,target.titleText.length);
        }else {
          const blocks=res.state.sections.find(s=>s.id===section)?.blocks;
          const index=sessionState.currentState?.sections.find(s=>s.id===section)?.blocks.findIndex(b=>b.id===block)??-1;
          const pos=index+Number(start>0);
          if(content.kind==='math'&&blocks?.[pos]?.kind==='math'){
            return {...res,selectInserted:blocks[pos].id,prepare:()=>revealInsertion(res.state,section)};
          }
          if(content.kind==='code'&&blocks?.[pos])return focusResult(res,'code:'+blocks[pos]!.id,content.code.length);
          if(end<source.length&&blocks?.[pos+1])return focusResult(res,'blk:'+blocks[pos+1]!.id);
        }
      }
      return res;
    },undefined,true,{origin}).catch(()=>tip('Could not insert clipboard content.')).finally(()=>{ta.readOnly=false});
  }
  paragraphInsert.set(ta,insert);
  wireSlash(ta,owner,block,level=>insert({kind:'heading',level,title:''}));
  let insertionStart=0,composing=false;
  ta.addEventListener('beforeinput',()=>{if(!composing)insertionStart=ta.selectionStart});
  ta.addEventListener('compositionstart',()=>{composing=true;insertionStart=ta.selectionStart});
  function completeDisplay(data:string|null){
    if(ta.readOnly||isDocReadOnly()||ta.selectionStart!==ta.selectionEnd)return;
    if(data!=null&&!data.includes('$'))return;
    normalizeFieldValue(ta);
    const match=MathPunctuation.completedDisplay(ta.value,insertionStart,ta.selectionStart);
    if(!match)return;
    const {start,end:pos,tex}=match;
    const from=start>0&&ta.value[start-1]==='\n'?start-1:start;
    const to=ta.value[pos]==='\n'?pos+1:pos;
    if(tex){
      insert({kind:'math',tex},from,to);
    }else{
      // Remove the empty shortcut before opening the dialog so blur saves valid text.
      ta.setRangeText('',start,pos,'end');
      formula(owner(),null,{onDisplay:(value,numbered)=>{
        if(ta.isConnected)insert({kind:'math',tex:value,numbered},from,to-(pos-start));
      }});
    }
  }
  ta.addEventListener('input',event=>{
    const input=event as InputEvent;
    if(!composing&&!input.isComposing&&input.inputType?.startsWith('insert'))completeDisplay(input.data);
  });
  ta.addEventListener('compositionend',event=>{
    composing=false;completeDisplay(event.data);
  });
  ta.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||ta.readOnly)return;
    if(e.key==='Tab'){
      e.preventDefault();
      const start=ta.selectionStart,end=ta.selectionEnd;
      const indent='\u3000\u3000';
      if(start!==end)ta.setSelectionRange(start,start);
      document.execCommand('insertText',false,indent);
      if(start!==end)ta.setSelectionRange(start+indent.length,end+indent.length);
      return;
    }
    if(ta.selectionStart!==ta.selectionEnd)return;
    if(e.key!=='Enter'&&e.key!==' ')return;
    const pos=ta.selectionStart;
    const start=ta.value.slice(0,pos).lastIndexOf('\n')+1;
    const line=ta.value.slice(start,pos);
    const display=/^\s*\$\$((?:(?!\$\$).)+)\$\$\s*$/.exec(line);
    if(display&&e.key==='Enter'&&(pos===ta.value.length||ta.value[pos]==='\n')){
      e.preventDefault();
      insert({kind:'math',tex:display[1]!.trim()},Math.max(0,start-1),pos+(pos<ta.value.length?1:0));
      return;
    }
    const match=/^(#{1,4})(?:[ \t]+(.*))?$/.exec(line);
    if(match&&supportsTool('sec-h'+match[1]!.length)&&(e.key==='Enter'||match[2]===undefined)){
      e.preventDefault();
      insert({kind:'heading',level:match[1]!.length as 1|2|3|4,title:match[2]?.trim()??''},start,pos);
      return;
    }
    if(e.key==='Enter'&&pos===ta.value.length){
      const complete=/^\x60{3}([^\n\x60]*)\n([\s\S]*?)\n?\x60{3}\s*$/.exec(ta.value);
      if(complete){
        e.preventDefault();
        insert({kind:'code',language:codeLanguage(complete[1]!),code:complete[2]!},0,pos);
        return;
      }
    }
    const fence=/^\x60{3}([^\n\x60]*)$/.exec(line);
    if(e.key==='Enter'&&fence){
      e.preventDefault();
      insert({kind:'code',language:codeLanguage(fence[1]!),code:''},start,pos);
    }
  });
  ta.addEventListener('paste',e=>{
    e.stopPropagation();
    if(!e.clipboardData||ta.readOnly)return;
    const value=clipboardBlock(e.clipboardData);
    if(value){e.preventDefault();insert(value);return}
    const inline=/^\s*\\\((.+?)\\\)\s*$/.exec(e.clipboardData.getData('text/plain'));
    if(inline){
      e.preventDefault();
      document.execCommand('insertText',false,'$'+inline[1]+'$');
    }
  });
}

function syncList(field:HTMLTextAreaElement){
  field.classList.toggle('list-edit',/^\d{1,9}\. /m.test(field.value));
}
function wireOrderedList(field:HTMLTextAreaElement){
  const refresh=()=>syncList(field);
  refresh();field.addEventListener('input',refresh);
  field.addEventListener('keydown',event=>{
    if(event.isComposing||event.defaultPrevented||event.shiftKey||event.ctrlKey||event.altKey||
       event.key!=='Enter'||field.readOnly||field.selectionStart!==field.selectionEnd)return;
    const cursor=field.selectionStart;
    const start=field.value.slice(0,cursor).lastIndexOf('\n')+1;
    const line=field.value.slice(start).split('\n',1)[0]!;
    const item=/^(\d{1,9})\. (.*)$/.exec(line);
    if(!item||cursor<start+item[1]!.length+2)return;
    event.preventDefault();
    if(!item[2]!.trim()){
      field.setSelectionRange(start,start+line.length);
      document.execCommand('delete');
    }else{
      const next=Number(item[1])+1;
      document.execCommand('insertText',false,'\n'+(next<=999999999?next+'. ':''));
    }
  });
}

export function draftFocus(input:HTMLInputElement|HTMLTextAreaElement,owner:()=>string,block:string|null) {
  input.onfocus=()=>{clearSelection();interaction.host=input;interaction.block=block;selectCard(owner())};
  input.addEventListener('keydown',e=>{
    if(!(e instanceof KeyboardEvent)||e.isComposing)return;
    if(e.key==='Escape')input.blur();
    if(!e.shiftKey&&!e.metaKey&&e.ctrlKey&&e.altKey&&e.code==='KeyR'&&input instanceof HTMLTextAreaElement){
      e.preventDefault();equationPicker(input);return;
    }
    if(!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&e.altKey&&e.code==='Equal'){e.preventDefault();formula(owner(),input)}
    if(e.key==='Enter'&&!e.shiftKey&&input instanceof HTMLInputElement){
      e.preventDefault();
      if(!e.repeat)void insertTextTag(owner());
    }
  });
}

export function mountParagraph(blkEl:HTMLElement,blk:ViewBlock,owner:()=>string,documentId:string,deferMath:boolean){
  const projectId=sessionState.currentState?.activeProjectId??null;
  const field = blk.kind === 'paragraph' ? 'body' : 'conclusion';

  const preview = document.createElement('div');
  preview.className = 'adcn-rich-preview';
  // Only new previews may start with an estimated height. Switching previously
  // laid-out paragraphs to content-visibility:auto would discard their heights.
  if(deferMath)preview.classList.add('windowed-text');
  if(!annotation(blk)||blk.text)renderBody(preview,blk.html,deferMath?blk.text:undefined);

  const ta = document.createElement('textarea');
  ta.className = 'adcn-textarea';
  ta.value = blk.text;
  const align=(block:ViewBlock)=>{ta.style.textAlign=preview.style.textAlign=block.alignment??''};
  align(blk);
  ta.placeholder = blk.kind === 'conclusion' ? t('Enter an annotation...') : 'Enter text, e.g. Gain $A_0$...';
  const settings=annotation(blk);
  if(settings){
    blkEl.classList.add('field-card');

    const title=document.createElement('div');
    title.className='field-title';
    title.onclick=e=>selectTag(e,blkEl,owner(),blk.id);
    title.ondblclick=()=>{if(!isBrowseMode()&&!ta.readOnly)ta.focus({preventScroll:true})};
    blkEl.append(title);
    const fill=document.createElement('button');
    fill.type='button';
    fill.className='field-default-action';
    fill.textContent=pick('Use Default','填入默认值');
    fill.onmousedown=e=>{e.preventDefault();e.stopPropagation()};
    fill.onclick=e=>{
      e.stopPropagation();
      const value=preview.dataset.defaultValue;
      if(!value||ta.value||ta.readOnly||isBrowseMode()||isDocReadOnly())return;
      ta.focus({preventScroll:true});
      document.execCommand('insertText',false,value);
    };
    title.before(fill);
    const syncFill=()=>{fill.hidden=!!ta.value};
    ta.addEventListener('input',syncFill);
    ta.addEventListener('focus',syncFill);
    ta.addEventListener('keydown',e=>{
      if(e.key!=='Tab'||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||ta.readOnly)return;
      e.preventDefault();
      const fields=Array.from(document.querySelectorAll<HTMLTextAreaElement>('#doc-view .field-card textarea'))
        .filter(n=>!n.closest('[hidden]')&&n.getClientRects().length);
      const next=fields[fields.indexOf(ta)+(e.shiftKey?-1:1)];
      if(next){next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'})}
    });
  }
  if(blk.formatRuns)formatsByField.set(ta,blk.formatRuns);
  const reset=wireImeDraftInput(
    ta,
    `blk:${blk.id}`,
    blk.text,
    (val,group) => commitDraft(documentId,owner(),blk.id,field,val,group,projectId),
    (nextState) => {
      const nextSec = nextState.sections.find((s) => s.id === owner());
      const nextBlk = nextSec?.blocks.find((b) => b.id === blk.id);
      if (nextBlk) {
        align(nextBlk);
        formatsByField.set(ta,nextBlk.formatRuns??[]);
        if(annotation(nextBlk)&&!nextBlk.text)preview.replaceChildren();
        else renderBody(preview,nextBlk.html);
        if(ta.value===nextBlk.text){
          blk=nextBlk;renderedBlocks.set(blkEl,nextBlk);
        }
      }
    },
  );
  patchField.set(ta,(state,next)=>{
    reset(next.text,undefined,()=>{
      syncList(ta);
      refreshFormat.get(ta)!(state);
    });
  });
  draftFocus(ta,owner,blk.id);
  if(blk.kind==='paragraph')wireParagraph(ta,owner,blk.id);
  else wireSlash(ta,owner,blk.id);
  wireOrderedList(ta);
  preview.oncontextmenu=ev=>{if(!isBrowseMode())positionCaret(ta,preview,ev.clientX,ev.clientY)};
  preview.onclick=e=>{
    const link=(e.target as Element).closest<HTMLElement>('.eq-ref');
    if(link){followEquation(e,link);return}
    const selected=window.getSelection();
    if(e.detail>1){e.stopPropagation();return}
    if(!selected||selected.isCollapsed){selectTag(e,blkEl,owner(),blk.id);return}
    if(isBrowseMode())return;
    if(selected?.rangeCount&&!selected.isCollapsed){
      const span=selected.getRangeAt(0);
      if(!preview.contains(span.commonAncestorContainer))return;
      const start=sourceOffset(preview,span.startContainer,span.startOffset);
      const end=sourceOffset(preview,span.endContainer,span.endOffset);
      ta.focus({preventScroll:true});ta.setSelectionRange(start,end);rememberSelection();
    }
  };
  preview.ondblclick=e=>editPreview(e,ta,preview);
  blkEl.appendChild(ta);
  blkEl.appendChild(preview);
  if(settings)paintField(blkEl,settings,ta);
}
