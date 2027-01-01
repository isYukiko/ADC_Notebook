import {tagKind,canConvert,conversionTargets} from '../../../tags/identity.js';
import {runAction} from './core-commands.js';
import {scriptVersions} from './extensions-groups.js';
import {pickTag, reshapeTextTags} from './interaction-block-actions.js';
import {tagCommand} from './interaction-clipboard.js';
import {removeTags} from './interaction-delete.js';
import {addTag, insertionPoint} from './interaction-insert.js';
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
import {fillImagePlaceholder, saveImageAs} from './tags-images.js';
import {branch, button, hideContextMenu, placeMenu, tip} from './ui-dialogs.js';
import {bindEditorMenu} from './ui-editor-menu.js';
import {esc} from './ui-icons.js';
import {openProperties, promoteParagraph} from './ui-properties.js';
import {contentTools, headingLevels, supportsTool, tagName, templateSlot, toolName, annotationColor} from './ui-tool-schema.js';

export const exportButton=el('export-menu') as HTMLButtonElement;

// Extensions and groups are inserted from Tools or the slash menu.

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
  const hasImage=block?.kind==='image'&&!block.imagePlaceholder;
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
    action(multi?pick('Copy Tags','复制多个标签'):hasImage?'Copy Image':pick('Copy Tag','复制标签'),()=>void tagCommand('copy'));
    if(!multi){
      if(block?.record){
        const record=block.record;
        const path=record.fields.Path||record.fields.Result;
        if(path)action('Copy Path',()=>void copyText(path));
        if(block.versions?.length)action(pick('Versions ('+block.versions.length+')','历史版本 ('+block.versions.length+')'),()=>scriptVersions(block));
        if(record.type==='pvt'&&record.fields.Results)action('Copy Results',()=>void copyText(record.fields.Results!));
      }else if(block?.kind==='math'){
        action('Copy TeX',()=>void copyText(block.tex??''));
      }else if(doc&&hasImage){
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
  action(!multi&&hasImage?'Copy Image':'Copy'+noun,()=>void tagCommand('copy'),transfer);
  action('Cut'+noun,()=>void tagCommand('cut'),transfer);
  if(sessionState.currentState?.tagClipboard)action('Paste Here',()=>void tagCommand('paste',node,true),transfer);
  textAction();
  if(sessionState.currentState?.tagClipboard?.cut)action('Cancel Cut',()=>void tagCommand('cancel'));
  if(!multi){
    const more:Choice[]=[];
    const changes:[string,()=>void][]=[];
    if(block&&canConvert(block)){
      const current=tagKind(block);
      for(const kind of conversionTargets){
        if(!supportsTool('tag-'+kind))continue;
        if(kind!==current)changes.push([toolName('tag-'+kind),()=>void runAction(()=>
          api.edit({action:'convert',section:sectionId,block:block.id,kind,fieldColor:kind==='field'?annotationColor():undefined}))]);
      }
    }
    for(const level of headingLevels()){
      if(!block&&level!==section.level)changes.push(['H'+level,()=>void runAction(()=>
        api.edit({action:'properties',section:sectionId,tags:section.tags,level}))]);
      if(block?.kind==='paragraph'&&level<=(section.number?section.level+1:headingLevels()[0])){
        changes.push(['H'+level,()=>promoteParagraph(sectionId,block,level)]);
      }
    }
    submenu('Change Type',changes);
    const insert=(id:string)=>{
      const point=insertionPoint(block?.id??sectionId);
      if(point?.section)addTag(id,point.section.id,null,point.index);
    };
    const inserts:Choice[]=contentTools.map(id=>[toolName(id),()=>insert(id)]);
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
      const path=record.fields.Path||record.fields.Result;
      if(path)more.push(['Copy Path',()=>void copyText(path)]);
      if(block.versions?.length)more.push([pick('Versions ('+block.versions.length+')','历史版本 ('+block.versions.length+')'),()=>scriptVersions(block)]);
      if(record.type==='pvt'&&record.fields.Results)more.push(['Copy Results',()=>void copyText(record.fields.Results!)]);
    }else if(block?.kind==='math'){
      more.push(['Copy TeX',()=>void copyText(block.tex??'')]);
    }else if(block?.imagePlaceholder&&!templateSlot('tag-image')&&!isDocReadOnly()){
      action('Choose file…',()=>void fillImagePlaceholder(node,true));
      action('Paste an image',()=>void fillImagePlaceholder(node,false));
    }else if(doc&&hasImage){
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
    if(more.length)submenu('More',more);
  }
  addDelete();
  show();
}
