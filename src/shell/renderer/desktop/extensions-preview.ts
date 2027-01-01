import type {ViewBlock} from './contracts.js';
import {persist, pref, stored} from './core-preferences.js';

import {defaultStyle, extensionStyle} from './extensions-library.js';

import {pick, sessionState} from './runtime.js';
import {button, scrollContent, tip} from './ui-dialogs.js';
import {esc, icon} from './ui-icons.js';
import {loadImage} from './tags-image-controls.js';
import {labelFor, tags} from './ui-tool-schema.js';

// Old records are rendered directly, without a second editor or draft state.
function renderLegacyFields(box:HTMLElement,input:NonNullable<ViewBlock['record']>,doc:string,id:string){
  const summary=document.createElement('div');
  summary.className='ade-summary';
  box.append(summary);
  const layout=new Map(input.fieldLayout?.map(item=>[item.key,item]));
  const names:Record<string,string>={Test:'Testbench Path',View:'Cellview',Corner:'Process',Supply:'VDD',Variables:'Design Variable'};
  const shots=input.screenshots??[];
  const keys=new Set([...layout.keys(),'Module','Library','Test','View','Config',...Object.keys(input.fields),...shots.map(s=>s.key)]);
  for(const key of keys){
    const entry=layout.get(key);
    const value=Object.hasOwn(input.fields,key)?input.fields[key]:'';
    const images=shots.filter(s=>s.key===key&&typeof s.source==='number');
    if(entry?.removed||(!value&&!images.length))continue;
    const row=document.createElement('div'),label=document.createElement('b');
    const [,prefix='',name='']=/^(Interactive [0-9]+ · )?(.*)$/.exec(entry?.custom?.owner??key)!;
    const group=/^(Analysis |Outputs |Run Options )/.test(name)?prefix+'Analyses':
      prefix||/^(Comment|Corner|Supply|Temperature|Variables)$/.test(name)?'Interactive':'Testpath';
    const heading=input.headings?.[group];
    label.textContent=[heading?.removed?'':heading?.title,entry?.title,prefix+(entry?.label||names[name]||(entry?.custom?key:key.slice(prefix.length)))].filter(Boolean).join(' · ');
    row.append(label,value??'');
    summary.append(row);
    for(const shot of images){
      const holder=document.createElement('div'),loading=document.createElement('span');
      holder.style.textAlign=shot.alignment??'center';
      loading.className='image-loading';loading.textContent='…';
      holder.append(loading);row.append(holder);
      void loadImage(holder,doc,id+'~shot'+shot.source,img=>{
        img.alt=label.textContent??'';
        if(shot.size)img.style.width=shot.size.widthPx+'px';
        holder.replaceChildren(img);
      });
    }
  }
}

export function recordView(box:HTMLElement,b:ViewBlock,documentId:string){
  const input=b.record!;
  const {type,fields}=input;
  box.classList.add('ic-record');
  const style=input.extensionStyle&&extensionStyle(input.extensionName||'Simulation',input.extensionStyle);
  box.style.setProperty('--accent',style?.color??(input.extensionName?defaultStyle(input.extensionName).color:tags['tag-'+type]?.[2])??'#347ac1');
  const title=document.createElement('div');title.className='row';
  title.innerHTML=(style?icon(style.icon):'')+'<strong>'+esc(style?.name||input.extensionName||labelFor(type))+'</strong>';
  const badge=document.createElement('small');
  badge.textContent=pick('Read-only','只读');
  title.append(badge);
  box.append(title);
  if(type==='sim'){
    // Presentation only. Keep the record and its nested folds intact.
    const key='extension-fold:'+sessionState.currentState?.activeProjectId+':'+documentId+':'+b.id;
    const name=title.querySelector('strong')!.textContent;
    box.classList.add('legacy-simulation');
    let rendered=false;
    const fold=button(title,icon('ChevronDown'),()=>{},'extension-fold');
    function show(expanded:boolean){
      box.classList.toggle('extension-collapsed',!expanded);
      fold.setAttribute('aria-expanded',String(expanded));
      fold.title=(expanded?'Collapse ':'Expand ')+name;
      fold.setAttribute('aria-label',fold.title);
      if(expanded&&!rendered){
        renderLegacyFields(box,input,documentId,b.id);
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
    return;
  }
  const summary=document.createElement('div');
  summary.innerHTML=Object.entries(fields).filter(([key,val])=>(key!=='Results'||!b.metrics)&&val).map(([key,val])=>'<div><b>'+esc(key)+'</b> '+esc(val)+'</div>').join('');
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
      b.metrics.map(x=>'<tr class="status-'+x.status+'">'+[x.parameter,x.unit,x.lowerLimit,x.upperLimit,x.rawValue,x.corner,x.margin===undefined?'':String(+x.margin.toPrecision(6)),x.status].map(s=>'<td>'+esc(String(s??'—'))+'</td>').join('')+'</tr>').join('');
    const filter=button(title,pick('Issues Only','仅看异常'),()=>{
      const on=filter.getAttribute('aria-pressed')!=='true';
      filter.setAttribute('aria-pressed',String(on));
      table.querySelectorAll<HTMLElement>('.status-PASS').forEach(r=>r.hidden=on);
    },'outline');
    box.append(total,scrollContent(table));
  }
}
