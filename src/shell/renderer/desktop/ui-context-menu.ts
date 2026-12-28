import type {Input} from './contracts.js';
import {runAction} from './core-commands.js';
import {stored} from './core-preferences.js';
import {folded} from './core-view-state.js';
import {scriptVersions, starter} from './extensions-groups.js';
import {recordForm} from './extensions-records.js';
import {pickTag, reshapeTextTags} from './interaction-block-actions.js';
import {tagCommand} from './interaction-clipboard.js';
import {removeTags} from './interaction-delete.js';
import {addTag} from './interaction-insert.js';
import {
  canMergeText,
  headingOnlyAction,
  selectCard,
  selectedTags,
  syncOutlineSelection,
  tagId,
  tagNodes
} from './interaction-selection.js';
import {
  WIRED_TAG_IDS,
  api,
  contextMenuEl,
  el,
  interaction,
  isBrowseMode,
  isDocReadOnly,
  pick,
  sessionState,
  sheet,
  t
} from './runtime.js';
import {equationPicker, formula} from './tags-equation.js';
import {mediaControls} from './tags-image-controls.js';
import {saveImageAs} from './tags-images.js';
import {branch, button, details, hideContextMenu, panel, panelActions, placeMenu, showPanel, tip} from './ui-dialogs.js';
import {bindEditorMenu} from './ui-editor-menu.js';
import {applyFold} from './ui-folding.js';
import {esc} from './ui-icons.js';
import {openProperties, promoteParagraph} from './ui-properties.js';
import {schema, tagName, tags} from './ui-tool-schema.js';
import {groupEditor, styleDialog} from './ui-tools.js';

export const exportButton=el('export-menu') as HTMLButtonElement;

// Extensions and groups are inserted from Tools or the slash menu.
const contentTools=['tag-paragraph','tag-math','tag-image','tag-table','tag-code','tag-conclusion'];

export function bindTagMenus(){
  bindEditorMenu(sheet,event=>{
    const target=event.target as Element;
    const section=target.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(!section)return;
    const block=target.closest<HTMLElement>('.adcn-block-item')?.dataset.block;
    const multi=interaction.ids.size>1&&interaction.ids.has(block??section);
    // A picked group owns all its surfaces, including Code inputs and grid cells.
    if(!multi&&target.closest('[data-address],.grid-axes'))return;
    event.preventDefault();
    if(multi)event.stopPropagation();
    showContextMenu(event.clientX,event.clientY,section,block);
  },field=>{
    const section=field.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    if(section)formula(section,field,{placement:'inline'});
  });
}

