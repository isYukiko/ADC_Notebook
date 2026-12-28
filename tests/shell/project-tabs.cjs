// Run after npm run build, with Playwright available as for tests/shell/p0.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {_electron}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'adc-project-tabs-'));
  const storage=path.join(dir,'LongFolderWithSpaces & 中文 '.trim()+'_'+ 'sample'.repeat(8));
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

    const projects=page.locator('#project-tabs .project-switch');
    const tab=name=>projects.filter({hasText:name});
    const close=name=>page.locator('.project-tab').filter({hasText:name}).locator('.project-close');
    const sidebar=name=>page.locator('.adcn-project-item').filter({hasText:name});
    const docTabs=page.locator('#doc-tag-list .tab');
    const docClose=page.locator('#doc-tag-list .tab-close:visible');
    const onlyProject=async count=>{
      assert.equal(await page.locator('.project-close:visible').count(),0);
      assert.equal(await docClose.count(),count>1?count:0);
    };
    const home=page.locator('#adcn[data-home]');
    const strip=page.locator('#project-tabs');
    const house=page.locator('header .logo + #project-home');
    const expectHome=async name=>{
      await home.waitFor();
      await strip.waitFor({state:'hidden'});
      assert.ok(await house.isHidden());
      await sidebar(name).and(page.locator('.sel')).waitFor();
      assert.equal(await page.locator('#project-tabs button:visible').count(),0);
    };
    const pane=page.locator('#pane-center');
    const state=()=>page.evaluate(()=>window.adcNotebook.getState());
    const create=async(project,name)=>page.evaluate(async({project,name})=>{
      const api=window.adcNotebook;
      const check=result=>{if(!result.ok)throw new Error(result.message);return result.state};
      if(project)check(await api.createProject(project,await api.chooseStorage()));
      const id=check(await api.createDocument(name)).activeDocumentId;
      const h=check(await api.insertSection({parentSectionId:null,level:1,titleText:name}));
      check(await api.insertParagraph(h.sections[0].id,(name+' long document\n').repeat(160)));
      check(await api.saveNow());
      await window.__adcnRenderFromMain();
      return id;
    },{project,name});
    const expectDoc=async(id,count,top)=>{
      await page.waitForFunction(async id=>(await window.adcNotebook.getState()).activeDocumentId===id,id);
      await pane.waitFor({state:'visible'});
      await strip.waitFor({state:'visible'});
      await page.waitForTimeout(350);
      assert.equal(await docTabs.count(),count);
      if(top!==undefined){
        const actual=await pane.evaluate(p=>p.scrollTop);
        assert.ok(Math.abs(actual-top)<3,'Expected scroll '+top+' got '+actual);
      }
      assert.ok(await house.isVisible());
      assert.equal(await house.locator('use').getAttribute('href'),'#ic-House');
      assert.equal((await strip.locator('[aria-current]').innerText()).trim(),(await state()).statusBar.projectName);
    };
    const scroll=async top=>{
      await pane.evaluate((p,y)=>{p.scrollTop=y},top);
      await page.waitForTimeout(130);
      assert.equal(await pane.evaluate(p=>p.scrollTop),top);
    };
    const a1=await create('Alpha','First');
    await expectDoc(a1,1);
    await onlyProject(1);
    await scroll(720);
    const a2=await create(null,'Shared');
    await expectDoc(a2,2);
    await scroll(1300);
    await tab('Alpha').click();
    await expectDoc(a2,2,1300);
    await page.click('#btn-browse');
    assert.equal(await page.locator('#adcn[data-browse]').count(),0);
    await house.click();
    await expectHome('Alpha');
    await sidebar('Alpha').click();
    await expectDoc(a2,2,1300);
    assert.equal(await page.locator('#adcn[data-browse]').count(),0);
    await docTabs.filter({hasText:'First'}).click();
    await expectDoc(a1,2,720);
    assert.equal(await page.locator('#adcn[data-browse]').count(),1);
    await house.click();
    await expectHome('Alpha');
    await sidebar('Alpha').click();
    await expectDoc(a1,2,720);
    assert.equal(await page.locator('#adcn[data-browse]').count(),1);
    await docTabs.filter({hasText:'Shared'}).click();
    await expectDoc(a2,2,1300);
    assert.equal(await page.locator('#adcn[data-browse]').count(),0);
    await house.click();
    await expectHome('Alpha');
    console.log('PASS Home restores last document, separate reading positions and per-tab modes');
    await page.evaluate(async()=>{
      const api=window.adcNotebook;
      await api.createProject('Empty',await api.chooseStorage());
      await window.__adcnRenderFromMain();
    });
    await expectHome('Empty');
    await sidebar('Empty').click();
    await expectHome('Empty');
    const b=await create('Beta','Shared');
    await expectDoc(b,1);
    await scroll(490);
    assert.deepEqual(await projects.allTextContents(),['Alpha','Beta']);
    // Let the first click activate the project before the second click lands.
    await tab('Alpha').dblclick({delay:110});
    await expectDoc(a2,2,1300);
    assert.equal(await page.locator('#adcn[data-browse]').count(),0);
    await docTabs.filter({hasText:'First'}).click();
    await expectDoc(a1,2,720);
    await tab('Beta').locator('svg').click();
    await expectDoc(b,1,490);
    await tab('Beta').locator('.tab-name').click();
    await tab('Beta').locator('svg').dblclick();
    await expectDoc(b,1,490);
    await house.click();
    await expectHome('Beta');
    await sidebar('Alpha').click();
    await expectDoc(a1,2,720);
    assert.equal(await page.locator('#adcn[data-browse]').count(),1);
    console.log('PASS same-name documents, active project, per-project tabs and scroll');
    await close('Beta').click();
    assert.equal(await projects.count(),1);
    await expectDoc(a1,2,720);
    await onlyProject(2);
    await house.click();
    await expectHome('Alpha');
    await sidebar('Beta').click();
    await expectHome('Beta');
    await page.locator('[data-home-doc]').first().dblclick();
    await expectDoc(b,1);
    assert.equal(await projects.count(),2);
    await close('Beta').click();
    await expectDoc(a1,2,720);
    await onlyProject(2);
    await docClose.last().click();
    await expectDoc(a1,1,720);
    await onlyProject(1);
    await house.click();
    await expectHome('Alpha');
    await sidebar('Beta').click();
    await expectHome('Beta');
    await page.locator('[data-home-doc]').first().dblclick();
    await expectDoc(b,1);
    await tab('Alpha').click();
    await expectDoc(a1,1,720);
    await docClose.click();
    await expectDoc(b,1);
    await onlyProject(1);
    await house.click();
    await expectHome('Beta');
    await sidebar('Alpha').click();
    await expectHome('Alpha');
    await page.locator('[data-home-doc]').filter({hasText:'First'}).dblclick();
    await expectDoc(a1,1);
    console.log('PASS close inactive, active, last document, and protected final tabs');
    if(await page.locator('#adcn[data-browse]').count())await page.click('#btn-browse');
    await page.locator('#doc-view .paragraph').first().dblclick();
    const text=page.locator('#doc-view .paragraph textarea').first();
    await text.fill('A draft before switching projects');
    await house.click();
    await expectHome('Alpha');
    await sidebar('Empty').click();
    await expectHome('Empty');
    await sidebar('Alpha').click();
    await expectDoc(a1,1);
    assert.ok((await state()).dirtyDocuments.includes(a1));
    assert.equal(await page.locator('#adcn[data-browse]').count(),0);
    assert.equal(await text.inputValue(),'A draft before switching projects');
    await app.evaluate(({dialog})=>{
      const original=dialog.showMessageBox;
      dialog.showMessageBox=async()=>{dialog.showMessageBox=original;return {response:2}};
    });
    await docClose.click();
    await expectDoc(a1,1);
    assert.equal(await projects.count(),2);
    assert.ok((await state()).dirtyDocuments.includes(a1));
    const duplicate=await page.evaluate(async()=>{
      const api=window.adcNotebook;
      return (await api.createProject('  bETA  ',await api.chooseStorage())).code;
    });
    assert.equal(duplicate,'DUPLICATE_PROJECT_NAME');
    console.log('PASS unsaved edit restored, duplicate project rejected');
    assert.deepEqual(errors,[]);
  }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
