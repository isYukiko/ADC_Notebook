const assert=require('node:assert/strict');

module.exports=async function({p,click,tick,press,fixture,run,record,app,dir}){
  const source='Retry source',template='Retry headings';
  const state=()=>p.evaluate(()=>window.adcNotebook.getState());
  async function checkError(dialog,field,value,expected){
    const warning=p.locator(dialog+'[open] .form-error[role=alert]');
    await warning.waitFor();
    assert.match(await warning.innerText(),expected);
    assert.equal(await p.inputValue(field),value);
    assert.ok(await p.locator(field).evaluate(n=>!n.readOnly&&document.activeElement===n));
  }
  await run('Save as Template keeps the name and retries once',async()=>{
    await fixture(source,false);
    await click('#save-menu');await click('#adcn-context-menu button:has-text("Save as Template")');
    await p.fill('#template-name',template);
    // Only replace the save handler in this isolated Electron instance.
    const restore=await app.evaluateHandle(({BrowserWindow})=>{
      const ipcMain=BrowserWindow.getAllWindows()[0].webContents.ipc;
      const channel='adc:saveTemplate',handlers=ipcMain._invokeHandlers;
      const original=handlers.get(channel),getState=handlers.get('adc:getState');
      if(!original||!getState)throw Error('Missing template save or state handler');
      let calls=0;
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel,async event=>{
        calls++;
        return {ok:false,code:'WRITE_FAILED',message:'Could not write template.',state:await getState(event)};
      });
      return ()=>{ipcMain.removeHandler(channel);ipcMain.handle(channel,original);return calls};
    });
    let calls;
    try{
      assert.ok(await p.locator('#panel-actions .solid').evaluate(b=>{b.click();b.click();return b.disabled}));
      await checkError('#panel','#template-name',template,/write template/i);
    }finally{
      calls=await restore.evaluate(fn=>fn());
      await restore.dispose();
    }
    assert.equal(calls,1);
    await press('Enter');
    await p.locator('#panel').waitFor({state:'hidden'});
    assert.equal((await p.evaluate(()=>window.adcNotebook.listTemplates())).filter(x=>x.name===template).length,1);
    record('save retry');
  });

  for(const fromTemplate of [false,true]){
    const label=fromTemplate?'From Template':'Blank Document';
    await run(label+' preserves the name and selection after a duplicate',async()=>{
      const before=await state();
      await click('#new-tab');await click('#adcn-context-menu button:has-text("'+label+'")');
      if(fromTemplate)await click('#details .file:has-text("'+template+'")');
      assert.equal(await p.locator('#create-doc .form-error').count(),0);
      await p.fill('#input-new-doc',source);
      assert.ok(await p.locator('#btn-new-doc').evaluate(b=>{b.click();b.click();return b.disabled}));
      await checkError('#create-doc','#input-new-doc',source,/already exists|duplicate/i);
      assert.equal((await state()).activeDocumentId,before.activeDocumentId);
      const name='Retry '+label;
      await p.fill('#input-new-doc',name);await press('Enter');
      await p.locator('#create-doc').waitFor({state:'hidden'});
      const after=await state();
      assert.equal(after.documents.length,before.documents.length+1);
      assert.equal(after.statusBar.documentName,name);
      assert.equal(after.sections.some(s=>s.titleText==='Root'),fromTemplate);
      assert.equal(await p.inputValue('#input-new-doc'),'');
      record(label+' retry');
    });
  }
};
