const assert=require('node:assert/strict');

module.exports=async function({p,click,tick,press,fixture,run,record}){
  const menu=p.locator('#adcn-context-menu');
  const menuSwitch=async(item,state)=>{
    const info=await item.evaluate(button=>{
      const style=getComputedStyle(button,'::after');
      return [button.getAttribute('aria-checked'),style.width,style.height,style.backgroundPositionX.split(',')[0]];
    });
    assert.deepEqual(info,[state,'30px','17px',{false:'2px',mixed:'50%',true:'15px'}[state]]);
  };
  async function radioRows(container){
    const items=container.locator('[role=menuitemradio]');
    await items.first().waitFor();
    const states=await items.evaluateAll(rows=>rows.map(item=>({
      on:item.getAttribute('aria-checked')==='true',
      ink:getComputedStyle(item,'::after').backgroundColor!=='rgba(0, 0, 0, 0)',
      masked:getComputedStyle(item,'::after').maskImage!=='none'
    })));
    assert.ok(states.length>=2&&states.filter(s=>s.on).length===1);
    assert.ok(states.every(s=>s.masked&&s.ink===s.on),JSON.stringify(states));
  }
  await run('Single choice menus and Equation Auto Wrap',async()=>{
    for(const selector of ['#project-sort','#doc-sort']){
      await click(selector);await radioRows(menu);await press('Escape');record(selector);
    }
    await click('#settings');
    const wrap=menu.locator('.control-switch[role=menuitemcheckbox]');
    const initial=await wrap.getAttribute('aria-checked');
    await menuSwitch(wrap,initial);
    await menu.getByText('Language',{exact:true}).hover();
    await radioRows(menu);record('language');
    await wrap.click();await tick();await click('#settings');
    assert.notEqual(await wrap.getAttribute('aria-checked'),initial);
    await wrap.click();await tick();record('global toggle');
  });

  async function switches(scope,expected){
    const entries=await p.locator(scope+' input[type=checkbox]:visible').evaluateAll(inputs=>inputs.map(input=>{
      const box=input.getBoundingClientRect(),label=input.closest('label').getBoundingClientRect();
      return {id:input.id,role:input.role,width:box.width,height:box.height,gap:label.right-box.right};
    }));
    assert.equal(entries.length,expected,scope+' '+JSON.stringify(entries));
    assert.ok(entries.every(n=>n.role==='switch'&&n.width===30&&n.height===17&&Math.abs(n.gap)<1),JSON.stringify(entries));
  }
  await run('Properties switches and dependent options',async()=>{
    await fixture('Switch properties',true);
    await p.evaluate(async()=>{
      const a=window.adcNotebook,section=(await a.getState()).sections[0].id;
      const canvas=document.createElement('canvas');
      const image=await new Promise(resolve=>canvas.toBlob(resolve));
      await a.pasteImage(section,0,new Uint8Array(await image.arrayBuffer()));
      await a.insertMathBlock(section,'A=B');
      await a.edit({action:'code',section,language:'python',code:'print(42)'});
      await window.__adcnRenderFromMain();
    });
    for(const [kind,count] of [['table',4],['image',4],['code',1],['math',1]]){
      await click('#doc-view .adcn-block-item.'+kind+' > .tag-gutter');
      await switches('#properties',count);
      if(count===4){
        assert.ok(await p.isDisabled('#number-figure'));
        await p.locator('label:has(#show-labels)').click({position:{x:8,y:10}});await tick(180);
        assert.ok(await p.isEnabled('#number-figure')&&await p.isChecked('#number-figure'));
        await click('#show-labels');await tick(150);
        assert.ok(await p.isDisabled('#number-figure')&&!await p.isChecked('#number-figure'));
        assert.ok(await p.isChecked('#size-protect')&&await p.isDisabled('#size-width'));
        await click('#size-protect');
        assert.ok(await p.isEnabled('#size-width'));
      }
      record(kind);
    }
    await press('Enter');
    await switches('.dialog-math-opts',1);
    await p.locator('#dialog-number').focus();await press('Space');
    assert.ok(await p.isChecked('#dialog-number'));record('equation dialog');
    await press('Escape');await press('Escape');
  });

  await run('Extension switches and TagLib order',async()=>{
    await fixture('Extension switches',false);
    await click('#tools-tab');await click('[data-tag="tag-sim"]');
    await click('.sim-lib-sort');
    await radioRows(p.locator('.sim-tag-menu'));record('TagLib');
    await click('.sim-tag-menu button:nth-child(2)');
    await click('form.simulation-panel .sim-field-head');
    await switches('.sim-settings',1);
    const allow=p.locator('#sim-allow-images');
    const was=await allow.isChecked();
    await click('#sim-allow-images');
    assert.notEqual(await allow.isChecked(),was);record('Allow Images');
    await click('#sim-allow-images');
    const field=p.locator('form.simulation-panel [data-allow-images=true] textarea').first();
    await field.dblclick();await tick();
    await field.evaluate(async el=>{
      const data=new DataTransfer(),canvas=document.createElement('canvas');
      const blob=await new Promise(resolve=>canvas.toBlob(resolve));
      data.items.add(new File([blob],'sample.png',{type:'image/png'}));
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    });
    await click('form.simulation-panel .sim-shot img');
    await switches('.sim-settings',1);
    assert.ok(!await allow.isVisible());
    const ratio=p.locator('.sim-image-controls input[role=switch]');
    assert.ok(await ratio.isChecked());
    await ratio.click();assert.ok(!await ratio.isChecked());record('Extension image');
    await click('#panel-actions .solid');
    await p.locator('form.simulation-panel').waitFor({state:'hidden'});
  });

  await run('Engineering Notation on mixed cells',async()=>{
    await fixture('Engineering controls',true);
    const cell=col=>p.locator('#doc-view .adcn-table [data-address="0:'+col+'"]');
    const toggle=async(source,expected)=>{
      if(source==='toolbar')await click('#cell-bar [data-tool=more]');
      else{
        await cell(1).click({button:'right'});
        await menu.locator('button').filter({hasText:/^More$/}).hover();
      }
      const item=menu.locator('.control-switch[role=menuitemcheckbox]').filter({hasText:'Engineering Notation'});
      await menuSwitch(item,expected);
      await item.click();await tick();
      record(source+' '+expected);
    };
    const styles=async expected=>{
      const state=await p.evaluate(()=>window.adcNotebook.getState());
      const table=state.sections[0].blocks.find(b=>b.kind==='table');
      assert.deepEqual(['0:0','0:1'].map(k=>!!table.cellStyles?.[k]?.engineering),expected);
    };
    await cell(1).click();
    await toggle('toolbar','false');await styles([false,true]);
    await cell(0).click({modifiers:['Shift']});
    for(const [enable,disable] of [['context','toolbar'],['toolbar','context']]){
      await toggle(enable,'mixed');await styles([true,true]);
      await toggle(disable,'true');await styles([false,false]);
      await press('Control+z');await styles([true,true]);
      await press('Control+z');await styles([false,true]);
      record('undo to mixed');
    }
  });

  await run('Tag filter checkboxes',async()=>{
    await fixture('Filter controls',true);
    await p.evaluate(async()=>{
      const api=window.adcNotebook;
      await api.insertMathBlock((await api.getState()).sections[0].id,'x');
      await window.__adcnRenderFromMain();
    });
    await click('#tag-filter');
    const choices=menu.locator('.tag-choice[role=menuitemcheckbox]');
    assert.equal(await choices.count(),2);
    for(const [kind,checked] of [['table',['table']],['math',['math','table']],['table',['math']],['math',[]]]){
      await click('.tag-choice[data-kind='+kind+']');
      const rows=await choices.evaluateAll(nodes=>nodes.map(n=>{
        const box=getComputedStyle(n,'::after');
        return {kind:n.dataset.kind,checked:n.getAttribute('aria-checked'),
          box:box.content!=='none'&&parseFloat(box.width)>0&&box.width===box.height,
          tick:box.backgroundImage!=='none',duplicate:!!n.querySelector('.check')||n.textContent.includes('✓')};
      }));
      assert.deepEqual(rows.filter(r=>r.checked==='true').map(r=>r.kind).sort(),checked);
      assert.ok(rows.every(r=>r.box&&!r.duplicate&&r.tick===(r.checked==='true')),JSON.stringify(rows));
      assert.equal(await p.locator('#doc-view .adcn-block-item:visible').count(),checked.length||5);
      record('filter '+(checked.join('+')||'clear'));
    }
    await press('Escape');
  });
};
