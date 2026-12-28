import type {Command, Metadata, ViewBlock} from './contracts.js';
import {runAction} from './core-commands.js';
import {beginEdit} from './editor-commit.js';
import {type EditorPoint,editorPoint,tagPoint} from './interaction-point.js';
import {pinTable} from './render-layout.js';
import {renderedBlocks} from './render-reuse.js';
import {layoutPages, spread} from './render-zoom.js';
import {api, docView, el, interaction, isBrowseMode, pendingDraftFlushes, pick, sessionState, t} from './runtime.js';
import {mediaControls} from './tags-image-controls.js';
import {numberControl} from './tags-math-input.js';
import {details, tip} from './ui-dialogs.js';
import {expandPath} from './ui-folding.js';
import {esc} from './ui-icons.js';
import {showRightTab} from './ui-sidebar.js';
import {updateChromeFromState} from './ui-status.js';
import {tagName} from './ui-tool-schema.js';
import {syncFileCaption} from './ui-file-list.js';

export function syncCaption(node:HTMLElement,block:ViewBlock){
  const existing=node.querySelector<HTMLElement>(':scope > .block-labels');
  const text=block.tags.showLabels?(block.tablePrefix??block.figurePrefix??'')+block.tags.labels.join(' · '):'';
  if(!text){existing?.remove();return}
  if(existing?.textContent===text)return;
  const label=existing??document.createElement('small');
  label.className='block-labels';label.textContent=text;
  if(!existing){
    if(block.kind==='table')node.prepend(label);
    else node.append(label);
  }
}

export function openProperties(){
  showRightTab(false);
  if(el('pane-right').hidden)el('btn-toggle-right').click();
}

// Only explicit selection changes tabs. Draft updates and redraws keep Tools available.
export function renderProperties(id:string,revealProperties=false){
  interaction.section=id;
  document.querySelectorAll<HTMLElement>('.adcn-outline-item').forEach(b=>b.classList.toggle('sel',b.dataset.section===id));
  const section=sessionState.currentState?.sections.find(x=>x.id===id);
  const pane=el('properties');
  if(!section){pane.textContent=t('Select a section or block.');return}
  const block=section.blocks.find(b=>b.id===interaction.block);
  if(revealProperties&&(block||section.number))openProperties();
  const pending=propertyDrafts.get(block?.id??section.id);
  const data=pending?.tags??block?.tags??section.tags;
  // The tag menu may open before the paragraph's blur save has completed.
  const draft=block?.kind==='paragraph'
    ?document.querySelector<HTMLTextAreaElement>('textarea[data-draft-key="blk:'+CSS.escape(block.id)+'"]')?.value
    :undefined;
  pane.innerHTML='<div class="label">'+esc(block?tagName(block):pick('Heading '+section.level,'标题 '+section.level))+'</div><h3>'+
    esc(section.number+' '+section.titleText)+'</h3><div class="sep"></div>';
  properties(pane,data,(tags,level)=>({
    action:'properties',section:id,block:block?.id,tags,...(level===undefined?{}:{level})
  }),block?.kind==='paragraph'&&/^\s*\$\$(?:(?!\$\$)[\s\S])+\$\$\s*$/.test(draft??block.text)?'math':block?.kind,
    block?undefined:id);
  if(block?.kind==='paragraph'&&!/^\s*\$\$/.test(draft??block.text)){
    const label=document.createElement('label');
    label.textContent=t('Heading Level');
    const select=document.createElement('select');
    select.id='heading-level';
    select.add(new Option(t('Text'),''));
    for(const level of [1,2,3,4] as const){
      const option=new Option('H'+level,String(level));
      option.disabled=level>(section.number?section.level+1:1);
      select.add(option);
    }
    select.disabled=isBrowseMode();
    select.onchange=()=>{
      if(isBrowseMode())return;
      const level=Number(select.value) as HeadingLevel;
      if(!level)return;
      select.value='';
      promoteParagraph(id,block,level);
    };
    label.append(select);
    pane.querySelector('.sep')!.after(label);
  }
  if(block&&(block.kind==='table'||block.kind==='image')){
    const node=docView?.querySelector<HTMLElement>('[data-block="'+CSS.escape(block.id)+'"]');
    if(node)mediaControls.get(node)?.properties(pane);
  }
}

type HeadingLevel=1|2|3|4;

export function promoteParagraph(section:string,block:ViewBlock,level:HeadingLevel){
  if(isBrowseMode())return;
  void runAction(()=>{
    const source=document.querySelector<HTMLTextAreaElement>('textarea[data-draft-key="blk:'+CSS.escape(block.id)+'"]')?.value??block.text;
    return api.edit({action:'body',section,block:block.id,source,start:0,end:source.length,
      content:{kind:'heading',level,title:source}});
  });
}

