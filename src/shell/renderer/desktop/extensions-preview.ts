import {ViewBlock} from './contracts.js';
import {persist, pref, stored} from './core-preferences.js';
import {simulationPanel} from './extensions-editor.js';
import {scrollContent} from './extensions-groups.js';
import {defaultStyle, extensionStyle} from './extensions-library.js';
import {recordForm} from './extensions-records.js';
import {pickTag} from './interaction-selection.js';
import {interaction, isBrowseMode, pick, sessionState} from './runtime.js';
import {button, details, tip} from './ui-dialogs.js';
import {esc, icon} from './ui-icons.js';
import {labelFor, tags} from './ui-tools.js';

export function recordView(box:HTMLElement,owner:()=>string,b:ViewBlock,documentId:string){
  const input=b.record!;
  const {type,fields}=input;
  box.classList.add('ic-record');
  const style=input.extensionStyle&&extensionStyle(input.extensionName||'Simulation',input.extensionStyle);
  box.style.setProperty('--accent',style?.color??(input.extensionName?defaultStyle(input.extensionName).color:tags['tag-'+type]?.[2])??'#347ac1');
  const title=document.createElement('div');title.className='row';
  title.innerHTML=(style?icon(style.icon):'')+'<strong>'+esc(style?.name||input.extensionName||labelFor(type))+'</strong>';
  title.title=pick('Double-click to edit','双击编辑');
  box.ondblclick=e=>{
    if(isBrowseMode()||(e.target as Element).closest('button'))return;
    if(!interaction.ids.has(b.id))pickTag(box,owner(),b.id);
    const key=(e.target as Element).closest<HTMLElement>('.sim-field')?.dataset.field;
    recordForm(owner(),input,undefined,b);
    if(key){
      const tag=details.querySelector<HTMLElement>('.sim-field[data-field="'+CSS.escape(key)+'"]');
      tag?.querySelector<HTMLButtonElement>('.sim-fold[aria-expanded=false]')?.click();
      tag?.querySelector<HTMLElement>('input,textarea')?.focus();
    }
  };
  box.append(title);
  if(type==='sim'){
    // Presentation only. Keep the record and its nested folds intact.
    const key='extension-fold:'+sessionState.currentState?.activeProjectId+':'+documentId+':'+b.id;
    const name=title.querySelector('strong')!.textContent;
    box.classList.add('simulation-panel');
    let rendered=false;
    const fold=button(title,icon('ChevronDown'),()=>{},'extension-fold');
    function show(expanded:boolean){
      box.classList.toggle('extension-collapsed',!expanded);
      fold.setAttribute('aria-expanded',String(expanded));
      fold.title=(expanded?'Collapse ':'Expand ')+name;
      fold.setAttribute('aria-label',fold.title);
      if(expanded&&!rendered){
        simulationPanel(box,input,b);
        rendered=true;
      }
    }
    fold.onclick=e=>{
      e.stopPropagation();
      const collapsed=fold.getAttribute('aria-expanded')==='true';
      show(!collapsed);
      if(collapsed)persist(key,true);
      else try{localStorage.removeItem(pref(key))}catch{tip('Unable to save local preferences.')}
    };
    show(!stored(key,false));
    box.addEventListener('click',e=>{
      const img=(e.target as Element).closest('.sim-shot img');
      if(!img||isBrowseMode())return;
      e.stopPropagation();
      const tag=img.closest<HTMLElement>('.sim-field')!;
      const index=Array.from(tag.querySelectorAll('.sim-shot')).indexOf(img.closest('.sim-shot')!);
      recordForm(owner(),input,undefined,b);
      const shot=details.querySelector('[data-field="'+CSS.escape(tag.dataset.field!)+'"]')?.querySelectorAll('.sim-shot')[index];
      shot?.setAttribute('data-open','');shot?.scrollIntoView({block:'nearest'});
    });return;
  }
  const summary=document.createElement('div');
  summary.innerHTML=Object.entries(fields).filter(([key,val])=>key!=='Results'&&val).map(([key,val])=>'<div><b>'+esc(key)+'</b> '+esc(val)+'</div>').join('');
  if(['sim','spec','pvt'].includes(type))summary.className='ade-summary';
  box.append(summary);
  if(b.metrics){
    const table=document.createElement('table');
    const valid=b.metrics.filter(x=>['PASS','FAIL'].includes(x.status));
    const worst=new Map<string,(typeof valid)[number]>();
    for(const row of valid){
      const key=JSON.stringify([row.parameter,row.unit,row.lowerLimit,row.upperLimit]);
      if(row.margin!==undefined&&row.margin<(worst.get(key)?.margin??Infinity))worst.set(key,row);
    }
    const total=document.createElement('p');
    const missing=Math.max(0,Number(fields.Planned)-b.metrics.length);
    total.textContent='Pass '+valid.filter(x=>x.status==='PASS').length+' · Valid '+valid.length+' / '+fields.Planned+' · Failed '+valid.filter(x=>x.status==='FAIL').length+' · Errors '+b.metrics.filter(x=>x.status==='ERROR').length+' · Unchecked '+(missing+b.metrics.filter(x=>x.status==='unchecked').length)+
      Array.from(worst.values()).map(x=>'\nLowest margin: '+x.parameter+' @ '+(x.corner||'—')+' · '+x.margin+' '+x.unit).join('');
    table.innerHTML='<tr><th>Parameter</th><th>Unit</th><th>Min</th><th>Max</th><th>Value</th><th>Corner</th><th>Margin</th><th>Status</th></tr>'+
      b.metrics.map(x=>'<tr class="status-'+x.status+'">'+[x.parameter+' '+x.unit,x.lowerLimit,x.upperLimit,x.rawValue,x.corner,x.margin===undefined?'':String(+x.margin.toPrecision(6)),x.status].map(s=>'<td>'+esc(s||'—')+'</td>').join('')+'</tr>').join('');
    const filter=button(title,pick('Issues Only','仅看异常'),()=>{
      const on=filter.getAttribute('aria-pressed')!=='true';
      filter.setAttribute('aria-pressed',String(on));
      table.querySelectorAll<HTMLElement>('.status-PASS').forEach(r=>r.hidden=on);
    },'outline');
    box.append(total,scrollContent(table));
  }
}
