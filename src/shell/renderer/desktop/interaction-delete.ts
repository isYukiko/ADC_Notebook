import {commitEdit} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {applyHistory} from './core-history.js';
import {enqueueDocument} from './core-history-log.js';
import {folded, shellState} from './core-view-state.js';
import {selectCanvasTag} from './interaction-navigation.js';
import {editorPoint} from './interaction-point.js';
import {clearCanvasSelection, headingOnlyDelete, tagId, tagNodes} from './interaction-selection.js';
import {api, el, interaction, isDocReadOnly, pick, sessionState, t} from './runtime.js';
import {button, closePanel, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {esc} from './ui-icons.js';

let deleting=false;

export async function removeTags(selection:HTMLElement[]){
  if(isDocReadOnly()||selection.some(node=>!node.isConnected||node.closest('[hidden]')))return;
  const first=selection[0];
  const doc=sessionState.currentState?.activeDocumentId;
  if(deleting||!sessionState.currentState||!first||!doc)return;
  const section=first.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
  if(!section)return;
  const point=editorPoint();
  // IDs survive the render, DOM nodes may not. Skip folded and filtered rows.
  let previous:string|undefined;
  if(point?.mode==='Selected'&&interaction.ids.has(tagId(first))){
    for(const node of tagNodes()){
      if(node===first)break;
      if(!node.closest('[hidden]'))previous=tagId(node);
    }
  }
  // Freeze the deletion scope before confirmation or flushing pending edits.
  const headingOnly:string[]=[];
  const ids=new Set(selection.map(tagId));
  let sections=0, branchLevel=0;
  for(const row of sessionState.currentState.sections){
    if(branchLevel&&row.level<=branchLevel)branchLevel=0;
    if(!branchLevel&&ids.has(row.id)){
      if(headingOnlyDelete(row)){headingOnly.push(row.id);continue}
      branchLevel=row.level;
    }
    if(!branchLevel)continue;
    sections++;
    ids.add(row.id);
    for(const child of row.blocks)ids.add(child.id);
  }
  const blocks=ids.size-sections-headingOnly.length;
  const amount=(n:number,label:string)=>pick(n+' '+label+(n===1?'':'s'),n+' 个'+(label==='heading'?'标题':label==='section'?'章节':'内容块'));
  const summary=[headingOnly.length&&amount(headingOnly.length,'heading'),sections&&amount(sections,'section'),blocks&&amount(blocks,'block')].filter(Boolean).join(pick(' and ',' 和 '));
  const execute=async()=>{
    if(deleting||sessionState.currentState?.activeDocumentId!==doc)return;
    deleting=true;
    try{
      if(!await draftsReady()||sessionState.currentState?.activeDocumentId!==doc)return;
      const request=sessionState.begin();
      const result=await api.edit({action:'deleteTags',documentId:doc,ids:[...ids],headingOnly});
      if(!sessionState.accept(request,result.state))return;
      if(!result.ok){tip(result.message??'Could not delete selection.');return}
      if(!commitEdit(result,point,{
        prepare:()=>interaction.reset(),
        settle:()=>{
          if(previous){
            const node=tagNodes().find(n=>tagId(n)===previous&&!n.closest('[hidden]'));
            if(node)selectCanvasTag(node);
          }else if(point?.mode==='Selected')clearCanvasSelection();
        }
      },doc))return;
      const deleted=result.state.documents.find(d=>d.id===doc)!;
      tip(pick('Deleted '+summary+'.','已删除 '+summary+'。'));
      const notice=el('notice');
      clearTimeout(shellState.timer);
      shellState.timer=window.setTimeout(()=>notice.hidden=true,10000);
      const undo=button(notice,t('Undo'),()=>{
        undo.disabled=true;
        void enqueueDocument(()=>applyHistory('undo',{documentId:doc,revision:deleted.revision})).finally(()=>undo.disabled=false);
      });
      undo.id='undo-delete';
    }finally{deleting=false}
  };
  const hiddenContents=sessionState.currentState.sections.some((row,i,rows)=>
    ids.has(row.id)&&folded.has(row.id)&&(row.blocks.length>0||(rows[i+1]?.level??0)>row.level));
  const allContent=sessionState.currentState.sections.every(row=>
    (!row.number||ids.has(row.id))&&row.blocks.every(child=>ids.has(child.id)));
  if(allContent||hiddenContents||sections+headingOnly.length>=3||blocks>=10){
    const row=sessionState.currentState.sections.find(item=>item.id===section);
    const single=!allContent&&selection.length===1&&row;
    showPanel(allContent?'Delete All Tags?':single?'Delete section?':'Delete Selected Tags?',
      allContent?'This will remove all headings and content from the document. Continue?':single?pick(
        '<p>Delete <strong>'+esc(single.titleText||single.number)+'</strong> and its contents? This removes '+summary+'.</p>',
        '<p>确定删除 <strong>'+esc(single.titleText||single.number)+'</strong> 及其内容？将移除 '+summary+'。</p>',
      ):pick(
        '<p>Delete '+summary+'?'+(sections?' This includes all content in the selected sections.':'')+'</p>',
        '<p>确定删除 '+summary+'？'+(sections?' 这将包含所选章节的全部内容。':'')+'</p>',
      ));
    const actions=panelActions();
    closePanel.focus();
    button(actions,t('Delete'),()=>{panel.close();void execute()},'danger').id='confirm-delete';
  }else await execute();
}
