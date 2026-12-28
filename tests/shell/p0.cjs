// Offline Electron integration checks. Only synthetic documents in a fresh profile.
const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const seeds = (process.env.ADC_SEEDS || '73,618,2026').split(',').map(Number);
const steps = Number(process.env.ADC_STEPS || 60);
assert.ok(seeds.every(n=>Number.isInteger(n)&&n>0&&n<=0xffffffff));
assert.ok(Number.isSafeInteger(steps)&&steps>0);
const operations = process.argv.includes('--operations');
const boundaries = process.argv.includes('--boundaries');
const suite = operations||boundaries||process.argv.includes('--viewport')?'viewport':process.env.ADC_SUITE || 'all';
assert.ok(['all','matrix','random','burst','viewport','check-controls','ui-consistency','cell-clipboard','text-window-focus','equation-width','equations','equation-selection','tag-menus'].includes(suite));

(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'adc-p0-'));
 const args=['--library',path.join(dir,'library'),'--user-data-dir='+path.join(dir,'profile')];
 const exe=process.argv.slice(2).find(arg=>!['--viewport','--operations','--boundaries'].includes(arg));
 const app=await _electron.launch({
   ...(exe?{executablePath:path.resolve(exe)}:{executablePath:require('electron')}),
   args:exe?args:[path.resolve('dist/src/shell/main.js'),...args],timeout:20000
 });
 const failures=[],errors=[];
 let checked=0,trace=[];
 try{
   const p=await app.firstWindow();
   p.setDefaultTimeout(4500);
   p.on('pageerror',e=>errors.push(e.message));
   const tick=async(ms=55)=>{await p.waitForTimeout(ms);await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))};
   const press=async key=>{await p.keyboard.press(key);await tick()};
   const click=async selector=>{await p.locator(selector).first().click();await tick()};
   const state=()=>p.evaluate(()=>window.adcNotebook.getState());
   const mode=async()=>p.locator('.editor-mode:visible').innerText();
   const cell=p.locator('.adcn-table [data-address="0:1"]').first();
   const fields=p.locator('#doc-view .paragraph textarea');
   const pick=async i=>{await p.locator('#doc-view .paragraph > .tag-gutter').nth(i).click();await tick()};
   await p.evaluate(()=>{
     localStorage.setItem('adc:ui-lang','en');
     localStorage.setItem('adc:shortcuts:v1',JSON.stringify({'Ctrl+Shift+X':'Ctrl+Alt+K'}));
   });
   await p.reload();
   const storage=path.join(dir,'data');fs.mkdirSync(storage);
   await app.evaluate(({dialog},root)=>{
     dialog.showOpenDialog=async()=>({canceled:false,filePaths:[root]});
     const show=dialog.showMessageBox.bind(dialog);
     dialog.showMessageBox=(win,opts)=>opts?.title==='Unsaved Changes'?
       Promise.resolve({response:0,checkboxChecked:false}):show(win,opts);
   },storage);
   await p.waitForFunction(()=>typeof document.getElementById('new-project')?.onclick==='function');
   await click('#new-project');await p.fill('#input-new-project','P0');
   await click('#choose-storage');await click('#btn-new-project');
   await p.locator('.project-path').first().waitFor();
   async function fixture(label,table){
     await p.evaluate(async({label,table})=>{
       const a=window.adcNotebook;
       await a.createDocument(label);
       const h=await a.insertSection({parentSectionId:null,level:1,titleText:'Root'});
       const id=h.state.sections[0].id;
       for(const text of ['alpha','beta','gamma'])await a.insertParagraph(id,text);
       if(table)await a.pasteExcelTable(id,'key\tvalue\nA\t12');
       await window.__adcnRenderFromMain();
     },{label,table});
     await tick(180);
     if(await p.locator('#adcn[data-browse]').count())await click('#btn-browse');
     assert.equal(await fields.count(),3);
   }
   async function run(label,fn){
     trace=[];
     try{await fn();console.log('PASS',label,trace.length)}
     catch(e){
       failures.push({label,trace:[...trace],error:e.message.slice(0,500)});
       console.error('FAIL',JSON.stringify(failures.at(-1)));
       // Reset only the isolated renderer. Do not mask the original failure.
       await p.reload();await tick(500);
     }
   }
   if(suite==='all'||suite==='check-controls'){
     await require('./check-controls.cjs')({p,click,tick,press,fixture,run,record:name=>{trace.push(name);checked++}});
   }
   if(suite==='all'||suite==='equation-width'){
     const {measure,deviations}=require('./viewport.cjs');
     await require('./equation-width.cjs')({p,click,tick,press,fixture,run,measure,deviations,record:name=>{trace.push(name);checked++}});
   }
   if(operations){
     const png=path.join(dir,'fixture.png');
     const data=await p.evaluate(()=>{
       const canvas=document.createElement('canvas');
       canvas.width=80;canvas.height=120;canvas.getContext('2d').fillRect(6,6,60,60);
       return canvas.toDataURL().split(',')[1];
     });
     fs.writeFileSync(png,Buffer.from(data,'base64'));
     await app.evaluate(({dialog},file)=>{
       const choose=dialog.showOpenDialog;
       dialog.showOpenDialog=(win,opts)=>opts?.title==='Insert image'
         ? Promise.resolve({canceled:false,filePaths:[file]}) : choose(win,opts);
     },png);
   }
   if(suite==='viewport')await require('./viewport.cjs')({
     p,click,tick,press,fixture,run,operations,boundaries,record:name=>{trace.push(name);checked++}
   });
   if(suite==='all'||suite==='tag-menus')await require('./tag-menus.cjs')({
     p,click,tick,press,fixture,run,record:name=>{trace.push(name);checked++}
   });
   if(suite==='all'||suite==='matrix'){
     const destructive=['Delete','Backspace','Control+z','Control+y','Control+Alt+k','Control+b',
       'Control+Shift+c','Control+Shift+h','Control+a','Control+f','Alt+Enter','q'];
     const snapshot=async()=>({
       sections:(await state()).sections,
       ui:await p.evaluate(()=>({
         values:Array.from(document.querySelectorAll('#doc-view textarea,form.simulation-panel textarea'),n=>n.value),
         chosen:Array.from(document.querySelectorAll('.cell-picked,.sim-selected,#doc-view .picked'),n=>n.dataset.address||n.dataset.block||n.dataset.label),
         find:!document.querySelector('#find-panel').hidden,
         focus:document.activeElement?.dataset.draftKey
       }))
     });
     for(const layer of ['text colors','cell colors','cell menu','extension menu']){
       await run(layer,async()=>{
         await fixture(layer,true);
         let panel;
         if(layer==='extension menu'){
           await click('#tools-tab');await click('[data-tag="tag-sim"]');
           await p.locator('form.simulation-panel .sim-field-head').first().click({button:'right'});
           panel=p.locator('.sim-tag-menu:visible').last();
         }else if(layer==='cell menu'){
           await cell.click();await cell.click({button:'right'});panel=p.locator('#adcn-context-menu');
         }else{
           const text=layer==='text colors';
           if(text){await fields.first().focus();await press('Control+a')}else await cell.click();
           await p.locator(text?'#ink':'#cell-bar [data-tool=fill]').click({button:'right'});
           panel=p.locator('#paint-options');
         }
         await panel.waitFor();await tick();
         const before=await snapshot();
         for(const key of [...destructive,'ArrowDown','ArrowUp','Home','End']){
           trace.push(key);await press(key);
           assert.ok(await panel.isVisible(),'overlay closed on '+key);
           const after=await snapshot();
           assert.deepEqual(after,before,key+' changed the underlying editor');
           checked++;
         }
         await press('Escape');assert.ok(!await panel.isVisible());
         if(layer==='extension menu'){
           assert.ok(await p.locator('form.simulation-panel').isVisible());
           await click('#panel-actions .solid');
         }
       });
     }
     for(const context of ['text','cell','cell input','browse']){
       await run('format '+context,async()=>{
         await fixture('format '+context,true);
         if(context==='text'){await fields.first().focus();await press('Control+a')}
         else{
           if(context==='browse')await click('#btn-browse');
           await cell.click();
           if(context==='cell input')await press('F2');
         }
         await tick();
         const original=(await state()).sections,initial=await mode();
         const keys={'Control+b':'bold','Control+i':'italic','Control+u':'underline',
           'Control+Alt+k':'strike','Control+Shift+c':'color','Control+Shift+h':'fill'};
         for(const [key,tool] of Object.entries(keys)){
           trace.push(key);
           const button=p.locator(context==='text'?'[data-format='+(tool==='fill'?'background':tool)+']':'#cell-bar [data-tool='+tool+']');
           for(const flag of ['true','false']){
             await press(key);
             if(context==='browse')assert.deepEqual((await state()).sections,original);
             else assert.equal(await button.getAttribute('aria-pressed'),flag);
             assert.equal(await mode(),initial);
             checked++;
           }
         }
         if(context==='browse')await click('#btn-browse');
       });
     }
   }
   if(suite==='all'||suite==='burst'){
     await run('typing after formatting',async()=>{
       await fixture('typing after formatting',false);
       await fields.first().focus();await press('Control+a');await press('Control+b');
       await press('End');await p.keyboard.type('x');
       trace.push('Ctrl+B > type > undo');
       await press('Control+z');
       assert.equal(await fields.first().inputValue(),'alpha');
       await press('Control+a');
       assert.equal(await p.locator('[data-format=bold]').getAttribute('aria-pressed'),'true');
       checked++;
     });
     await run('text alignment history',async()=>{
       await fixture('align undo',false);
       await fields.first().focus();await press('Control+a');await click('#center-text');
       for(const [k,expected] of [['Control+z','left'],['Control+y','center']]){
         trace.push(k);await press(k);await tick(150);
         assert.equal((await state()).sections[0].blocks[0].alignment||'left',expected);
         assert.equal(await mode(),'Editing');
         assert.deepEqual(await fields.first().evaluate(n=>[n.selectionStart,n.selectionEnd]),[0,5]);
         checked++;
       }
     });
     for(const context of ['text','grid']){
       await run('rapid alignment '+context,async()=>{
         await fixture('rapid '+context,true);
         if(context==='text'){await fields.first().focus();await press('Control+a')}
         else {await cell.click();await tick()}
         const selector=context==='text'?'#center-text':'#cell-bar [data-tool=align]';
         const button=p.locator(selector);
         for(const [times,expected] of [[2,'right'],[1,'left']]){
           trace.push(times+' clicks');
           if(times===2)await button.dblclick();else await button.click();
           await tick(350);
           const b=(await state()).sections[0].blocks;
           const value=context==='text'?b[0].alignment:b.at(-1).cellStyles?.['0:1']?.align;
           assert.equal(value||'left',expected,'rapid clicks persisted');
           assert.equal(await button.getAttribute('data-align'),expected,'rapid clicks icon');
           checked++;
         }
       });
     }
     await run('focus transitions',async()=>{
       await fixture('handoff',true);
       const expectMode=async(expected,owner)=>{
         assert.equal(await mode(),expected);
         if(owner)assert.ok(await owner.evaluate(n=>n===document.activeElement),'wrong keyboard focus');
         checked++;
       };
       const steps=async (keys,expected,owner)=>{
         trace.push(keys);
         for(const k of keys.split(' '))await p.keyboard.press(k);
         await tick(200);await expectMode(expected,owner);
       };
       await fields.first().focus();
       await steps('Escape Escape','Idle');
       await steps('Enter Enter','Editing',fields.last());
       await steps('Escape','Selected');
       await cell.click();await steps('F2','Editing',cell.locator('textarea'));
       await steps('Escape','Selected',cell);
       await steps('Escape','Idle');
       await pick(0);
       await steps('Enter Escape','Selected');
       await steps('Control+a','Selected');
       assert.equal(await p.locator('#doc-view .adcn-block-item.picked').count(),5);
       await steps('Escape','Idle');
       const before=(await state()).sections;
       await click('#tools-tab');await click('[data-tag="tag-sim"]');
       const field=p.locator('form.simulation-panel .sim-field textarea').first();
       await field.click();await tick();
       await steps('Enter','Editing',field);
       await steps('Escape','Selected');
       await steps('Escape','Idle');
       await steps('Escape','Idle');
       assert.deepEqual((await state()).sections,before,'modal leaked into document');
     });
     for(const target of ['text','grid']){
       await run('history burst '+target,async()=>{
         await fixture('undo '+target,true);
         if(target==='text'){await fields.first().focus();await press('Control+a')}
         else {await cell.click();await tick()}
         const styles=async()=>p.evaluate(target=>['bold','italic'].map(id=>document.querySelector(
           target==='text'?'[data-format='+id+']':'#cell-bar [data-tool='+id+']')?.getAttribute('aria-pressed')),target);
         for(const key of ['b','i'])await press('Control+'+key);
         assert.deepEqual(await styles(),['true','true']);
         for(const key of ['z','y']){
           trace.push('double Ctrl+'+key);
           await p.keyboard.press('Control+'+key);await p.keyboard.press('Control+'+key);await tick(500);
           const b=(await state()).sections[0].blocks;
           if(target==='text'){
             await fields.first().focus();await press('Control+a');
           }else{
             await cell.click();await tick();
             assert.deepEqual(['bold','italic'].map(k=>!!b.at(-1).cellStyles?.['0:1']?.[k]),[key==='y',key==='y']);
           }
           assert.deepEqual(await styles(),Array(2).fill(String(key==='y')));
           checked++;
         }
       });
     }
   }
   // A seed selects user actions, never expected outcomes. The model owns
   // the order, values, focus and undo branch independently of the DOM.
   function random(seed){
     let value=seed;
     return options=>{
       value^=value<<13;value^=value>>>17;value^=value<<5;
       return options[(value>>>0)%options.length];
     };
   }
   if(suite==='all'||suite==='random')for(const seed of seeds){
     await run('text seed '+seed,async()=>{
       await fixture('text '+seed,false);
       const choose=random(seed),values=['alpha','beta','gamma'];
       let index=1,editing=false;
       await pick(index);
       for(let i=0;i<steps;i++){
         const options=['pick','pick','idle','save'];
         if(editing)options.push('escape','type','type','bold');
         else{
           options.push('edit','edit','down','replace');
           if(index>0)options.push('up','remove');
           if(values.length<7)options.push('insert','insert');
         }
         const action=choose(options);
         trace.push(action+'@'+index);
         switch(action){
           case 'save':await press('Control+s');break;
           case 'pick':
             index=choose(values.map((_,j)=>j));trace[trace.length-1]='pick '+index;
             await pick(index);editing=false;break;
           case 'idle':
             if(editing)await press('Escape');
             await press('Escape');assert.equal(await mode(),'Idle');
             await pick(index);editing=false;break;
           case 'escape':await press('Escape');editing=false;break;
           case 'edit':await press('Enter');editing=true;break;
           case 'type':
             await press('Control+a');values[index]='v'+i;
             await p.keyboard.insertText(values[index]);await tick();break;
           case 'bold':
             if(values[index]){await press('Control+a');await press('Control+b')}
             else await press('End');
             break;
           case 'replace':
             await press('Enter');await press('Control+a');
             values[index]='r'+i;await p.keyboard.insertText(values[index]);await press('Escape');break;
           case 'down':await press('ArrowDown');index=Math.min(index+1,values.length-1);break;
           case 'up':await press('ArrowUp');index--;break;
           case 'remove':await press('Delete');values.splice(index--,1);break;
           case 'insert':await press('Alt+Enter');values.splice(++index,0,'');editing=true;break;
         }
         await p.waitForFunction(n=>document.querySelectorAll('#doc-view .paragraph').length===n,values.length);
         const observed=await fields.evaluateAll(ns=>({
           values:ns.map(n=>n.value),
           focus:ns.indexOf(document.activeElement),
           picked:ns.flatMap((n,j)=>n.closest('.picked')?[j]:[])
         }));
         assert.deepEqual(observed.values,values);
         assert.equal(await mode(),editing?'Editing':'Selected');
         if(editing)assert.equal(observed.focus,index,'wrong editing owner');
         else assert.deepEqual(observed.picked,[index],'wrong selected Tag');
         checked++;
       }
       await press('Control+s');
       assert.deepEqual((await state()).sections[0].blocks.map(b=>b.text),values);
     });
     await run('grid seed '+seed,async()=>{
       await fixture('grid '+seed,true);
       const choose=random(seed),undo=[],redo=[];
       const addresses=['0:0','0:1'];
       let active=0,styles=[{},{}];
       const keys={bold:'Control+b',italic:'Control+i',strike:'Control+Alt+k',underline:'Control+u'};
       const target=()=>p.locator('.adcn-table [data-address="'+addresses[active]+'"]').first();
       await target().click();await tick();
       for(let i=0;i<steps;i++){
         const actions=['pick','pick','align','align','save',...Object.keys(keys)];
         if(undo.length)actions.push('undo','undo');
         if(redo.length)actions.push('redo','redo');
         const op=choose(actions);
         trace.push(op+'@'+active);
         if(op==='pick'){active=1-active;await target().click();await tick()}
         else if(op==='save')await press('Control+s');
         else if(op==='undo'||op==='redo'){
           const back=op==='undo';
           (back?redo:undo).push(styles);
           styles=(back?undo:redo).pop();
           await press(back?'Control+z':'Control+y');
           // History can restore the original cell. Select a known owner for the next action.
           await target().click();await tick();
         }else{
           undo.push(styles);redo.length=0;styles=structuredClone(styles);
           const current=styles[active];
           if(op==='align'){
             current.align=({left:'center',center:'right',right:'left'})[current.align||'left'];
             await click('#cell-bar [data-tool=align]');
           }else{current[op]=!current[op];await press(keys[op])}
         }
         const block=(await state()).sections[0].blocks.find(b=>b.kind==='table');
         for(const [j,id] of addresses.entries()){
           const actual=block.cellStyles?.[id]||{};
           for(const mark of Object.keys(keys))assert.equal(!!actual[mark],!!styles[j][mark],id+' '+mark);
           assert.equal(actual.align||'left',styles[j].align||'left',id+' model');
           assert.equal(await p.locator('[data-address="'+id+'"]').first().evaluate(n=>getComputedStyle(n).textAlign),styles[j].align||'left',id+' paint');
         }
         assert.equal(await mode(),'Selected');
         assert.equal(await p.locator('#cell-bar [data-tool=align]').getAttribute('data-align'),styles[active].align||'left');
         checked++;
       }
     });
   }
   if(['all','equations','equation-selection'].includes(suite))await run('display equation selection',async()=>{
     await fixture('Display equation selection',false);
     const selected=p.locator('#doc-view .adcn-block-item.math.picked');
     async function checkEquation(tex){
       await selected.waitFor();
       await tick(180);
       assert.equal(await mode(),'Selected');
       assert.equal(await p.locator('#doc-view .picked').count(),1);
       await press('Enter');
       await p.locator('#tex:focus').waitFor();
       assert.equal(await p.inputValue('#tex'),tex);
       await press('Escape');await press('Escape');
       checked++;
     }
     await fields.first().focus();await press('Control+a');
     await p.keyboard.type('$$x=1$$');
     await checkEquation('x=1');
     await fields.first().evaluate(n=>{n.focus();n.setSelectionRange(2,2)});
     await p.keyboard.insertText('$$y=2$$');
     await checkEquation('y=2');
     assert.deepEqual(await fields.evaluateAll(ns=>ns.map(n=>n.value)),['be','ta','gamma']);
     await fields.last().focus();await press('Control+a');
     await p.keyboard.insertText('$$$$');
     await p.fill('#tex','z=3');await press('Enter');
     await checkEquation('z=3');
     await fields.first().evaluate(n=>{
       n.focus();n.setSelectionRange(n.value.length,n.value.length);
       const clipboardData=new DataTransfer();
       clipboardData.setData('text/plain','$$w=4$$');
       n.dispatchEvent(new ClipboardEvent('paste',{clipboardData,cancelable:true,bubbles:true}));
     });
     await checkEquation('w=4');
     await fields.last().focus();await press('Control+a');
     await p.keyboard.type('$a$');await tick();
     assert.equal(await mode(),'Editing');
     assert.equal(await p.locator('#doc-view .adcn-block-item.math').count(),4);
     checked++;
     const placement=p.locator('#math-placement [aria-pressed="true"]');
     await fields.first().focus();await press('Control+a');await press('Backspace');
     await press('Alt+=');
     assert.equal(await placement.innerText(),'Display');
     await p.fill('#tex','u=5');await press('Enter');
     await selected.waitFor();
     const centered=await selected.evaluate(n=>{
       const box=n.querySelector('.equation-content').getBoundingClientRect();
       const math=n.querySelector('.katex-display').getBoundingClientRect();
       return Math.abs((math.left-box.left)-(box.right-math.right))<2;
     });
     assert.ok(centered,'Standalone equation should be centered');
     await checkEquation('u=5');
     assert.equal(await fields.count(),1);
     await fields.first().evaluate(n=>{n.focus();n.setSelectionRange(0,0)});
     await press('Alt+=');
     assert.equal(await placement.innerText(),'Inline');
     await press('Escape');await press('Escape');
     checked++;
     await fields.first().focus();await press('Control+a');
     await p.keyboard.insertText('  \n　');
     await press('Alt+=');
     assert.equal(await placement.innerText(),'Display');
     await p.fill('#tex','v=6');await press('Enter');
     await checkEquation('v=6');
     assert.equal(await fields.count(),0);
   });
   if(['all','equations','equation-selection'].includes(suite))await run('equation entry placement',async()=>{
     await fixture('Equation entry placement',false);
     const placement=p.locator('#math-placement [aria-pressed=true]');
     const insert=async tex=>{await p.fill('#tex',tex);await press('Enter');await tick(180)};
     const slashMath=async()=>{await press('/');await p.keyboard.type('math');await press('Enter')};
     const menu=label=>p.locator('button:visible').filter({hasText:new RegExp('^'+label+'$')}).last();
     await fields.first().focus();await press('Control+a');await press('Backspace');await press('Escape');
     await p.locator('#doc-view .paragraph > .tag-gutter').first().click({button:'right'});
     await menu('Insert Tag').hover();
     await menu('Inline Equation…').click();
     assert.equal(await placement.innerText(),'Inline');
     await insert('a');
     assert.equal(await fields.first().inputValue(),'$a$');
     assert.equal(await mode(),'Editing');
     checked++;

     await fields.nth(1).focus();await press('Control+a');await p.keyboard.insertText('left right');
     await fields.nth(1).evaluate(n=>n.setSelectionRange(5,5));
     await slashMath();
     assert.equal(await placement.innerText(),'Inline');
     await insert('b');
     assert.equal(await fields.nth(1).inputValue(),'left $b$right');
     assert.equal(await fields.count(),3);
     assert.equal(await mode(),'Editing');
     checked++;

     await fields.last().focus();await press('Control+a');await press('Backspace');
     await slashMath();
     assert.equal(await placement.innerText(),'Display');
     await insert('c');
     const selected=p.locator('#doc-view .adcn-block-item.math.picked');
     await selected.waitFor();
     assert.equal(await mode(),'Selected');
     await press('Control+z');
     assert.equal(await fields.count(),3);
     assert.equal(await fields.last().inputValue(),'');
     await press('Control+y');
     await selected.waitFor();
     assert.equal(await fields.count(),2);
     checked++;
   });
   if(suite==='all'||suite==='equations')await run('large document equation window',async()=>{
     const file=path.join(dir,'equations.md');
     const count=110;
     fs.writeFileSync(file,'# Response\n\n'+Array.from({length:count},(_,i)=>
       'Sample '+i+' $x_{'+i+'}$\n\n$$\nA_{'+i+'}=V_{in}+V_{ref}+V_{bias}=B+C+D+E+F+G+H+I+J+K+L+M+N+O+P+Q+R+S+T+U\n$$').join('\n\n'));
     await app.evaluate(({dialog},file)=>{
       const original=dialog.showOpenDialog;
       dialog.showOpenDialog=async()=>{dialog.showOpenDialog=original;return {canceled:false,filePaths:[file]}};
     },file);
     const peak=await p.evaluate(async()=>{
       const result=await window.adcNotebook.importMarkdown();
       if(!result?.ok)throw Error('Markdown fixture failed');
       // A settled DOM alone misses a full mount followed by immediate disposal.
       const sheet=document.querySelector('#doc-view');
       let peak=0;
       const observer=new MutationObserver(()=>{
         peak=Math.max(peak,sheet.querySelectorAll('.math .equation-content').length);
       });
       observer.observe(sheet,{subtree:true,childList:true});
       try{
         await window.__adcnRenderFromMain();
         await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
         return peak;
       }finally{observer.disconnect()}
     });
     const math=p.locator('#doc-view.large-doc .adcn-block-item.math');
     assert.equal(await math.count(),count);
     assert.ok(peak<count/2,'Mounted '+peak+' equations on open');
     const first=math.first(),last=math.last();
     const inline=p.locator('#doc-view .paragraph .adcn-rich-preview');
     await inline.first().locator('.katex').waitFor({state:'attached'});
     assert.equal(await inline.last().locator('.katex').count(),0);
     await first.locator('.katex').waitFor({state:'attached'});
     assert.equal(await last.locator('.equation-content').count(),0);
     const wrap=async()=>{
       await click('#settings');
       await click('#adcn-context-menu [role=menuitemcheckbox]');
     };
     const wrapped=await first.locator('.mtable').count();
     await wrap();
     assert.notEqual(await first.locator('.mtable').count(),wrapped);
     assert.equal(await last.locator('.equation-content').count(),0);
     await last.evaluate(n=>n.scrollIntoView({block:'center'}));
     await last.locator('.katex').waitFor({state:'attached'});
     await inline.last().locator('.katex').waitFor({state:'attached'});
     assert.notEqual(await last.locator('.mtable').count(),wrapped);
     await wrap();
     assert.equal(await last.locator('.mtable').count(),wrapped);
     await first.locator('.equation-content').waitFor({state:'detached'});
     await first.evaluate(n=>n.scrollIntoView({block:'center'}));
     await first.locator('.katex').waitFor({state:'attached'});
     assert.equal(await first.locator('.mtable').count(),wrapped);
     assert.ok(await inline.locator('.katex').count()<count/2);
     await press('Control+f');
     await p.fill('#find-q','Sample 55');
     await inline.nth(55).locator('.katex').waitFor({state:'attached'});
     assert.equal(await p.evaluate(()=>CSS.highlights.get('adc-match')?.size),1);
     await click('#find-close');
     // Tab history may keep IDs and geometry, never the old editor tree.
     await p.evaluate(()=>{
       window.oldRows=Array.from(document.querySelectorAll('#doc-view .adcn-block-item'),n=>new WeakRef(n));
     });
     await fixture('Tab memory probe',false);
     const cdp=await p.context().newCDPSession(p);
     try{
       await cdp.send('HeapProfiler.collectGarbage');
       assert.equal(await p.evaluate(()=>window.oldRows.filter(r=>r.deref()).length),0);
     }finally{
       await cdp.detach();
       await p.evaluate(()=>delete window.oldRows);
     }
     checked++;
   });
   if(suite==='all'||suite==='cell-clipboard'){
     await require('./cell-clipboard.cjs')({p,click,tick,press,fixture,run,app,record:name=>{trace.push(name);checked++}});
     await require('./external-table-clipboard.cjs')({p,click,tick,press,fixture,run,app,record:name=>{trace.push(name);checked++}});
   }
   if(suite==='all'||suite==='text-window-focus'){
     await require('./text-window-focus.cjs')({p,click,tick,press,fixture,run,app,record:name=>{trace.push(name);checked++}});
   }
   if(suite==='all'||suite==='ui-consistency'){
     const ctx={p,click,tick,press,fixture,run,app,dir,record:name=>{trace.push(name);checked++}};
     for(const test of ['ui-retry','ui-undo','ui-extension-keys','ui-controls'])await require('./'+test+'.cjs')(ctx);
   }
   console.log(JSON.stringify({checked,failures:failures.length,errors}));
   if(errors.length||failures.length||!checked)process.exitCode=1;
 }finally{
   await app.close();
   if(process.exitCode)console.error('Isolated test files:',dir);
   else fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});

