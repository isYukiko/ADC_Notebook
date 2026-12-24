const {_electron}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'adc-gesture-'));console.log(dir);
 const app=await _electron.launch({executablePath:path.resolve(process.argv[2]),args:['--library',dir+'/library','--user-data-dir='+dir+'/profile'],timeout:12000});
 let p;
 try{
 p=await app.firstWindow();p.setDefaultTimeout(5000);await p.evaluate(()=>localStorage.setItem('adc:ui-lang','en'));await p.reload();
 p.on('pageerror',e=>console.log(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))});
 const wait=async(ms=200)=>p.waitForTimeout(ms);
 const click=async s=>{await p.locator(s).first().click();await wait()};
await p.waitForSelector('.welcome');
await click('#new-project');await p.fill('#input-new-project','ADC_Test');
assert.ok(await p.isDisabled('#btn-new-project'));
const storage=dir+'/Data';fs.mkdirSync(storage);
await app.evaluate(({dialog},root)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[root]})},storage);
await click('#choose-storage');assert.ok(await p.isEnabled('#btn-new-project'));
await click('#btn-new-project');
assert.ok(await p.locator('.project-path').isVisible());
const errors=[];p.on('pageerror',e=>errors.push(e.message));
const state=()=>p.evaluate(()=>window.adcNotebook.getState());

const create=async name=>{
 await p.evaluate(async name=>{await window.adcNotebook.createDocument(name);await window.__adcnRenderFromMain()},name);await wait(350);
 if(await p.locator('#adcn[data-browse]').count())await click('#btn-browse');
 assert.equal((await state()).sections.length,0);
};
const verify=async()=>{await wait(450);const sec=(await state()).sections;assert.equal(sec.length,1);assert.equal(sec[0].number,'');assert.equal(sec[0].blocks.length,1);assert.equal(await p.locator('.adcn-outline-item').count(),0);assert.ok(await p.locator('.paragraph textarea').evaluate(n=>document.activeElement===n))};
await create('plain');await click('[data-tag="tag-paragraph"]');await verify();

await p.keyboard.insertText('A');await p.evaluate(()=>document.activeElement.blur());await wait(450);
await p.evaluate(async()=>{const a=window.adcNotebook;const sec=(await a.getState()).sections[0].id;for(const t of ['B','C','D'])await a.insertParagraph(sec,t);await window.__adcnRenderFromMain()});await wait(300);
const tap=async(i,cls,modifiers=[])=>{await p.locator('.paragraph').nth(i).locator('.'+cls).click({modifiers});await wait(120)};
const count=async()=>p.locator('.paragraph.picked').count();

