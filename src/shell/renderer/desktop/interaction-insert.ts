import {focusResult, insertFromPanel, insertedField, revealInsertion, runAction} from './core-commands.js';
import {stored} from './core-preferences.js';
import {Group, starter} from './extensions-groups.js';
import {extensionNames} from './extensions-library.js';
import {recordForm} from './extensions-records.js';
import {selectedTags, tagId} from './interaction-selection.js';
import {api, el, interaction, isBrowseMode, isDocReadOnly, pick, sessionState, t} from './runtime.js';
import {Language, languageOptions} from './tags-code.js';
import {formula} from './tags-equation.js';
import {showImageSlot} from './tags-images.js';
import {button, details, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {tags} from './ui-tools.js';

export const headingLevel=(tag:string)=>/^sec-h[1-4]$/.test(tag)?Number(tag.at(-1)) as 1|2|3|4:undefined;

// Resolve the insertion gap from document order, never from the last focused field.
export function insertionPoint(anchor?:string,above=false){
  return InsertionResolver.at(sessionState.currentState!.sections,anchor,above);
}

// Multi-selection always ends at the last selected Tag in document order.
// Keep a block ID for cuts, since removing earlier rows shifts the index.
export function selectionInsertionPoint(fallback?:HTMLElement){
  const target=interaction.target;
  if(target?.kind==='cell'){
    const id=target.owner.closest<HTMLElement>('[data-block]')?.dataset.block;
    return id?insertionPoint(id):undefined;
  }
  if(interaction.single)return insertionPoint(interaction.single);
  const last=selectedTags().at(-1)??fallback;
  if(last)return insertionPoint(tagId(last));
  return interaction.mode==='Selected'?undefined:insertionPoint();
}

export function returnToCanvas(){
  const active=document.activeElement;
  if(active instanceof HTMLElement&&active.closest('#tools-tab,#properties-tab,#toolbox-list'))active.blur();
}

export function insertTool(id:string){
  if(!sessionState.currentState?.activeDocumentId||isDocReadOnly()||interaction.mode==='Editing')return;
  const point=selectionInsertionPoint();
  if(!point)return;
  returnToCanvas();
  const {section,index,before}=point;
  const level=headingLevel(id);
  if(level){insertHeading(level,before);return}
  const at=section?.id??'intro-'+sessionState.currentState.activeDocumentId;
  if(id==='tag-image'){void runAction(()=>api.insertImage(at,index),at);return}
  addTag(id,at,null,index);
}

export function appendText(){void insertTextTag()}

export let insertingText=false;

export function insertTextTag(anchor?:string,above=false){
  const point=insertionPoint(anchor,above);
  if(point)return insertTextAt(point.section?.id,point.index,'paragraph',above);
}

async function insertTextAt(section:string|undefined,index:number|undefined,kind:'paragraph'|'conclusion',selectOnly=false){
  const doc=sessionState.currentState?.activeDocumentId;
  if(!doc||isDocReadOnly()||insertingText)return;
  const destination=section??'intro-'+doc;
  insertingText=true;
  try{
    await runAction(async()=>{
      const result=kind==='conclusion'?await api.insertConclusion(destination,'',index):
        await api.insertParagraph(destination,'',index);
      return insertedField(result,destination,index,selectOnly);
    },destination);
  }finally{insertingText=false}
}

export function insertHeading(level:1|2|3|4,before:string|null){
  const documentId=sessionState.currentState?.activeDocumentId;
  if(!documentId||isDocReadOnly())return;
  void runAction(async()=>{
    const result=await api.ic({action:'insertHeading',level,documentId,before});
    const id=result.insertedTags?.[0];
    if(!result.ok||!id)return result;
    revealInsertion(result.state,id);
    return focusResult(result,'title:'+id,'select');
  });
}

export function addTag(id:string,section=interaction.section,host=interaction.host,index?:number) {
  if(isBrowseMode())return;
  const level=headingLevel(id);
  if(level){
    const point=insertionPoint(section??undefined);
    if(point)insertHeading(level,point.before);
    return;
  }
  // Plain Markdown can consist entirely of unnumbered introductory blocks.
  section??=sessionState.currentState?.sections[0]?.id??null;
  // Resolve the first block only on commit, so cancelling a picker leaves no section.
  if(!sessionState.currentState?.sections.length&&sessionState.currentState?.activeDocumentId)section='intro-'+sessionState.currentState.activeDocumentId;
  if(!section){tip('Add a section first.');return}
  if(id==='tag-math'){formula(section,host,index);return}
  if(id.startsWith('group-')){
    const group=stored<Group[]>('groups',[starter])[Number(id.slice(6))];
    if(group)void runAction(()=>api.ic({action:'group',section,index,items:group.items}),section);
    return;
  }
  if(id.startsWith('extension-')){
    const extensionName=extensionNames()[Number(id.slice(10))];
    if(extensionName)recordForm(section,{type:'sim',extensionName,fields:{}},index);
    return;
  }
  if(['tag-sim','tag-spec','tag-debug','tag-layout'].includes(id)){
    recordForm(section,{type:'sim',extensionName:id==='tag-sim'?undefined:tags[id]![0],fields:{}},index);return;
  }
  if(id==='tag-code'){
    showPanel('Insert code','<label>'+t('Language')+'<select>'+languageOptions('matlab')+'</select></label>',true);
    button(panelActions(),t('Insert code'),()=>{
      const language=details.querySelector('select')!.value as Language;
      panel.close();
      void insertFromPanel(section,index,async()=>insertedField(
        await api.edit({action:'code',section,language,code:'',index}),section,index));
    },'solid');return;
  }
  if(id==='tag-image'){
    if(index===undefined)void runAction(()=>api.insertImage(section));
    else showImageSlot(section,index);
    return;
  }
  if(id==='tag-table'){
    showPanel('Insert table',
      '<div class="table-picker"><div id="table-grid"></div><div class="table-counts">'+
      '<label>'+pick('Rows','行数')+'<input id="table-rows" type="number" min="1" max="1000" required value="3"></label>'+
      '<label>'+pick('Columns','列数')+'<input id="table-cols" type="number" min="1" max="100" required value="3"></label>'+
      '<output id="table-count"></output></div></div>'+
      '<label for="table-template">'+pick('Markdown Template or Excel Cells','Markdown 模板或 Excel 单元格')+'</label>'+
      '<textarea id="table-template" rows="5" wrap="off" spellcheck="false"></textarea>');
    const field=details.querySelector('textarea')!;
    const rows=details.querySelector<HTMLInputElement>('#table-rows')!;
    const cols=details.querySelector<HTMLInputElement>('#table-cols')!;
    const grid=el('table-grid'),count=el('table-count');
    let copied:ReturnType<typeof TableEditing.clipboardTable>;
    let custom=false;
    const size=(r:number,c:number)=>pick(r+' rows × '+c+' columns',r+' 行 × '+c+' 列');
    const preview=(r:number,c:number)=>{
      count.textContent=size(r,c);
      tiles.forEach((tile,i)=>tile.classList.toggle('lit',i%8<c&&Math.floor(i/8)<r));
    };
    const reset=()=>{
      if(custom)return;
      const r=rows.valueAsNumber,c=cols.valueAsNumber;
      cols.setCustomValidity(r*c>10000?pick('Use at most 10,000 cells.','最多支持 10,000 个单元格。'):'');
      if(!rows.validity.valid||!cols.validity.valid){field.value='';count.textContent='';return}
      preview(r,c);
      const line='|'+'   |'.repeat(c);
      field.value=line+'\n|'+'---|'.repeat(c)+('\n'+line).repeat(r-1);
    };
    const insert=()=>{
      if(!custom&&(!rows.reportValidity()||!cols.reportValidity()))return;
      if(!field.value.trim()&&!copied)reset();
      const text=copied?.tsv??TableEditing.markdownGrid(field.value);
      if(text===null){field.setCustomValidity(pick('Match the column count in each row.','每行的列数应一致。'));field.reportValidity();return}
      const data=text??field.value;
      panel.close();void insertFromPanel(section,index,()=>api.pasteExcelTable(section,data,index,copied?.spans));
    };
    const tiles=Array.from({length:48},(_,i)=>{
      const r=Math.floor(i/8)+1,c=i%8+1;
      const tile=button(grid,'',()=>{rows.value=String(r);cols.value=String(c);reset();insert()});
      tile.setAttribute('aria-label',size(r,c));
      tile.onpointerenter=tile.onfocus=()=>{if(!custom)preview(r,c)};
      return tile;
    });
    grid.onpointerleave=()=>{if(!custom)preview(+rows.value,+cols.value)};
    for(const input of [rows,cols]){
      input.oninput=reset;
      input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();insert()}};
    }
    reset();
    const changed=()=>{
      field.setCustomValidity('');
      custom=!!field.value.trim();
      rows.disabled=cols.disabled=custom;
      tiles.forEach(tile=>{tile.disabled=custom;tile.classList.remove('lit')});
      count.textContent=custom?pick('Clear to resize','清空后调整尺寸'):'';
    };
    field.oninput=()=>{copied=undefined;changed()};
    rows.select();
    rows.onpaste=cols.onpaste=field.onpaste=(e:ClipboardEvent)=>{
      if(!e.clipboardData||custom&&field.selectionEnd-field.selectionStart!==field.value.length)return;
      const text=e.clipboardData.getData('text/plain');
      if(e.target!==field&&/^\d+$/.test(text))return;
      copied=TableEditing.clipboardTable(text,e.clipboardData.getData('text/html'));
      if(copied||text){e.preventDefault();field.value=copied?.tsv??text;field.focus();changed()}
    };
    button(panelActions(),t('Insert table'),insert,'solid');return;
  }
  if(id==='tag-paragraph'||id==='tag-conclusion')
    void insertTextAt(section,index,id==='tag-conclusion'?'conclusion':'paragraph');
}

export function bindInteractionInsert(){
  // Keep the canvas focus until click dispatch. Otherwise a button press
  // would end Editing before insertTool can apply the three-state rule.
  el('pane-right').addEventListener('mousedown',event=>{
    if(event.button===0&&interaction.target&&
        (event.target as Element).closest('#tools-tab,#toolbox-list [data-tag]'))event.preventDefault();
  });
}
