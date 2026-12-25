import {Input, ViewBlock} from './contracts.js';
import {persist} from './core-preferences.js';
import {deleteGroup, toolState} from './extensions-library.js';
import {WIRED_TAG_IDS, api, el, isBrowseMode, pick, t} from './runtime.js';
import {Language, highlight} from './tags-code.js';
import {button, details, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {labelFor, renderTools, schema} from './ui-tools.js';

export function scrollContent(content:HTMLElement){
  const wrapper=document.createElement('div');
  wrapper.className='tag-scroll';wrapper.append(content);return wrapper;
}

export function scriptVersions(b:ViewBlock){
    const fields=b.record!.fields;
    showPanel('Script versions','<select></select><pre class="script-preview"></pre>');
    const list=details.querySelector('select')!,pre=details.querySelector('pre')!;
    b.versions!.forEach((v,i)=>list.add(new Option((i+1)+' · '+v,String(i))));
    list.selectedIndex=b.versions!.length-1;
    const preview=async(diff=false)=>{
      const text=await api.previewScript(b.id,list.selectedIndex,diff);
      if(diff)pre.textContent=text;else pre.innerHTML=highlight(text,(fields.Language||'text') as Language);
    };
    list.onchange=()=>void preview();
    button(panelActions(false),t('Compare with previous'),()=>void preview(true),'outline');
    void preview();
}

export type Group={name:string;color:string;items:Input[]};

export const starter:Group={name:'OTA Design',color:'#3674cc',items:[
  {type:'spec',fields:{Parameter:'DC gain',Unit:'dB'}},{type:'sim',fields:{Module:'OTA'}},
  {type:'conclusion',fields:{Text:''}}]};

export function groupEditor(groups:Group[],at:number,seed?:Group){
  if(isBrowseMode())return;
  const old=groups[at]??seed;
  showPanel('Tag group','<label>'+t('Name')+'<input id="group-name"></label><input type="color" id="group-color"><p>'+pick('Choose blocks in order. Set optional defaults, one Field=Value per line.','按顺序添加内容块，可设置默认字段（每行一条 Field=Value）。')+'</p><div id="parts"></div>');
  const name=el('group-name') as HTMLInputElement,color=el('group-color') as HTMLInputElement;
  name.value=old?.name??'';color.value=old?.color??'#3272ce';
  const part=(item:Input)=>{
    const row=document.createElement('div');row.className='part row';
    const select=document.createElement('select');
    // Retain the original type when editing a legacy group.
    for(const k of Object.keys(schema)){
      if(k==='custom'||k===item.type||WIRED_TAG_IDS.has('tag-'+k))select.add(new Option(labelFor(k),k));
    }
    select.value=item.type;
    const area=document.createElement('textarea');area.rows=2;
    const defaults=()=>{area.value=schema[select.value]!.map(x=>x+'=').join('\n');area.placeholder='Field=Value'};
    select.onchange=defaults;defaults();
    if(Object.keys(item.fields).length)area.value=Object.entries(item.fields).map(([k,v])=>k+'='+v).join('\n');
    row.draggable=true;
    row.ondragstart=e=>e.dataTransfer?.setData('application/x-part',String(Array.from(el('parts').children).indexOf(row)));
    row.ondragover=e=>e.preventDefault();
    row.ondrop=e=>{
      const id=e.dataTransfer?.getData('application/x-part');
      if(!id)return;
      e.preventDefault();
      const source=el('parts').children[Number(id)];
      if(source&&source!==row)el('parts').insertBefore(source,e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2?row:row.nextSibling);
    };
    row.append(select,area);button(row,'↑',()=>{if(row.previousSibling)row.parentNode!.insertBefore(row,row.previousSibling)});
    button(row,'×',()=>row.remove());el('parts').append(row);
  };
  (old?.items??[{type:'paragraph',fields:{}}]).forEach(part);
  const actions=panelActions();
  button(actions,t('+ Block'),()=>part({type:'paragraph',fields:{}}),'outline');
  if(at>=0)button(actions,t('Delete'),()=>{
    panel.close();deleteGroup(groups,old!);
  },'outline danger');
  button(actions,t('Save group'),()=>{
    try{
      const items=Array.from(details.querySelectorAll('.part')).map(row=>{
        const type=row.querySelector('select')!.value;
        const fields:Record<string,string>=Object.create(null);
        for(const line of row.querySelector('textarea')!.value.split('\n').filter(x=>x.trim())){
          const cut=line.indexOf('='),key=line.slice(0,cut).trim();
          if(cut<1||!key||type!=='custom'&&!schema[type]!.includes(key)&&!(type==='sim'&&/^(Interactive \d+ · (Corner|Supply|Temperature|Variables|Comment|Analysis \d+|Run Options \d+|Outputs \d+)|Run)$|^(Analysis |Run Options |Outputs )\d+$|^(History|Result|Cell|Revision|Environment|Simulator|Options|Analyses|Outputs|Conclusion)$/.test(key)))throw Error('Use Field=Value, or select Custom fields.');
          fields[key]=line.slice(cut+1);
        }
        return {type,fields};
      });
      if(!name.value.trim()||!items.length)throw Error('Enter a name and at least one block.');
      const group={name:name.value.trim(),color:color.value,items};
      if(at>=0)groups[at]=group;else groups.push(group);
      if(persist('groups',groups)){toolState.removedGroups=undefined;panel.close();renderTools()}
    }catch(err){tip((err as Error).message)}
  },'solid');
}

export async function extensionScreenshot(file:File){
  const bytes=new Uint8Array(await file.arrayBuffer());
  const drawing=await api.extensionImage(bytes);
  const fallback=()=>{
    if(file.type==='image/png')return bytes;
    throw Error('Unsupported screenshot');
  };
  if(!drawing)return fallback();
  if(drawing.format==='png')return drawing.data;
  // Render vector artwork only at the PNG-only screenshot boundary.
  const img=new Image(),url=URL.createObjectURL(new Blob([new Uint8Array(drawing.data)],{type:'image/svg+xml'}));
  try{
    img.src=url;await img.decode();
    const w=img.naturalWidth,h=img.naturalHeight;
    if(!w||!h)return fallback();
    const canvas=document.createElement('canvas');
    const scale=Math.min(3,6144/Math.max(w,h),Math.sqrt(16000000/(w*h)));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height);
    const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
    return png?new Uint8Array(await png.arrayBuffer()):fallback();
  }catch{return fallback()}
  finally{URL.revokeObjectURL(url)}
}
