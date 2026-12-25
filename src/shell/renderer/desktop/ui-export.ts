import type {RendererApi} from './contracts.js';
import {draftsReady} from './core-draft-queue.js';
import {shellState} from './core-view-state.js';
import {autoWrap} from './render-math.js';
import {api, el, pick, sessionState, t} from './runtime.js';
import {exportButton} from './ui-context-menu.js';
import {button, showPanel, tip} from './ui-dialogs.js';
import {esc} from './ui-icons.js';
import {dropdown} from './ui-menus.js';
import {updateChromeFromState} from './ui-status.js';

async function exportDocument(format:'Word'|'Markdown'|'PDF'){
  exportButton.focus();
  if(!await draftsReady())return;
  exportButton.disabled=true;
  sessionState.setStatusNote(pick('| Exporting '+format+'…','| 正在导出 '+format+'…'));
  if(sessionState.currentState)updateChromeFromState(sessionState.currentState);
  let result:Awaited<ReturnType<RendererApi['exportPdf']>>;
  try{
    result=await (format==='PDF'?api.exportPdf(autoWrap):format==='Word'?api.exportWord(autoWrap):api.exportMarkdown());
  }catch{
    result={ok:false,error:t('Could not prepare the document. Check attachments and try again.')};
  }finally{
    exportButton.disabled=false;
    sessionState.setStatusNote('');
    if(sessionState.currentState)updateChromeFromState(sessionState.currentState);
  }
  if(result.canceled)return;
  const message=result.ok
    ?pick(format+' exported: '+result.outputPath,format+' 导出成功：'+result.outputPath)
    :pick(format+' export failed: '+result.error,format+' 导出失败：'+result.error);
  sessionState.setStatusNote('| '+message);
  if(result.ok){
    const notice=el('notice');
    clearTimeout(shellState.timer);
    const title=document.createElement('strong'),path=document.createElement('span');
    title.textContent=pick(format+' exported successfully',format+' 导出成功');
    path.textContent=result.outputPath??'';
    const open=document.createElement('button');
    open.className='open-export';
    open.title=t('Open file and show in Explorer');
    open.append(title,path);
    open.onclick=async()=>{
      notice.hidden=true;
      const error=await api.openExport(result.outputPath!).catch(()=>t('Could not open the export.'));
      if(error)tip(error);
    };
    notice.replaceChildren(open);
    notice.classList.add('export-success');
    notice.hidden=false;
    button(notice,'×',()=>notice.hidden=true,'',t('Dismiss'));
    shellState.timer=window.setTimeout(()=>notice.hidden=true,6000);
  }
  else showPanel(pick(format+' export failed',format+' 导出失败'),'<p>'+esc(result.error??t('Check the destination and try again.'))+'</p>');
  if(sessionState.currentState)updateChromeFromState(sessionState.currentState);
}

export function bindUiExport(){
  dropdown(exportButton,[
    ['Word (.docx)',()=>void exportDocument('Word')],
    ['Markdown (.md)',()=>void exportDocument('Markdown')],
    ['PDF (.pdf)',()=>void exportDocument('PDF')],
  ]);
}