function headingControl(id:string){
  const rows=sessionState.currentState!.sections;
  const at=rows.findIndex(row=>row.id===id);
  const level=rows[at]!.level;
  const draft=propertyDrafts.get(id);
  const selected=draft?.action==='properties'?draft.level??level:level;
  const previous=rows[at-1]?.level??0;
  let depth=0;
  for(let i=at+1;i<rows.length&&rows[i]!.level>level;i++)
    depth=Math.max(depth,rows[i]!.level-level);
  return '<label>'+t('Heading Level')+'<select id="heading-level">'+[1,2,3,4].map(n=>{
    const reason=n+depth>4?t('Exceeds H4'):n>previous+1?pick('Needs H'+(n-1),'需要先有 H'+(n-1)):'';
    return '<option value="'+n+'" '+(n===selected?'selected':reason?'disabled':'')+'>H'+n+
      (reason?' — '+reason:'')+'</option>';
  }).join('')+'</select></label>';
}

type PropertyEdit=Extract<Command,{action:'properties'|'document'}>;

const propertyDrafts=new Map<string,PropertyEdit>();

let propertyQueue=Promise.resolve(),propertyId=0;

export function properties(pane:HTMLElement,data:Metadata,command:(tags:Metadata,level?:HeadingLevel)=>PropertyEdit,
  kind?:string,headingId?:string,name?:HTMLInputElement){
  const canShowLabels=!!kind&&['image','table','code'].includes(kind);
  const key=(id:string)=>pane.id==='doc-fields'?'doc-'+id:id;
  const labelFields=
    '<label>'+t('Labels')+'<input id="'+key('labels')+'" placeholder="ADC, FFT" value="'+esc(data.labels.join(', '))+'"></label>'+
    (kind==='table'?'<label><input type="checkbox" role="switch" id="coordinates" '+(data.showCoordinates?'checked':'')+'> '+esc(t('Row Numbers & Column Letters'))+'</label>':'')+
    (canShowLabels?'<label><input type="checkbox" role="switch" id="show-labels" '+(data.showLabels?'checked':'')+'> '+
      t(kind==='table'?'Show Labels Above':'Show Labels Below')+'</label>':'')+
    (kind==='image'?'<label><input type="checkbox" role="switch" id="number-figure"> '+pick('Prefix with Fig. #.','添加 Fig. #. 前缀')+'</label>':'')+
    (kind==='table'?'<label><input type="checkbox" role="switch" id="number-figure"> '+pick('Prefix with TABLE I.','题注添加编号前缀 TABLE I.')+'</label>':'');
  pane.innerHTML+=
    (headingId?headingControl(headingId):'')+
    (kind==='math'?numberControl('number-equation',data.numberEquation):'')+
    (kind==='image'?'<div class="image-labels">'+labelFields+'</div>':labelFields);
  if(kind==='image'||kind==='table'){
    const show=pane.querySelector<HTMLInputElement>('#show-labels')!;
    const prefix=pane.querySelector<HTMLInputElement>('#number-figure')!;
    prefix.disabled=!show.checked;
    prefix.checked=show.checked&&!!(kind==='table'?data.numberTable:data.numberFigure);
    show.addEventListener('input',()=>{
      prefix.disabled=!show.checked;
      prefix.checked=show.checked;
    });
  }
  // Retain the actual controls, even if selection changes before a queued save runs.
  const controls=Array.from(pane.querySelectorAll<HTMLInputElement|HTMLSelectElement>('input,select'));
  if(name)controls.push(name);
  const readOnlyPane=pane.id!=='doc-fields'&&isBrowseMode();
  if(readOnlyPane){
    for(const field of controls)field.disabled=true;
    return;
  }
  const getField=(id:string)=>controls.find(input=>input.id===key(id))!;
  const read=()=>{
    const labels=Array.from(new Set((getField('labels') as HTMLInputElement).value.split(',').map(x=>x.trim()).filter(Boolean)));
    const tags={...data,labels,
      ...(kind==='math'?{numberEquation:(getField('number-equation') as HTMLInputElement).checked}:{}),
      ...(kind==='table'?{numberTable:(getField('number-figure') as HTMLInputElement).checked,showCoordinates:(getField('coordinates') as HTMLInputElement).checked}:{}),
      ...(kind==='image'?{numberFigure:(getField('number-figure') as HTMLInputElement).checked}:{}),
      ...(canShowLabels?{showLabels:(getField('show-labels') as HTMLInputElement).checked}:{})};
    return command(tags,headingId?Number(getField('heading-level').value) as HeadingLevel:undefined);
  };
  const draftKey='properties:'+ ++propertyId;
  let last=read(),idle=0,composing=false;
  const target=last.action==='document'?last.id:last.block??last.section;
  let draft:PropertyEdit,origin:EditorPoint|undefined;
  const clear=()=>{
    pendingDraftFlushes.delete(draftKey);
    if(propertyDrafts.get(target)===draft)propertyDrafts.delete(target);
  };
  const commit=async()=>{
    clearTimeout(idle);
    if(composing||!pendingDraftFlushes.has(draftKey))return;
    const edit=draft,before=origin;
    const changedLevel=edit.action==='properties'&&last.action==='properties'&&edit.level!==last.level;
    const acknowledge=()=>{
      if(edit!==draft||composing)return false;
      clear();
      if(name)details.querySelector('.form-error')?.remove();
      return true;
    };
    if(JSON.stringify(edit)===JSON.stringify(last)){
      if(acknowledge()&&sessionState.currentState)updateChromeFromState(sessionState.currentState);
      return;
    }
    const apply=beginEdit();
    const result=await api.edit(edit);
    const state=result.state;
    apply(result,()=>{
      last=edit;
      if(!acknowledge())return {before,after:before,patch:()=>{}};
      if(edit.action==='properties'&&edit.block)syncFileCaption(edit.block,edit.tags.labels.join(' · '));
      const tableSelector=kind==='table'&&edit.action==='properties'&&edit.block?'[data-block="'+CSS.escape(edit.block)+'"] .adcn-table':null;
      const grid=tableSelector?docView?.querySelector<HTMLTableElement>(tableSelector):null;
      const restoreView=grid?pinTable(grid):undefined;
      if(edit.action==='properties'&&edit.block&&(kind==='image'||kind==='table')&&
         !!edit.tags.showCoordinates===!!data.showCoordinates&&state.activeDocumentId===sessionState.currentState?.activeDocumentId){
        return {before,after:before,patch:()=>{
          const blocks=new Map(state.sections.flatMap(s=>s.blocks.filter(b=>b.kind===kind).map(b=>[b.id,b] as const)));
          const pane=el('pane-center'),top=pane.scrollTop;
          for(const node of pane.querySelectorAll<HTMLElement>('.adcn-block-item.'+kind)){
            const block=blocks.get(node.dataset.block!);
            if(block){syncCaption(node,block);renderedBlocks.set(node,block)}
          }
          updateChromeFromState(state);
          if(spread)layoutPages();
          if(restoreView)restoreView();else pane.scrollTop=top;
        }};
      }
      if(pendingDraftFlushes.size||(!name&&!controls[0]?.isConnected&&document.activeElement?.matches('[data-draft-key]'))){
        return {before,after:before,patch:()=>updateChromeFromState(state)};
      }
      const focus=controls.find(c=>c===document.activeElement);
      const caret=focus instanceof HTMLInputElement?focus.selectionStart:null;
      const raw=focus?.value;
      return {before,settle:()=>{
        if(restoreView&&tableSelector)restoreView(docView?.querySelector<HTMLTableElement>(tableSelector)??undefined);
        if(focus&&!name){
          const field=document.getElementById(focus.id);
          field?.focus({preventScroll:true});
          if(caret!==null&&field instanceof HTMLInputElement){
            if(raw!==undefined)field.value=raw;
            field.setSelectionRange(caret,caret);
          }
        }
        if(changedLevel&&headingId){
          const card=document.querySelector<HTMLElement>('.adcn-section-card[data-section="'+CSS.escape(headingId)+'"]');
          if(card){expandPath(card);card.querySelector('.adcn-section-head')?.scrollIntoView({block:'nearest'})}
        }
      }};
    },{
      stale:()=>{if(result.ok&&edit===draft&&!composing){last=edit;clear()}},
      error:()=>{
        if(edit!==draft||composing)return;
        if(name){tip(result.message??'Check the document name.');name.focus();return}
        clear();
        const explain=()=>tip(result.message??'Could not update properties.');
        if(pendingDraftFlushes.size)explain();
        else return {refresh:'render',settle:explain};
      }
    });
  };
  const flush=()=>{
    propertyQueue=propertyQueue.catch(()=>{}).then(commit);
    return propertyQueue;
  };
  const schedule=(delay:number)=>{
    clearTimeout(idle);

    draft=read();propertyDrafts.set(target,draft);
    if(!pendingDraftFlushes.has(draftKey)&&draft.action==='properties'&&sessionState.currentState){
      const current=editorPoint();
      origin=current?.mode==='Selected'&&current.cells?.id===target?current:
        tagPoint(sessionState.currentState,target);
    }
    pendingDraftFlushes.set(draftKey,flush);
    if(sessionState.currentState)updateChromeFromState(sessionState.currentState);
    if(!composing)idle=window.setTimeout(()=>void flush().catch(()=>tip('Save failed. Press Ctrl+S to retry.')),delay);
  };
  for(const field of controls){
    field.addEventListener('compositionstart',()=>{composing=true;schedule(0)});
    field.addEventListener('compositionend',()=>{composing=false;schedule(900)});
    field.addEventListener('input',()=>schedule(900));
    field.addEventListener('change',()=>schedule(field instanceof HTMLSelectElement||field.type==='checkbox'?0:100));
    field.addEventListener('blur',()=>{if(pendingDraftFlushes.has(draftKey))schedule(100)});
  }
}
