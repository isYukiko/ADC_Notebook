const assert=require('node:assert/strict');

module.exports=async function({p,click,tick,press,fixture,run,record}){
  const tool='[data-tag="tag-paragraph"]';
  const chip=async(selector,count)=>{
    const colors=p.locator(selector+' button');
    assert.equal(await colors.count(),count);
    const layout=await colors.evaluateAll(nodes=>[new Set(nodes.map(n=>n.offsetLeft)).size,new Set(nodes.map(n=>n.offsetTop)).size]);
    assert.deepEqual(layout,[8,2]);
    assert.equal(await p.locator(selector).evaluate(n=>getComputedStyle(n).gap),'6px');
    assert.ok(await colors.evaluateAll(nodes=>nodes.every(n=>{
      const s=getComputedStyle(n);
      return s.borderRadius==='6px'&&s.borderWidth==='0px'&&s.boxShadow.includes('inset')&&
        Math.abs(n.offsetWidth-n.offsetHeight)<=1;
    })),selector);
    assert.equal(await p.locator(selector+' [data-color="#db2777"] + [data-color="#ea91a1"]').count(),1);
    assert.equal(await p.locator(selector+' [data-color="#4f46e5"]').count(),0);
    assert.equal(await colors.last().getAttribute('data-color'),'#000000');
    assert.equal(await p.locator(selector+' [data-color="#002060"]').count(),0);
    const current=p.locator(selector+' button[aria-pressed=true]');
    assert.equal(await current.count(),1);
    assert.ok(await current.evaluate(b=>getComputedStyle(b).outlineStyle==='solid'&&getComputedStyle(b,'::after').maskImage!=='none'));
    record(selector);
  };
  const mixedSize=async select=>{
    assert.deepEqual(await select.evaluate(s=>[s.value,s.selectedOptions[0]?.text,s.selectedOptions[0]?.disabled,s.selectedOptions[0]?.hidden]),['','—',true,true]);
  };

  await run('Cell size, border states and rule colors',async()=>{
    await fixture('Cell formatting feedback',true);
    const size=p.locator('#cell-bar select').first(),border='#cell-bar [data-tool=borders]';
    const check=async value=>{
      assert.equal(await p.getAttribute(border,'aria-pressed'),value);record('borders '+value);
    };
    await click('.adcn-table [data-address="0:0"]');
    await check('true');await size.selectOption('16');await tick(200);await click(border);
    await check('false');
    await p.locator('.adcn-table [data-address="0:1"]').click({modifiers:['Shift']});await tick();
    await mixedSize(size);await check('mixed');
    await click(border);await check('true');await click(border);await check('false');
    await press('Control+z');await check('true');await press('Control+z');await check('mixed');
    await size.selectOption('12');await tick(180);assert.equal(await size.inputValue(),'12');
    await click('#cell-bar [data-tool=more]');
    await click('#adcn-context-menu button:has-text("Conditional Formatting")');
    await click('#rule-colors button:nth-child(2)');await chip('#rule-colors',16);
    await press('Escape');
  });

  await run('Mixed text, editing hints and palette feedback',async()=>{
    await fixture('Editable tools',false);
    await click('#doc-view .paragraph > .tag-gutter');await press('Enter');
    const text=p.locator('#doc-view .paragraph textarea').first(),size=p.locator('#text-size');
    const select=async end=>{
      await text.evaluate((n,end)=>{n.focus();n.setSelectionRange(0,end);document.dispatchEvent(new Event('selectionchange'))},end);
      await tick();
    };
    await select(2);await size.selectOption('Larger');await tick(150);
    await select(5);await mixedSize(size);record('mixed text');
    await select(1);assert.equal(await size.inputValue(),'Larger');
    await p.locator('#ink').click({button:'right'});await click('#paint-options button:nth-child(2)');
    await select(1);await p.locator('#ink').click({button:'right'});await chip('#paint-options',16);await press('Escape');
    await click('#tools-tab');
    const item=p.locator('#toolbox-list '+tool);
    assert.ok(await item.evaluate(n=>!n.disabled&&n.draggable&&n.title.includes('Drag to insert')&&getComputedStyle(n).borderTopStyle==='dashed'));
    await item.click();await tick();
    assert.equal(await p.locator('#doc-view .paragraph').count(),3);
    assert.equal(await p.locator('.editor-mode:visible').innerText(),'Editing');
    await press('Escape');await click('#tools-tab');
    assert.ok(!(await item.getAttribute('title')).includes('Drag to insert'));
    record('drag only while editing');
    const extensionColor=async()=>{
      await p.locator('#toolbox-list [data-tag="tag-sim"]').click({button:'right'});
      await click('#adcn-context-menu button:has-text("Properties")');
      return p.locator('#details .extension-preview').evaluate(n=>n.style.getPropertyValue('--tone'));
    };
    const original=await extensionColor();
    assert.equal(await p.locator('#details input[type=color]').count(),0);
    assert.match(original,/^#[0-9a-f]{6}$/i);
    await click('#details .sim-palette button[data-color="#ff0000"]');
    await chip('#details .sim-palette',16);
    await p.locator('#extension-label').fill('Test Name');
    await click('.reset-extension-color');
    assert.equal(await p.inputValue('#extension-label'),'Test Name');
    assert.equal(await p.locator('.extension-preview').evaluate(n=>n.style.getPropertyValue('--tone')),original);
    record('reset color alone');await click('#details .sim-palette button[data-color="#ff0000"]');
    assert.equal(await p.locator('#details .sim-palette button[aria-pressed=true]').getAttribute('data-color'),'#ff0000');
    await press('Escape');await click('#tools-tab');
    assert.equal(await extensionColor(),original);await press('Escape');record('extension color remains on cancel');
  });

  await run('Property titles and localized confirmations',async()=>{
    await fixture('Confirmation labels',true);
    await click('.adcn-table [data-address="0:0"]');
    for(const title of ['Show Labels Above','Column Width','Row Height']){
      assert.ok(await p.getByText(title,{exact:true}).first().isVisible(),title);
    }
    record('property titles');
    async function language(label,next){
      await click('#settings');await p.getByText(label,{exact:true}).first().hover();
      await p.getByText(next,{exact:true}).first().click();await tick(200);
    }
    await language('Language','简体中文');await click('#tools-tab');
    assert.doesNotMatch(await p.innerText('#toolbox-list'),/标签组/);
    assert.equal(await p.locator('#toolbox-list [aria-label="新建标签组"]').count(),0);
    await click('#toolbox-list .extension-create[aria-label="新建扩展"]');
    await p.fill('#extension-name','Simulation');await press('Enter');
    assert.equal(await p.innerText('#details small'),'此名称已被使用。');
    await press('Escape');record('duplicate extension');
    await click('#doc-view .paragraph > .tag-gutter');await press('Control+a');await press('Delete');
    assert.equal(await p.innerText('#panel h2'),'删除全部标签？');
    assert.match(await p.innerText('#details'),/全部标题和内容/);
    await press('Escape');await language('语言','English');record('delete all');
  });
  await run('Tag palette defaults and overrides',async()=>{
    await fixture('Tag palette',false);await click('#tools-tab');
    const tones=()=>p.locator('#toolbox-list [data-tag]').evaluateAll(nodes=>Object.fromEntries(
      nodes.map(n=>[n.dataset.tag,getComputedStyle(n).getPropertyValue('--tone').trim().toLowerCase()])));
    const expected={
      'sec-h1':'#c00000','sec-h2':'#0070c0','sec-h3':'#00897b','sec-h4':'#f97316',
      'tag-paragraph':'#d9d9d9','tag-math':'#ea91a1','tag-image':'#00b0f0','tag-table':'#92d050',
      'tag-code':'#ffc000','tag-field':'#ff0000','tag-sim':'#0070c0','tag-spec':'#00b0f0',
      'tag-debug':'#ff0000','tag-layout':'#7030a0','tag-meeting':'#ffc000'
    };
    const check=async()=>{const actual=await tones();for(const [id,color] of Object.entries(expected))assert.equal(actual[id],color,id);};
    await check();record('15 default tones');
    await p.locator('#toolbox-list [data-tag="sec-h1"]').click({button:'right'});
    await chip('#paint-options',16);
    for(const [hex,ink] of [['#f97316','#172e51'],['#00b050','#172e51'],['#00b0f0','#172e51'],['#ea91a1','#172e51'],['#000000','white']]){
      assert.equal(await p.locator('#paint-options [data-color="'+hex+'"]').evaluate(n=>n.style.getPropertyValue('--tick-ink')),ink);
    }
    record('adaptive tick colors');await click('#paint-options [data-color="#ea91a1"]');
    const field=p.locator('#toolbox-list [data-tag="tag-field"]');
    await field.click({button:'right'});await click('#paint-options [data-color="#00897b"]');
    const box=await field.boundingBox();
    await p.mouse.move(box.x+15,box.y+10);await p.mouse.down();
    await p.mouse.move(box.x-55,box.y+10,{steps:5});await tick();
    assert.equal(await p.locator('.drag-label:visible > span').evaluate(n=>getComputedStyle(n).color),'rgb(0, 137, 123)');
    await press('Escape');await p.mouse.up();record('preview color');
    await field.click();await tick(300);
    assert.equal(await p.locator('#doc-view .field-card').last().evaluate(n=>n.style.getPropertyValue('--field-color')),'#00897b');
    await chip('.field-colors',16);record('annotation inherits color');
    expected['tag-field']='#00897b';
    await p.evaluate(()=>{
      const key=Object.keys(localStorage).find(k=>k.endsWith(':tool-sec-h1'));
      localStorage.setItem(key.replace(/sec-h1$/,'tag-paragraph'),JSON.stringify('#12AB34'));
    });
    await p.reload();await tick(500);await click('#tools-tab');
    expected['sec-h1']='#ea91a1';expected['tag-paragraph']='#12ab34';await check();record('saved overrides');

  });
};