export function showContextMenu(
  x: number,
  y: number,
  sectionId: string,
  blockId?: string,
): void {
  const menu=contextMenuEl;
  if(!menu)return;
  const node=tagNodes().find(n=>tagId(n)===(blockId??sectionId));
  const section=sessionState.currentState?.sections.find(s=>s.id===sectionId);
  const block=section?.blocks.find(b=>b.id===blockId);
  if(!node||!section||(blockId&&!block))return;
  menu.replaceChildren();
  const active=document.activeElement;
  if(active instanceof HTMLElement&&sheet.contains(active)&&
      !(node.contains(active)&&active.matches('[data-cropping]')))active.blur();
  if(!interaction.ids.has(tagId(node)))pickTag(node,sectionId,blockId);
  else{interaction.block=blockId??null;selectCard(sectionId,true)}
  syncOutlineSelection();
  const field=node.querySelector<HTMLInputElement|HTMLTextAreaElement>(
    block?'.adcn-textarea,.source textarea,.adcn-table-cell-input,.table-header-input':'.adcn-title-input');
  const surface=menu;
  type Choice=[string,()=>void];
  function action(label:string,run:()=>void,parent:HTMLElement=surface){
    const text=t(label);
    const btn=button(parent,esc(text),run,/^(?:Delete|删除)/.test(text)?'danger':'');
    btn.onmousedown=e=>e.preventDefault();
    btn.onclick=e=>{e.stopPropagation();hideContextMenu();run()};
    return btn;
  }
  function row(){
    const bar=document.createElement('div');
    bar.className='menu-row';
    surface.append(bar);
    return bar;
  }
  function show(){
    surface.hidden=false;
    placeMenu(surface,x,y);
  }
  function submenu(label:string,choices:Choice[]){
    if(!choices.length)return;
    if(choices.length===1){
      const [name,run]=choices[0]!;
      action(name,run);
      return;
    }
    branch(action(label,()=>{}),child=>{
      for(const [name,run] of choices)action(name,run,child);
    });
  }
  const copyText=async(text:string)=>{
    try{await navigator.clipboard.writeText(text);tip('Copied to clipboard.')}
    catch{tip('Could not copy to the clipboard.')}
  };
  const doc=sessionState.currentState?.activeDocumentId;
  const selectedText=window.getSelection()?.toString()??'';
  const selected=selectedTags();
  const multi=selected.length>1;
  const properties=()=>{
    if(el('pane-right').hidden||!el('properties-tab').classList.contains('sel'))action('Properties',openProperties);
  };
  const copyTable=()=>{
    if(block?.kind!=='table')return;
    const values=[(block.headers??[]).slice(),...(block.rows??[]).map(row=>row.map(c=>c.text))];
    for(const cell of node.querySelectorAll<HTMLElement>('[data-address]')){
      values[Number(cell.dataset.row)+1]![Number(cell.dataset.col)]=cell.querySelector('textarea')!.value;
    }
    void copyText(values.map(row=>row.map(value=>/[\n\t"]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value).join('\t')).join('\n'));
  };
  if(isBrowseMode()){
    const caption=document.createElement('div');
    caption.className='menu-caption';
    caption.textContent=multi?pick(selected.length+' tags',selected.length+' 个标签'):block?tagName(block):pick('Heading '+section.number,'标题 '+section.number);
    menu.append(caption);
    if(selectedText)action('Copy',()=>void copyText(selectedText));
    action(multi?pick('Copy Tags','复制多个标签'):block?.kind==='image'?'Copy Image':pick('Copy Tag','复制标签'),()=>void tagCommand('copy'));
    if(!multi){
      if(block?.record){
        const record=block.record;
        const path=record.fields.Path||record.fields.Result;
        if(path)action('Copy Path',()=>void copyText(path));
        if(block.versions?.length)action(pick('Versions ('+block.versions.length+')','历史版本 ('+block.versions.length+')'),()=>scriptVersions(block));
        if(record.type==='pvt'&&record.fields.Results)action('Copy Results',()=>void copyText(record.fields.Results!));
      }else if(block?.kind==='math'){
        action('Copy TeX',()=>void copyText(block.tex??''));
      }else if(doc&&block?.kind==='image'){
        action('Save Image As…',()=>void saveImageAs(doc,block.id));
      }else if(block?.kind==='code'){
        action('Copy Code',()=>void copyText(field?.value??block.text));
      }else if(block?.kind==='table'){
        action('Copy Table as TSV',copyTable);
      }else if(!selectedText){
        const text=field?.value??(block?block.text:section.titleText);
        if(text)action('Copy',()=>void copyText(text));
      }
      properties();
    }
    show();return;
  }
  const media=multi?undefined:mediaControls.get(node);
  const index=block?section.blocks.indexOf(block)+1:0;
  const addDelete=()=>action(multi?'Delete Selected Tags':block?'Delete Block':headingOnlyAction(section.id)?'Delete Heading':'Delete Section',
    ()=>void removeTags(multi?selected:[node])).classList.add('menu-break');

  const textAction=()=>{
    if(!doc||isDocReadOnly()||block?.kind!=='paragraph')return;
    if(multi){
      if(!canMergeText(selected))return;
    }else if(!(field?.value??block.text??'').trim().includes('\n'))return;
    const ids=multi?selected.map(tagId):[block.id];
    action(multi?'Merge Text Tags':'Split by Paragraph',()=>void reshapeTextTags(doc,ids,multi));
  };
  const caption=document.createElement('div');
  caption.className='menu-caption';
  caption.textContent=multi?pick(selected.length+' tags',selected.length+' 个标签'):block?tagName(block):pick('Heading '+section.number,'标题 '+section.number);
  menu.append(caption);
  const transfer=row();
  const noun=multi?' Tags':' Tag';
  action(!multi&&block?.kind==='image'?'Copy Image':'Copy'+noun,()=>void tagCommand('copy'),transfer);
  action('Cut'+noun,()=>void tagCommand('cut'),transfer);
  if(sessionState.currentState?.tagClipboard)action('Paste Here',()=>void tagCommand('paste',node,true),transfer);
  textAction();
  if(sessionState.currentState?.tagClipboard?.cut)action('Cancel Cut',()=>void tagCommand('cancel'));
  if(!multi){
    const more:Choice[]=[];
    const changes:[string,()=>void][]=[];
    if(block&&['paragraph','conclusion','code'].includes(block.kind)){
      for(const kind of ['paragraph','conclusion','code'] as const){
        if(kind!==block.kind)changes.push([t(tags['tag-'+kind]![0]),()=>void runAction(()=>
          api.edit({action:'convert',section:sectionId,block:block.id,kind}))]);
      }
    }
    for(const level of [1,2,3,4] as const){
      if(!block&&level!==section.level)changes.push(['H'+level,()=>void runAction(()=>
        api.edit({action:'properties',section:sectionId,tags:section.tags,level}))]);
      if(block?.kind==='paragraph'&&level<=(section.number?section.level+1:1)){
        changes.push(['H'+level,()=>promoteParagraph(sectionId,block,level)]);
      }
    }
    submenu('Change Type',changes);
    const insert=(id:string)=>{
      folded.delete(sectionId);applyFold();
      addTag(id,sectionId,null,index);
    };
    const inserts:Choice[]=contentTools.filter(id=>WIRED_TAG_IDS.has(id))
      .map(id=>[t(tags[id]![0]),()=>insert(id)]);
    if(!block&&section.level<4)
      inserts.unshift(['Subheading',()=>addTag('sec-h'+(section.level+1),sectionId,null)]);
    if(field&&(!block||field.matches('.adcn-textarea'))){
      inserts.push(['Inline Equation…',()=>formula(sectionId,field,{placement:'inline'})]);
      if(field instanceof HTMLTextAreaElement)inserts.push(['Equation Reference…',()=>equationPicker(field)]);
    }
    submenu('Insert Tag',inserts);
    properties();
    if(block?.record){
      const record=block.record;
      action(pick('Edit '+tagName(block),'编辑 '+tagName(block)),()=>recordForm(sectionId,record,undefined,block));
      if(record.type==='sim')action('Extension Properties',()=>styleDialog(record.extensionName||'Simulation',{section:sectionId,block}));
      const path=record.fields.Path||record.fields.Result;
      if(path)more.push(['Copy Path',()=>void copyText(path)]);
      if(block.versions?.length)more.push([pick('Versions ('+block.versions.length+')','历史版本 ('+block.versions.length+')'),()=>scriptVersions(block)]);
      if(record.type==='pvt'&&record.fields.Results)more.push(['Copy Results',()=>void copyText(record.fields.Results!)]);
    }else if(block?.kind==='math'){
      more.push(['Copy TeX',()=>void copyText(block.tex??'')]);
    }else if(doc&&block?.kind==='image'){
      action('Save Image As…',()=>void saveImageAs(doc,block.id));
    }
    if(block?.kind==='code'){
      more.push(['Copy Code',()=>void copyText(field?.value??block.text)]);
      more.push(['Change Language',()=>{
        const lang=node.querySelector('select')!;
        lang.focus();lang.showPicker?.();
      }]);
    }
    if(block?.kind==='table'){
      action('Copy Table as TSV',copyTable);
      if(media?.transpose)action('Transpose Table',media.transpose);
    }
    if(media?.cycleAlignment){
      const align=action('Alignment',media.cycleAlignment);
      TableEditing.showAlignment(align,block?.alignment??'center',true);
      align.append(' '+align.title);
    }
    if(block&&Object.hasOwn(schema,block.record?.type??block.kind))more.push(['Save as Tag Group…',()=>{
      const candidates=section.blocks.slice(section.blocks.indexOf(block));
      showPanel('Save adjacent blocks',pick(
        '<p>Start here and include the following blocks. Review defaults before saving. Paths, scripts, results and notes are cleared.</p><label>Number of blocks<input type="number" min="1" max="'+candidates.length+'" value="1"></label>',
        '<p>从当前块开始包含后续若干块，保存前可确认默认值（路径、脚本、结果和备注会自动清空）。</p><label>包含块数量<input type="number" min="1" max="'+candidates.length+'" value="1"></label>',
      ));
      button(panelActions(),t('Review defaults'),()=>{
        const count=details.querySelector('input')!.valueAsNumber;
        if(!Number.isInteger(count)||count<1||count>candidates.length){tip('Choose a valid range.');return}
        const items:Input[]=candidates.slice(0,count).map(b=>{
          const type=b.record?.type??b.kind;
          const fields:Record<string,string>={};
          if(type==='math')fields.TeX=b.tex??'';
          if(type==='table')fields.Headers=b.headers?.join(',')??'';
          if(type==='code')fields.Language=b.language??'text';
          if(type==='spec'||type==='custom')for(const key of Object.keys(b.record!.fields))fields[key]='';
          if(type==='pvt')fields.Planned=b.record!.fields.Planned??'';
          return {type,fields};
        });
        if(items.some(x=>!Object.hasOwn(schema,x.type))){tip('Exclude attachments or unsupported blocks from the group.');return}
        panel.close();groupEditor(stored('groups',[starter]),-1,{name:'',color:'#3674cc',items});
      },'solid');
    }]);
    if(more.length)submenu('More',more);
  }
  addDelete();
  show();
}
