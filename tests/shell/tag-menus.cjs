// Run with ADC_SUITE=tag-menus via p0.cjs. All fixtures are local to its isolated profile.
const assert=require('node:assert/strict');
const openLegacySimulation=require('./legacy-simulation.cjs');

module.exports=async({p,click,tick,press,fixture,run,record,app})=>{
  const menu=p.locator('#adcn-context-menu');
  const item=name=>menu.locator('button:visible').filter({hasText:new RegExp('^'+name+'$')}).first();
  const names=box=>box.locator('button:visible').allTextContents();
  const noGroupActions=labels=>assert.ok(!labels.some(x=>/Tag Group|标签组/.test(x)),labels.join(', '));
  const gutter=kind=>p.locator('#doc-view .adcn-block-item.'+kind+' > .tag-gutter').first();
  const open=async target=>{
    await target.click({button:'right'});await menu.waitFor();
    const labels=await names(menu);
    noGroupActions(labels);
    assert.ok(!labels.includes('Undo')&&!labels.includes('Redo'),labels.join(', '));
    assert.equal(await menu.locator('button:disabled').count(),0);
    return labels;
  };
  const sub=async label=>{
    await item(label).hover();
    const child=menu.locator('.flyout:visible').first();
    await child.waitFor();
    const labels=await names(child);
    noGroupActions(labels);
    return labels;
  };
  const dismiss=async()=>{await press('Escape');await menu.waitFor({state:'hidden'})};
  const mode=()=>p.locator('.editor-mode:visible').innerText();
  const selection=field=>field.evaluate(n=>[document.activeElement===n,n.selectionStart,n.selectionEnd]);
  const editMenu=async(field,box=menu)=>{
    await field.evaluate(n=>{n.focus();n.setSelectionRange(0,2)});
    await field.click({button:'right',position:{x:12,y:12}});await box.waitFor();
    const labels=await names(box);
    assert.ok(labels.includes('Select All')&&labels.includes('Cut'));
    assert.ok(!labels.some(x=>/Delete|Tag Actions|Transpose|^Insert$/.test(x)));
    await press('ArrowDown');
    assert.equal(await mode(),'Editing');
    assert.equal(await box.locator('[data-key-active]').count(),1);
    await press('Escape');await box.waitFor({state:'hidden'});
    assert.deepEqual(await selection(field),[true,0,2]);
    assert.equal(await mode(),'Editing');
  };
  const mixed=async(kind,target)=>{
    await gutter('paragraph').click();await gutter(kind).click({modifiers:['Control']});
    const selected=p.locator('#doc-view .adcn-block-item.picked');
    assert.equal(await selected.count(),2);
    const labels=await open(target);
    assert.ok(labels.includes('Delete Selected Tags')&&labels.includes('Copy Tags'));
    await dismiss();
    assert.equal(await mode(),'Selected');assert.equal(await selected.count(),2);
    await press('Escape');record('mixed '+kind);
  };
  const lastDelete=async labels=>{
    assert.match(labels.at(-1),/^Delete/);
    assert.equal(await menu.locator('button.danger:visible').last().textContent(),labels.at(-1));
  };
  await run('Tag and editing menus',async()=>{
    await fixture('Tag menus',false);
    await p.evaluate(async()=>{
      const a=window.adcNotebook,section=(await a.getState()).sections[0].id;
      const check=r=>{if(!r.ok)throw Error(r.message||'Fixture failed');return r.state};
      check(await a.insertMathBlock(section,'a+b'));
      check(await a.edit({action:'code',section,language:'python',code:'print(1)'}));
      check(await a.insertConclusion(section,'done'));
      const s=check(await a.insertParagraph(section,'image'));
      const canvas=document.createElement('canvas');canvas.width=canvas.height=24;
      canvas.getContext('2d').fillRect(1,1,20,20);
      const data=Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0));
      check(await a.edit({action:'body',section,block:s.sections[0].blocks.at(-1).id,
        source:'image',start:0,end:5,content:{kind:'image',data}}));
      await window.__adcnRenderFromMain();
    });
    await tick(180);
    for(const kind of ['heading','paragraph','conclusion','math','code','image']){
      const target=kind==='heading'?p.locator('#doc-view .adcn-section-card > .tag-gutter').first():gutter(kind);
      const labels=await open(target);
      await lastDelete(labels);
      assert.equal(labels.includes('Change Type'),!['math','image'].includes(kind));
      assert.ok(!labels.some(x=>['Paste Here','Edit Equation','Properties','Resize…','Reset Size','Collapse Section'].includes(x)));
      if(kind==='code'){
        assert.ok(!labels.includes('Copy Code'));
        assert.deepEqual(await sub('More'),['Copy Code','Change Language']);
      }else{
        assert.ok(!labels.includes('More'));
        if(kind==='math')assert.ok(labels.includes('Copy TeX'));
        if(kind==='image')assert.ok(labels.includes('Save Image As…'));
        const insert=await sub('Insert Tag');
        assert.ok(insert.includes('Text')&&insert.includes('Math')&&!insert.includes('Simulation'));
        assert.equal(insert.includes('Subheading'),kind==='heading');
      }
      await dismiss();record(kind);
    }
    const text=p.locator('#doc-view .paragraph textarea');
    for(const kind of ['code','image']){
      const target=p.locator('#doc-view .'+kind+(kind==='code'?' textarea':' img')).first();
      for(const state of ['Idle','Selected']){
        await press('Escape');
        if(state==='Selected')await gutter(kind).click();
        const labels=await open(target);
        assert.ok(labels.includes('Delete Block')&&!labels.includes('Select All'));
        await dismiss();assert.equal(await mode(),'Selected');
        if(kind==='code'){
          await press('z');assert.equal(await target.inputValue(),'print(1)');
        }else assert.equal(await p.locator('#doc-view [data-cropping]').count(),0);
        record(state+' '+kind);
      }
      await press('Escape');await mixed(kind,target);
    }
    for(const selector of ['.adcn-title-input','.conclusion textarea','.code textarea','.paragraph textarea']){
      const field=p.locator('#doc-view '+selector).first();
      await editMenu(field);
      await press('Escape');await press('Escape');record('editing '+selector);
    }
    await editMenu(text.first());await press('Delete');await tick(160);
    assert.equal(await text.count(),3);
    assert.equal(await text.first().inputValue(),'pha');
    await text.first().click({button:'right'});
    assert.ok(await item('Cut').isDisabled());
    await item('Select All').click();
    assert.deepEqual(await selection(text.first()),[true,0,3]);
    await p.keyboard.insertText('alpha');await press('Escape');
    record('Delete affects text only and Cut needs a selection');
    await open(gutter('paragraph'));await item('Copy Tag').click();
    await p.waitForFunction(async()=>!!(await window.adcNotebook.getState()).tagClipboard);
    await tick();await open(gutter('paragraph'));await item('Paste Here').click();
    await text.nth(3).waitFor({state:'attached'});
    assert.equal(await text.nth(1).inputValue(),'alpha');
    await press('Control+z');assert.equal(await text.count(),3);
    record('paste and undo');
    await gutter('paragraph').click();
    await p.locator('#doc-view .paragraph > .tag-gutter').nth(1).click({modifiers:['Control']});
    const multi=await open(gutter('paragraph'));
    assert.ok(multi.includes('Merge Text Tags'));await lastDelete(multi);
    await item('Delete Selected Tags').click();await tick(200);
    assert.equal(await text.count(),1);await press('Control+z');assert.equal(await text.count(),3);
    record('multi-delete and undo');
    await click('#btn-browse');
    await gutter('image').click();await open(p.locator('#doc-view .image img').first());
    assert.equal(await p.locator('#doc-view [data-cropping]').count(),0);
    await dismiss();record('browse image');
    const browse=await open(gutter('math'));
    assert.ok(browse.includes('Copy TeX')&&!browse.some(s=>/^(Cut|Delete|Insert|Edit|Paste)/.test(s)));
    await dismiss();record('browse copy');
  });
  await run('Cell and table menus',async()=>{
    await fixture('Transpose menu',false);
    await p.evaluate(async()=>{
      const a=window.adcNotebook,id=(await a.getState()).sections[0].id;
      await a.pasteExcelTable(id,'key\tvalue\nA\t12\nB\t34');
      await window.__adcnRenderFromMain();
    });
    const cell=key=>p.locator('#doc-view .adcn-table [data-address="'+key+'"]').first();
    await mixed('table',cell('1:1'));
    await cell('0:1').dblclick();
    await editMenu(cell('0:1').locator('textarea'));
    assert.equal(await p.locator('.table-tag-picked').count(),0);
    await press('Escape');record('cell text only');
    const labels=await open(cell('1:1'));
    assert.ok(labels.includes('Insert')&&labels.includes('Select All'));
    await lastDelete(labels);
    assert.deepEqual(await sub('More'),['Engineering Notation','Conditional Formatting…','Copy Values']);
    await press('ArrowDown');await dismiss();
    assert.ok(await cell('1:1').evaluate(n=>n.matches('.cell-picked:is(:focus,:has(> textarea[data-cell-ready]:focus))')));record('cell actions');
    const table=await open(gutter('table'));
    assert.ok(table.includes('Copy Table as TSV')&&table.includes('Transpose Table'));
    assert.ok(!table.some(x=>['Change Type','AutoFit Contents','Resize…','Reset Size','More'].includes(x)));
    await lastDelete(table);
    await item('Transpose Table').click();await tick(280);
    assert.equal(await cell('0:2').locator('textarea').inputValue(),'34');
    assert.ok(await cell('0:2').evaluate(n=>n.classList.contains('cell-picked')));
    await press('Control+z');await tick(160);
    assert.equal(await cell('1:1').locator('textarea').inputValue(),'34');
    await press('Control+y');await tick(160);
    assert.equal(await cell('0:2').locator('textarea').inputValue(),'34');
    record('transpose selection and history');
    await press('Control+z');await tick(160);
    const keys=()=>p.locator('#doc-view .cell-picked').evaluateAll(ns=>ns.map(n=>n.dataset.address).sort());
    await cell('1:1').click();await cell('0:0').click({modifiers:['Shift']});
    const original=['0:0','0:1','1:0','1:1'],swapped=['-1:1','-1:2','0:1','0:2'];
    assert.deepEqual(await keys(),original);
    await open(gutter('table'));await item('Transpose Table').click();await tick(220);
    assert.deepEqual(await keys(),swapped);
    await press('Control+z');await tick(150);assert.deepEqual(await keys(),original);
    await press('Control+y');await tick(150);assert.deepEqual(await keys(),swapped);
    record('transpose full selection and history');
  });
  await run('Confirm custom Extension removal from Tools',async()=>{
    await fixture('Remove extension',false);await click('#tools-tab');
    const label='DAC <A> & B';
    await click('#toolbox-list .extension-create[aria-label="New Extension"]');
    await p.fill('#extension-name',label);
    const tool=p.getByRole('button',{name:label,exact:true});
    const [editor]=await Promise.all([app.waitForEvent('window',{timeout:10000}),p.keyboard.press('Enter')]);
    editor.setDefaultTimeout(6000);
    try{
      await editor.click('#toolbox-list [data-tag="tag-image"]');
      await editor.locator('#doc-view .image-placeholder').waitFor();
      await editor.click('#extension-save');
      await tool.waitFor();
    }finally{
      if(!editor.isClosed())await editor.close();
    }
    const start=async()=>{
      assert.deepEqual(await open(tool),['Edit Template','Properties','Remove from Tools']);
      const remove=item('Remove from Tools');
      assert.equal(await remove.evaluate(b=>getComputedStyle(b).color),'rgb(190, 53, 68)');
      await remove.click();await p.locator('#panel[open]').waitFor();
      assert.ok((await p.innerText('#details')).includes(label));
      assert.equal(await p.locator('#panel-actions [data-close]:focus').count(),1);
      assert.equal(await p.locator('#panel-actions button.danger').innerText(),'Remove');
    };
    await start();await press('Escape');await tool.waitFor();record('escape');
    await start();await click('#panel-actions [data-close]');await tool.waitFor();record('cancel');
    await start();await click('#panel-actions button.danger');await tool.waitFor({state:'detached'});
    assert.deepEqual(await open(p.locator('[data-tag="tag-sim"]').first()),['Edit Template','Properties']);
    await dismiss();record('remove custom only');
  });
  await run('Tools and Extension menus',async()=>{
    await fixture('Extension menus',false);await click('#tools-tab');
    const tool=id=>p.locator('[data-tag="'+id+'"]').first();
    assert.equal(await p.locator('#toolbox-list [data-tag^="group-"], #toolbox-list [aria-label="New Group"]').count(),0);
    assert.doesNotMatch(await p.innerText('#toolbox-list'),/Tag Groups|OTA Design/);
    assert.equal(await p.evaluate(()=>'addGroup' in window.adcNotebook),false);
    record('no default groups');
    assert.deepEqual(await open(tool('tag-sim')),['Edit Template','Properties']);
    await item('Properties').click();
    await p.locator('#details .sim-palette button').first().waitFor();
    await press('Escape');record('extension properties');
    await openLegacySimulation(p);
    const extension=await open(p.locator('#doc-view .ic-record > .tag-gutter').last());
    assert.ok(!extension.includes('Extension Properties')&&!extension.includes('Change Type')&&!extension.some(x=>x.startsWith('Edit ')));
    await lastDelete(extension);
    await dismiss();record('extension Tag');
  });
  await run('Tools and slash ignore legacy Tag Groups and preserve preferences',async()=>{
    const root=await p.evaluate(async()=>(await window.adcNotebook.getState()).libraryRoot);
    const prefs={
      ['adc:'+root+':groups']:JSON.stringify([{name:'Legacy bundle',color:'#3674cc',items:[{type:'sim',fields:{Module:'OTA'}}]}]),
      ['adc:'+root+':extension-names']:JSON.stringify(['Existing extension'])
    };
    const previous=await p.evaluate(prefs=>{
      const old=Object.keys(prefs).map(key=>[key,localStorage.getItem(key)]);
      for(const [key,value] of Object.entries(prefs))localStorage.setItem(key,value);
      return old;
    },prefs);
    const reload=async()=>{
      await p.reload();
      await p.waitForFunction(()=>typeof window.__adcnRenderFromMain==='function'&&document.querySelector('#toolbox-list [data-tag]'));
    };
    try{
      await reload();
      await fixture('Legacy preferences',false);await click('#tools-tab');
      const check=async selector=>{
        const box=p.locator(selector);
        await box.locator('[data-tag="tag-sim"]').waitFor();
        assert.equal(await box.locator('[data-tag="extension-0"]').textContent(),'Existing extension');
        assert.equal(await box.locator('[data-tag^="group-"]').count(),0);
        assert.doesNotMatch(await box.innerText(),/Tag Groups|Legacy bundle/);
        record(selector);
      };
      await check('#toolbox-list');
      await p.locator('#doc-view .paragraph textarea').first().focus();await press('Home');await press('/');
      await check('#quick-tags');
      await p.fill('#quick-tags input','Legacy bundle');
      assert.equal(await p.locator('#quick-tags [data-tag]').count(),0);
      await press('Tab');
      for(const [key,value] of Object.entries(prefs))assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),value);
    }finally{
      await p.evaluate(old=>{
        for(const [key,value] of old)if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);
      },previous);
      await reload();
    }
  });
};
