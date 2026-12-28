// Run after npm run build, with Playwright available as for tests/shell/p0.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {_electron}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'adc-historycheck-'));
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

 const state=()=>page.evaluate(()=>window.adcNotebook.getState());
 const wait=()=>page.waitForTimeout(260);
 const files={};
 const disk=n=>JSON.parse(fs.readFileSync(files[n],'utf8')).documents;
 const tab=async n=>{await page.locator('#project-tabs .project-switch').filter({hasText:n}).click();await wait()};
 const key=async k=>{await page.keyboard.press('Control+'+k);await wait()};
 const unlock=async()=>{if(await page.locator('#adcn[data-browse]').count())await page.click('#btn-browse')};
 for(const n of ['Alpha','Beta']){
   await page.evaluate(async n=>{const api=window.adcNotebook;await api.createProject(n,await api.chooseStorage());await api.createDocument('Shared');await api.insertSection({parentSectionId:null,level:1,titleText:n+'-base'});await api.saveNow();await window.__adcnRenderFromMain()},n);
   files[n]=(await state()).activeProjectFile;
   await unlock();
   await page.evaluate(async n=>{const api=window.adcNotebook;await api.updateSectionTitle((await api.getState()).sections[0].id,n+'-draft');await window.__adcnRenderFromMain()},n);

 }
 const expectView=async(n,draft,dirty,redo)=>{
   await page.waitForFunction(n=>document.querySelector('#project-tabs [aria-current]')?.innerText.trim()===n,n);
   await page.waitForTimeout(90);
   const s=await state(),expected=n+(draft?'-draft':'-base');
   assert.equal(s.statusBar.projectName,n);
   assert.equal(s.sections[0].titleText,expected);
   assert.equal(await page.locator('#doc-view .adcn-title-input').first().inputValue(),expected);
   assert.equal(s.statusBar.saveStatus,dirty?'dirty':'saved');
   assert.equal(await page.locator('#save-indicator').innerText(),dirty?'Unsaved':'Saved');
   assert.equal(await page.locator('#doc-tag-list').getAttribute('data-unsaved')!==null,dirty);
   assert.equal(s.canRedo,redo);
   assert.equal(await page.locator('#btn-redo').isEnabled(),redo);
 };
 const saved=n=>JSON.stringify(disk(n)).includes(n+'-draft');
 // Dispatch in one task, so the old view is guaranteed to still be mounted.
 const race=(name,k,first=false)=>page.evaluate(({name,k,first})=>{
   const target=Array.from(document.querySelectorAll('.project-switch')).find(b=>b.innerText.trim()===name);
   const press=()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{
     key:k,code:'Key'+k.toUpperCase(),ctrlKey:true,bubbles:true,cancelable:true}));
   if(first)press();
   target.click();
   if(!first)press();
 },{name,k,first});
 await key('z');
 await expectView('Beta',false,false,true);
 for(let i=0;i<6;i++){
   await race('Alpha',i%2?'s':'z');
   await expectView('Alpha',true,true,false);
   await race('Beta','y');
   await expectView('Beta',false,false,true);
   assert.ok(!saved('Alpha')&&!saved('Beta'));
 }
 console.log('PASS 12 switches with concurrent save, undo or redo and consistent view, buttons and disk');
 await race('Alpha','y',true);
 await expectView('Alpha',true,true,false);
 await race('Beta','s',true);
 await expectView('Beta',true,true,false);
 assert.ok(saved('Alpha')&&!saved('Beta'));
 await race('Alpha','z',true);
 await expectView('Alpha',true,false,false);
 await key('z');
 await expectView('Alpha',false,true,true);
 await key('s');
 await expectView('Alpha',false,false,true);
 await tab('Beta');
 await expectView('Beta',false,false,true);
 await key('y');
 await expectView('Beta',true,true,false);
 await key('z');
 await expectView('Beta',false,false,true);
 const resume=async()=>{
   await page.click('#project-home');
   await page.locator('#adcn[data-home]').waitFor();
   await page.locator('.adcn-project-item').filter({hasText:'Beta'}).click();
   await page.locator('#pane-center').waitFor({state:'visible'});
   assert.equal(await page.locator('#adcn[data-browse]').count(),0);
 };
 await resume();
 await expectView('Beta',false,false,true);
 await key('y');
 await expectView('Beta',true,true,false);
 await resume();
 await expectView('Beta',true,true,false);
 assert.ok(!saved('Beta'));
 await key('z');
 await expectView('Beta',false,false,true);
 await key('y');
 await expectView('Beta',true,true,false);
 await page.click('#project-home');
 await page.locator('#adcn[data-home]').waitFor();
 await key('s');
 assert.ok(!saved('Alpha')&&saved('Beta'));
 await page.locator('.adcn-project-item').filter({hasText:'Alpha'}).click();
 await wait();
 await unlock();
 await key('y');
 await expectView('Alpha',true,true,false);
 assert.deepEqual(errors,[]);
 console.log('PASS prior commands complete first, save checkpoints and Home save stay isolated');
 }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
