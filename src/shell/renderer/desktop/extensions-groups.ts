import type {Input, ViewBlock} from './contracts.js';
import {api, t} from './runtime.js';
import {type Language, highlight} from './tags-language.js';
import {button, details, panelActions, showPanel} from './ui-dialogs.js';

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
