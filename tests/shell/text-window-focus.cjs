const assert=require('node:assert/strict');

module.exports=async function({p,app,fixture,run,record,press,click,tick}){
  await run('Text exits editing when the application loses focus',async()=>{
    await fixture('Text window focus',false);
    const text=p.locator('#doc-view .paragraph textarea').first();
    const preview=p.locator('#doc-view .paragraph .adcn-rich-preview').first();
    const mode=()=>p.locator('.editor-mode:visible').innerText();
    // Playwright forces the page to stay focused. Turn that off on its
    // own Chromium session. A second CDP session cannot clear the override.
    const page=p._connection?.toImpl?.(p)??require('playwright')._toImpl?.(p);
    const client=page?.delegate?._mainFrameSession?._client;
    assert.ok(client,'Need the Electron page CDP session to exercise native window blur');
    const main=await app.browserWindow(p);
    const other=await app.evaluateHandle(({BrowserWindow})=>new BrowserWindow({
      show:false,width:280,height:140,skipTaskbar:true,title:'Focus test',
      webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true}
    }));
    async function activate(win,focused){
      await win.evaluate(w=>{w.show();w.focus()});
      await p.waitForFunction(expected=>document.hasFocus()===expected,focused,{timeout:3000});
      await tick();
    }
    async function idle(){
      assert.equal(await mode(),'Idle');
      assert.ok(await text.evaluate(n=>document.activeElement!==n&&n.selectionStart===n.selectionEnd));
      assert.ok(await preview.isVisible()&&!await p.isVisible('#format-bar'));
      assert.equal(await p.locator('#toolbox-list[data-drag-only]').count(),0);
    }
    try{
      await client.send('Emulation.setFocusEmulationEnabled',{enabled:false});
      await activate(main,true);
      await click('#doc-view .paragraph > .tag-gutter');await press('Enter');
      await text.evaluate(n=>n.setSelectionRange(1,3,'backward'));await tick();
      assert.equal(await mode(),'Editing');assert.ok(await p.isVisible('#format-bar'));
      await activate(other,false);await idle();record('inactive window');
      await activate(main,true);await idle();await press('x');await idle();
      assert.equal(await text.inputValue(),'alpha');record('reactivation cannot type into old selection');
      await preview.click();await tick();assert.equal(await mode(),'Selected');
      await activate(other,false);await activate(main,true);assert.equal(await mode(),'Selected');
      record('ordinary single click and selection');
      await preview.dblclick();await tick();assert.equal(await mode(),'Editing');
      await p.keyboard.press('End');await p.keyboard.insertText(' draft');
      await activate(other,false);await idle();await activate(main,true);await idle();
      await p.waitForFunction(async()=>(await window.adcNotebook.getState()).sections[0].blocks[0].text==='alpha draft',undefined,{timeout:3000});
      await press('x');assert.equal(await text.inputValue(),'alpha draft');await idle();
      record('rapid switch retains the draft');
      await preview.dblclick();await tick();await press('Escape');assert.equal(await mode(),'Selected');
      await press('Escape');await idle();record('normal two-stage Escape');
    }finally{
      await other.evaluate(w=>w.destroy());
      await client.send('Emulation.setFocusEmulationEnabled',{enabled:true});
    }
  });
};