const order=async()=> (await state()).sections[0].blocks.map(x=>x.text).join('');
const drag=async(copy=false)=>{
 const b=await p.locator('.paragraph .tag-gutter').first().boundingBox(),d=await p.locator('.paragraph').last().boundingBox();
 if(copy)await p.keyboard.down('Control');
 await p.mouse.move(b.x+b.width/2,b.y+6);await p.mouse.down();
 await p.mouse.move(d.x+45,d.y+d.height-2,{steps:16});await wait(180);await p.mouse.up();
 if(copy)await p.keyboard.up('Control');await wait(400);
};
await tap(0,'adcn-rich-preview');
await tap(2,'adcn-rich-preview',['Shift']);
assert.equal(await count(),3);
await p.evaluate(()=>window.__adcnRenderFromMain());
assert.equal(await count(),3);
await tap(1,'tag-gutter',['Shift']);
assert.equal(await count(),2);
await drag();console.log('move',await order());assert.equal(await order(),'CDAB');
await click('#btn-undo');await wait();assert.equal(await order(),'ABCD');
await tap(0,'tag-gutter');await tap(1,'tag-gutter',['Shift']);await drag(true);console.log('copy',await order());assert.equal(await order(),'ABCDAB');
await p.keyboard.press('Control+z');await p.keyboard.press('Control+s');await wait(550);assert.equal(await order(),'ABCD');
await p.reload();await wait(850);assert.equal(await order(),'ABCD');assert.equal(await count(),0);
// Tools should borrow focus only while a picker is open.
{
 await create('Heading paste');
await p.evaluate(async()=>{const a=window.adcNotebook;for(const [name,texts] of [['First',['Alpha','Beta']],['Last',['Gamma','Delta']]]){
const h=await a.insertSection({parentSectionId:null,level:1,titleText:name});for(const t of texts)await a.insertParagraph(h.state.sections.at(-1).id,t)}
await a.saveNow();await window.__adcnRenderFromMain()});await wait(400);
const par=p.locator('#doc-view .paragraph');
const key=async k=>{await p.keyboard.press(k);await wait(400)};
await par.nth(1).locator('.tag-gutter').click();await key('Control+x');
await p.locator('#doc-view .adcn-title-preview').last().click();await wait();
assert.equal(await p.locator('#doc-view .adcn-section-card.picked').count(),1);
await key('Control+v');
const order=async()=> (await state()).sections.map(s=>s.blocks.map(b=>b.text));
assert.deepEqual(await order(),[['Alpha'],['Beta','Gamma','Delta']]);
await key('Control+z');assert.deepEqual(await order(),[['Alpha','Beta'],['Gamma','Delta']]);
await par.first().locator('.tag-gutter').click();await key('Control+c');
await p.locator('#doc-view .adcn-title-preview').first().click();await wait();await key('Control+v');
assert.deepEqual(await order(),[['Alpha','Alpha','Beta'],['Gamma','Delta']]);
await key('Escape');await key('Control+v');
assert.deepEqual(await order(),[['Alpha','Alpha','Beta'],['Gamma','Delta','Alpha']]);
await key('Control+z');
const select=async()=>{await par.nth(0).locator('.tag-gutter').click();await par.nth(1).locator('.tag-gutter').click({modifiers:['Shift']});await wait()};
await par.last().locator('.tag-gutter').click();await key('Control+c');
await select();await key('Control+v');
assert.deepEqual((await order())[0],['Alpha','Alpha','Delta','Beta']);
await key('Control+z');
await par.first().locator('.tag-gutter').click({button:'right'});
await p.getByText('Paste Here',{exact:true}).first().click();await wait(450);
assert.deepEqual((await order())[0],['Alpha','Alpha','Delta','Beta']);
await key('Control+z');
const pasteCells=async()=>{
  await p.evaluate(()=>{
    const data=new DataTransfer();data.setData('text/plain','Name\tValue\nGain\t45');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
  });
  await wait(450);
  return (await state()).sections[1].blocks.map(b=>b.kind);
};
await p.locator('#doc-view .adcn-title-preview').last().click();
assert.deepEqual(await pasteCells(),['table','paragraph','paragraph']);
await key('Control+z');
await par.nth(3).locator('.tag-gutter').click();
assert.deepEqual(await pasteCells(),['paragraph','table','paragraph']);
console.log('Heading paste PASS');
}
{
 await create('Folded table drop');
 await p.evaluate(async()=>{
   const a=window.adcNotebook;
   for(const titleText of ['Source','Target']){
     const h=await a.insertSection({parentSectionId:null,level:1,titleText});
     await a.insertParagraph(h.state.sections.at(-1).id,titleText);
   }
   await window.__adcnRenderFromMain();
 });
 await wait(350);
 const fold=p.locator('.adcn-title-preview .adcn-section-num').last();
 await fold.click();await wait();
 const dropTable=async()=>{
   await p.locator('#doc-view .paragraph .adcn-rich-preview').first().click();await click('#tools-tab');
   const a=await p.locator('#toolbox-list [data-tag="tag-table"]').boundingBox(),b=await fold.locator('..').boundingBox();
   await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();
   await p.mouse.move(b.x+28,b.y+b.height*.75,{steps:14});await wait(140);await p.mouse.up();
   await p.locator('#table-grid').waitFor({state:'visible',timeout:3000});
   assert.equal(await fold.getAttribute('aria-expanded'),'false');
 };
 await dropTable();await p.keyboard.press('Escape');await wait(350);
 assert.equal(await fold.getAttribute('aria-expanded'),'false');
 assert.equal((await state()).sections[1].blocks.length,1);
 await dropTable();await click('#table-grid button');await wait(450);
 assert.equal(await fold.getAttribute('aria-expanded'),'true');
 assert.deepEqual((await state()).sections[1].blocks.map(b=>b.kind),['table','paragraph']);
 console.log('Folded table drop PASS');
}
{
 await create('Selected drop guide');
 await p.evaluate(async()=>{
   const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'});
   for(const t of ['Alpha','Beta','Gamma'])await a.insertParagraph(h.state.sections[0].id,t);
   await window.__adcnRenderFromMain();
 });
 await wait(350);
 const rows=p.locator('#doc-view .adcn-block-item');
 const tool=id=>p.locator('#toolbox-list [data-tag="tag-'+id+'"]');
 const order=async()=> (await state()).sections[0].blocks.map(b=>b.kind==='math'?'math':b.text);
 const dragBelow=async(src,index,fraction=.5)=>{
   const target=rows.nth(index);
   await target.locator('.adcn-rich-preview').click();await click('#tools-tab');
   assert.equal(await p.locator('.editor-mode:visible').innerText(),'Selected');
   const a=await src.boundingBox(),b=await target.boundingBox();
   await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();
   await p.mouse.move(b.x+27,b.y+b.height*fraction,{steps:16});await wait(140);
   const next=rows.nth(index+1);
   assert.equal(await next.getAttribute('data-drop'),'before');
   await p.mouse.up();await wait(450);
 };
 await dragBelow(tool('paragraph'),1);
 assert.deepEqual(await order(),['Alpha','Beta','','Gamma']);
 await p.keyboard.press('Escape');await wait();
 await dragBelow(rows.first().locator('.tag-gutter'),1);
 assert.deepEqual(await order(),['Beta','Alpha','','Gamma']);
 await dragBelow(tool('math'),1,.84);
 await p.fill('#tex','x=1');await p.keyboard.press('Enter');await wait(450);
 assert.deepEqual(await order(),['Beta','Alpha','math','','Gamma']);
 await dragBelow(tool('math'),1,.84);
 await click('#math-placement button:first-child');await p.fill('#tex','y');await p.keyboard.press('Enter');await wait(650);
 const result=await order();assert.equal(result.length,5);assert.equal(result[1].replace('$y$',''),'Alpha');assert.ok(result[1].includes('$y$'));
 console.log('Selected drop guide and equation placement PASS');
}
{
 await create('Tools by mode');
 await p.evaluate(async()=>{
   const a=window.adcNotebook;
   const h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'});
   const section=h.state.sections[0].id;
   await a.insertParagraph(section,'Alpha');
   await a.pasteExcelTable(section,'Name\tValue\nGain\t77');
   await a.insertParagraph(section,'Omega');
   await window.__adcnRenderFromMain();
 });
 await wait();
 const press=async key=>{await p.keyboard.press(key);await wait(220)};
 const tool=async id=>{await click('#tools-tab');await click('#toolbox-list [data-tag="'+id+'"]')};
 const order=async()=> (await state()).sections.flatMap(s=>s.blocks.map(b=>b.kind==='table'?'table':b.text));
 const first=p.locator('.paragraph textarea').first();
 const mode=async name=>assert.equal(await p.locator('.editor-mode:visible').innerText(),name);
 await first.focus();await first.evaluate(n=>n.setSelectionRange(1,4));
 for(const id of ['tag-paragraph','sec-h2','tag-math','tag-sim','group-0']){
   await tool(id);await mode('Editing');
   assert.equal(await p.locator('dialog[open]').count(),0);
   assert.ok(await first.evaluate(n=>n===document.activeElement&&n.selectionStart===1&&n.selectionEnd===4));
 }
 assert.deepEqual(await order(),['Alpha','table','Omega']);
 await press('Escape');await mode('Selected');await tool('tag-paragraph');await wait();
 assert.deepEqual(await order(),['Alpha','','table','Omega']);
 const cell=p.locator('.adcn-table [data-address="0:1"]').first();
 await cell.dblclick();await mode('Editing');await tool('tag-table');await mode('Editing');
 assert.equal(await cell.locator('textarea:focus').count(),1);
 await press('Escape');await mode('Selected');await tool('tag-paragraph');await wait();
 assert.deepEqual(await order(),['Alpha','','table','','Omega']);
 await press('Escape');await press('Escape');await mode('Idle');await tool('tag-paragraph');await wait();
 assert.deepEqual(await order(),['Alpha','','table','','Omega','']);
 await press('Escape');await press('Escape');
 const bars=p.locator('.paragraph .tag-gutter');
 await bars.nth(1).click();await bars.first().click({modifiers:['Control']});
 assert.equal(await p.locator('.paragraph.picked').count(),2);
 await tool('tag-paragraph');await wait();
 assert.deepEqual(await order(),['Alpha','','','table','','Omega','']);
 await first.focus();await click('#tools-tab');
 const src=await p.locator('#toolbox-list [data-tag="tag-paragraph"]').boundingBox();
 const dst=await p.locator('.paragraph').first().boundingBox();
 await p.mouse.move(src.x+10,src.y+10);await p.mouse.down();
 await p.mouse.move(dst.x+50,dst.y+2,{steps:18});await wait(100);await p.mouse.up();await wait(450);
 assert.deepEqual(await order(),['','Alpha','','','table','','Omega','']);
 console.log('Tools insertion by mode PASS');
}
{
 await create('Panel focus handoff');
 await p.evaluate(async()=>{
   const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'});
   const id=h.state.sections[0].id;
   await a.pasteExcelTable(id,'Name\tValue\nGain\t77\nBW\t100');
   await a.insertParagraph(id,'Tail');await window.__adcnRenderFromMain();
 });
 await wait(350);
 const cell=k=>p.locator('.adcn-table').first().locator('[data-address="'+k+'"]');
 const key=async k=>{await p.keyboard.press(k);await wait(200)};
 const tool=async id=>{await click('#tools-tab');await click('#toolbox-list [data-tag="tag-'+id+'"]')};
 const mode=async m=>assert.equal(await p.locator('.editor-mode:visible').innerText(),m);
 const selected=async(k,count=1)=>{
   await mode('Selected');
   assert.equal(await p.locator('#doc-view .picked').count(),0);
   assert.equal(await p.locator('.cell-picked').count(),count);
   assert.ok(await cell(k).evaluate(n=>n.classList.contains('cell-picked')&&n===document.activeElement));
 };
 const inserted=async selector=>{
   await wait(350);await mode('Selected');
   assert.equal(await p.locator('.cell-picked').count(),0);
   assert.equal(await p.locator('#doc-view .picked').count(),1);
   assert.ok(await p.locator('#doc-view .adcn-block-item').nth(1).evaluate((n,s)=>n.matches(s+'.picked'),selector));
   assert.ok(await p.evaluate(()=>!document.activeElement.closest('[data-address],dialog')));
 };
 await cell('0:1').click();await tool('table');await key('Escape');await selected('0:1');
 await tool('paragraph');await wait(300);
 assert.deepEqual((await state()).sections[0].blocks.map(b=>b.kind==='table'?'table':b.text),['table','','Tail']);
 await cell('1:1').click();await cell('0:0').click({modifiers:['Shift']});
 await tool('code');await click('#panel-actions [data-close]');await selected('0:0',4);
 await cell('1:0').click({modifiers:['Shift']});await selected('1:0',2);
 await cell('0:1').click();await tool('sim');await key('Escape');await selected('0:1');
 await tool('sim');await click('#panel-actions .solid');await inserted('.ic-record');
 await key('Enter');assert.ok(await p.locator('form.simulation-panel').isVisible());
 await key('Escape');await inserted('.ic-record');
 await cell('0:1').click();await tool('math');await key('Escape');await key('Escape');await selected('0:1');
 await tool('math');await p.fill('#tex','x+1');await key('Enter');await inserted('.math');
 await key('Enter');assert.equal(await p.locator('#tex:focus').count(),1);await key('Escape');await key('Escape');
 await cell('0:1').click();await tool('table');await click('#table-grid button');await inserted('.table');
 await key('Enter');await mode('Editing');
 assert.equal(await p.locator('.adcn-table').nth(1).locator('textarea:focus').count(),1);
 console.log('Panel selection, range anchor and keyboard handoff PASS');
}
{
 await create('Selection');
 await p.evaluate(async()=>{
   const a=window.adcNotebook;
   const h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});
   for(const t of ['Alpha','Beta'])await a.insertParagraph(h.state.sections[0].id,t);
   await window.__adcnRenderFromMain();
 });
 await wait();
 const press=async k=>{await p.keyboard.press(k);await wait(240)};
 const first=p.locator('.paragraph textarea').first();
 const picked=p.locator('.paragraph.picked');
 const fold=p.locator('.adcn-section-num').first();
 const toggle=async()=>{await fold.evaluate(n=>n.click());await wait()};
 const tool=async id=>{await click('#tools-tab');await click('[data-tag="tag-'+id+'"]')};
 await toggle();assert.equal(await fold.getAttribute('aria-expanded'),'false');
 await tool('table');await press('Escape');
 assert.equal(await fold.getAttribute('aria-expanded'),'false');
 await toggle();await first.focus();await press('Escape');
 await click('#tools-tab');await press('Enter');assert.ok(await first.evaluate(n=>n===document.activeElement));
 await press('Escape');await tool('table');await press('Escape');
 assert.equal(await picked.count(),1);await press('Enter');assert.ok(await first.evaluate(n=>n===document.activeElement));
 await press('Escape');await tool('table');await press('Escape');await tool('paragraph');
 const values=async()=> (await state()).sections[0].blocks.map(b=>b.text);
 assert.deepEqual(await values(),['Alpha','','Beta']);console.log('cancel/anchor PASS');
 await first.focus();await press('Escape');await press('Alt+Enter');
 const editing=p.locator('.paragraph:has(textarea:focus)');const id=await editing.getAttribute('data-block');assert.ok(id);
 await press('Control+z');assert.deepEqual(await values(),['Alpha','','Beta']);
 await press('Control+z');assert.deepEqual(await values(),['Alpha','Beta']);
 await press('Control+y');assert.deepEqual(await values(),['Alpha','','Beta']);
 await press('Control+y');assert.equal(await editing.count(),1);
 assert.equal(await editing.getAttribute('data-block'),id);
 assert.equal(await p.locator('.paragraph textarea:focus').count(),1);
 assert.equal((await values()).length,4);console.log('redo/enter PASS');
 await press('Escape');await press('Escape');await toggle();await tool('table');await click('#table-grid button');
 assert.equal(await fold.getAttribute('aria-expanded'),'true');
 assert.equal((await state()).sections[0].blocks.at(-1).kind,'table');console.log('confirm PASS');await press('Control+s');
}
{
 const enter=()=>p.keyboard.press('Enter');
 const size=async n=>{await wait(140);assert.equal(await p.locator('.paragraph').count(),n)};
 await p.locator('.paragraph textarea').first().focus();
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 const n=await p.locator('.paragraph').count();
 await enter();await size(n);await wait(510);await enter();await size(n);
 await p.keyboard.press('Escape');await enter();await size(n);
 await p.keyboard.press('Escape');await p.keyboard.down('Enter');await p.keyboard.down('Enter');await p.keyboard.up('Enter');await size(n);
 await enter();await size(n);await enter();await size(n+1);
 assert.ok(await p.locator('.paragraph textarea').last().evaluate(el=>el===document.activeElement));
 await p.keyboard.insertText('Test');await enter();await p.keyboard.insertText('Line');
 assert.equal(await p.locator('.paragraph textarea:focus').inputValue(),'Test\nLine');
 await p.keyboard.press('Alt+Enter');await size(n+2);
 await p.keyboard.press('Control+s');await wait(450);
 console.log('double Enter PASS');
}
{
 await create('Editor states');
 await p.evaluate(async()=>{
   const a=window.adcNotebook;
   const h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});
   for(const t of ['ADC Gain 77','Beta','Gamma'])await a.insertParagraph(h.state.sections[0].id,t);
   await window.__adcnRenderFromMain();
 });
 await wait();
{
 const press=async k=>{await p.keyboard.press(k);await wait(230)};
 const fields=p.locator('.paragraph textarea.adcn-textarea');
 const selected=async(...ids)=>assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('.paragraph')).flatMap((n,i)=>n.classList.contains('picked')?[i]:[])),ids);
 const edit=async(i,start,end=start)=>{await fields.nth(i).evaluate((n,[a,b])=>{n.focus();n.setSelectionRange(a,b)},[start,end])};
 const caret=async(i,start,end=start)=>assert.deepEqual(await fields.nth(i).evaluate(n=>[n===document.activeElement,n.selectionStart,n.selectionEnd]),[true,start,end]);
 await edit(0,2,4);await press('Control+f');await press('Escape');await caret(0,2,4);
 await press('Escape');await selected(0);await press('Control+f');await press('Escape');await selected(0);
 await click('#btn-browse');await click('#btn-browse');await selected(0);await press('Enter');await caret(0,11);
 await edit(1,2);await click('#btn-browse');await click('#btn-browse');await caret(1,2);console.log('search/browse PASS');
 await press('Alt+Enter');await caret(2,0);await press('Escape');await press('ArrowDown');await selected(3);await press('Control+z');await caret(1,2);await press('Control+y');await caret(2,0);
 await press('Control+z');await press('Escape');await selected(1);await press('Alt+Shift+Enter');await selected(1);await press('Control+z');await selected(1);assert.equal(await fields.nth(1).inputValue(),'Beta');
 console.log('insert history PASS');
 await edit(0,2);await press('Escape');await p.locator('.paragraph .tag-gutter').nth(1).click({modifiers:['Shift']});await selected(0,1);
 await press('Control+m');await selected(0);await press('Control+z');await selected(0,1);await press('Control+y');await selected(0);await press('Control+z');await selected(0,1);
 await press('Escape');await selected();await edit(1,1);await p.keyboard.down('Escape');await p.keyboard.down('Escape');await p.keyboard.up('Escape');await selected(1);
 await press('Delete');await press('Control+z');await selected(1);
 console.log('merge/delete/esc PASS');
}
{
 const press=async k=>{await p.keyboard.press(k);await wait(200)};
 const fields=p.locator('.paragraph textarea.adcn-textarea');
 await press('Control+a');assert.equal(await p.locator('#doc-view .paragraph.picked').count(),3);
 assert.equal(await p.evaluate(()=>window.getSelection().toString()),'');
 await press('Escape');await fields.nth(0).focus();await press('Control+a');
 assert.equal(await fields.nth(0).evaluate(n=>n.selectionEnd-n.selectionStart),11);
 await press('Escape');await click('#tools-tab');await click('[data-tag="tag-table"]');await press('Escape');
 assert.equal(await p.locator('.paragraph.picked').count(),1);await press('Enter');
 assert.equal(await p.locator('.paragraph textarea:focus').count(),1);console.log('ctrl-a/panel PASS');
 await fields.nth(2).fill('row\n'.repeat(60));await press('Escape');await press('Control+s');await wait(200);
 const scroll=async()=>p.locator('#pane-center').evaluate(n=>n.scrollTop);
 await p.locator('#pane-center').evaluate(n=>n.scrollTop=340);await wait(200);
 const pos=await scroll();assert.ok(pos>100);
 await press('Alt+Enter');await press('Control+z');assert.ok(Math.abs(await scroll()-pos)<3);
 console.log('scroll PASS');await press('Control+s');await wait(350);
}
}
{
 await create('Source');
 await p.evaluate(async()=>{
   const a=window.adcNotebook;
   const h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});
   for(const t of ['ADC Gain 77','Beta','Gamma'])await a.insertParagraph(h.state.sections[0].id,t);
   await window.__adcnRenderFromMain();
 });
 await wait();
 const input=async()=>{await p.locator('.paragraph textarea').first().focus();await p.keyboard.press('Control+a')};
 const press=async k=>{await p.keyboard.press(k);await wait(180)};
 const sel=async()=>{await input();await press('Escape')};
