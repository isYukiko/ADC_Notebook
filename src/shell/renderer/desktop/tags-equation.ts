import type {ViewBlock} from './contracts.js';
import {insertFromPanel, runAction} from './core-commands.js';
import {editorFocus} from './interaction-focus.js';
import {jumpTo} from './interaction-navigation.js';
import {watchDisplay, equationHtml, mountMath} from './render-math.js';
import {api, el, isBrowseMode, pick, sessionState, t} from './runtime.js';
import {MATH_PRESET_GROUPS, type MathPreset, normalizeFieldValue, numberControl} from './tags-math-input.js';
import {button, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {expandPath} from './ui-folding.js';
import {paragraphInsert} from './ui-format-selection.js';
import {esc} from './ui-icons.js';

export function equationPicker(field:HTMLTextAreaElement){
  const start=field.selectionStart,end=field.selectionEnd;
  const block=field.closest<HTMLElement>('[data-block]');
  const id=block?.dataset.block;
  if(!id||!block)return;
  const choices=sessionState.currentState?.sections.flatMap(s=>s.blocks.filter(b=>b.equationNumber).map(b=>({b,s})))??[];
  if(!choices.length){tip('Enable Number equation in the properties of a display equation first.');return}
  const source=field.value;
  if(Array.from(source.matchAll(/\[\[eq:[\w-]+\]\]|\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g)).some(m=>
    [start,end].some(p=>p>m.index!&&p<m.index!+m[0].length))){
    tip('Place the cursor outside equations and references.');return;
  }
  showPanel('Insert equation reference','<div id="eq-list"></div>');
  for(const {b,s} of choices){
    const row=button(el('eq-list'),'<strong class="eq-number">('+b.equationNumber+')</strong><span>'+esc(s.number+' '+s.titleText)+'</span><div>'+equationHtml(b)+'</div>',()=>{
      panel.close();
      if(!field.isConnected||field.value!==source)return;
      field.blur();
      const next=source.slice(0,start)+'[[eq:'+b.id+']]'+source.slice(end);
      void runAction(()=>api.updateBlockInlineText(id,block.classList.contains('conclusion')?'conclusion':'body',next));
    },'eq-choice');
    row.title=b.tex??'';
    watchDisplay(row.querySelector<HTMLElement>('div')!,row.title);
  }
  el('eq-list').querySelector('button')?.focus();
}

export function followEquation(event:MouseEvent,link:HTMLElement){
  event.preventDefault();event.stopPropagation();
  const target=Array.from(document.querySelectorAll<HTMLElement>('.adcn-block-item.math')).find(b=>b.dataset.block===link.dataset.equation);
  if(!target)return;
  const card=target.closest<HTMLElement>('.adcn-section-card')!;
  mountMath(target);
  expandPath(card);
  jumpTo(target,'center');
  target.animate([{backgroundColor:'#dbeafe'},{backgroundColor:'transparent'}],{duration:1500});
}

function normalizeFormulaField(event:Event){
  const field=event.target;
  if(!(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)||
    !field.matches('#tex,.adcn-title-input,.adcn-textarea,.table-header-input,.adcn-table-cell-input'))return;
  if(event.type==='input'&&(event as InputEvent).isComposing)return;
  const caret=event.type==='blur'?undefined:(field.selectionEnd??field.selectionStart??field.value.length);
  normalizeFieldValue(field,caret);
}

let activeMathPresetTab='ops-matrix-braces';

export function editEquation(section:string,block:ViewBlock){
  formula(section,null,{existing:{id:block.id,tex:block.tex??'',numbered:block.tags.numberEquation}});
}

type EquationOptions={
  index?:number;
  placement?:'inline'|'display';
  existing?:{id:string;tex:string;numbered?:boolean};
  onDisplay?:(tex:string,numbered:boolean)=>void;
};

export function formula(section:string,host:HTMLInputElement|HTMLTextAreaElement|null,
    {index,placement,existing,onDisplay}:EquationOptions={}){
  if(isBrowseMode())return;
  const target=host?.isConnected&&host.closest('section')?.dataset.section===section?host:null;
  if(!target&&placement==='inline')return;
  const start=target?.selectionStart??0,end=target?.selectionEnd??start;
  showPanel(existing?'Edit Equation':'Insert Equation','<div class="math-presets" id="math-presets"></div><label>'+t('Markdown Math')+'</label><textarea id="tex" rows="3" placeholder="'+pick('Example: A_0 or \\frac{V_{ref}}{2}','例如：A_0 或 \\frac{V_{ref}}{2}')+'"></textarea><div id="math-view"></div>',true);
  const insert=target instanceof HTMLTextAreaElement?paragraphInsert.get(target):undefined;
  // The selection becomes the equation source. Only surrounding text needs inline placement.
  const standalone=!!insert&&!!target&&!target.value.slice(0,start).trim()&&!target.value.slice(end).trim();
  // A block index locates the insertion. Only an explicit command or a drop overrides the text default.
  let display=!target||!!insert&&(placement?placement==='display':standalone);
  let insertedBlock=false;
  if(!target||insert){
    el('math-view').insertAdjacentHTML('afterend',
      '<div class="dialog-math-opts">'+
        (insert?'<div class="math-preset-tabs" id="math-placement"></div>':'')+
        numberControl('dialog-number',existing?.numbered)+
      '</div>');
  }
  const input=el('tex') as HTMLTextAreaElement;
  editorFocus.attachEquation(input);
  input.value=MathPunctuation.tex(existing?.tex??target?.value.slice(start,end)??'');
  const source=()=>{
    const raw=MathPunctuation.tex(input.value).trim();
    const marker=raw.startsWith('$$')?'$$':'$';
    return raw.startsWith(marker)&&raw.endsWith(marker)&&raw.length>=marker.length*2
      ?raw.slice(marker.length,-marker.length).trim():raw;
  };
  const actions=panelActions();
  const apply=button(actions,t(existing?'Save':'Insert'),()=>{
    const tex=source();
    const numbered=display&&(el('dialog-number') as HTMLInputElement).checked;
    insertedBlock=display;
    panel.close();
    if(display&&onDisplay){onDisplay(tex,numbered);return}
    if(display&&target&&insert){
      if(!target.isConnected)return;
      const from=standalone?0:start>0&&target.value[start-1]==='\n'?start-1:start;
      const to=standalone?target.value.length:target.value[end]==='\n'?end+1:end;
      insert({kind:'math',tex,numbered},from,to);
    }else if(target){
      target.focus();target.setSelectionRange(start,end);
      if(!document.execCommand('insertText',false,'$'+tex+'$')){
        target.setRangeText('$'+tex+'$',start,end,'end');
        target.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }else {
      if(existing)void runAction(()=>api.editMathBlock(existing.id,tex,numbered));
      else void insertFromPanel(section,index,()=>api.insertMathBlock(section,tex,index,numbered));
    }
  },'solid');
  const katexApi=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
  const preview=()=>{
    const tex=source();
    apply.disabled=true;
    watchDisplay(el('math-view'),'');
    if(!tex){el('math-view').textContent='';return}
    const renderOpts={displayMode:display||!!insert,trust:false,throwOnError:true,maxExpand:500,maxSize:25};
    try{
      katexApi.render(MathPunctuation.forRender(tex),el('math-view'),renderOpts);
      if(display)watchDisplay(el('math-view'),tex);
      apply.disabled=false;
    }catch{el('math-view').textContent=t('Check the formula syntax.')}
  };
  if(insert){
    const modes=el('math-placement');
    const refreshMode=()=>{
      modes.querySelectorAll('button').forEach((btn,i)=>{
        const active=display===(i===1);
        btn.classList.toggle('sel',active);
        btn.setAttribute('aria-pressed',String(active));
      });
      el('dialog-number').closest('label')!.hidden=!display;
    };
    for(const mode of [false,true]){
      button(modes,t(mode?'Display':'Inline'),()=>{display=mode;refreshMode();preview()});
    }
    refreshMode();
  }
  const insertPreset=(item:MathPreset)=>{
    const s=input.selectionStart??input.value.length;
    const e=input.selectionEnd??s;
    const selected=input.value.slice(s,e);
    let insertion=item.tex;
    let caretPos=s+(item.caret??insertion.length);
    if(selected&&item.wrap){
      insertion=item.wrap[0]+selected+item.wrap[1];
      caretPos=s+insertion.length;
    }else if(item.tex.startsWith('\\')&&/[A-Za-z]$/.test(item.tex)){
      const nextChar=input.value[e]??'';
      if(/[A-Za-z]/.test(nextChar)){insertion+=' ';caretPos=s+insertion.length}
    }
    input.focus();
    input.setSelectionRange(s,e);
    if(!document.execCommand('insertText',false,insertion)){
      input.setRangeText(insertion,s,e,'end');
    }
    input.setSelectionRange(caretPos,caretPos);
    preview();
  };
  const presetHost=el('math-presets');
  const tabBar=document.createElement('div');tabBar.className='math-preset-tabs';
  const grid=document.createElement('div');grid.className='math-preset-grid';
  presetHost.append(tabBar,grid);
  const renderPresetTab=(groupId:string)=>{
    activeMathPresetTab=groupId;
    tabBar.querySelectorAll<HTMLButtonElement>('button').forEach(btn=>btn.classList.toggle('sel',btn.dataset.group===groupId));
    const group=MATH_PRESET_GROUPS.find(g=>g.id===groupId)??MATH_PRESET_GROUPS[0]!;
    grid.className='math-preset-grid '+group.kind;
    grid.replaceChildren();
    for(const item of group.items){
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='math-preset-btn';
      btn.title=(item.tip?item.tip+' · ':'')+item.tex.trim();
      btn.onmousedown=e=>e.preventDefault();
      btn.onclick=()=>insertPreset(item);
      if(item.katex){
        try{katexApi.render(MathPunctuation.forRender(item.label),btn,{displayMode:false,strict:'ignore',trust:false,throwOnError:false})}
        catch{btn.textContent=item.tex.trim()}
      }else{
        btn.textContent=item.label;
      }
      grid.append(btn);
    }
  };
  for(const group of MATH_PRESET_GROUPS){
    const tab=document.createElement('button');
    tab.type='button';
    tab.dataset.group=group.id;
    tab.textContent=pick(group.en,group.zh);
    tab.onmousedown=e=>e.preventDefault();
    tab.onclick=()=>renderPresetTab(group.id);
    tabBar.append(tab);
  }
  renderPresetTab(activeMathPresetTab);
  input.onkeydown=event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229||event.defaultPrevented||
       event.ctrlKey||event.metaKey||event.shiftKey)return;
    event.preventDefault();event.stopPropagation();
    if(event.repeat)return;
    if(event.altKey){
      if(!document.execCommand('insertLineBreak')){
        input.setRangeText('\n',input.selectionStart,input.selectionEnd,'end');
        input.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }else if(!apply.disabled)apply.click();
  };
  input.oninput=preview;input.addEventListener('compositionend',preview);preview();
  panel.onclose=()=>{panel.onclose=null;if(!insertedBlock&&target?.isConnected)target.focus()};
}

export function bindTagsEquation(){
  document.addEventListener('input',normalizeFormulaField,true);
  document.addEventListener('compositionend',normalizeFormulaField,true);
  document.addEventListener('blur',normalizeFormulaField,true);
}
