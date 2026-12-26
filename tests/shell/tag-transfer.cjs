// Targeted UI test for Tag and Windows clipboard priority, table status and Home saves.
// Run with Playwright on Windows after npm run build. Replaces the system clipboard.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {_electron}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'adc-transfer-'));
  const storage=path.join(dir,'P1 project');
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
    const key=chord=>page.keyboard.press(chord);
    const state=()=>page.evaluate(()=>window.adcNotebook.getState());
    const waitFor=async (fn,expectation)=>{
      const deadline=Date.now()+3200;
      do{if(await fn())return;await page.waitForTimeout(50)}while(Date.now()<deadline);
      const s=await state();
      throw new Error(expectation+' '+JSON.stringify([s.layout.activeView,s.sections.map(row=>[row.titleText,...row.blocks.map(b=>b.kind)]),s.tagClipboard,errors,await page.locator('#save-indicator').textContent()]));
    };
    await page.evaluate(async()=>{
      const api=window.adcNotebook;
      await api.createProject('History',await api.chooseStorage());
      await api.createDocument('A');
      const h=await api.insertSection({parentSectionId:null,level:1,titleText:'Parent'});
      const section=h.state.sections[0].id;
      await api.insertParagraph(section,'Keep');
      await api.pasteExcelTable(section,'A\tB\tC\n2\t4\t16\n8\t9\t77');
      await api.insertSection({parentSectionId:section,level:2,titleText:'Child'});
      await window.__adcnRenderFromMain();
    });
    if(await page.locator('#adcn[data-browse]').count())await page.click('#btn-browse');
    const check=async(name,task)=>{try{await task()}catch(e){console.error(name,e.message);errors.push(name);await page.mouse.up();await page.keyboard.press('Escape')}};
    await check('footer',async()=>{
    const cell=k=>page.locator('.adcn-table [data-address="'+k+'"]').first();
    const move=async k=>{const r=await cell(k).boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2,{steps:6})};
    await move('0:0');await page.mouse.down();await move('1:1');await page.mouse.up();
    const stats=page.locator('#cell-stats'),dimensions=page.locator('#table-dimensions');
    await stats.waitFor();
    const summary=async()=>[await page.locator('.cell-picked').count(),await dimensions.innerText(),await stats.innerText()];
    const range=await summary();assert.equal(range[0],4);assert.match(range[1],/2.*2/);assert.ok(range[2].length);
    await stats.click();await page.mouse.wheel(60,0);await page.waitForTimeout(200);
    assert.deepEqual(await summary(),range);
    await dimensions.click();assert.deepEqual(await summary(),range);
    console.log('PASS range after drag, statistics click and scroll');
    });
    const heading=page.locator('.adcn-section-card > .tag-gutter').first();
    const paragraph=page.locator('.paragraph > .tag-gutter').first();
    await check('heading',async()=>{
    await heading.click();
    await key('Control+c');
    await page.locator('#paste-tags').waitFor();
    await paragraph.click();
    await key('Control+v');
    await waitFor(async()=>(await state()).sections.length===3,'expanded heading copy');
    let s=await state();
    assert.equal(s.sections.filter(r=>r.titleText==='Parent').length,2);
    assert.equal(s.sections.filter(r=>r.titleText==='Child').length,1);
    assert.equal(s.sections.flatMap(r=>r.blocks).length,2);
    await key('Control+z');
    await waitFor(async()=>(await state()).sections.length===2,'undo heading');
    await page.locator('.adcn-title-preview .adcn-section-num').first().click();
    await heading.click();await key('Control+c');
    await waitFor(async()=>(await state()).tagClipboard?.ids.includes(await heading.evaluate(el=>el.parentElement.dataset.section)),'folded clipboard');
    await page.waitForTimeout(250);
    await key('Control+v');
    await waitFor(async()=>(await state()).sections.length===4,'folded heading copy');
    assert.equal((await state()).sections.flatMap(r=>r.blocks).length,4);
    await key('Control+z');
    await waitFor(async()=>(await state()).sections.length===2,'undo folded');
    if(!await paragraph.isVisible())await page.locator('.adcn-title-preview .adcn-section-num').first().click();
    console.log('PASS expanded and folded headings, undo');
    });
    await check('clipboard',async()=>{
    if(!await paragraph.isVisible())await page.locator('.adcn-title-preview .adcn-section-num').first().click();
    await paragraph.click();await key('Control+c');
    const tagId=await page.locator('.paragraph').first().getAttribute('data-block');
    await waitFor(async()=>(await state()).tagClipboard?.ids.includes(tagId),'internal tag');
    await page.waitForTimeout(150);
    const blocks=async()=> (await state()).sections.flatMap(r=>r.blocks);
    await app.evaluate(({clipboard})=>clipboard.write({text:'X\tY\n19\t20',html:'<table><tr><td>X</td><td>Y</td></tr><tr><td>19</td><td>20</td></tr></table>'}));
    await key('Control+v');
    await waitFor(async()=>(await blocks()).length===3,'native Excel');
    assert.equal((await blocks())[1].kind,'table');
    await page.locator('#paste-tags').click();
    await waitFor(async()=>(await blocks()).filter(b=>b.text==='Keep').length===2,'stored tag');
    await app.evaluate(({clipboard})=>clipboard.writeText('Latest plain text'));
    await key('Control+v');
    await waitFor(async()=>(await blocks()).some(b=>b.text==='Latest plain text'),'Windows plain text');
    await app.evaluate(({clipboard,nativeImage})=>{
      const image=nativeImage.createFromBitmap(Buffer.alloc(8*8*4,255),{width:8,height:8});
      clipboard.writeImage(image);
    });
    await key('Control+v');
    await waitFor(async()=>(await blocks()).some(b=>b.kind==='image'),'Windows image');
    const im=(await blocks()).find(b=>b.kind==='image');
    await page.locator('.adcn-block-item.image > .tag-gutter').first().click();
    await key('Control+c');
    await waitFor(async()=>(await state()).tagClipboard?.ids.includes(im.id),'copy image as a tag');
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(()=>window.adcNotebook.tagClipboardCurrent()),true);
    await key('Control+v');
    await waitFor(async()=>(await blocks()).filter(b=>b.kind==='image').length===2,'copy image as a tag');
    console.log('PASS newest Excel, text, image, explicit Tag reuse and image re-copy');
    });
    await check('save',async()=>{
    await page.evaluate(async()=>{
      const api=window.adcNotebook;
      await api.createDocument('B');
      await api.insertSection({parentSectionId:null,level:1,titleText:'Other'});
      await window.__adcnRenderFromMain();
    });
    await page.locator('#project-home').click();
    const markers=page.locator('[data-home-doc][data-dirty]');
    await waitFor(async()=>await markers.count()===2,'Home dirty cards');
    assert.match(await page.locator('#save-indicator').innerText(),/2/);
    await page.locator('#view-list').click();assert.equal(await markers.count(),2);
    await key('Control+s');
    await waitFor(async()=>!(await markers.count())&&!(await state()).dirtyDocuments.length,'Home Ctrl+S');
    assert.doesNotMatch(await page.locator('#save-indicator').innerText(),/unsaved|未保存/i);
    console.log('PASS Home count, grid and list, save all in project');
    });
    assert.deepEqual(errors,[]);
  }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
