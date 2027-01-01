const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
module.exports=async function({p,app,dir,fixture,state,mode,pick,tick,press,click,run,record}){
  const label='Bench / Gain <A>';
  const tool=id=>p.locator('#toolbox-list [data-tag="'+id+'"]');
  const read=page=>page.evaluate(()=>window.adcNotebook.getState());
  const ids=s=>s.sections.flatMap(x=>[x.id,...x.blocks.map(b=>b.id)]);
  const kinds=s=>s.blocks.map(b=>b.kind);
  async function edit(id,templateName=label){
    await click('#tools-tab');
    const opened=app.waitForEvent('window',{timeout:7000});
    if(id){
      await tool(id).click({button:'right'});
      await p.locator('#adcn-context-menu').getByText('Edit Template',{exact:true}).click();
    }else{
      await click('.extension-create[aria-label="New Extension"]');
      await p.fill('#extension-name',templateName);await p.keyboard.press('Enter');
    }
    const c=await opened;
    c.setDefaultTimeout(4200);
    await c.waitForSelector('#extension-save');
    return c;
  }
  async function finish(c,save=true){
    await Promise.all([c.waitForEvent('close'),c.click(save?'#extension-save':'#extension-cancel')]);
    await tick(190);
  }
  await run('Shared basic tool policy in document and template',async()=>{
    await fixture('Tool policy',false);
    await pick(0);
    const basic=['Text','Math','Image','Table','Code','Annotation'];
    const check=async(page,template)=>{
      await page.click('#tools-tab');
      const ids=async selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(n=>n.dataset.tag));
      const tools=await ids('#toolbox-list [data-tag]');
      assert.deepEqual(tools.filter(id=>id.startsWith('sec-')),template?['sec-h2','sec-h3','sec-h4']:['sec-h1','sec-h2','sec-h3','sec-h4']);
      assert.equal(tools.includes('tag-sim'),!template);
      assert.ok(!tools.includes('tag-conclusion'));
      await page.click('#toolbox-list [data-tag="tag-paragraph"]');await tick(220);
      await page.keyboard.press('/');
      await page.waitForSelector('#quick-tags');
      assert.deepEqual(await ids('#quick-tags [data-tag]'),tools);
      await page.keyboard.press('Escape');await tick(120);
      await page.keyboard.press('Escape');await tick(120);
      const gutter=page.locator('#doc-view .paragraph > .tag-gutter').last();
      await gutter.click({button:'right'});
      const menu=page.locator('#adcn-context-menu'),flyout=menu.locator('.flyout:visible').first();
      await menu.getByText('Insert Tag',{exact:true}).hover();await flyout.waitFor();
      assert.deepEqual((await flyout.locator('button:visible').allTextContents()).slice(0,6),basic);
      await menu.getByText('Change Type',{exact:true}).hover();await tick(180);
      const changes=await flyout.locator('button:visible').allTextContents();
      assert.ok(!changes.includes('Field')&&changes.filter(s=>s==='Annotation').length===1);
      assert.equal(changes.includes('H1'),!template);
      await page.keyboard.press('Escape');await tick(100);
    };
    await check(p,false);
    const c=await edit(undefined,'Policy test');
    try{await check(c,true)}finally{await finish(c,false)}
    record('Tools, slash, context and heading levels');
  });
  await run('Main document Field insertion',async()=>{
    await fixture('Main fields',false);
    await pick(0);await click('#tools-tab');
    assert.equal(await tool('tag-conclusion').count(),0);
    await tool('tag-field').click();await tick(240);
    const cards=p.locator('#doc-view .field-card');
    assert.equal(await cards.count(),1);
    assert.equal(await mode(),'Selected');
    await press('Enter');assert.equal(await mode(),'Editing');
    await p.keyboard.insertText('ADC');await press('Escape');await tick(240);
    assert.equal(await cards.first().locator('textarea').inputValue(),'ADC');
    await click('#tools-tab');
    const a=await tool('tag-field').boundingBox(),b=await cards.first().boundingBox();
    await p.mouse.move(a.x+10,a.y+12);await p.mouse.down();
    await p.mouse.move(b.x+b.width*.85,b.y+b.height/2,{steps:14});await p.mouse.up();await tick(240);
    assert.equal(await cards.count(),2);assert.equal(await mode(),'Selected');
    await press('Escape');await press('Control+z');await tick(180);
    assert.equal(await cards.count(),1);
    await press('Control+y');await tick(180);
    assert.equal(await cards.count(),2);
    await press('Escape');await press('Escape');
    await click('#tools-tab');await tool('tag-paragraph').click();await tick(200);
    await press('/');await p.keyboard.type('annotation');await press('Enter');await tick(250);
    assert.equal(await cards.count(),3);assert.equal(await mode(),'Selected');
    record('Field tool, drag, undo, redo and slash');
  });
  await run('Field template, properties, columns and history',async()=>{
    await fixture('Field test',false);
    await pick(0);
    await p.locator('#properties #heading-level').waitFor();
    assert.equal(await p.locator('#properties #labels').count(),0);
    await click('#tools-tab');
    assert.equal(await tool('tag-field').count(),1);
    assert.equal(await tool('tag-conclusion').count(),0);
    const c=await edit(undefined,'Field example');
    try{
      for(const name of ['Module','Library','Process']){
        await c.click('#tools-tab');await c.click('[data-tag="tag-field"]');
        const node=c.locator('.field-card').last();
        await node.waitFor();await tick(100);
        assert.equal(await c.locator('.editor-mode:visible').innerText(),'Selected');
        await node.locator('.field-title').click();
        assert.equal(await c.locator('#properties #labels').count(),0);
        assert.deepEqual(await c.locator('#field-width option:not([hidden])').allTextContents(),['33%','50%','66%','100%']);
        await c.fill('#field-name',name);
        if(name==='Module'){
          assert.equal(await c.locator('#field-placeholder').count(),0);
          await c.locator('.field-colors button').first().click();
        }
        if(name==='Process')await c.fill('#field-default','TT');
        await c.waitForFunction(name=>Array.from(document.querySelectorAll('.field-title')).some(n=>n.textContent===name),name,{timeout:3400});
      }
      await c.selectOption('#field-width','100');
      await c.waitForFunction(()=>document.querySelectorAll('.field-card')[2]?.style.getPropertyValue('--field-width')==='100');
      await c.click('.field-card:last-child .field-title');await c.keyboard.press('Control+z');await c.waitForTimeout(260);
      assert.equal((await read(c)).sections[0].blocks[2].tags.field.width,50);
      await c.keyboard.press('Control+y');await c.waitForTimeout(260);
      await c.click('#tools-tab');
      const from=await c.locator('[data-tag="tag-field"]').boundingBox();
      const to=await c.locator('.field-card').first().boundingBox();
      await c.mouse.move(from.x+10,from.y+10);await c.mouse.down();
      await c.mouse.move(to.x+40,to.y+2,{steps:16});await c.waitForTimeout(100);await c.mouse.up();
      await c.waitForFunction(()=>document.querySelectorAll('.field-card').length===4);
      await c.keyboard.press('Control+z');
      await c.waitForFunction(()=>document.querySelectorAll('.field-card').length===3);
      await finish(c);
    }finally{if(!c.isClosed())await c.close()}
    await pick(0);await click('#tools-tab');
    await p.getByRole('button',{name:"Field example",exact:true}).click();await tick(300);
    const cards=p.locator('#doc-view .field-card');
    assert.deepEqual(await cards.locator('.field-title').allTextContents(),['Module','Library','Process']);
    const boxes=await cards.evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().toJSON()));
    assert.equal(boxes[0].y,boxes[1].y);
    assert.ok(boxes[1].x>=boxes[0].right&&boxes[2].y>=boxes[1].bottom&&boxes[2].width>boxes[0].width);
    assert.equal(await cards.first().locator('textarea').getAttribute('placeholder'),null);
    assert.equal(await cards.last().locator('textarea').inputValue(),'');
    await press('Control+z');assert.equal(await cards.count(),0);
    await press('Control+y');assert.equal(await cards.count(),3);
    const preview=cards.first().locator('.adcn-rich-preview');
    assert.equal(await preview.textContent(),'');
    await preview.click();await tick();assert.equal(await mode(),'Selected');
    assert.equal(await p.locator('#properties #labels').count(),0);
    assert.equal(await p.inputValue('#field-name'),'Module');
    await press('Enter');assert.equal(await mode(),'Editing');
    await p.keyboard.insertText('OTA');await press('Tab');
    assert.ok(await cards.nth(1).locator('textarea').evaluate(n=>n===document.activeElement));
    await press('Escape');assert.equal(await mode(),'Selected');
    await press('Escape');assert.equal(await mode(),'Idle');
    await press('Control+s');await tick(250);
    assert.equal(await cards.first().locator('textarea').inputValue(),'OTA');
    await cards.first().locator('.field-title').click();
    await press('Control+c');await press('Control+v');await tick(200);
    assert.equal(await cards.count(),4);
    await press('Control+z');await tick(200);assert.equal(await cards.count(),3);
    await click('#tools-tab');
    const again=await edit(await p.getByRole('button',{name:'Field example',exact:true}).getAttribute('data-tag'));
    try{
      const fields=(await read(again)).sections[0].blocks;
      assert.equal(fields[0].tags.field.color,'#c00000');
      assert.equal(fields[0].text,'');
      assert.equal(fields[2].tags.field.width,100);
      assert.equal(fields[2].tags.field.defaultValue,'TT');
    }finally{await finish(again,false)}
    record('Field');
  });
  await run('Extension templates: main tools, clean structure, independent tags',async()=>{
    await fixture('Template structure',false);
    const initial=await state(),c=await edit();
    try{
      assert.equal((await read(c)).sections.length,0);
      assert.equal(await c.locator('#toolbox-list [data-tag]').count(),9);
      assert.equal(await c.locator('[data-tag="tag-conclusion"]').count(),0);
      assert.deepEqual(await c.locator('#toolbox-list [data-tag^="sec-"]').allTextContents(),['H2','H3','H4']);
      assert.equal(await tool('sec-h1').count(),1);
      assert.equal(await c.locator('.sim-template,.extension-create').count(),0);
      await c.click('#extension-save');await c.waitForTimeout(100);
      assert.ok(!c.isClosed());
      const add=async id=>{
        await c.keyboard.press('Escape');await c.waitForTimeout(80);
        await c.click('#tools-tab');await c.click('#toolbox-list [data-tag="'+id+'"]');
        if(['tag-code','tag-table'].includes(id))await c.click('#panel-actions .solid');
        await c.waitForTimeout(155);
      };
      await add('sec-h2');await c.keyboard.type('Step Response');
      await add('tag-image');
      await c.keyboard.press('Control+c');await c.waitForTimeout(280);
      await c.keyboard.press('Control+v');
      await c.locator('.image-placeholder').nth(1).waitFor();
      await c.keyboard.press('Control+z');await c.waitForTimeout(140);
      assert.equal(await c.locator('.image-placeholder').count(),1);
      record('copy a selected placeholder as a tag');
      await add('tag-math');await add('tag-paragraph');
      await c.keyboard.type('private-text');
      await add('tag-code');await c.keyboard.type('private-code');
      await add('tag-table');await add('tag-field');
      assert.deepEqual(ids(await state()),ids(initial));
      await finish(c);
    }finally{if(!c.isClosed())await c.close()}
    const custom=p.getByRole('button',{name:label,exact:true});
    await custom.waitFor();
    const userTool=await custom.getAttribute('data-tag');
    const folder=path.join(dir,'library','extension-templates');
    const saved=fs.readdirSync(folder).map(f=>fs.readFileSync(path.join(folder,f),'utf8')).find(x=>x.includes('Step Response'));
    assert.ok(saved&&!saved.includes('private-'));
    record('blank structure + six content types');
    await pick(0);await click('#tools-tab');await custom.click();await tick(220);
    const first=await state(),part=first.sections[1];
    assert.equal(first.sections[0].blocks.length,1);
    assert.equal(part.titleText,'Step Response');assert.equal(part.level,2);
    assert.deepEqual(kinds(part),['image','math','paragraph','code','table','paragraph','paragraph','paragraph']);
    assert.equal(part.blocks[5].tags.field.name,'Annotation');
    assert.equal(part.blocks[6].text,'beta');
    assert.equal(part.blocks[0].imagePlaceholder,true);
    assert.equal(part.blocks[1].tex,'');assert.equal(part.blocks[2].text,'');
    assert.equal(part.blocks[4].rows.length,2);
    assert.equal(await mode(),'Selected');
    await press('Control+z');assert.deepEqual(ids(await state()),ids(initial));
    await press('Control+y');assert.deepEqual(ids(await state()),ids(first));
    record('middle insertion + one-step history');
    await p.locator('.empty-equation').first().dblclick();
    await p.fill('#tex','x=7');await press('Enter');
    assert.equal((await state()).sections[1].blocks[1].tex,'x=7');
    const file=path.join(dir,'small.png');
    await p.screenshot({path:file,clip:{x:120,y:144,width:48,height:36}});
    await app.evaluate(({dialog},file)=>{
      const original=dialog.showOpenDialog;
      dialog.showOpenDialog=async()=>{dialog.showOpenDialog=original;return {canceled:false,filePaths:[file]}};
    },file);
    await click('.image-placeholder button');await tick(220);
    const image=async()=>(await state()).sections[1].blocks[0];
    assert.equal((await image()).id,part.blocks[0].id);
    assert.ok(!(await image()).imagePlaceholder);
    await press('Control+z');assert.ok((await image()).imagePlaceholder);
    await press('Control+y');assert.ok(!(await image()).imagePlaceholder);
    record('fill equation and image in place');
    await press('Escape');await press('Escape');
    const again=await edit(userTool);
    assert.equal((await read(again)).canUndo,false);
    assert.equal((await read(again)).sections[0].blocks[1].tex,'');
    await finish(again,false);
    await click('#tools-tab');await custom.click();await tick(190);
    const second=await state();
    assert.equal(second.sections.length,3);
    assert.notEqual(second.sections[2].id,part.id);
    assert.equal(second.sections[2].blocks[0].imagePlaceholder,true);
    assert.equal(second.sections[1].blocks[1].tex,'x=7');
    record('reopen + independent reuse');
  });
  await run('Built-in template reset is scoped and requires confirmation',async()=>{
    await fixture('Template reset',false);
    const {createHash}=require('node:crypto');
    const folder=path.join(dir,'library','extension-templates');
    fs.mkdirSync(folder,{recursive:true});
    const key='Simulation',file=path.join(folder,createHash('sha256').update(key).digest('hex')+'.json');
    const saved=JSON.stringify({version:1,key,tags:[{kind:'heading',title:'My setup',level:2}]});
    fs.writeFileSync(file,saved);
    await pick(0);await click('#tools-tab');await tool('tag-sim').click();await tick(200);
    const original=(await state()).sections;
    assert.equal(original[1].titleText,'My setup');
    assert.equal(await p.locator('#extension-reset').count(),0);
    const draft=await edit('tag-sim');
    const child=await app.browserWindow(draft);
    await child.evaluate(w=>w.minimize());
    await p.waitForSelector('#template-dock');
    await p.click('#template-dock');
    await p.waitForSelector('#template-dock',{state:'detached'});
    assert.ok(await child.evaluate(w=>w.isVisible()&&!w.isMinimized()));
    assert.equal((await read(draft)).sections[0].titleText,'My setup');
    await child.evaluate(w=>w.minimize());
    await p.waitForSelector('#template-dock');
    await (await app.browserWindow(p)).evaluate(w=>w.close());
    await p.waitForSelector('#template-dock',{state:'detached'});
    assert.ok(await child.evaluate(w=>w.isVisible()&&!w.isMinimized()));
    await draft.click('#extension-reset');await draft.keyboard.press('Escape');
    assert.equal((await read(draft)).sections[0].titleText,'My setup');
    const reset=async page=>{
      await page.click('#extension-reset');
      await page.click('#panel-actions .danger');
      await page.waitForSelector('.field-card');
      assert.equal(fs.readFileSync(file,'utf8'),saved);
    };
    await reset(draft);
    await draft.keyboard.press('Control+z');await tick(200);
    assert.equal((await read(draft)).sections[0].titleText,'My setup');
    await draft.keyboard.press('Control+y');await draft.waitForSelector('.field-card');
    await finish(draft,false);
    const reopened=await edit('tag-sim');
    assert.equal((await read(reopened)).sections[0].titleText,'My setup');
    await reset(reopened);
    await finish(reopened);
    assert.ok(!fs.existsSync(file));
    assert.deepEqual((await state()).sections,original);
    const c=await edit('tag-sim');
    try{
      assert.equal((await read(c)).sections[0].titleText,'Testpath');
      assert.equal(await c.locator('.field-card').count(),13);
    }finally{await finish(c,false)}
    await pick(0);await click('#tools-tab');await tool('tag-sim').click();await tick(250);
    assert.equal(await p.locator('#doc-view .field-card').count(),13);
    await press('Control+z');await tick(200);
    assert.deepEqual((await state()).sections,original);
    record('cancel, reset, reopen, reinsert and undo');
  });
  await run('Field merge is unavailable from menu and keyboard',async()=>{
    await fixture('Field merge',false);
    await pick(0);await click('#tools-tab');await tool('tag-sim').click();await tick(250);
    const gutters=p.locator('#doc-view .field-card > .tag-gutter');
    await gutters.first().click();
    await gutters.nth(1).click({modifiers:['Control']});
    await gutters.first().click({button:'right'});
    const menu=p.locator('#adcn-context-menu');
    await menu.getByText('Delete Selected Tags',{exact:true}).waitFor();
    assert.equal(await menu.getByText('Merge Text Tags',{exact:true}).count(),0);
    await press('Escape');await press('Control+m');await tick(150);
    assert.equal(await gutters.count(),13);
    record('merge blocked');
  });
  await run('Annotation files, filter and search',async()=>{
    await fixture('Annotation files',true);
    await pick(0);await click('#tools-tab');await tool('tag-sim').click();await tick(250);
    const cards=p.locator('#doc-view .field-card:visible'),count=await cards.count();
    assert.ok(count>1);
    await click('#files-tab');
    const entries=p.locator('#files-list .file-entry[data-kind=field]:visible');
    assert.equal(await entries.count(),count);
    assert.match(await entries.first().innerText(),/Annotation 1.*Module/);
    await click('#tag-filter');
    await click('.tag-choice[data-kind=field]');await press('Escape');
    assert.equal(await p.locator('#doc-view .adcn-block-item:visible').count(),count);
    assert.equal(await cards.count(),count);
    assert.equal(await p.locator('#files-list .file-entry:visible').count(),count);
    await click('#tag-filter');await click('.tag-choice[data-kind=field]');await press('Escape');
    await entries.first().click();await tick(180);
    assert.ok(await p.locator('#doc-view .field-card.picked').count());
    await press('Control+f');await p.fill('#find-q','Module');await tick(300);
    assert.equal(await p.locator('#find-count').innerText(),'1 / 1');
    assert.ok(await p.locator('#find-one').isDisabled()&&await p.locator('#find-all').isDisabled());
    await p.fill('#find-q','alpha');await tick(300);
    assert.ok(await p.locator('#find-one').isEnabled());
    await press('Escape');
    assert.ok((await p.evaluate(()=>window.adcNotebook.search('Testbench Path'))).length);
    record('annotation');
  });
  await run('Field default hint and explicit fill',async()=>{
    await fixture('Default hints',false);
    await pick(0);await click('#tools-tab');await tool('tag-sim').click();await tick(250);
    const card=p.locator('#doc-view .field-card').first(),preview=card.locator('.adcn-rich-preview');
    const input=card.locator('textarea'),fill=card.locator('.field-default-action');
    assert.equal(await input.inputValue(),'');
    assert.match(await preview.evaluate(n=>getComputedStyle(n,'::after').content),/OTA/);
    await preview.dblclick();await tick(120);
    assert.equal(await input.inputValue(),'');
    await fill.click();await tick(180);
    assert.equal(await input.inputValue(),'OTA');
    await press('Escape');await tick(180);
    await preview.dblclick();await tick(120);
    assert.equal(await input.inputValue(),'OTA');
    assert.equal(await fill.isVisible(),false);
    await press('Control+a');await p.keyboard.insertText('Custom');await press('Escape');await tick(200);
    await preview.dblclick();await tick(100);
    assert.equal(await input.inputValue(),'Custom');
    await press('Escape');await press('Escape');
    record('empty, fill and re-edit');
  });
  await run('Field fixed height across editing and multiline preview',async()=>{
    await fixture('Field height',false);
    await pick(0);await click('#tools-tab');await tool('tag-meeting').click();await tick(250);
    const cards=p.locator('#doc-view .field-card'),status=cards.last();
    const preview=status.locator('.adcn-rich-preview'),input=status.locator('textarea');
    const height=async()=>cards.evaluateAll(ns=>[...new Set(ns.map(n=>n.getBoundingClientRect().height))]);
    const baseline=await height();
    assert.equal(baseline.length,1);
    assert.equal(await preview.evaluate(n=>getComputedStyle(n).textOverflow),'ellipsis');
    await preview.dblclick();await tick(100);
    assert.deepEqual(await height(),baseline);
    await p.keyboard.insertText('Open\nIn Progress\nDone');await tick(150);
    assert.deepEqual(await height(),baseline);
    assert.ok(await input.evaluate(n=>n.scrollHeight>n.clientHeight));
    await press('Escape');await tick(200);
    assert.deepEqual(await height(),baseline);
    assert.ok(await preview.evaluate(n=>n.scrollHeight>n.clientHeight));
    record('Field height');
  });
  await run('Field horizontal drag markers and order',async()=>{
    await fixture('Horizontal fields',false);
    await pick(0);
    const c=await edit('tag-sim');
    try{
      const cards=c.locator('#doc-view .field-card'),titles=cards.locator('.field-title');
      const drag=async(source,index,fraction,side)=>{
        const a=await source.boundingBox(),b=await cards.nth(index).boundingBox();
        await c.mouse.move(a.x+a.width/2,a.y+a.height/2);await c.mouse.down();
        await c.mouse.move(b.x+b.width*fraction,b.y+b.height/2,{steps:15});await tick(80);
        const mark=c.locator('.field-card[data-drop="'+side+'"]');
        await mark.waitFor({timeout:1500});
        assert.ok(await mark.evaluate(n=>{
          const style=getComputedStyle(n,'::after');
          return style.width==='3px'&&parseFloat(style.height)>40;
        }));
        await c.mouse.up();await tick(250);
      };
      await drag(cards.first().locator('.tag-gutter'),1,.85,'right');
      assert.deepEqual((await titles.allTextContents()).slice(0,2),['Library','Module']);
      await drag(cards.nth(1).locator('.tag-gutter'),0,.15,'left');
      assert.deepEqual((await titles.allTextContents()).slice(0,2),['Module','Library']);
      await c.click('#tools-tab');
      await drag(c.locator('[data-tag="tag-field"]'),1,.15,'left');
      assert.deepEqual((await titles.allTextContents()).slice(0,3),['Module','Annotation','Library']);
      await c.keyboard.press('Control+z');await tick(200);
      assert.deepEqual((await titles.allTextContents()).slice(0,2),['Module','Library']);
    }finally{await c.mouse.up();await finish(c,false)}
    await click('#tools-tab');await tool('tag-meeting').click();await tick(250);
    const cards=p.locator('#doc-view .field-card');
    await cards.last().scrollIntoViewIfNeeded();
    const source=await cards.last().locator('.tag-gutter').boundingBox();
    const middle=await cards.nth(7).boundingBox();
    await p.mouse.move(source.x+4,source.y+30);await p.mouse.down();
    await p.mouse.move(middle.x-6,middle.y+middle.height/2,{steps:12});await tick(60);
    assert.equal(await cards.nth(7).getAttribute('data-drop'),'left');
    await p.mouse.up();await tick(220);
    assert.deepEqual((await cards.locator('.field-title').allTextContents()).slice(-3),['Owner','Status','Due Date']);
    record('left, right, insert, undo, three-column gap');
  });
  await run('Meeting template editor',async()=>{
    await fixture('Meeting editor',false);
    await pick(0);
    const c=await edit('tag-meeting');
    try{
      assert.deepEqual((await read(c)).sections.map(s=>s.titleText),['Meeting','Discussion & Decisions','Action Items']);
      assert.equal(await c.locator('#extension-reset').count(),1);
      assert.equal(await c.locator('[data-tag="tag-meeting"]').count(),0);
    }finally{await finish(c,false)}
    record('Meeting template');
  });
  await run('Built-in Field layouts and replay',async()=>{
    await fixture('Built-in fields',false);
    const initial=ids(await state());
    for(const [id,count,first] of [['sim',13,'Module'],['spec',16,'Module'],['debug',15,'Issue'],['layout',7,'Overview'],['meeting',9,'Topic']]){
      await pick(0);await click('#tools-tab');await tool('tag-'+id).click();await tick(250);
      const cards=p.locator('#doc-view .field-card');
      assert.equal(await cards.count(),count);
      assert.equal(await cards.evaluateAll(ns=>new Set(ns.map(n=>n.getBoundingClientRect().height)).size),1);
      assert.equal(await cards.first().locator('.field-title').textContent(),first);
      if(id==='meeting'){
        assert.equal(await tool('tag-meeting').getAttribute('data-extension-icon'),'Meeting');
        assert.deepEqual(await cards.locator('.field-title').allTextContents(),
          ['Topic','Date','Participants','Relative File','Decisions','Question','Owner','Due Date','Status']);
        const rects=await cards.evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().top));
        assert.equal(rects[6],rects[7]);assert.equal(rects[7],rects[8]);
      }
      if(id==='sim'||id==='spec'){
        const rects=await cards.evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().toJSON()));
        assert.equal(rects[0].top,rects[1].top);
        assert.equal(rects[6].top,rects[7].top);
        if(id==='sim'){
          assert.equal(rects[7].top,rects[8].top);
          assert.equal(await cards.nth(3).locator('.adcn-rich-preview').getAttribute('data-default-value'),'maestro');
          assert.equal(await cards.nth(6).locator('textarea').inputValue(),'');
        }else assert.equal(rects[2].top,rects[3].top);
      }
      await press('Control+z');await tick(150);assert.deepEqual(ids(await state()),initial);
      await press('Control+y');await tick(150);assert.equal(await cards.count(),count);
      await press('Control+z');await tick(150);assert.deepEqual(ids(await state()),initial);
      record('built-in '+id);
    }
  });
  await run('Extension templates: edit built-in, drag to gap, keep legacy records',async()=>{
    await fixture('Built-in extension',false);await click('#tools-tab');
    for(const id of ['tag-sim','tag-spec','tag-debug','tag-layout'])await tool(id).waitFor();
    assert.equal(await p.locator('#toolbox-list [data-tag^="group-"]').count(),0);
    const child=await edit('tag-spec');
    const input=child.locator('.adcn-title-preview').first();
    await input.dblclick();await child.keyboard.press('Control+a');await child.keyboard.type('New limits');
    await finish(child);
    await click('#tools-tab');
    const source=await tool('tag-spec').boundingBox(),target=await p.locator('#doc-view .paragraph').nth(1).boundingBox();
    await p.mouse.move(source.x+10,source.y+12);await p.mouse.down();
    await p.mouse.move(target.x+60,target.y+2,{steps:18});await tick(90);await p.mouse.up();await tick(230);
    const doc=await state();
    assert.equal(doc.sections[1].titleText,'New limits');
    assert.deepEqual(doc.sections.map(x=>x.level),[1,2,2,3]);
    assert.deepEqual(doc.sections[0].blocks.map(b=>b.text),['alpha']);
    assert.ok(!doc.sections.some(s=>s.blocks.some(b=>b.record)));
    await press('Control+z');assert.equal((await state()).sections.length,1);
    record('four built-ins + drag');
    await require('./legacy-simulation.cjs')(p);
    const row=p.locator('#doc-view .ic-record').last();
    const summary=row.locator('.ade-summary');
    await summary.locator('img').waitFor({timeout:4000});
    assert.match(await summary.innerText(),/ADC old/);
    assert.match(await summary.innerText(),/CL=2p/);
    await row.locator('strong').dblclick();await press('Enter');
    assert.equal(await p.locator('dialog[open],.ic-record textarea').count(),0);
    await row.locator('.extension-fold').click();assert.ok(!await summary.isVisible());
    await row.locator('.extension-fold').click();assert.ok(await summary.isVisible());
    assert.equal((await state()).sections[0].blocks.at(-1).record.fields.Module,'ADC old');
    const legacy=(await state()).sections[0].blocks.at(-1);
    const blocked=await p.evaluate(async block=>{
      const api=window.adcNotebook,section=(await api.getState()).sections[0].id;
      return (await api.ic({action:'record',section,block,input:{type:'sim',fields:{Module:'overwrite'}}})).ok;
    },legacy.id);
    assert.equal(blocked,false);
    assert.deepEqual((await state()).sections[0].blocks.at(-1),legacy);
    await row.locator('.tag-gutter').click();await press('Control+z');await tick(180);
    assert.equal(await row.count(),0);
    await press('Control+y');await summary.locator('img').waitFor({timeout:4000});
    assert.deepEqual((await state()).sections[0].blocks.at(-1),legacy);
    record('legacy read-only fields, screenshot, fold and history');
  });
};
