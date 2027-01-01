const assert=require('node:assert/strict');

// ADC_BOUNDARY=grid-size node tests/shell/p0.cjs --boundaries
module.exports=async function({p,tick,press,fixture,run,record,center}){
  const frame=p.locator('#doc-view .table .size-frame').first();
  const cell=(r,c)=>frame.locator('[data-address="'+r+':'+c+'"]');
  const near=(a,b,where)=>assert.ok(Math.abs(a-b)<=1,where+': '+a+' vs '+b);
  const box=n=>n.evaluate(el=>{
    const {right,bottom,width,height}=el.getBoundingClientRect();
    return {right,bottom,width,height,scroll:el.closest('.size-viewport').scrollLeft};
  });
  async function seed(label,R,C,axes=false,fixed=false){
    await fixture(label,false);
    await p.evaluate(async({R,C,axes,fixed})=>{
      const a=window.adcNotebook,section=(await a.getState()).sections[0].id;
      const data=Array(R).fill(Array(C).fill('0').join('\t')).join('\n');
      const res=await a.pasteExcelTable(section,data);
      if(!res.ok)throw Error(res.message);
      const b=res.state.sections[0].blocks.at(-1);
      const edit=async patch=>{
        const out=await a.edit({section,block:b.id,...patch});
        if(!out.ok)throw Error(out.message);
      };
      if(axes)await edit({action:'properties',tags:{...b.tags,showCoordinates:true}});
      if(fixed)await edit({action:'resize',size:{kind:'table',
        columnWidthsPx:Array(C).fill(84),rowHeightsPx:Array(R).fill(55)}});
      await window.__adcnRenderFromMain();
    },{R,C,axes,fixed});
    await tick(180);
  }
  async function zoom(z){
    await p.evaluate(async z=>{await window.adcNotebook.setZoom(z);await window.__adcnRenderFromMain()},z);
    await tick(180);
    assert.ok(Math.abs(await frame.evaluate(el=>el.currentCSSZoom)-z/100)<.001);
  }
  async function unlock(n){
    await center(n);await n.click();await tick();
    await p.locator('#size-protect').uncheck();await tick();
  }
  async function drag(n,axis,side=0){
    const hit=await box(n),corner=axis==='corner',edge=corner?frame:n;
    const before=corner?await box(frame):hit;
    const x=hit.right+(axis==='col'?side:-hit.width/2);
    const y=hit.bottom+(axis==='row'?side:-hit.height/2);
    const dx=corner?15:axis==='col'?30:0,dy=axis==='col'?0:24;
    await p.mouse.move(x,y);await p.mouse.down();
    let preview;
    try{
      await p.mouse.move(x+dx,y+dy,{steps:6});await tick();
      preview=await box(edge);
    }finally{await p.mouse.up()}
    await tick(220);
    for(const sample of [preview,await box(edge)]){
      near(sample.right-before.right,dx,axis+' X');
      near(sample.bottom-before.bottom,dy,axis+' Y');
      near(sample.scroll,before.scroll,axis+' scroll');
    }
    await press('Control+z');await tick(180);
    const undo=await box(edge);
    near(undo.right,before.right,axis+' undo X');
    near(undo.bottom,before.bottom,axis+' undo Y');
    near(undo.scroll,before.scroll,axis+' undo scroll');
    record(axis+' resize '+side);
  }
  await run('Fit Heights preserves automatic and manually edited widths',async()=>{
    const widths=()=>frame.evaluate(e=>[e.querySelector('table'),...e.querySelectorAll('col')].map(n=>n.getBoundingClientRect().width));
    const size=()=>p.evaluate(async()=>(await window.adcNotebook.getState()).sections[0].blocks.at(-1).size);
    for(const mode of ['automatic','drag','field']){
      await seed('Fit heights '+mode,5,mode==='automatic'?32:5,true);
      await zoom(125);await unlock(cell(0,0));
      if(mode==='drag'){
        const b=await box(cell(0,0)),x=b.right-1,y=b.bottom-b.height/2;
        await p.mouse.move(x,y);await p.mouse.down();
        try{await p.mouse.move(x+30,y,{steps:5})}finally{await p.mouse.up()}
        await tick(180);
      }else if(mode==='field'){
        const input=p.locator('#size-column-width');
        await input.fill('211');await input.press('Enter');await tick(180);
      }
      const before=await widths(),stored=(await size())?.columnWidthsPx;
      if(mode!=='automatic')assert.notEqual(stored[0],stored[1]);
      const check=async step=>{
        await tick(160);
        assert.deepEqual(await widths(),before,mode+' / '+step+' / rendered widths');
        assert.deepEqual((await size())?.columnWidthsPx,stored,mode+' / '+step+' / saved widths');
        record(mode+' '+step);
      };
      await p.locator('.size-actions button').first().click();
      await p.getByText('Fit Heights',{exact:true}).filter({visible:true}).first().click();
      await check('fit');assert.equal((await size()).fitMode,'row');
      await press('Control+z');await check('undo');
      assert.notEqual((await size())?.fitMode,'row');
      await press('Control+y');await check('redo');
      await press('Control+s');
      await p.evaluate(async()=>{await window.adcNotebook.reopenLibrary();await window.__adcnRenderFromMain()});
      // Reopening the library resets its view zoom. Compare at the same scale.
      await zoom(125);
      await check('reopen');assert.equal((await size()).fitMode,'row');
    }
  });
  await run('Fractional grid tracks and first row resize',async()=>{
    await seed('Grid size natural',202,6);
    for(const z of [90,125,150]){
      await zoom(z);
      const n=cell(162,2);await unlock(n);await drag(n,'row',-1);
    }
  });
  await run('Scrolled divider from both sides',async()=>{
    await seed('Grid size wide',38,26,false,true);
    for(const z of [100,150]){
      await zoom(z);
      for(const side of [-1.5,1.5]){
        const n=cell(23,17);await unlock(n);
        assert.ok((await box(n)).scroll>0);
        await drag(n,'col',side);
      }
    }
  });
  await run('Axis labels use actual cell boundaries',async()=>{
    await seed('Grid size labels',54,19,true);
    for(const z of [90,150]){
      await zoom(z);
      const delta=await frame.evaluate(f=>{
        const rows=[...f.querySelector('table').rows];
        const error=(axis,items,edge)=>{
          const labels=f.querySelectorAll('[data-axis='+axis+']');
          return Math.max(...items.map((el,i)=>Math.abs(
            labels[i].getBoundingClientRect()[edge]-el.getBoundingClientRect()[edge])));
        };
        return Math.max(error('row',rows,'bottom'),error('col',[...rows[0].cells],'right'));
      });
      near(delta,0,'label drift');record('labels '+z);
    }
  });
  await run('Table corner before and across the overflow threshold',async()=>{
    await seed('Grid size corner',12,5,true,true);
    await zoom(150);await unlock(cell(8,2));
    const grip=frame.locator('.size-corner');
    for(const edge of [false,true]){
      if(edge){
        const width=await frame.evaluate(f=>f.parentElement.clientWidth-parseFloat(getComputedStyle(f).paddingLeft)-7);
        const input=p.locator('#size-width');
        await input.fill(String(width));await input.press('Enter');await tick(250);
      }
      await p.locator('#doc-view .table .tag-gutter').first().click();await tick();
      await center(grip);await drag(grip,'corner');
    }
  });
};
