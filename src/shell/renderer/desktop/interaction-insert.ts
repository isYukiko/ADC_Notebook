import {focusHeading, insertFromPanel, insertedField, runAction} from './core-commands.js';
import {folded} from './core-view-state.js';
import {customTools} from './extensions-library.js';
import {returnToCanvas} from './interaction-focus.js';
import {selectedTags, tagId} from './interaction-selection.js';
import {api, el, interaction, isBrowseMode, isDocReadOnly, pick, sessionState, t} from './runtime.js';
import {formula} from './tags-equation.js';
import {showImageSlot} from './tags-images.js';
import {type Language, languageOptions} from './tags-language.js';
import {button, details, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {builtinTools, headingLevel, supportsTool, tags, templateSlot, annotationColor} from './ui-tool-schema.js';

// Resolve the insertion gap from document order, never from the last focused field.
export function insertionPoint(anchor?:string,above=false){
  return InsertionResolver.at(sessionState.currentState!.sections,anchor,above,folded);
}

// Multi-selection always ends at the last selected Tag in document order.
// Keep a block ID for cuts, since removing earlier rows shifts the index.
export function selectionInsertionPoint(fallback?:HTMLElement,cutIds?:readonly string[]){
  const target=interaction.target;
  if(target?.kind==='cell'){
    const id=target.owner.closest<HTMLElement>('[data-block]')?.dataset.block;
    return id?insertionPoint(id):undefined;
  }
  if(interaction.single)return insertionPoint(interaction.single);
  // Ctrl may still be held while picking a paste destination. A pending cut
  // leaves its sources selected, but they will no longer exist after removal.
  const selected=selectedTags();
  const cut=cutIds?.length?new Set(cutIds):undefined;
  const last=(cut?selected.filter(node=>!cut.has(tagId(node))):selected).at(-1)??selected.at(-1)??fallback;
  if(last)return insertionPoint(tagId(last));
  return interaction.mode==='Selected'?undefined:insertionPoint();
}

export function insertTool(id:string){
  if(!sessionState.currentState?.activeDocumentId||isDocReadOnly()||interaction.mode==='Editing')return;
  const point=selectionInsertionPoint();
  if(!point)return;
  returnToCanvas();
  const {section,index,before}=point;
  const level=headingLevel(id);
  if(level){insertHeading(level,before,point.unfold);return}
  const at=section?.id??'intro-'+sessionState.currentState.activeDocumentId;
  if(id==='tag-image'&&!templateSlot(id)){void runAction(()=>api.insertImage(at,index),at);return}
  addTag(id,at,null,index);
}

export function appendText(){void insertTextTag()}

export let insertingText=false;

export function insertTextTag(anchor?:string,above=false){
  const point=insertionPoint(anchor,above);
  if(point)return insertTextAt(point.section?.id,point.index,above);
}

async function insertTextAt(section:string|undefined,index:number|undefined,selectOnly=false){
  const doc=sessionState.currentState?.activeDocumentId;
  if(!doc||isDocReadOnly()||insertingText)return;
  const destination=section??'intro-'+doc;
  insertingText=true;
  try{
    await runAction(async()=>{
      const result=await api.insertParagraph(destination,'',index);
      return insertedField(result,destination,index,selectOnly);
    },destination);
  }finally{insertingText=false}
}

export function insertHeading(level:1|2|3|4,before:string|null,unfold?:string){
  const documentId=sessionState.currentState?.activeDocumentId;
  if(!documentId||isDocReadOnly()||!supportsTool('sec-h'+level))return;
  void runAction(async()=>{
    const result=await api.ic({action:'insertHeading',level,documentId,before});
    const id=result.insertedTags?.[0];
    if(!result.ok||!id)return result;
    return focusHeading(result,id,'select',unfold);
  });
}

export function addTag(id:string,section=interaction.section,host=interaction.host,index?:number) {
  if(isDocReadOnly()||!supportsTool(id))return;
  const level=headingLevel(id);
  if(level){
    const point=insertionPoint(section??undefined);
    if(point)insertHeading(level,point.before,point.unfold);
    return;
  }
  // Plain Markdown can consist entirely of unnumbered introductory blocks.
  section??=sessionState.currentState?.sections[0]?.id??null;
  // Resolve the first block only on commit, so cancelling a picker leaves no section.
  if(!sessionState.currentState?.sections.length&&sessionState.currentState?.activeDocumentId)section='intro-'+sessionState.currentState.activeDocumentId;
  if(!section){tip('Add a section first.');return}
  const state=sessionState.currentState;
  const key=id==='tag-field'||templateSlot(id)?id:
    builtinTools.includes(id)?tags[id]![0]:
    id.startsWith('extension-')?customTools().find(tool=>tool.id===id)?.key:undefined;
  if(key&&state?.activeDocumentId){
    const {sections,activeDocumentId}=state;
    const i=sections.findIndex(s=>s.id===section);
    if(i<0&&section!=='intro-'+activeDocumentId)return;
    const before=(index===undefined?undefined:sections[i]?.blocks[index]?.id)??sections[i+1]?.id??null;
    void runAction(async()=>{
      const result=await api.insertExtension(activeDocumentId,key,before,key==='tag-field'?annotationColor():undefined);
      const first=result.insertedTags?.[0];
      if(!result.ok||!first)return result;
      return {...result,selectInserted:first};
    },section);
    return;
  }
  if(id==='tag-math'){formula(section,host,{index});return}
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
      panel.close();void insertFromPanel(section,index,()=>api.pasteExcelTable(section,data,index,copied?.spans,copied?.styles));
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
  if(id==='tag-paragraph')void insertTextAt(section,index);
}

export function bindInteractionInsert(){
  // Keep the canvas focus until click dispatch. Otherwise a button press
  // would end Editing before insertTool can apply the three-state rule.
  el('pane-right').addEventListener('mousedown',event=>{
    if(event.button===0&&interaction.target&&
        (event.target as Element).closest('#tools-tab,#toolbox-list [data-tag]'))event.preventDefault();
  });
}
