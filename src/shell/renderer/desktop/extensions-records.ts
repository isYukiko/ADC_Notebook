import type {Input, ViewBlock} from './contracts.js';
import {type ActionResult, commitEdit, revealInsertion} from './core-commands.js';
import {draftsReady} from './core-draft-queue.js';
import {stored} from './core-preferences.js';
import {simulationPanel} from './extensions-editor.js';
import {adeField, cornerSweep} from './extensions-fields.js';
import {defaultStyle, extensionKey, extensionStyle} from './extensions-library.js';
import {profileFor, profileLayout} from './extensions-profiles.js';
import {type SimulationLayout, simulationTemplates} from './extensions-templates.js';
import {editorFocus} from './interaction-focus.js';
import {tagPoint} from './interaction-point.js';
import {resumePanel} from './interaction-restore.js';
import {clearSelection} from './interaction-selection.js';
import {api, isBrowseMode, pick, sessionState, t} from './runtime.js';
import {languageOptions} from './tags-language.js';
import {button, closePanel, details, panel, panelActions, panelState, showPanel, tip} from './ui-dialogs.js';
import {esc} from './ui-icons.js';
import {labelFor, schema} from './ui-tool-schema.js';

export function recordForm(section:string,input:Input,index?:number,block?:ViewBlock){
  if(isBrowseMode())return;
  const layoutKey=extensionKey('simulation-layouts-v1',input.extensionName);
  const layouts=input.type==='sim'?stored<SimulationLayout[]>(layoutKey,[]):[];
  // Newest saved layout comes first. Editing an existing record always uses its own data.
  const profile=profileFor(input.extensionName);
  const layout=!block?layouts[0]??(profile?profileLayout(profile):undefined):undefined;
  if(layout){
    input={type:'sim',extensionName:input.extensionName,headings:layout.headings,fieldLayout:layout.fields,
      fields:Object.fromEntries(layout.fields.map(item=>[item.key,'']))};
  }
  if(!block&&input.type==='sim'){
    const key=input.extensionName||'Simulation';
    const style=extensionStyle(key);
    if(JSON.stringify(style)!==JSON.stringify(defaultStyle(key)))input={...input,extensionStyle:style};
  }
  const {type,fields}=input;
  const form=document.createElement('form');form.className='ic-fields';
  showPanel(input.extensionStyle?.name||input.extensionName||labelFor(type),'');
  details.append(form);
  const gate=EditorCommands.saveGate();
  let origin=panelState.panelReturn;
  function commitRecordView(result:ActionResult,updated:ViewBlock|undefined,close:boolean){
    const after=updated&&type==='sim'?tagPoint(result.state,updated.id):undefined;
    if(!commitEdit(result,after?origin:undefined,{
      prepare:()=>{
        if(!block)revealInsertion(result.state,section);
        if(close)panel.close();
      },after
    },origin?.doc))return false;
    if(after)origin=after;
    return true;
  }
  async function writeRecord<T>(commit:()=>Promise<T>){
    return gate.run(async()=>{
      if(type==='sim')details.inert=form.inert=true;
      try{return await commit()}
      catch{tip('Could not save the record. Your edits are still open.')}
      finally{if(type==='sim')details.inert=form.inert=false}
    });
  }
  const editor=type==='sim'?simulationPanel(form,input,block,true,(session,target)=>
    writeRecord(()=>session.saveSelected(target,async draft=>{
      const before=new Set(sessionState.currentState?.sections.find(x=>x.id===section)?.blocks.map(x=>x.id));
      if(!await draftsReady()||!form.isConnected||!panel.open)return;
      const request=sessionState.begin();
      const result=await api.ic({action:'record',section,index,block:block?.id,input:{...draft,extensionName:input.extensionName,extensionStyle:input.extensionStyle},browse:false});
      if(!sessionState.accept(request,result.state))return;
      if(!result.ok){tip(result.message??'Could not save tag.');return}
      const blocks=result.state.sections.find(x=>x.id===section)?.blocks;
      const updated=blocks?.find(x=>block?x.id===block.id:!before.has(x.id)&&x.record?.type==='sim');
      if(!commitRecordView(result,updated,false))return;
      if(!updated?.record){tip('Reopen Simulation to continue editing.');panel.close();return}
      block=updated;
      return updated.record;
    }))):undefined;
  const keys=editor?[]:type==='custom'?Object.keys(fields):schema[type]!;
  const ade=['sim','spec','pvt'].includes(type);
  if(ade)form.classList.add('ade-editor');
  for(const key of keys){
    if(key==='Results'){
      const box=document.createElement('div');box.className='wide pvt-grid';
      box.innerHTML=pick('<p>Paste six Excel columns or paste measured values into Value. Leave unused limits empty.</p>','<p>可粘贴 Excel 六列数据，或仅在实测值列粘贴结果。</p>')+
        '<table><thead><tr>'+pick(['Parameter','Unit','Min','Max','Value','Corner'].map(x=>'<th>'+x+'</th>').join(''),['参数','单位','最小值','最大值','实测值','工艺角'].map(x=>'<th>'+x+'</th>').join(''))+'</tr></thead><tbody></tbody></table>';
      const body=box.querySelector('tbody')!;
      function row(values:string[]=[]){
        const tr=body.insertRow();
        for(let i=0;i<6;i++){
          const cell=document.createElement('input');cell.value=values[i]??'';
          cell.onpaste=e=>{
            const t=e.clipboardData?.getData('text/plain')??'';
            if(!/[\t\n]/.test(t))return;
            e.preventDefault();
            const lines=t.replace(/\r/g,'').replace(/\n+$/,'').split('\n').map(x=>x.split('\t'));
            if(lines[0]?.[0]?.toLowerCase()==='parameter')lines.shift();
            if(lines.some(v=>v.length+i>6)){tip('Paste within the six result columns.');return}
            const start=tr.sectionRowIndex;
            lines.forEach((v,j)=>{
              if(!body.rows[start+j])row();
              v.forEach((x,k)=>body.rows[start+j]!.cells[i+k]!.querySelector('input')!.value=x);
            });
          };
          tr.insertCell().append(cell);
        }
        button(tr.insertCell(),'×',()=>tr.remove(),'',pick('Remove result','移除此行'));
      }
      if(fields.Results)fields.Results.split('\n').forEach(line=>row(line.split('\t')));else row();
      button(box,pick('+ Result','+ 添加结果'),()=>row(),'outline');
      cornerSweep(form,body,row);form.append(box);continue;
    }
    const label=document.createElement('label');
    label.textContent=key==='Result'?pick('Result path','结果路径'):key==='Planned'?pick('Planned points','计划点数'):key==='Notes'&&type==='pvt'?pick('Notes / linked script','备注 / 关联脚本'):key;
    const wide=['Expression','Conclusion','Path','Result','Notes','Symptoms','Fix','Verification','Cause','Purpose','Text'].includes(key);
    if(wide)label.className='wide';
    const field=document.createElement(key==='Language'||key==='Status'?'select':wide&&!['Path','Result'].includes(key)?'textarea':'input');
    if(ade)adeField(form,type,key,label,field);
    field.name=key;
    if(key==='Language')field.innerHTML=languageOptions('python');
    if(key==='Status')field.innerHTML=['Open','Investigating','Resolved','Verified'].map(v=>'<option value="'+v+'">'+esc(t(v))+'</option>').join('');
    if(fields[key]!==undefined&&(!(field instanceof HTMLSelectElement)||fields[key]))field.value=fields[key]!;
    if(field instanceof HTMLInputElement&&key==='Path')field.placeholder=pick('Windows or Linux path · text only','Windows 或 Linux 路径 · 纯文本保存');
    label.append(field);form.append(label);
  }
  const actions=panelActions();
  const commitRecord=async(browse=false)=>{
    const values:Record<string,string>=Object.create(null);
    const simulation=await editor?.collect(values);
    if(!editor)form.querySelectorAll<HTMLInputElement>('input[name],textarea[name],select[name]').forEach(field=>values[field.name]=field.value);
    if(ade&&!form.reportValidity())return;
    if(type==='spec'&&!values.Parameter?.trim()){tip('Enter an output name.');return}
    if(type==='pvt')values.Results=Array.from(form.querySelectorAll('tbody tr')).map(tr=>Array.from(tr.querySelectorAll('input')).map(el=>el.value).join('\t')).filter(line=>line.trim()).join('\n');
    if(!browse&&['file','script'].includes(type)&&!values.Path?.trim()){tip('Enter a path or import a file.');return}
    if(!await draftsReady())return;
    const request=sessionState.begin();
    const result=await api.ic({action:'record',section,index,block:block?.id,input:{type,fields:values,...simulation,extensionName:input.extensionName,extensionStyle:input.extensionStyle},browse});
    if(!sessionState.accept(request,result.state))return;
    if(result.code==='CANCELED')return;
    if(!result.ok){tip(result.message??'Check input.');return}
    const updated=block??result.state.sections.find(s=>s.id===section)?.blocks.at(index??-1);
    if(commitRecordView(result,updated,true)&&!block&&type==='sim')block=updated;
  };
  const save=(browse=false)=>writeRecord(()=>commitRecord(browse));
  if(editor){
    simulationTemplates(form,layoutKey,layouts,editor.collect);
    const prompt=document.createElement('dialog');prompt.className='extension-confirm';
    prompt.innerHTML='<h2>Unsaved Changes</h2><p>Save your changes before closing?</p><div class="actions"></div>';
    panel.append(prompt);
    const row=prompt.querySelector<HTMLElement>('.actions')!;
    button(row,'Keep Editing',()=>prompt.close(),'outline');
    button(row,'Discard',()=>{prompt.close();panel.close()},'outline');
    button(row,t('Save'),()=>{prompt.close();void save()},'solid');
    function requestClose(){
      if(gate.busy||prompt.open)return;
      if(!editor!.hasChanges()){panel.close();return}
      prompt.showModal();
    }
    const handleCancel=(e:Event)=>{
      if(e.target!==panel)return;
      e.preventDefault();requestClose();
    };
    const handleClose=(e:Event)=>{
      e.preventDefault();e.stopImmediatePropagation();requestClose();
    };
    const child=editorFocus.nested();
    if(child?.host===form)child.save=()=>void save();
    const session=new AbortController();
    const options={capture:true,signal:session.signal};
    closePanel.addEventListener('click',handleClose,options);
    panel.addEventListener('cancel',handleCancel,options);
    panel.addEventListener('close',()=>{
      session.abort();
      prompt.remove();
    },{once:true});
  }
  if(type==='sim'){
    const initial=panelState.panelReturn;
    if(block)clearSelection();
    // Save Tag also commits a record. Discard only drops subsequent edits.
    panel.addEventListener('close',()=>{
      if(panelState.panelReturn===initial)resumePanel(origin,origin===initial);
    },{once:true});
  }
  if(type==='script')button(actions,pick('Import version…','导入版本…'),()=>void save(true),'outline');
  button(actions,t('Save'),()=>void save(),'solid');
  form.onsubmit=e=>{e.preventDefault();void save()};
  if(type!=='sim')form.querySelector<HTMLElement>('input,textarea')?.focus();
}
