// Run after npm run build, with Playwright available as for tests/shell/p0.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {_electron}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'adc-timeline-'));
  const storage=path.join(dir,'data');
  fs.mkdirSync(storage);
  const exe=process.argv[2];
  const args=['--library',path.join(dir,'library'),'--user-data-dir='+path.join(dir,'profile')];
  const app=await _electron.launch({
    executablePath:exe?path.resolve(exe):require('electron'),
    args:exe?args:[path.resolve('dist/src/shell/main.js'),...args],timeout:20000
  });
  try{
    const page=await app.firstWindow(),errors=[];
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await app.evaluate(({dialog},root)=>{
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[root]});
      dialog.showMessageBox=async()=>({response:0,checkboxChecked:false});
    },storage);
    await page.locator('.welcome').waitFor();
    await page.evaluate(async()=>{
      const api=window.adcNotebook;
      await api.createProject('History',await api.chooseStorage());
      await api.createDocument('Timeline');
      const h=await api.insertSection({parentSectionId:null,level:1,titleText:'Root'});
      await api.insertParagraph(h.state.sections[0].id,'Keep');
      await window.__adcnRenderFromMain();
    });
    if(await page.locator('#adcn[data-browse]').count())await page.click('#btn-browse');
    const fields=page.locator('#doc-view .paragraph textarea'),inserted=fields.nth(1);
    const press=key=>page.keyboard.press(key);
    await page.locator('#doc-view .paragraph > .tag-gutter').click();
    await press('Alt+Enter');
    await inserted.waitFor({state:'attached'});
    assert.ok(await inserted.evaluate(n=>n===document.activeElement));
    const waitText=value=>page.waitForFunction(value=>{
      const n=document.querySelectorAll('#doc-view .paragraph textarea')[1];
      return n?.value===value&&n===document.activeElement;
    },value);
    const state=()=>page.evaluate(()=>window.adcNotebook.getState());
    const flush=async()=>assert.ok(await page.evaluate(()=>window.__adcnFlushDrafts()));
    const caret=()=>inserted.evaluate(n=>[n.selectionStart,n.selectionEnd]);
    const formatted=flag=>page.waitForFunction(async flag=>{
      const block=(await window.adcNotebook.getState()).sections[0].blocks[1];
      return !!block?.formatRuns?.length===flag;
    },flag);
    await page.keyboard.type('AB');
    await flush();
    await page.keyboard.type('C');
    await press('Control+a');await press('Control+b');await formatted(true);
    await press('End');await page.keyboard.type('DEF');
    const liveEditor=await inserted.elementHandle();
    await press('Control+z');await waitText('ABC');
    assert.ok(await liveEditor.evaluate(e=>e.isConnected&&e===document.activeElement));
    await liveEditor.dispose();
    assert.deepEqual(await caret(),[3,3]);
    await formatted(true);
    await page.click('#btn-undo');await formatted(false);
    await page.waitForFunction(()=>document.activeElement.selectionEnd===3&&document.activeElement.selectionStart===0);
    await press('Control+z');await waitText('');
    await press('Control+z');await inserted.waitFor({state:'detached'});
    await press('Control+Shift+z');await waitText('');
    await page.click('#btn-redo');await waitText('ABC');
    await press('Control+y');await formatted(true);
    await press('Control+y');await waitText('ABCDEF');
    assert.deepEqual(await caret(),[6,6]);
    console.log('PASS insert / typing across flush / format / typing, toolbar + both redo shortcuts');

    await press('Control+s');
    await page.waitForFunction(async()=>!(await window.adcNotebook.getState()).dirtyDocuments.length);
    await page.keyboard.type('7');
    await page.waitForTimeout(1050);
    await page.keyboard.type('89');
    await inserted.evaluate(n=>{
      const event=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:new DataTransfer()});
      event.clipboardData.setData('text/plain','paste');
      if(n.dispatchEvent(event))document.execCommand('insertText',false,'paste');
    });await waitText('ABCDEF789paste');
    await press('Control+z');await waitText('ABCDEF789');
    await press('Control+z');await waitText('ABCDEF7');
    await press('Control+z');await waitText('ABCDEF');
    assert.deepEqual((await state()).dirtyDocuments,[]);
    await press('Control+z');await waitText('ABC');
    assert.ok((await state()).dirtyDocuments.length);
    await press('Control+y');await waitText('ABCDEF');
    assert.deepEqual((await state()).dirtyDocuments,[]);
    console.log('PASS save checkpoint, pause, paste and dirty status');

    const bad='ABCDEF$\\frac{1}$';
    await page.keyboard.insertText(bad.slice(6));
    await press('Control+z');await waitText('ABCDEF');
    await press('Control+y');await waitText(bad);
    await press('Control+z');await waitText('ABCDEF');
    console.log('PASS rejected inline math undo and retry in the original field');

    const win=await app.browserWindow(page);
    await win.evaluate(({webContents})=>{
      webContents.sendInputEvent({type:'keyDown',keyCode:'Backspace'});
      for(let i=0;i<2;i++)webContents.sendInputEvent({type:'keyDown',keyCode:'Backspace',modifiers:['isAutoRepeat']});
      webContents.sendInputEvent({type:'keyUp',keyCode:'Backspace'});
    });
    await waitText('ABC');
    await press('Control+z');await waitText('ABCDEF');
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.imeSetComposition',{text:'ce',selectionStart:2,selectionEnd:2});
    await cdp.send('Input.insertText',{text:'测'});
    await cdp.send('Input.imeSetComposition',{text:'shi',selectionStart:3,selectionEnd:3});
    await cdp.send('Input.insertText',{text:'试'});
    await cdp.detach();
    await waitText('ABCDEF测试');
    await press('Control+z');await waitText('ABCDEF测');
    await press('Control+z');await waitText('ABCDEF');
    console.log('PASS repeated Backspace and two separate IME compositions');

    await page.evaluate(async()=>{
      const a=window.adcNotebook;
      await a.pasteExcelTable((await a.getState()).sections[0].id,'A\tB\n2\t4\n8\t9');
      await window.__adcnRenderFromMain();
    });
    const cell=page.locator('[data-address="0:0"]').first();
    await cell.dblclick();
    await press('End');await page.keyboard.type('34');await flush();
    await page.waitForTimeout(1050);
    await page.keyboard.type('56');await flush();
    const cellText=value=>page.waitForFunction(value=>document.activeElement.matches('.adcn-table-cell-input')&&document.activeElement.value===value,value);
    await press('Control+z');await cellText('234');
    await press('Control+y');await cellText('23456');
    await press('Escape');await flush();
    const picked=value=>page.waitForFunction(value=>{
      const c=document.querySelector('[data-address="0:0"]');
      return c?.querySelector('textarea')?.value===value&&c===document.activeElement&&c.classList.contains('cell-picked');
    },value);
    await press('Control+z');await picked('2');
    await press('Control+y');await picked('23456');
    console.log('PASS stepwise cell edits become one document edit on Esc, cell focus restored');
    await press('Escape');
    await page.click('#tools-tab');
    await page.click('[data-tag="tag-sim"]');
    const form=page.locator('form.simulation-panel');
    await form.locator('.sim-field-head').first().click();
    const name=page.locator('#sim-name'),original=await name.inputValue();
    const sibling=form.locator('.sim-field textarea').nth(1);
    await sibling.dblclick();
    await sibling.fill('draft only');
    await form.locator('.sim-field-head').first().click();
    await name.fill('Module X');
    await page.locator('.sim-save-one').click();
    await page.waitForFunction(()=>document.querySelector('.sim-save-one')?.textContent==='Tag Saved');
    const saved=await state();
    const record=saved.sections[0].blocks.find(b=>b.record);
    assert.match(JSON.stringify(record),/Module X/);
    assert.doesNotMatch(JSON.stringify(record),/draft only/);
    await press('Control+z');
    assert.equal(await name.inputValue(),original);
    await press('Control+z');await press('Control+z');
    assert.equal((await state()).historyCursor.undo,saved.historyCursor.undo);
    await press('Control+y');
    await page.click('#panel-actions [data-close]');
    await page.getByRole('button',{name:'Discard',exact:true}).click();
    await form.waitFor({state:'hidden'});
    assert.deepEqual((await state()).sections[0].blocks.find(b=>b.record),record);
    await press('Control+z');
    await page.locator('#doc-view .ic-record').waitFor({state:'detached'});
    await press('Control+y');
    await page.locator('#doc-view .ic-record').waitFor();
    assert.deepEqual((await state()).sections[0].blocks.find(b=>b.record),record);
    console.log('PASS Extension Save Tag / undo across checkpoint / no fallthrough / discard / document replay');
    // Both storage snapshots must contain the moved ID exactly once.
    const from=await state();
    const source=from.activeDocumentId;
    const moved=from.sections[0].blocks[0].id;
    const dest=await page.evaluate(async id=>{
      const api=window.adcNotebook;
      if(!(await api.saveNow()).ok)throw Error('Could not save source');
      if(!(await api.edit({action:'collectTags',ids:[id],cut:true})).ok)throw Error('Could not cut');
      const target=await api.createDocument('Destination');
      const pasted=await api.edit({action:'pasteTags'});
      if(!pasted.ok)throw Error(pasted.message);
      await window.__adcnRenderFromMain();
      return target.state.activeDocumentId;
    },moved);
    await app.evaluate(({dialog})=>{
      const choices=[1,0];
      globalThis.confirmations=[];
      dialog.showMessageBox=async(_,options)=>{
        globalThis.confirmations.push([options.detail,...options.buttons]);
        return {response:choices.shift()??0,checkboxChecked:false};
      };
    });
    const dirty=()=>page.evaluate(async()=>(await window.adcNotebook.saveNow()).state.dirtyDocuments);
    assert.deepEqual((await dirty()).sort(),[source,dest].sort());
    assert.deepEqual(await dirty(),[]);
    const dialogs=await app.evaluate(()=>globalThis.confirmations);
    assert.equal(dialogs.length,2);
    assert.match(dialogs[0][0],/Timeline/);
    assert.match(dialogs[0][0],/Destination/);
    assert.deepEqual(dialogs[0].slice(1),['Save All','Cancel']);
    const check=async(id,exists,action)=>{
      const result=await page.evaluate(async({id,action})=>{
        const api=window.adcNotebook;
        await api.openDocument(id);
        if(action&&!(await api[action]()).ok)throw Error(action+' failed');
        return api.getState();
      },{id,action});
      assert.equal(result.sections.some(s=>s.blocks.some(b=>b.id===moved)),exists);
    };
    await page.evaluate(id=>window.adcNotebook.closeDocument(id),dest);
    await check(dest,false,'undo');
    await check(source,true);
    await check(source,false,'redo');
    await check(dest,true);
    assert.deepEqual((await state()).dirtyDocuments,[]);
    console.log('PASS paired cut save confirmation, cancel, reopen, undo from target and redo from source');

    await page.evaluate(async()=>{
      const api=window.adcNotebook;
      await api.createDocument('Code changes');
      const h=await api.insertSection({parentSectionId:null,level:1,titleText:'Code'});
      await api.edit({action:'code',section:h.state.sections[0].id,language:'python',code:'a=1'});
      await window.__adcnRenderFromMain();
    });
    if(await page.locator('#adcn[data-browse]').count())await page.click('#btn-browse');
    const language=page.locator('.code select[aria-label="Code language"]');
    await language.evaluate(s=>{s.value='matlab';s.dispatchEvent(new Event('change',{bubbles:true}))});
    const checkLanguage=value=>page.waitForFunction(value=>{
      const s=document.querySelector('.code select[aria-label="Code language"]');
      return s?.value===value&&s.selectedOptions[0]?.textContent===document.querySelector('.code-language')?.textContent;
    },value);
    await checkLanguage('matlab');
    await page.click('#btn-undo');await checkLanguage('python');
    await page.click('#btn-redo');await checkLanguage('matlab');
    console.log('PASS retained text editor and code language label through undo and redo');
    assert.deepEqual(errors,[]);
  }finally{
    await app.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
