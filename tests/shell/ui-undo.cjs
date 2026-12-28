const assert=require('node:assert/strict');

module.exports=async function({p,click,tick,press,fixture,run,record}){
  async function buttons(label,undo,redo){
    record(label);
    assert.deepEqual(await p.locator('#btn-undo,#btn-redo').evaluateAll(rows=>rows.map(b=>!b.disabled)),[undo,redo],label);
  }
  await run('Undo and Redo follow the editable document',async()=>{
    await p.evaluate(async()=>{
      await window.adcNotebook.createDocument('Undo empty');
      await window.__adcnRenderFromMain();
    });
    await tick();
    if(await p.locator('#adcn[data-browse]').count())await click('#btn-browse');
    await buttons('empty',false,false);
    await click('#tools-tab');await click('#toolbox-list [data-tag="tag-paragraph"]');
    await p.locator('#doc-view .paragraph textarea').waitFor();
    await buttons('insert',true,false);
    await click('#btn-undo');
    await p.locator('#doc-view .empty-sheet').waitFor();
    await buttons('undo last edit',false,true);
    await click('#btn-redo');await buttons('redo',true,false);
    await click('#btn-browse');await buttons('browse',false,false);
    await click('#btn-browse');await buttons('resume',true,false);
  });

  await run('Pending text and local cell edits above a blocked paired cut',async()=>{
    await fixture('Undo source',true);
    await p.evaluate(async()=>{
      const a=window.adcNotebook,s=await a.getState(),id=s.sections[0].blocks[0].id;
      await a.edit({action:'collectTags',ids:[id],cut:true});
      await a.createDocument('Undo destination');
      const paste=await a.edit({action:'pasteTags'});
      if(!paste.ok)throw Error(paste.message);
      await a.updateBlockInlineText(id,'body','newer edit');
      await a.openDocument(s.activeDocumentId);
      await window.__adcnRenderFromMain();
    });
    await tick();await buttons('paired cut blocked',false,false);
    await click('#doc-view .paragraph > .tag-gutter');await press('Enter');await press('End');await press('x');
    await buttons('draft',true,false);
    await click('#btn-undo');await buttons('back to paired cut',false,true);
    assert.equal(await p.locator('#doc-view .paragraph textarea').first().inputValue(),'beta');
    await p.locator('.adcn-table [data-address="0:1"]').first().dblclick();
    await press('End');await press('3');await buttons('cell',true,false);
    await click('#btn-undo');await buttons('local undo',false,true);
    assert.equal(await p.inputValue('.adcn-table-cell-input:focus'),'12');
    await click('#btn-redo');await buttons('local redo',true,false);
    assert.equal(await p.inputValue('.adcn-table-cell-input:focus'),'123');
    await p.evaluate(()=>window.__adcnFlushDrafts());
    await click('#btn-undo');await buttons('local undo after flush',false,true);
    await press('Escape');
  });
};
