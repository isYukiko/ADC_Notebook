const assert=require('node:assert/strict');

module.exports=async function({p,click,tick,press,fixture,run,record}){
  const menu=p.locator('#adcn-context-menu');
  const focused=async node=>assert.ok(await node.evaluate(n=>n===document.activeElement));
  async function textMenu(field,box,key){
    const range=()=>field.evaluate(n=>[n===document.activeElement,n.selectionStart,n.selectionEnd,n.value]);
    await field.evaluate(n=>{n.focus();n.setSelectionRange(0,2)});
    const before=await range();
    await field.click({button:'right',position:{x:12,y:12}});await box.waitFor();
    await press('ArrowDown');await press('Delete');
    assert.equal(await box.locator('[data-key-active]').count(),1);
    await press(key);await box.waitFor({state:'hidden'});
    assert.deepEqual(await range(),before);record('text selection '+key);
  }

  await run('Menu dismissal and activation',async()=>{
    await fixture('Menu keys',false);
    await click('#settings');await press('ArrowDown');await press('ArrowRight');
    await menu.locator('.flyout button:focus').waitFor();
    await press('Shift+Tab');await menu.waitFor({state:'hidden'});
    await focused(p.locator('#settings'));record('submenu returns to trigger');
    const gutters=p.locator('#doc-view .paragraph > .tag-gutter');
    await gutters.first().click();await gutters.nth(1).click({modifiers:['Control']});
    await gutters.first().click({button:'right'});await menu.waitFor();
    await press('End');await press('Delete');await press('Tab');
    assert.ok(!await menu.isVisible());
    assert.equal(await p.locator('#doc-view .paragraph.picked').count(),2);
    await press('Escape');record('tag range');
    const field=p.locator('#doc-view .paragraph textarea').first();
    await textMenu(field,menu,'Tab');
    await field.click({button:'right'});await menu.waitFor();
    await press('Enter');assert.ok(await menu.isVisible());
    await press('End');await press('Enter');assert.ok(!await menu.isVisible());
    assert.deepEqual(await field.evaluate(n=>[n.selectionStart,n.selectionEnd]),[0,5]);
    await press('Escape');record('only marked command runs');
    await p.evaluate(async()=>{
      const a=window.adcNotebook,canvas=document.createElement('canvas');
      const blob=await new Promise(resolve=>canvas.toBlob(resolve));
      await a.pasteImage((await a.getState()).sections[0].id,0,new Uint8Array(await blob.arrayBuffer()));
      await window.__adcnRenderFromMain();
    });
    const img=p.locator('#doc-view .image img').first();
    await img.click();await press('Enter');
    await img.click({button:'right'});await menu.waitFor();
    await press('ArrowDown');await press('Shift+Tab');assert.ok(!await menu.isVisible());
    await focused(p.locator('#doc-view [data-cropping]'));await press('Escape');record('crop focus');
  });

};
