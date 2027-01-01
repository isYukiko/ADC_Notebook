// Run after npm run build, with Playwright available as for tests/shell/p0.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {_electron}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'adc-stale-'));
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
      await api.createDocument('Delayed redo');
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
    await page.keyboard.insertText('xyz');
    await press('Control+z');
    await page.waitForFunction(()=>document.querySelectorAll('#doc-view .paragraph textarea')[1]?.value==='');
    assert.equal(await inserted.inputValue(),'');
    await press('Control+z');
    await inserted.waitFor({state:'detached'});

    // Keep a real successful reply for this insertion. The newer undo restores
    // the same redo cursor, so a stale reply can silently consume its text redo.
    const stale=await page.evaluate(async()=>{
      const api=window.adcNotebook;
      const result=await api.redo();
      const latest=await api.undo();
      if(!result.ok||!latest.ok||!result.state.historyCursor.undo||
          result.state.historyCursor.undo!==latest.state.historyCursor.redo)
        throw Error('Expected the same insertion on the redo stack');
      return result;
    });
    const win=await app.browserWindow(page);
    // Production registers per window. Restore the real handler before any nested retry.
    await win.evaluate(({webContents})=>{
      const ipc=webContents.ipc;
      webContents.interceptOnce=(channel,fn)=>{
        const original=ipc._invokeHandlers.get(channel);
        if(!original)throw Error('Missing handler '+channel);
        ipc.removeHandler(channel);
        ipc.handleOnce(channel,(...args)=>{
          ipc.handle(channel,original);
          return fn(...args);
        });
      };
    });
    await win.evaluate(({webContents},reply)=>{
      // Only the first IPC is intercepted. The retry uses the normal handler.
      webContents.interceptOnce('adc:redo',async()=>{
        await webContents.executeJavaScript('window.__adcnRenderFromMain().then(()=>window.redoSuperseded=true)');
        return reply;
      });
    },stale);
    await press('Control+y');
    await page.waitForFunction(()=>window.redoSuperseded);
    await press('Control+y');
    await inserted.waitFor({state:'attached'});
    assert.equal(await inserted.inputValue(),'');
    assert.ok(await inserted.evaluate(n=>n===document.activeElement),'redo must restore the insertion caret');
    assert.ok(await page.isEnabled('#btn-redo'),'stale reply consumed text redo');
    await press('Control+y');
    await page.waitForFunction(()=>document.querySelectorAll('#doc-view .paragraph textarea')[1]?.value==='xyz');
    assert.equal(await inserted.inputValue(),'xyz');
    assert.ok(await page.evaluate(()=>window.__adcnFlushDrafts()));
    const state=await page.evaluate(()=>window.adcNotebook.getState());
    assert.deepEqual(state.sections[0].blocks.map(b=>b.text),['Keep','xyz']);
    console.log('PASS stale document redo preserves text redo');

    // Delay one real draft acknowledgement while the same field keeps receiving
    // input. The first response cannot retire the newer draft or move the caret.
    await win.evaluate(({webContents})=>{
      webContents.interceptOnce('adc:commitDraft',(_event,...args)=>
        webContents.executeJavaScript(`(async()=>{
          const reply=await window.adcNotebook.commitDraft(...${JSON.stringify(args)});
          return new Promise(resolve=>{window.releaseDraft=()=>resolve(reply)});
        })()`));
    });
    await press('End');
    await page.keyboard.insertText('1');
    await page.evaluate(()=>{window.firstFlush=window.__adcnFlushDrafts()});
    await page.waitForFunction(()=>!!window.releaseDraft);
    await page.keyboard.insertText('23');
    await page.evaluate(async()=>{window.releaseDraft();await window.firstFlush});
    assert.ok(await page.evaluate(()=>window.__adcnFlushDrafts()));
    assert.deepEqual(await inserted.evaluate(n=>[n.value,n===document.activeElement,
      n.selectionStart,n.selectionEnd]),['xyz123',true,6,6]);
    const latest=await page.evaluate(()=>window.adcNotebook.getState());
    assert.equal(latest.sections[0].blocks[1].text,'xyz123');
    assert.deepEqual(errors,[]);
    console.log('PASS pending draft preserves later input and caret');
    // Hold a real incremental reply while the same field receives another
    // input. The later keystroke must not bring back the undone prefix.
    async function delayUndo(){
      await win.evaluate(({webContents})=>{
        webContents.interceptOnce('adc:undo',(_event,{deltaBase},...args)=>
          webContents.executeJavaScript(`(async()=>{
            const reply=await window.adcNotebook.changes.undo(...${JSON.stringify([deltaBase,...args])});
            if(!reply.patch)throw Error('Expected incremental history');
            return new Promise(resolve=>{window.releaseUndo=()=>resolve(reply)});
          })()`));
      });
      await press('Control+z');
      await page.waitForFunction(()=>!!window.releaseUndo);
    }
    const release=()=>page.evaluate(()=>{window.releaseUndo();delete window.releaseUndo});
    const textIs=value=>page.waitForFunction(value=>
      document.querySelectorAll('#doc-view .paragraph textarea')[1].value===value,value);
    await press('Home');
    await page.keyboard.insertText('B');
    assert.ok(await page.evaluate(()=>window.__adcnFlushDrafts()));
    await press('End');
    await delayUndo();
    await page.keyboard.insertText('C');
    await release();
    await textIs('xyz123C');
    assert.ok(await page.evaluate(()=>window.__adcnFlushDrafts()));
    assert.deepEqual(await inserted.evaluate(n=>[n===document.activeElement,n.selectionStart,n.selectionEnd]),[true,7,7]);
    assert.equal(await page.evaluate(async()=>(await window.adcNotebook.getState()).sections[0].blocks[1].text),'xyz123C');
    await delayUndo();
    await inserted.dispatchEvent('compositionstart');
    await release();
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.equal(await inserted.inputValue(),'xyz123C');
    await inserted.dispatchEvent('compositionend');
    await textIs('xyz123');
    assert.ok(await page.evaluate(()=>window.__adcnFlushDrafts()));
    assert.equal(await page.evaluate(async()=>(await window.adcNotebook.getState()).sections[0].blocks[1].text),'xyz123');
    assert.deepEqual(errors,[]);
    console.log('PASS delayed incremental undo with subsequent input and cancelled composition');
  }finally{
    await app.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