await sel();await press('Escape');await press('Control+a');assert.equal(await p.locator('#doc-view .picked').count(),0);assert.equal(await p.evaluate(()=>window.getSelection().toString()),'');
await input();assert.equal(await p.locator('.paragraph textarea').first().evaluate(n=>n.selectionEnd-n.selectionStart),11);await press('Escape');await press('Control+a');assert.equal(await p.locator('#doc-view .picked').count(),4);await press('Escape');console.log('Ctrl+A modes PASS');
{
 const key=async k=>{await p.keyboard.press(k);await wait(195)};
 const fields=p.locator('.paragraph textarea.adcn-textarea');
 const selected=async(...ids)=>assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('.paragraph')).flatMap((n,i)=>n.classList.contains('picked')?[i]:[])),ids);
 const tab=async name=>{await click('#doc-tag-list button[aria-label="'+name+'"]');await wait(160)};
 const pick=async i=>{await fields.nth(i).focus();await key('Escape');await selected(i)};
 await p.evaluate(async()=>{const a=window.adcNotebook;let r=await a.insertSection({parentSectionId:(await a.getState()).sections[0].id,level:2,titleText:'Sub'});await a.insertParagraph(r.state.sections.at(-1).id,'Child');await window.__adcnRenderFromMain()});await wait();
 await pick(1);await click('.outline-fold');await selected();await key('Delete');assert.equal(await fields.count(),4);await click('.outline-fold');
 await pick(1);for(const k of ['Control+Delete','Alt+Delete','Shift+Delete','Meta+Delete']){await key(k);await selected(1);assert.equal(await fields.count(),4)}
 await key('Delete');assert.equal(await fields.count(),3);await key('Control+z');await selected(1);console.log('hide + delete PASS');
 await key('Control+a');await key('Delete');assert.ok(await p.locator('#confirm-delete').isVisible());await key('Escape');await selected(0,1,2,3);
 await key('Delete');await click('#confirm-delete');assert.equal(await fields.count(),0);await key('Control+z');await selected(0,1,2,3);console.log('full delete PASS');
 const editingNew=async()=>assert.ok(await fields.nth(2).evaluate(n=>n===document.activeElement));await pick(1);await key('Alt+Enter');await editingNew();
 await create('Other');await tab('Source');await editingNew();await key('Control+z');await selected(1);await key('Control+y');await editingNew();console.log('redo switch PASS');
 await fields.nth(0).evaluate(n=>{n.focus();n.setSelectionRange(2,6)});await tab('Other');await tab('Source');
 assert.deepEqual(await fields.nth(0).evaluate(n=>[document.activeElement===n,n.selectionStart,n.selectionEnd]),[true,2,6]);console.log('caret PASS');
 await fields.last().fill('row\n'.repeat(70));await key('Escape');await key('Control+s');await wait(260);
 const scroll=async()=>p.locator('#pane-center').evaluate(n=>n.scrollTop);
 await p.locator('#pane-center').evaluate(n=>n.scrollTop=325);await wait();const top=await scroll();assert.ok(top>150);
 await tab('Other');await tab('Source');await selected(4);assert.ok(Math.abs(await scroll()-top)<3);console.log('scroll PASS');
}
}
{
 await create('Delete navigation');
 await p.evaluate(async()=>{const a=window.adcNotebook;const h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});for(const v of ['ADC Gain 77','Beta','Gamma'])await a.insertParagraph(h.state.sections[0].id,v);await window.__adcnRenderFromMain()});await wait();
 const k=async key=>{await p.keyboard.press(key);await wait(210)},esc=()=>k('Escape'),all=()=>k('Control+a');
 const sel=async()=>{await p.locator('.paragraph textarea').first().focus();await esc()};
await sel();await p.keyboard.down('Enter');await p.keyboard.down('Enter');await p.keyboard.down('Enter');await p.keyboard.up('Enter');await wait();
const first=p.locator('.paragraph textarea').first();assert.equal(await first.inputValue(),'ADC Gain 77');await k('Enter');assert.equal(await first.inputValue(),'ADC Gain 77\n');console.log('repeat PASS');
await esc();await click('#btn-browse');await all();
// Browse preserves the current Tag selection. Escape returns to document text selection.
assert.equal(await p.locator('#doc-view .picked').count(),4);
assert.equal(await p.evaluate(()=>window.getSelection().toString()),'');
await esc();assert.equal(await p.locator('#doc-view .picked').count(),0);
await all();const text=await p.evaluate(()=>window.getSelection().toString());console.log(JSON.stringify(text.slice(0,160)));assert.ok(text.includes('ADC Gain 77')&&text.includes('Gamma')&&!/ADC Notebook|Search|Outline|Add content/.test(text));await click('#btn-browse');
await p.evaluate(async()=>{const a=window.adcNotebook;await a.pasteExcelTable((await a.getState()).sections[0].id,'Param\tValue\nGain\t77\nBW\t100');await window.__adcnRenderFromMain()});await wait();
const cell=p.locator('.adcn-table [data-address="0:1"]').first(),v=()=>cell.locator('textarea').inputValue();await cell.click();
for(const key of ['Shift+Delete','Alt+Delete','Control+Delete']){await k(key);assert.equal(await v(),'77')}
await k('Delete');assert.equal(await v(),'');await k('Control+z');assert.equal(await v(),'77');console.log('delete PASS');
 await p.evaluate(async()=>{const a=window.adcNotebook;await a.insertParagraph((await a.getState()).sections[0].id,'Tail');await window.__adcnRenderFromMain()});await wait();await p.locator('.paragraph textarea').last().focus();await esc();await k('Delete');assert.equal(await p.locator('.adcn-block-item.table.table-tag-picked').count(),1);
 await k('Delete');await wait();await k('Control+s');
const selected=async i=>{assert.equal(await p.locator('#doc-view .picked').count(),1);assert.ok(await p.locator('.paragraph').nth(i).evaluate(n=>n.classList.contains('picked')))};
await sel();await k('ArrowDown');await k('Delete');await selected(0);await k('Control+z');await selected(1);await k('Control+y');await selected(0);await k('Enter');assert.equal(await p.locator('.paragraph textarea:focus').count(),1);await esc();await k('Control+z');await selected(1);
await p.locator('.paragraph .tag-gutter').nth(2).click({modifiers:['Shift']});await k('Delete');await selected(0);assert.equal(await p.locator('.paragraph').count(),1);
await k('Delete');assert.equal(await p.locator('.adcn-section-card.picked').count(),1);await k('Delete');assert.ok(await p.locator('#confirm-delete').isVisible());await esc();assert.equal(await p.locator('.adcn-section-card.picked').count(),1);await k('Delete');await click('#confirm-delete');assert.equal(await p.locator('#doc-view .picked').count(),0);console.log('delete selection PASS');
 await k('Control+s');
}
{
 await create('Tag navigation');
 await p.evaluate(async()=>{
   const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});
   for(const v of ['Alpha','Beta','Gamma'])await a.insertParagraph(h.state.sections[0].id,v);
   await window.__adcnRenderFromMain();
 });
 const k=async key=>{await p.keyboard.press(key);await wait(150)},esc=()=>k('Escape');
 const sel=async()=>{await p.locator('.paragraph textarea').first().focus();await esc()};
