import type {ViewBlock} from './contracts.js';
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
