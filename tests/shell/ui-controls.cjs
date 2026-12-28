const assert=require('node:assert/strict');

module.exports=async function({p,click,tick,press,fixture,run,record}){
  const tool='[data-tag="tag-paragraph"]';
  const chip=async(selector,count)=>{
    const colors=p.locator(selector+' button');
    assert.equal(await colors.count(),count);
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
    await click('#rule-colors button:nth-child(2)');await chip('#rule-colors',6);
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
    await select(1);await p.locator('#ink').click({button:'right'});await chip('#paint-options',11);await press('Escape');
    await click('#tools-tab');
    const item=p.locator('#toolbox-list '+tool);
    assert.ok(await item.evaluate(n=>!n.disabled&&n.draggable&&n.title.includes('Drag to insert')&&getComputedStyle(n).borderTopStyle==='dashed'));
    await item.click();await tick();
    assert.equal(await p.locator('#doc-view .paragraph').count(),3);
    assert.equal(await p.locator('.editor-mode:visible').innerText(),'Editing');
    await press('Escape');await click('#tools-tab');
    assert.ok(!(await item.getAttribute('title')).includes('Drag to insert'));
    record('drag only while editing');
    await p.locator('[data-tag="group-0"]').click({button:'right'});
    await click('#adcn-context-menu button:has-text("Edit")');
    assert.equal(await p.locator('#details input[type=color]').count(),0);
    const original=await p.inputValue('#group-color');
    assert.match(original,/^#[0-9a-f]{6}$/i);
    await click('#details .sim-palette button[data-color="#ff0000"]');
    await chip('#details .sim-palette',11);
    assert.equal(await p.inputValue('#group-color'),'#ff0000');
    await press('Escape');await click('#tools-tab');
    await p.locator('[data-tag="group-0"]').click({button:'right'});
    await click('#adcn-context-menu button:has-text("Edit")');
    assert.equal(await p.inputValue('#group-color'),original);await press('Escape');record('custom color remains on cancel');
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
    await click('#toolbox-list .extension-create[aria-label="新建扩展"]');
    await p.fill('#extension-name','Simulation');await press('Enter');
    assert.equal(await p.innerText('#details small'),'此名称已被使用。');
    await press('Escape');record('duplicate extension');
    await click('[data-tag="tag-sim"]');await click('form.simulation-panel .sim-field-head');
    await click('.sim-settings .sim-palette button:nth-child(2)');await chip('.sim-settings .sim-palette',11);
    assert.deepEqual(await p.locator('.sim-tag-actions button').allTextContents(),['添加到 TagLib','保存标签']);
    assert.equal(await p.getAttribute('.sim-lib-sort','aria-label'),'排序 TagLib');
    await p.fill('#sim-name','Modified');
    await click('#panel-actions [data-close]');
    const prompt=p.locator('.extension-confirm[open]');
    assert.equal(await prompt.locator('button:focus').innerText(),'继续编辑');
    assert.equal(await prompt.locator('button.danger').innerText(),'放弃更改');
    assert.equal(await prompt.locator('button.danger').evaluate(b=>getComputedStyle(b).color),'rgb(180, 35, 54)');
    await press('Enter');assert.equal(await p.inputValue('#sim-name'),'Modified');
    await click('#panel-actions [data-close]');await click('.extension-confirm[open] button.danger');
    record('safe default and discard');
    await click('#doc-view .paragraph > .tag-gutter');await press('Control+a');await press('Delete');
    assert.equal(await p.innerText('#panel h2'),'删除全部标签？');
    assert.match(await p.innerText('#details'),/全部标题和内容/);
    await press('Escape');await language('语言','English');record('delete all');
  });
};