await p.evaluate(async()=>{const a=window.adcNotebook,s=(await a.getState()).sections[0].id;
 await a.pasteExcelTable(s,'Param\tValue\nGain\t77\nBW\t100');
 await a.insertConclusion(s,'Result');
 const sub=await a.insertSection({parentSectionId:s,level:2,titleText:'Sub'});
 await a.insertParagraph(sub.state.sections.at(-1).id,'Child');
 await a.insertSection({parentSectionId:null,level:1,titleText:'Last'});
 await window.__adcnRenderFromMain()});await wait();
const check=async i=>assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('#doc-view .adcn-section-card:not(.preamble),#doc-view .adcn-block-item')).flatMap((n,j)=>n.classList.contains('picked')?[j]:[])),[i]);
await sel();await check(1);await k('ArrowUp');await check(0);await k('ArrowUp');await check(0);
for(let i=1;i<=8;i++){await k('ArrowDown');await check(i);if(i===4)assert.ok(await p.locator('.table.table-tag-picked').count())}
await k('ArrowDown');await check(8);for(let i=7;i>=0;i--){await k('ArrowUp');await check(i)}
console.log('both directions PASS');
await click('.outline-fold');await p.locator('.adcn-section-card').last().locator('.adcn-title-input').focus();await esc();await k('ArrowUp');await check(0);await k('ArrowDown');await check(8);await click('.outline-fold');
await sel();await p.locator('.paragraph .tag-gutter').nth(2).click({modifiers:['Shift']});await k('ArrowDown');await check(4);
await p.locator('.adcn-table [data-address="0:1"]').first().click();await k('ArrowDown');assert.equal(await p.locator('#doc-view .picked').count(),0);assert.equal(await p.locator('.cell-picked').count(),1);console.log('fold/multi/table PASS')
 await k('Control+s');await wait(350);
}
{
 await create('Cell formatting focus');
 await p.evaluate(async()=>{const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'});await a.pasteExcelTable(h.state.sections[0].id,'Param\tValue\nABCDEFGHIJKLMNOPQRSTUVWXYZ\t77\nNoise\t88');await window.__adcnRenderFromMain()});
 await wait(350);
 const cell=addr=>p.locator('.adcn-table [data-address="'+addr+'"]').first();
 const a=cell('0:0'),b=cell('0:1'),ta=a.locator('textarea'),tb=b.locator('textarea');
 const k=async key=>{await p.keyboard.press(key);await wait(180)};
 await b.click();await k('F2');await k('2');
 for(const [key,mark] of [['b','bold'],['i','italic'],['u','underline']]){
   const before=await tb.inputValue();
   await k('Control+'+key);
   assert.equal(await p.locator('.editor-mode:visible').innerText(),'Editing');
   assert.equal(await p.locator('#cell-bar [data-tool="'+mark+'"]').getAttribute('aria-pressed'),'true');
   await k('5');assert.equal(await tb.inputValue(),before+'5');
   await tb.evaluate(n=>n.setSelectionRange(1,3,'backward'));
   await k('Control+'+key);
   assert.deepEqual(await tb.evaluate(n=>[n===document.activeElement,n.selectionStart,n.selectionEnd,n.selectionDirection]),[true,1,3,'backward']);
   await k('End');
 }
 await k('Escape');await k('Control+b');
 assert.equal(await p.locator('.editor-mode:visible').innerText(),'Selected');
 await k('F2');assert.equal(await tb.inputValue(),'772555');await k('Escape');
 await click('#settings');await p.getByText('Help',{exact:true}).last().hover();await wait();
 await p.getByText('Customize Shortcuts',{exact:true}).last().click();await wait();
 const save=p.locator('#shortcut-list [aria-label="Save"]');
 await save.click();await k('F2');
 assert.match(await p.locator('#shortcut-status.error').innerText(),/F2/);
 assert.equal(await save.textContent(),'Ctrl+S');await k('Escape');
 console.log('Cell formatting focus and F2 conflict PASS');
}
{
await create('Fill scroll');
await p.evaluate(async()=>{const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'}),id=h.state.sections[0].id;await a.insertParagraph(id,'Intro\n'.repeat(42));await a.pasteExcelTable(id,Array.from({length:51},(_,i)=>[...Array(12).fill('X'),i===28?'Long Label Description With Several Words':String(i),String(i+2),'X','Y'].join('\t')).join('\n'));await window.__adcnRenderFromMain()});
await wait(600);
const c=(r,j=12)=>p.locator('[data-address="'+r+':'+j+'"]').first();
const source=c(27);
await source.evaluate(n=>n.scrollIntoView({block:'center'}));await wait(300);
await source.click();await wait(200);
const handle=await p.locator('.cell-fill').boundingBox(),dest=await c(24).boundingBox();
const before=await source.boundingBox();
await p.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await p.mouse.down();
await p.mouse.move(dest.x+dest.width/2,dest.y+dest.height/2,{steps:12});await p.mouse.up();await wait(600);
assert.equal(await p.locator('.cell-picked').count(),4);
assert.equal(await c(24).locator('textarea').inputValue(),await source.locator('textarea').inputValue());
const after=await source.boundingBox();
assert.ok(Math.abs(after.y-before.y)<2,'Fill moved source by '+(after.y-before.y)+'px');
assert.ok(Math.abs(after.x-before.x)<2);
console.log('Fill scroll PASS');
}
{
 await create('Delete scroll');
await p.evaluate(async()=>{const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'}),id=h.state.sections[0].id;await a.insertParagraph(id,'Intro\n'.repeat(42));await a.pasteExcelTable(id,Array.from({length:51},(_,i)=>[...Array(12).fill('X'),i>=26&&i<=28?'Long Label Name':String(i),String(i+2),'X','Y'].join('\t')).join('\n'));await window.__adcnRenderFromMain()});
await wait(600);
const c=(r,j=12)=>p.locator('[data-address="'+r+':'+j+'"]').first();

const del=async(label,r,j=12)=>{
 const n=c(r,j);await n.evaluate(n=>n.scrollIntoView({block:'center'}));await wait(280);await n.click();
 if(!label)await c(25).click({modifiers:['Shift']});await wait(150);
 const before=await n.boundingBox();
 if(label){await n.click({button:'right'});await wait();await p.getByText('Delete',{exact:true}).filter({visible:true}).first().hover({timeout:1800});await wait(350);await p.getByText(label,{exact:true}).first().click({timeout:1800})}
 else await p.keyboard.press('Delete');
 await wait(600);if(!label){
   assert.equal(await n.locator('textarea').inputValue(),'');
   assert.ok(Math.abs((await n.boundingBox()).y-before.y)<2);
   assert.equal(await p.locator('.cell-picked').count(),3);
 }else{
   const target=label==='Delete Rows'?c(r-1,j):c(r,j-1);
   assert.equal(await n.count(),0);
   assert.ok(await target.evaluate(el=>el===document.activeElement&&el.classList.contains('cell-picked')));
   assert.ok(Math.abs((await target.boundingBox()).y-before.y)<2);
 }
};
await del('',27);await del('Delete Rows',49);await del('Delete Columns',27,15);
console.log('Delete scroll PASS');
}
{
 await create('Bottom cell deletion');
await p.evaluate(async()=>{const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'}),id=h.state.sections[0].id;await a.insertParagraph(id,'Intro\n'.repeat(42));await a.pasteExcelTable(id,Array.from({length:51},(_,i)=>[...Array(12).fill('X'),[49,50].includes(i)?'Long Label Description With Several Words':String(i),String(i+2),'X','Y'].join('\t')).join('\n'));await window.__adcnRenderFromMain()});
await wait(600);
const c=(r,j=12)=>p.locator('[data-address="'+r+':'+j+'"]').first();
const pane=p.locator('#pane-center');
for(const [r,edit] of [[49,true],[48,false]]){
 const n=c(r);await pane.evaluate(el=>el.scrollTop=el.scrollHeight);await wait(300);await n.click();
 if(edit){await p.keyboard.press('F2');await p.keyboard.press('Control+a')}
 await wait(200);const y=async()=>Math.round((await n.boundingBox()).y);
 const before=await y();
 await p.keyboard.press('Delete');await wait(150);
 assert.ok(Math.abs(await y()-before)<2,'Delete moved the cell');
 if(edit)await p.keyboard.press('Escape');
 await wait(750);
 assert.equal(await n.locator('textarea').inputValue(),'');
 assert.ok(Math.abs(await y()-before)<2,'Cell moved after commit');
}
await pane.evaluate(n=>n.scrollTop=0);await wait(200);
assert.equal(await pane.locator('.table-scroll-space').count(),0);
console.log('Bottom cell deletion PASS');
}
{
 await create('Table viewport');
await p.evaluate(async()=>{const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'}),id=h.state.sections[0].id;await a.insertParagraph(id,'Intro\n'.repeat(42));await a.pasteExcelTable(id,Array.from({length:51},(_,i)=>[...Array(12).fill('X'),i>=25&&i<=28||i===51?'Long Label Name':String(i),String(i+2),'X','Y'].join('\t')).join('\n'));await window.__adcnRenderFromMain()});
await wait(600);
const c=(r,j=12)=>p.locator('[data-address="'+r+':'+j+'"]').first();

const source=c(27);
const prep=async()=>{await source.evaluate(n=>n.scrollIntoView({block:'center'}));await wait(200);await source.click();await c(24).click({modifiers:['Shift']});await wait(180)};
const probe=async(name,fn)=>{const y=(await source.boundingBox()).y;await fn();await wait(550);assert.ok(Math.abs((await source.boundingBox()).y-y)<2,name+' moved the source cell')};
const size=async v=>p.locator('#cell-bar select').first().selectOption(v);
await prep();await probe('size',()=>size('16'));await probe('undo',()=>p.keyboard.press('Control+z'));await probe('redo',()=>p.keyboard.press('Control+y'));
await prep();await probe('borders',()=>click('#cell-bar [data-tool="borders"]'));
await prep();await probe('paste',()=>p.evaluate(()=>{const d=new DataTransfer();d.setData('text/plain','one\ntwo\nthree\nfour');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}));
await c(24).click();await source.click({modifiers:['Shift']});
for(const key of ['merge','split']){
 const y=(await c(24).boundingBox()).y;
 await click('#cell-bar [data-tool="'+key+'"]');await wait(420);
 assert.ok(Math.abs((await c(24).boundingBox()).y-y)<2,key);
}
await p.locator('.adcn-block-item.table .tag-gutter').first().click();await wait(300);
await source.evaluate(n=>n.scrollIntoView({block:'center'}));await wait(300);
const center=async()=>p.evaluate(()=>{
 const b=document.querySelector('#pane-center').getBoundingClientRect();
 return document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.closest('[data-address]')?.dataset.row;
});
const row=await center();assert.ok(row);
assert.ok(await p.isChecked('#size-protect'));assert.ok(await p.isDisabled('#size-column-width'));
const disabledActions=()=>p.locator('#properties .size-actions button:disabled').count();
assert.equal(await disabledActions(),2);
await click('#size-protect');assert.ok(await p.isEnabled('#size-column-width'));
assert.equal(await disabledActions(),0);
await click('#size-protect');assert.equal(await disabledActions(),2);
await click('#size-protect');
await click('#properties .size-actions button');await p.getByText('AutoFit Contents',{exact:true}).first().click();await wait(400);
assert.equal(await center(),row);
await p.getByText('Reset Size',{exact:true}).first().click();await wait(400);
assert.equal(await center(),row);
await click('#coordinates');await wait(600);assert.equal(await center(),row);
console.log('Table viewport PASS');
}
{
 await create('Cell typing');
 await p.evaluate(async()=>{const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Setup'});await a.pasteExcelTable(h.state.sections[0].id,'Param\tValue\nABCDEFGHIJKLMNOPQRSTUVWXYZ\t77\nNoise\t88');await window.__adcnRenderFromMain()});
 await wait(350);
 const cell=addr=>p.locator('.adcn-table [data-address="'+addr+'"]').first();
 const a=cell('0:0'),b=cell('0:1'),ta=a.locator('textarea'),tb=b.locator('textarea');
 const k=async key=>{await p.keyboard.press(key);await wait(180)};
 const focused=async input=>assert.ok(await input.evaluate(n=>n===document.activeElement));
 const mode=async name=>assert.equal(await p.locator('.editor-mode:visible').innerText(),name);
 await click('#tools-tab');await click('#btn-toggle-right');assert.ok(await p.isHidden('#pane-right'));
 await b.click();await wait();
 const tableProperties=async()=>{
   assert.ok(await p.locator('#properties #size-column-width').isVisible());
   assert.equal((await p.locator('#size-protect').locator('..').innerText()).trim(),'Lock Stretch');
   assert.equal(await p.locator('.table-tag-picked').count(),0);
 };
 await tableProperties();await focused(b);await mode('Selected');
 await click('#tools-tab');await k('ArrowDown');await tableProperties();await focused(cell('1:1'));
 await b.click({modifiers:['Shift']});await tableProperties();assert.equal(await p.locator('.cell-picked').count(),2);
 await b.click();await k('F2');await focused(tb);await mode('Editing');
 assert.equal(await tb.inputValue(),'77');assert.equal(await tb.evaluate(n=>n.selectionStart),2);
 await k('Escape');await mode('Selected');
 const axisSelected=async keys=>{
   await mode('Selected');await focused(b);
   assert.deepEqual(await p.locator('.cell-picked').evaluateAll(ns=>ns.map(n=>n.dataset.address)),keys);
 };
 const rowKeys=['0:0','0:1'],colKeys=['-1:1','0:1','1:1'];
 await k('Shift+Space');await axisSelected(rowKeys);
 await k('Control+Space');await axisSelected(colKeys);assert.equal(await tb.inputValue(),'77');
 for(const [key,keys] of [['Shift+Space',rowKeys],['Control+Space',colKeys]]){
   await b.click();await k('F2');await k('8');await k(key);await axisSelected(keys);
   assert.equal(await tb.inputValue(),'778');await k('Control+z');await wait(300);assert.equal(await tb.inputValue(),'77');
 }
 await b.click();
 await k('4');await wait();await focused(tb);await mode('Editing');assert.equal(await tb.inputValue(),'4');
 await k('Control+z');assert.equal(await tb.inputValue(),'77');
 await k('Escape');await k('Delete');await wait(300);assert.equal(await tb.inputValue(),'');await focused(b);await mode('Selected');
 await k('Control+z');await wait(300);assert.equal(await tb.inputValue(),'77');
 await a.click();await k('Shift+KeyX');assert.equal(await ta.inputValue(),'X');await k('Control+z');await k('Escape');
 const point=await ta.evaluate(n=>{const r=n.getBoundingClientRect(),x=Math.round(r.left+42),y=Math.round(r.top+r.height/2);return {x,y,offset:document.caretPositionFromPoint(x,y).offset}});
 await p.mouse.dblclick(point.x,point.y);await wait();await focused(ta);assert.equal(await ta.evaluate(n=>n.selectionStart),point.offset);
 await k('Escape');await b.click({modifiers:['Shift']});await k('x');assert.equal(await ta.inputValue(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ');assert.equal(await tb.inputValue(),'77');
 await b.click();await b.evaluate(n=>n.dispatchEvent(new KeyboardEvent('keydown',{key:'Process',keyCode:229,bubbles:true})));
 await p.keyboard.insertText('增益');await wait();assert.equal(await tb.inputValue(),'增益');await k('Escape');
 await cell('-1:0').click();await k('F2');await focused(cell('-1:0').locator('textarea'));await k('Escape');
 await b.click();await p.keyboard.type('42');await k('Enter');await focused(cell('1:1'));await mode('Selected');await wait(450);assert.equal(await tb.inputValue(),'42');await k('Control+z');await wait(400);assert.equal(await tb.inputValue(),'增益');
 await a.click();await k('F2');await k('Tab');await focused(b);await mode('Selected');
 await k('F2');await k('Shift+Tab');await focused(a);await mode('Selected');
 await cell('1:1').click();await k('F2');await k('Shift+Enter');await focused(b);await mode('Selected');
 await k('F2');await k('Alt+Enter');assert.equal(await tb.inputValue(),'增益\n');await k('Escape');
 const last=cell('1:1');await last.click();
 for(const key of ['Enter','Tab']){await k('F2');await k(key);await focused(last);await mode('Selected')}
 console.log('Cell typing PASS');
}
{
 await create('Insert below selected tag');
 await p.evaluate(async()=>{
   const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});
   for(const v of ['Alpha','Beta','Gamma'])await a.insertParagraph(h.state.sections[0].id,v);
   await window.__adcnRenderFromMain();
 });
 const k=async key=>{await p.keyboard.press(key);await wait(170)},esc=()=>k('Escape'),all=()=>k('Control+a');
 const sel=async()=>{await p.locator('.paragraph textarea').first().focus();await esc()};
await p.evaluate(async()=>{const a=window.adcNotebook,s=(await a.getState()).sections[0].id;await a.pasteExcelTable(s,'Param\tValue\nGain\t77\nBW\t100');await a.insertConclusion(s,'Result');await a.insertMathBlock(s,'x^2');await a.edit({action:'code',section:s,language:'python',code:'gain=77'});await window.__adcnRenderFromMain()});await wait();
const insertBelow=async()=>{
 const rows=p.locator('#doc-view .adcn-block-item');
 const before=await rows.evaluateAll(ns=>ns.map(n=>n.dataset.block));
 const anchor=await p.locator('#doc-view .picked').evaluate(n=>n.dataset.block||'heading');
 const at=before.indexOf(anchor)+1;
 await k('Alt+Enter');
 const inserted=p.locator('#doc-view .paragraph:has(textarea:focus)');
 await inserted.waitFor({state:'visible',timeout:2000});
 const after=await rows.evaluateAll(ns=>ns.map(n=>n.dataset.block));
 assert.equal(after[at],await inserted.getAttribute('data-block'));
 after.splice(at,1);assert.deepEqual(after,before);
 assert.equal(await p.locator('.editor-mode:visible').innerText(),'Editing');await esc();
};
await sel();await k('ArrowUp');
for(let i=0;i<8;i++){

 await insertBelow();if(i<7)await k('ArrowDown');
}
await k('Control+z');await k('Control+y');assert.equal(await p.locator('.paragraph textarea:focus').count(),1);await esc();
await esc();await click('#tools-tab');await click('[data-tag="tag-sim"]');await k('Control+s');await wait(400);
await p.locator('.ic-record.picked').waitFor({state:'visible'});await insertBelow();

await esc();
const total=await p.locator('.paragraph').count();
const cell=p.locator('.adcn-table [data-address="0:1"]').first();
await cell.dblclick();await wait();await k('End');await k('Alt+Enter');
await p.keyboard.insertText('new');
assert.equal(await p.locator('.adcn-table-cell-input:focus').inputValue(),'77\nnew');
assert.equal(await p.locator('.paragraph').count(),total);
await esc();await esc();await k('Control+s');await wait(350);
console.log('Alt+Enter PASS');
}
{
 await create('Tag focus');
 await p.evaluate(async()=>{
   const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});
   for(const v of ['Alpha','Beta','Gamma'])await a.insertParagraph(h.state.sections[0].id,v);
   await window.__adcnRenderFromMain();
 });
 const k=async key=>{await p.keyboard.press(key);await wait(170)},esc=()=>k('Escape'),all=()=>k('Control+a');
 const sel=async()=>{await p.locator('.paragraph textarea').first().focus();await esc()};
await p.evaluate(async()=>{const a=window.adcNotebook,s=(await a.getState()).sections[0].id;await a.pasteExcelTable(s,'Param\tValue\nGain\t77\nBW\t100');await a.insertConclusion(s,'Result');await a.insertMathBlock(s,'x^2');await a.edit({action:'code',section:s,language:'python',code:'gain=77'});await window.__adcnRenderFromMain()});await wait();
const mode=async expected=>assert.deepEqual(await p.locator('.editor-mode:visible').allTextContents(),[expected]);
for(const selector of ['.adcn-title-preview','.paragraph .adcn-rich-preview','.conclusion .adcn-rich-preview','.code textarea','.adcn-table [data-address="0:1"]']){
 const box=p.locator('#doc-view '+selector).first();
 console.log(selector);
 await box.click();await mode('Selected');
 await box.dblclick();await mode('Editing');
 await esc();await mode('Selected');
 await esc();await mode('Idle');
}
const picked=async()=>p.evaluate(()=>[...document.querySelectorAll('#doc-view .picked')].map(n=>n.className.replace('adcn-block-item ','').split(' ')[0]).join(','));const down=()=>k('ArrowDown');
await sel();await click('#btn-save');await down();assert.ok(await p.locator('.paragraph').nth(1).evaluate(n=>n.classList.contains('picked')));await k('Enter');assert.equal(await p.locator('.paragraph textarea:focus').count(),1);await esc();
await all();await k('ArrowUp');assert.equal(await picked(),'adcn-section-card');await all();await down();assert.equal(await picked(),'code');await k('Enter');assert.equal(await p.locator('.code textarea:focus').count(),1);await esc();assert.equal(await picked(),'code');await esc();assert.equal(await picked(),'');console.log('code/all PASS');
await sel();await down();await down();await down();await k('Control+c');await down();await k('Control+v');
const checktable=async()=>assert.equal(await p.locator('.table.picked.table-tag-picked').count(),1);
await checktable();await k('Control+z');await k('Control+y');await checktable();await p.locator('.adcn-table [data-address="0:1"]').first().click();assert.equal(await p.locator('.table.picked').count(),0);console.log('table PASS');
await click('#tools-tab');await click('[data-tag="tag-sim"]');const form=p.locator('form.simulation-panel');const head=form.locator('.sim-field-head').first(), field=form.locator('.sim-field textarea').first();
const saveSim=async()=>{await p.locator('#panel-actions button').filter({hasText:/^Save$/}).click();await wait(400)};
await head.click();await k('ArrowUp');await k('Enter');
assert.equal(await p.locator('#sim-name:focus').count(),1);await esc();await k('ArrowDown');await k('Enter');assert.ok(await field.evaluate(n=>document.activeElement===n));
await field.fill('Test module');await esc();assert.ok(await head.evaluate(n=>n===document.activeElement));await k('ArrowDown');await k('Delete');assert.ok(await head.evaluate(n=>n===document.activeElement));await k('Control+z');await k('ArrowUp');assert.ok(await head.evaluate(n=>n===document.activeElement));
await saveSim();const ext=p.locator('#doc-view .ic-record.picked');assert.equal(await ext.count(),1);
await k('Enter');assert.ok(await form.isVisible());await field.click();assert.ok(await head.evaluate(h=>h===document.activeElement));await field.dblclick();await esc();assert.equal(await form.locator('.sim-selected').count(),1);await esc();assert.equal(await form.locator('.sim-selected').count(),0);await esc();await wait();assert.equal(await ext.count(),1);await k('ArrowUp');assert.equal(await ext.count(),0);console.log('extension PASS');
 await k('Control+s');await wait(350);
}
{
 await create('Tag copy source');
 const press=async key=>{await p.keyboard.press(key);await wait(300)};
 await p.evaluate(async()=>{
   const a=window.adcNotebook;
   const h=await a.insertSection({parentSectionId:null,level:1,titleText:'Source'});
   const section=h.state.sections[0].id;
   await a.insertParagraph(section,'Copied text');
   await a.insertMathBlock(section,'x^2');
   await a.pasteExcelTable(section,'A\tB\n1\t2');
   await a.insertConclusion(section,'Pass');
   await a.edit({action:'code',section,language:'python',code:'print(42)'});
   await window.__adcnRenderFromMain();
 });
 await click('#tools-tab');await click('[data-tag="tag-sim"]');
 await p.locator('form.simulation-panel textarea').first().fill('ADC');
 await press('Control+s');await wait(300);
 const source=(await state()).sections[0].blocks;
 assert.equal(source.length,6);
 await press('Control+a');await press('Control+c');
 await create('Tag copy destination');await press('Control+v');
 const result=(await state()).sections[0];
 assert.equal(result.number,'1');
 assert.deepEqual(result.blocks.map(b=>b.kind),source.map(b=>b.kind));
 assert.equal(result.blocks.at(-1).record.fields.Module,'ADC');
 assert.ok(result.blocks.every(b=>!source.some(old=>old.id===b.id)));
 await press('Control+z');assert.equal((await state()).sections.length,0);
 await press('Control+y');assert.equal((await state()).sections[0].blocks.length,6);
 await press('Control+s');console.log('Cross-document keyboard paste PASS');
}
{
 await create('LongA');
 await p.evaluate(async()=>{
 const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Test'});
 for(let i=0;i<88;i++)await a.insertParagraph(h.state.sections[0].id,('Text '+i+' ').repeat(58));
 await window.__adcnRenderFromMain()});await wait(400);
 const pane=p.locator('#pane-center');
 const anchor=()=>pane.evaluate(n=>{
   const box=n.getBoundingClientRect();
   for(const dy of [12,36,72]){
     const row=document.elementFromPoint(box.left+n.clientWidth/2,box.top+dy)?.closest('.paragraph');
     if(row)return {id:row.dataset.block,y:row.getBoundingClientRect().top-box.top};
   }
 });
 const jump=async(end,selected)=>{
   await p.keyboard.press(end?'Control+ArrowDown':'Control+ArrowUp');await wait(250);
   assert.ok(await pane.evaluate((n,end)=>Math.abs(n.scrollTop-(end?n.scrollHeight-n.clientHeight:0))<2,end));
   assert.equal(await p.locator('.editor-mode:visible').innerText(),selected?'Selected':'Idle');
   if(selected)assert.ok(await (end?p.locator('.paragraph').last():p.locator('.adcn-section-card:not(.preamble)').first()).evaluate(n=>n.classList.contains('picked')));
 };
 await jump(true,false);await jump(false,false);
 await p.locator('.paragraph .adcn-rich-preview').first().click();
 await jump(true,true);await jump(false,true);
 await p.keyboard.press('Escape');await click('#btn-browse');
 await jump(true,false);await jump(false,false);await click('#btn-browse');
 await p.locator('.paragraph textarea').first().focus();
 await p.keyboard.press('Control+ArrowDown');
 assert.equal(await p.locator('.paragraph textarea:focus').count(),1);
 assert.ok(await pane.evaluate(n=>n.scrollTop<n.scrollHeight/2));
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');
 await pane.evaluate(n=>n.scrollTop=6500);await wait(500);
 const before=await anchor();assert.ok(before?.id);
 await create('OtherB');await click('#doc-tag-list button[aria-label="LongA"]');await wait(500);
 const after=await anchor();assert.equal(after?.id,before.id);assert.ok(Math.abs(after.y-before.y)<2);
 console.log('Long document tab anchor PASS');
}
{
 await create('Inline equation button');
 await click('#tools-tab');await click('[data-tag="sec-h1"]');
 const title=p.locator('.adcn-title-input').last();
 await title.fill('Gain ');await title.press('End');await title.press('Alt+Equal');
 await p.fill('#tex','x+1');
 const apply=p.locator('#panel-actions .solid');
 assert.equal(await apply.textContent(),'Insert');await p.keyboard.press('Enter');
 assert.equal(await title.inputValue(),'Gain $x+1$');
 assert.equal(await p.locator('#doc-view .adcn-block-item.math').count(),0);
 await p.keyboard.press('Escape');await wait();
}
{
 await create('Crop image');
 await p.evaluate(async()=>{
   const api=window.adcNotebook;
   await api.insertSection({parentSectionId:null,level:1,titleText:'Image'});
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#009955';ctx.fillRect(0,0,320,180);
   ctx.fillStyle='#ff0000';ctx.fillRect(0,0,80,180);ctx.fillRect(0,0,320,45);ctx.fillRect(240,0,80,180);ctx.fillRect(0,135,320,45);
   const data=new Uint8Array(await (await new Promise(r=>canvas.toBlob(r))).arrayBuffer());
   const res=await api.pasteImage((await api.getState()).sections[0].id,0,data);
   if(!res.ok)throw Error(res.message);
   await window.__adcnRenderFromMain();
 });
 const tag=p.locator('#doc-view .adcn-block-item.image').first(),img=tag.locator('img'),clip=tag.locator('.image-clip'),grip=tag.locator('[data-corner=bottom-right]');
 const key=async k=>{await p.keyboard.press(k);await wait(240)};
 const size=async()=>(await state()).sections[0].blocks[0].size;
 const mode=async m=>assert.equal(await p.locator('.editor-mode:visible').innerText(),m);
 const drag=async(dx,dy,abort=false,side='bottom-right')=>{
   const before=await clip.boundingBox();
   const b=await tag.locator('[data-corner='+side+']').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
   const scale=(await img.boundingBox()).width/await img.evaluate(n=>n.offsetWidth);
   await p.mouse.move(x,y);await p.mouse.down();
   await p.mouse.move(x+dx*scale,y+dy*scale,{steps:6});
   if(side!=='bottom-right'){
     const after=await clip.boundingBox();
     const fixedX=r=>r.x+(side.endsWith('left')?r.width:0);
     const fixedY=r=>r.y+(side.startsWith('top')?r.height:0);
     assert.ok(Math.abs(fixedX(after)-fixedX(before))<2,side+' x');
     assert.ok(Math.abs(fixedY(after)-fixedY(before))<2,side+' y');
   }
   if(abort)await key('Escape');
   await p.mouse.up();await wait(350);
 };
 await img.click();await mode('Selected');assert.equal(await grip.getAttribute('aria-label'),'Resize image');
 assert.ok(await p.isChecked('#size-protect'));assert.ok(await p.isDisabled('#size-width'));assert.ok(!await grip.isVisible());
 await key('Enter');await mode('Editing');assert.equal(await grip.getAttribute('aria-label'),'Crop image');
 await key('Delete');await mode('Editing');assert.equal(await img.count(),1);
 await drag(-80,-45);await mode('Editing');
 const cropped=await size();
 assert.equal(cropped.widthPx,240);assert.equal(cropped.heightPx,135);
 assert.equal(await img.evaluate(n=>n.offsetWidth),320);assert.equal(await clip.evaluate(n=>n.offsetWidth),240);
 await key('Escape');await mode('Selected');
 await key('Control+z');assert.ok(!(await size())?.crop);
 await key('Control+y');assert.deepEqual(await size(),cropped);
 await img.dblclick();await mode('Editing');
 await drag(-20,-20,true);assert.deepEqual(await size(),cropped);
 await key('Escape');await mode('Selected');
 assert.ok(!await grip.isVisible());await click('#size-protect');assert.ok(await grip.isVisible());
 await drag(0,45);assert.equal((await size()).heightPx,180);assert.deepEqual((await size()).crop,cropped.crop);
 await key('Control+s');
 const original=(await state()).activeDocumentId;
 await create('Crop switch');
 await p.evaluate(async id=>{await window.adcNotebook.openDocument(id);await window.__adcnRenderFromMain()},original);
 await img.waitFor();if(await p.locator('#adcn[data-browse]').count())await click('#btn-browse');
 assert.equal(await clip.evaluate(n=>n.offsetHeight),180);assert.equal(await img.evaluate(n=>n.offsetHeight),240);
 await img.click();
 const restore=p.getByRole('button',{name:'Reset Crop',exact:true});
 await restore.click();await wait(300);assert.ok(!(await size()).crop);
 await key('Control+z');assert.deepEqual((await size()).crop,cropped.crop);
 await img.dblclick();await drag(-40,0);assert.equal((await size()).heightPx,180);assert.equal((await size()).widthPx,280);
 await drag(300,300);assert.ok(!(await size()).crop);
 await key('Escape');await img.click();assert.ok(!await p.isChecked('#size-protect'));
 assert.ok(await p.isEnabled('#size-width'));assert.ok(await grip.isVisible());
 await p.getByRole('button',{name:'Reset Size',exact:true}).click();await wait(300);
 await img.dblclick();assert.equal(await clip.evaluate(n=>n.offsetWidth),320);
 assert.equal(await tag.locator('.size-corner:visible').count(),4);
 await drag(40,30,false,'top-left');
 await drag(-80,15,false,'top-right');
 await drag(40,-45,false,'bottom-left');
 const four=await size();
 assert.equal(four.widthPx,160);assert.equal(four.heightPx,90);
 for(const [key,value] of Object.entries({left:0.25,top:0.25,width:0.5,height:0.5})){
   assert.ok(Math.abs(four.crop[key]-value)<1e-6,key);
 }
 await drag(-30,-20,true,'top-left');assert.deepEqual(await size(),four);
 await key('Escape');assert.equal(await tag.locator('.size-corner:visible').count(),1);
 await key('Control+z');assert.equal((await size()).widthPx,200);
 await key('Control+y');assert.deepEqual(await size(),four);
 await key('Escape');await mode('Idle');
 await click('#btn-browse');await img.click();await key('Enter');await mode('Selected');
 assert.equal(await grip.isVisible(),false);
 await img.dblclick();await mode('Editing');await key('Escape');await key('Escape');
}
{
 await create('Equation focus');
 const tex=p.locator('#tex'),ok=p.locator('#panel-actions .solid'),cancel=p.locator('#panel-actions [data-close]');
 const key=async k=>{await p.keyboard.press(k);await wait(80)};
 const focused=async node=>assert.ok(await node.evaluate(n=>n===document.activeElement));
 await click('#tools-tab');await click('[data-tag="tag-math"]');
 assert.equal(await tex.evaluate(n=>getComputedStyle(n).resize),'vertical');
 await key('Escape');await focused(cancel);await key('Escape');await tex.waitFor({state:'hidden'});
 await click('#tools-tab');await click('[data-tag="tag-math"]');
 await tex.fill('x+2');await key('ArrowLeft');assert.equal(await tex.evaluate(n=>n.selectionStart),2);
 await tex.dispatchEvent('keydown',{key:'Enter',isComposing:true});await focused(tex);
 await key('Alt+Enter');assert.equal(await tex.inputValue(),'x+\n2');
 await key('Control+z');assert.equal(await tex.inputValue(),'x+2');
 await tex.evaluate(n=>n.setSelectionRange(2,2));
 await key('Escape');await focused(cancel);assert.equal(await ok.textContent(),'Insert');
 await key('ArrowUp');await focused(tex);assert.equal(await tex.evaluate(n=>n.selectionStart),2);
 await tex.evaluate(n=>n.setSelectionRange(0,2));
 await key('Escape');await focused(cancel);
 await key('ArrowUp');await focused(tex);assert.deepEqual(await tex.evaluate(n=>[n.selectionStart,n.selectionEnd]),[0,2]);
 await key('Escape');await key('ArrowRight');await focused(ok);await key('ArrowUp');await focused(tex);
 await key('Enter');await wait(400);
 const math=p.locator('#doc-view .adcn-block-item.math').first();
 await math.click();assert.ok(await math.evaluate(n=>n.classList.contains('picked')));
 await key('Enter');await focused(tex);assert.equal(await tex.inputValue(),'x+2');
 await tex.fill('x+3');await key('Escape');await focused(cancel);assert.equal(await ok.textContent(),'Save');
 await key('ArrowUp');await focused(tex);await p.keyboard.type('4');assert.equal(await tex.inputValue(),'x+34');
 await key('Escape');await focused(cancel);await key('ArrowDown');await focused(ok);
 await key('Escape');await tex.waitFor({state:'hidden'});
 assert.ok(await math.evaluate(n=>n.classList.contains('picked')));
 await math.dblclick();assert.equal(await tex.inputValue(),'x+2');
 await tex.fill('x^{');await key('Enter');await focused(tex);assert.ok(await ok.isDisabled());
 await tex.fill('x+5');await key('Enter');await tex.waitFor({state:'hidden'});await wait(320);
 await math.dblclick();assert.equal(await tex.inputValue(),'x+5');await key('Escape');await focused(cancel);await key('Escape');
}
{
 await create('Editor status');
 const mode=async expected=>assert.deepEqual(await p.locator('.editor-mode:visible').allTextContents(),[expected]);
 const press=async key=>{await p.keyboard.press(key);await wait(160)};
 const noRange=async()=>assert.equal(await p.evaluate(()=>window.getSelection().toString()),'');
 await mode('Idle');
 await press('Enter');await mode('Idle');await press('Enter');await mode('Editing');
 assert.equal(await p.locator('.paragraph textarea:focus').count(),1);
 await press('Escape');await mode('Selected');await press('Enter');await mode('Editing');
 await press('Escape');await mode('Selected');await press('Escape');await mode('Idle');
 await click('#tools-tab');await click('[data-tag="tag-sim"]');await mode('Idle');
 const form=p.locator('form.simulation-panel');
 const field=form.locator('.sim-field textarea').first(),heads=form.locator('.sim-field-head');
 const selected=async i=>{
   await mode('Selected');
   assert.ok(await heads.nth(i).evaluate(h=>h===document.activeElement&&h.closest('.sim-selected')!==null));
 };
 await p.locator('.sim-new input').focus();await mode('Idle');
 await field.click();await selected(0);
 assert.equal(await form.locator('.sim-selected').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(238, 246, 255)');
 await field.dblclick();await mode('Editing');
 assert.equal(await form.locator('.sim-selected').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');
 await field.fill('test');await mode('Editing');
 await press('Escape');await selected(0);
 await press('Tab');await selected(1);
 await press('Control+z');await selected(1);assert.notEqual(await field.inputValue(),'test');
 await press('Control+y');await selected(1);assert.equal(await field.inputValue(),'test');
 await press('Shift+Tab');await selected(0);
 await heads.nth(1).click({modifiers:['Control']});await mode('Selected');
 assert.equal(await form.locator('.sim-selected').count(),2);
 await press('Escape');await mode('Idle');
 await field.click();await press('Enter');await mode('Editing');
 await press('Escape');await mode('Selected');
 await p.locator('#sim-width').focus();await press('Control+a');await noRange();
 const n=await form.locator('.sim-field:visible,.sim-heading:visible').count();
 assert.ok(n>1);assert.equal(await form.locator('.sim-selected').count(),n);
 await press('Delete');assert.ok(await p.locator('.extension-confirm[open]').isVisible());
 await press('Control+a');await noRange();await press('Escape');await mode('Selected');
 await press('Control+s');await wait(350);await noRange();await mode('Selected');
 await press('Delete');await wait(300);assert.equal(await p.locator('#doc-view .ic-record').count(),0);
 await press('Control+s');await wait(350);
 console.log('Mode indicator and modal selection PASS');
}
{
 await create('Browse shortcut checks');
 await p.evaluate(async()=>{
   const a=window.adcNotebook,h=await a.insertSection({parentSectionId:null,level:1,titleText:'Heading'});
   const section=h.state.sections[0].id;
   for(const text of ['Alpha','Beta'])await a.insertParagraph(section,text);
   await a.pasteExcelTable(section,'Param\tValue\nGain\t77');
   await window.__adcnRenderFromMain();
 });
 const k=async key=>{await p.keyboard.press(key);await wait(170)};
 const par=p.locator('.paragraph .adcn-rich-preview');
 const source=await state();
 const focused=p.locator('.paragraph textarea:focus');
 const picked=()=>p.locator('.paragraph.picked textarea').evaluateAll(nodes=>nodes.map(n=>n.value));
 const mode=async name=>assert.equal(await p.locator('.editor-mode:visible').innerText(),name);
 for(const shortcut of ['Control+Shift+f','Control+Alt+k','Control+Shift+k']){
   await k(shortcut);assert.equal(await p.locator('#find-panel:visible').count(),0);
 }
 for(const shortcut of ['Control+f','Control+k']){
   await k(shortcut);assert.equal(await p.locator('#find-panel:visible').count(),1);await k('Escape');
 }
 await par.first().click();await click('#btn-browse');await k('ArrowDown');
 await click('#btn-browse');await mode('Selected');assert.deepEqual(await picked(),['Beta']);
 await click('#btn-browse');await k('Escape');await click('#btn-browse');
 await mode('Idle');assert.deepEqual(await picked(),[]);
 await click('#btn-browse');await par.first().click();await par.last().click({modifiers:['Shift']});
 await click('#btn-browse');assert.deepEqual(await picked(),['Alpha','Beta']);await k('Escape');
 const enterTable=async()=>{
   await par.last().click();await k('ArrowDown');
   assert.equal(await p.locator('.table-tag-picked').count(),1);
   await k('Enter');await mode('Editing');
   assert.equal(await p.locator('.table-tag-picked').count(),0);
   return p.locator('.adcn-table textarea:focus').inputValue();
 };
 assert.equal(await enterTable(),'Param');await k('Escape');await mode('Selected');
 await p.locator('.adcn-table [data-address="0:1"]').first().click();
 assert.equal(await enterTable(),'77');await k('Escape');await k('Escape');
 await par.last().click();await k('ArrowDown');await click('#btn-browse');await k('Enter');
 assert.equal(await p.locator('.adcn-table textarea:focus').count(),0);
 await click('#btn-browse');await k('Escape');
 console.log('Browse selection, strict shortcuts and whole-table Enter PASS');
 await par.first().click();await wait();
 assert.equal(await p.locator('.paragraph.picked').count(),1);
 assert.equal(await focused.count(),0);
 await par.first().dblclick({position:{x:15,y:10}});await wait();
 assert.equal(await focused.inputValue(),'Alpha');
 assert.ok(await focused.evaluate(n=>n.selectionStart===n.selectionEnd&&n.selectionStart>0&&n.selectionStart<n.value.length));
 await par.last().click();await wait();assert.equal(await focused.count(),0);
 await k('Enter');assert.equal(await focused.inputValue(),'Beta');
 await k('Escape');await k('Escape');
 await par.first().click();await par.last().click({modifiers:['Shift']});
 assert.equal(await p.locator('.paragraph.picked').count(),2);
 await click('#btn-browse');
 assert.equal(await p.locator('.editor-mode:visible').innerText(),'Selected');
 assert.equal(await p.locator('.paragraph.picked').count(),2);
 await k('Control+c');assert.equal((await state()).tagClipboard?.count,2);
 await click('#btn-browse');await par.first().click();await wait();
 await click('#btn-browse');
 assert.equal(await p.locator('.paragraph.picked').count(),1);
 assert.ok(await p.locator('.paragraph').first().evaluate(n=>n.classList.contains('picked')));
 assert.equal(await p.locator('.editor-mode:visible').innerText(),'Selected');
 await k('Control+c');assert.equal((await state()).tagClipboard?.count,1);
 for(const key of ['Delete','Control+x','Control+v','Alt+Enter','Enter'])await k(key);
 assert.deepEqual((await state()).sections,source.sections);
 assert.equal((await state()).tagClipboard?.cut,false);
 await par.last().click({modifiers:['Control']});await par.last().click({button:'right'});
 await p.getByText('Copy Tags',{exact:true}).last().click();await wait();
 assert.equal((await state()).tagClipboard?.count,2);
 await k('Escape');await k('Control+a');
 assert.ok((await p.evaluate(()=>window.getSelection().toString())).includes('Alpha'));
 await par.first().dblclick();await wait(350);
 assert.equal(await focused.inputValue(),'Alpha');
 assert.equal(await p.locator('#adcn[data-browse]').count(),0);
 await k('Escape');await k('Control+v');await wait(200);
 assert.equal(await par.count(),4);
 console.log('Browse copy and write guards PASS');
 const openHelp=async()=>{await click('#settings');await p.getByText('Help',{exact:true}).last().hover();await wait();await p.getByText('Customize Shortcuts',{exact:true}).last().click();await wait()};

 await openHelp();
 const search=p.locator('#shortcut-search'),below=p.locator('#shortcut-list [aria-label="Insert Text Below"]');
 await search.fill('Alt+Enter');assert.equal(await p.locator('.shortcut-row:visible').count(),3);
 await below.click();await k('Control+b');assert.ok(await p.locator('#shortcut-status.error').count());
 await below.click();await k('Control+Shift+q');await search.fill('');
 await p.locator('#panel-actions .solid').click();await wait();
 await k('Control+s');await wait(400);await p.reload();await wait(850);
 if(await p.locator('#adcn[data-browse]').count())await click('#btn-browse');
 await p.locator('.paragraph textarea').first().focus();await k('Escape');
 await k('Alt+Enter');assert.equal(await par.count(),4);
 await k('Control+Shift+q');assert.equal(await par.count(),5);
 await k('Escape');
 const cell=p.locator('.adcn-table [data-address="0:1"]').first();await cell.dblclick();await wait();await k('End');await k('Alt+Enter');await p.keyboard.insertText('new');await wait();
 assert.equal(await p.locator('.adcn-table-cell-input:focus').inputValue(),'77\nnew');
 await k('Escape');await k('Escape');
 await openHelp();await p.getByRole('button',{name:'Restore Defaults',exact:true}).click();
 assert.equal(await below.textContent(),'Alt+Enter');
 await p.locator('#panel-actions .solid').click();await wait();
 await k('Control+s');await wait(350);
 console.log('Help remap, reload and restore PASS');
}
{
 await create('Nested states');
 const k=async key=>{await p.keyboard.press(key);await wait(180)},esc=()=>k('Escape'),all=()=>k('Control+a');
 await click('#tools-tab');
 await click('[data-tag="tag-sim"]');const form=p.locator('form.simulation-panel');const head=form.locator('.sim-field-head').first(), field=form.locator('.sim-field textarea').first();
const count=()=>form.locator('.sim-selected').count(),visible=()=>form.locator('.sim-field:visible,.sim-heading:visible').count(),range=()=>p.evaluate(()=>window.getSelection().toString());
const n=await visible();assert.ok(n>3);
 await all();assert.equal(await range(),'');assert.equal(await count(),0);
 const held=async key=>{
   await p.keyboard.down(key);await p.keyboard.down(key);await p.keyboard.up(key);await wait();
 };
 const focused=async()=>assert.ok(await head.evaluate(h=>h===document.activeElement));
 await head.click();
 await click('.sim-settings .sim-palette button');await focused();
 await k('ArrowDown');assert.equal(await head.evaluate(h=>h===document.activeElement),false);
 await head.click();
 await p.locator('#sim-width').selectOption({index:1});await focused();
 await click('#sim-allow-images');await focused();
 await p.locator('#sim-allow-images').focus();
 await all();assert.equal(await range(),'');assert.equal(await count(),n);await focused();
 for(const part of [form.locator('.sim-heading').first(),field,form.locator('.sim-field-head').nth(1)]){
   await part.click({button:'right'});
   assert.equal(await count(),n);
   await p.locator('.sim-tag-menu:visible button').filter({hasText:'Delete'}).click();
   await p.locator('.extension-confirm[open] .outline').click();await wait();
   assert.equal(await count(),n);
 }
 await head.click({button:'right'});
 await p.locator('.sim-tag-menu:visible button').filter({hasText:'Delete'}).click();
 await p.locator('.extension-confirm[open] .danger').click();await wait();
 assert.equal(await visible(),0);await k('Control+z');assert.equal(await count(),n);
 await esc();await head.click();await held('Enter');
 assert.equal(await field.evaluate(f=>f===document.activeElement),true);
 await field.fill('abcd');await k('Home');await held('Delete');assert.equal(await field.inputValue(),'cd');await field.fill('');
 await held('Escape');await focused();assert.equal(await count(),1);
 await held('Delete');assert.equal(await visible(),n-1);await k('Control+z');assert.equal(await visible(),n);
 await esc();console.log('focus and multi PASS');
 await form.locator('.sim-fold').first().click();
 assert.equal(await head.evaluate(h=>h===document.activeElement),true);
 await k('ArrowDown');assert.equal(await form.locator('.sim-field-head:focus').count(),1);
 assert.equal(await head.evaluate(h=>h===document.activeElement),false);
 await form.locator('.sim-fold').first().click();
 await all();assert.equal(await count(),n);assert.equal(await range(),'');
 await k('ArrowUp');assert.equal(await count(),1);
 await k('ArrowDown');
 await k('Enter');
 await p.keyboard.insertText('test');
 await all();assert.equal(await range(),'test');
 await esc();assert.equal(await range(),'');assert.equal(await count(),1);
 await esc();assert.equal(await count(),0);
 await all();assert.equal(await range(),'');console.log('modes PASS');
await head.click();
 await k('Delete');
 await k('Control+z');
 await k('Control+y');
 assert.ok(await form.locator('.sim-heading.sim-selected:focus').count());
 await k('ArrowDown');
 assert.ok(await form.locator('.sim-selected .sim-field-head:focus').count());
await k('Control+z');
 await all();
 await k('Delete');
 await k('Control+s');await k('Control+z');
 assert.ok(await form.isVisible());
 assert.equal(await p.locator('.extension-confirm[open]').count(),1);
 assert.equal(await p.locator('.ic-record.picked').count(),0);
 await esc();
 assert.equal(await count(),n);
 await k('Delete');
 await p.locator('.extension-confirm[open] .danger').click();
 await wait();
 assert.equal(await visible(),0);
 await k('Control+z');
 assert.equal(await count(),n);
 await esc();
 await k('Control+s');
 await wait(300);
 await k('Control+z');
 await k('Control+y');
 assert.equal(await p.locator('.ic-record.picked').count(),1);
 await k('Enter');
 assert.ok(await form.isVisible())
 await esc();await wait(300);await k('Control+s');await wait(300);
}

{
 await p.evaluate(()=>localStorage.setItem('adc:shortcuts:v1',JSON.stringify({
   'Ctrl+A':'Ctrl+Shift+Q',Delete:'Ctrl+Shift+D','Ctrl+S':'Ctrl+Shift+G'
 })));
 await p.reload();await wait(850);
 await create('Nested shortcuts');
 await click('#tools-tab');await click('[data-tag="tag-sim"]');
 const form=p.locator('form.simulation-panel'),head=form.locator('.sim-field-head').first();
 const tags=form.locator('.sim-field:visible,.sim-heading:visible'),n=await tags.count();
 const key=async k=>{await p.keyboard.press(k);await wait(150)};
 const range=()=>p.evaluate(()=>window.getSelection().toString());
 assert.ok(n>3);
 await head.click();await key('Delete');assert.equal(await tags.count(),n);
 await key('Control+Shift+d');assert.equal(await tags.count(),n-1);
 await key('Control+z');assert.equal(await tags.count(),n);
 await key('Control+Shift+q');assert.equal(await form.locator('.sim-selected').count(),n);
 await key('Control+Shift+d');await key('Control+Shift+g');
 assert.ok(await form.isVisible());assert.ok(await p.locator('.extension-confirm[open]').isVisible());
 await key('Escape');await key('Escape');await key('Control+a');assert.equal(await range(),'');
 await key('Control+Shift+q');assert.equal(await form.locator('.sim-selected').count(),0);
 const field=form.locator('.sim-field textarea').first();
 await field.fill('nested');await key('Control+a');assert.equal(await range(),'');
 await key('Control+Shift+q');assert.equal(await range(),'nested');
 await key('Control+s');assert.ok(await form.isVisible());
 await key('Control+Shift+g');await form.waitFor({state:'hidden'});
 assert.equal(await p.locator('.ic-record.picked').count(),1);
}
assert.deepEqual(errors,[]);console.log('PASS')
}finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
