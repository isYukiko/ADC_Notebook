const assert=require('node:assert/strict');

module.exports=async function({p,click,tick,press,fixture,run,check,record,center}){
  await run('edit both sides of a folded subtree',async()=>{
    await fixture('Fold boundaries',false);
    await p.evaluate(async()=>{
      const a=window.adcNotebook,root=(await a.getState()).sections[0].id;
      async function heading(parentSectionId,level,titleText){
        const r=await a.insertSection({parentSectionId,level,titleText});
        return r.state.sections.find(s=>s.titleText===titleText).id;
      }
      await a.insertParagraph(root,'Intro\n'.repeat(65));
      await a.insertParagraph(root,'Before');
      const branch=await heading(root,2,'Branch');
      await a.insertParagraph(branch,'Hidden body');
      await a.insertParagraph(await heading(branch,3,'Child'),'Hidden child');
      const next=await heading(root,2,'Next');
      await a.insertParagraph(next,'Remove me');
      await a.insertParagraph(next,'Tail\n'.repeat(65));
      await window.__adcnRenderFromMain();
    });
    await tick(300);
    const cards=p.locator('#doc-view .adcn-section-card');
    const branch=cards.nth(1),child=cards.nth(2),next=cards.nth(3);
    const toggle=branch.locator('.adcn-title-preview .adcn-section-num');
    const snapshot=()=>p.evaluate(async()=>(await window.adcNotebook.getState()).sections.map(
      s=>({id:s.id,title:s.titleText,blocks:s.blocks.map(b=>[b.id,b.text])})));
    const original=await snapshot();
    const block=id=>p.locator('#doc-view [data-block="'+id+'"]');
    const before=block(original[0].blocks.at(-1)[0]),target=block(original[3].blocks[0][0]);
    async function verify(expected,folded=true){
      assert.deepEqual(await snapshot(),expected);
      assert.equal(await toggle.getAttribute('aria-expanded'),String(!folded));
      assert.equal(await branch.locator('.paragraph').isVisible(),!folded);
      assert.equal(await child.isVisible(),!folded);
      assert.ok(await next.isVisible());
    }

    await center(toggle);
    assert.ok(await p.locator('#pane-center').evaluate(n=>n.scrollTop>250));
    await check('fold branch',branch,()=>toggle.click());
    await verify(original);
    // The last paragraph above the branch survives every insertion replay.
    await before.locator('.tag-gutter').click();await tick(150);
    const inserted=structuredClone(original);
    for(const key of ['Alt+Enter','Control+z','Control+y']){
      await check('before fold '+key,before,()=>p.keyboard.press(key));
      if(key==='Alt+Enter'){
        const id=await cards.first().locator('.paragraph:has(textarea:focus)').getAttribute('data-block');
        assert.ok(id);
        inserted[0].blocks.push([id,'']);
      }
      const undo=key==='Control+z';
      await verify(undo?original:inserted);
      if(undo)assert.ok(await before.evaluate(n=>n.classList.contains('picked')));
      else assert.equal(await block(inserted[0].blocks.at(-1)[0]).locator('textarea:focus').inputValue(),'');
    }

    // The following heading stays put when its first paragraph disappears.
    await center(next.locator('.adcn-title-preview'));
    await target.locator('.tag-gutter').click();await tick(150);
    const deleted=structuredClone(inserted);
    deleted[3].blocks.shift();
    for(const key of ['Delete','Control+z','Control+y']){
      await check('after fold '+key,next,()=>p.keyboard.press(key));
      const undo=key==='Control+z';
      await verify(undo?inserted:deleted);
      assert.equal(await target.count(),Number(undo));
      assert.ok(await (undo?target:next).evaluate(n=>n.classList.contains('picked')));
    }
    await check('reopen branch',branch,()=>toggle.click());
    await verify(deleted,false);
    assert.equal(await child.locator('textarea').inputValue(),'Hidden child');

    // Insert directly into the closed branch. The new field must be visible
    // without moving the heading. Undo must leave the original children intact.
    await center(toggle);
    await toggle.click();
    await branch.locator(':scope > .tag-gutter').click();
    await check('insert in closed branch',branch,()=>press('Alt+Enter'));
    const field=child.locator('.paragraph').last().locator('textarea');
    const appended=structuredClone(deleted);
    const id=await child.locator('.paragraph').last().getAttribute('data-block');
    assert.ok(id);
    appended[2].blocks.push([id,'']);
    await verify(appended,false);
    assert.ok(await field.evaluate(n=>document.activeElement===n && !n.value));
    assert.ok(await child.isVisible());
    await check('undo inside branch',branch,()=>press('Control+z'));
    await verify(deleted,false);
    await check('redo inside branch',branch,()=>press('Control+y'));
    await verify(appended,false);
    await check('restore before delete',branch,()=>press('Control+z'));
    await verify(deleted,false);

    // Deleting the collapsed heading removes the entire subtree. Anchor on
    // the surviving paragraph above it, including the confirmation dialog.
    await toggle.click();
    await branch.locator(':scope > .tag-gutter').click();
    const removed=deleted.filter((_,i)=>i===0||i===3);
    const survivor=block(deleted[0].blocks.at(-1)[0]);
    for(const key of ['Delete','Control+z','Control+y']){
      await check('closed subtree '+key,survivor,async()=>{
        await press(key);
        if(key==='Delete')await click('#confirm-delete');
      });
      assert.deepEqual(await snapshot(),key==='Control+z'?deleted:removed);
    }
  });
};
