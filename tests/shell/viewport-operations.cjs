// Extra desktop diagnostics. Use the same isolated fixture and frame sampler as --viewport.
const assert = require('node:assert/strict');

module.exports = async function operations({p, click, tick, fixture, run, record, measure, deviations}) {
  const pane = p.locator('#pane-center');
  const blocks = p.locator('#doc-view .adcn-block-item');
  const cell = (r,c) => p.locator('#doc-view .adcn-table [data-address="'+r+':'+c+'"]').first();
  const key = k => () => p.keyboard.press(k);
  const center = async n => {
    await n.evaluate(el=>el.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
    await tick(350);
  };
  const drag = async (x,y,dx,dy) => {
    await p.mouse.move(x,y); await p.mouse.down();
    try { await p.mouse.move(x+dx,y+dy,{steps:9}); } finally { await p.mouse.up(); }
  };
  const drifts=[],rebuilds=[];
  async function check(label, anchor, action, grid=false) {
    record(label);
    if(grid) await p.evaluate(()=>{
      const t=document.querySelector('#doc-view .adcn-table');
      window.__oldGrid={table:t,rows:[...t.rows],cells:[...t.querySelectorAll('[data-address]')],
        inputs:[...t.querySelectorAll('textarea')], math:[...t.querySelectorAll('.katex')]};
    });
    // A centered table moves inside its block as its width changes. Keep the raw offset for diagnosis.
    const report=await measure(p,anchor,action,500,grid);
    const reuse=grid?await p.evaluate(()=>{
      const old=window.__oldGrid,t=document.querySelector('#doc-view .adcn-table');
      delete window.__oldGrid;
      const r={table:old.table===t};
      for(const [kind,nodes] of Object.entries({rows:t.rows,cells:t.querySelectorAll('[data-address]'),
        inputs:t.querySelectorAll('textarea'),math:t.querySelectorAll('.katex')})){
        const now=new Set(nodes),before=old[kind];
        const kept=before.filter(node=>now.has(node)).length;
        r[kind]=[before.length,kept,now.size-kept];
      }
      return r;
    }):undefined;
    const drift=deviations(report);
    const peak=Math.max(...['x','y'].map(k=>Math.abs(report.peaks[k].delta)));
    console.log('OP',JSON.stringify({label,peak,dy:report.last.y,cellX:report.last.cellX,scroll:report.peaks.scrollY.delta,
      samples:report.count,missing:report.missing,reuse}));
    if(drift.length)drifts.push({label,drift});
    if(reuse){
      // These cases change at most one axis. Every surviving node must be retained,
      // including on the first edit after a resize, not just during the drag.
      if(!reuse.table)rebuilds.push({label,kind:'table'});
      for(const kind of ['rows','cells','inputs','math']){
        const [before,kept,added]=reuse[kind];
        if(kept!==Math.min(before,kept+added))rebuilds.push({label,kind,before,kept,added});
      }
    }
  }
  async function seed(kind,phase) {
    await fixture(phase+' '+kind,false);
    await p.evaluate(async kind=>{
      const a=window.adcNotebook,id=(await a.getState()).sections[0].id;
      await a.insertParagraph(id,'Before\n'.repeat(70));
      await a.insertParagraph(id,'Fixed anchor');
      if(kind==='image'){
        const canvas=document.createElement('canvas');canvas.width=230;canvas.height=136;
        canvas.getContext('2d').fillRect(8,8,200,120);
        const png=await new Promise(done=>canvas.toBlob(done));
        await a.pasteImage(id,5,new Uint8Array(await png.arrayBuffer()));
      }else if(kind==='table')await a.pasteExcelTable(id,'A\tB\tC\n1\t2\t3\n4\t5\t6');
      else if(kind==='math')await a.insertMathBlock(id,'x^2');
      else if(kind==='code')await a.edit({action:'code',section:id,language:'python',code:'x=1'});
      else if(kind==='conclusion')await a.insertConclusion(id,'result');
      else await a.insertParagraph(id,'Editable');
      await a.insertParagraph(id,'After\n'.repeat(70));
      await window.__adcnRenderFromMain();
    },kind);
    await tick(450);
    const anchor=blocks.nth(4),target=blocks.nth(5);
    await center(anchor);
    assert.ok(await target.evaluate((el,k)=>el.classList.contains(k),kind),'fixture order');
    assert.ok(await pane.evaluate(e=>e.scrollTop>250));
    return {anchor,target};
  }
  for(const kind of ['paragraph','image','table','math','code','conclusion']){
    await run('whole '+kind,async()=>{
      const {anchor,target}=await seed(kind,'Block');
      const n=await blocks.count();
      const pick=async()=>{await target.locator(':scope > .tag-gutter').click();await tick(220)};
      await pick();
      await check(kind+' copy',anchor,key('Control+c'));
      await check(kind+' paste',anchor,key('Control+v'));
      assert.equal(await blocks.count(),n+1);
      assert.ok(await blocks.nth(6).evaluate((el,k)=>el.classList.contains(k),kind));
      await check(kind+' undo paste',anchor,key('Control+z'));
      assert.equal(await blocks.count(),n);
      await pick();
      await check(kind+' delete',anchor,key('Delete'));
      assert.equal(await blocks.count(),n-1);
      await check(kind+' undo delete',anchor,key('Control+z'));
      assert.equal(await blocks.count(),n);
      if(kind==='paragraph'){
        await pick();await click('#tools-tab');
        await check('Tools insert Text',anchor,()=>click('#toolbox-list [data-tag="tag-paragraph"]'));
        assert.equal(await blocks.count(),n+1);
      }else if(kind==='table'||kind==='image'){
        await pick();await click('#tools-tab');
        await check('Tools insert '+kind,anchor,async()=>{
          await click('#toolbox-list [data-tag="tag-'+kind+'"]');
          if(kind==='table')await p.locator('#table-grid button').nth(11).click();

        });
        assert.equal(await blocks.count(),n+1);
        assert.ok(await blocks.nth(6).evaluate((el,k)=>el.classList.contains(k),kind));
      }
    });
  }
  for(const kind of ['image','table'])await run('size '+kind,async()=>{
    const {anchor,target}=await seed(kind,'Size');
    await target.locator(':scope > .tag-gutter').click();await tick(200);
    const grid=kind==='table';
    const width=()=>target.locator('.size-frame').evaluate(e=>e.getBoundingClientRect().width);
    const protect=p.locator('#size-protect');
    if(await protect.isChecked())await check(kind+' unlock',anchor,()=>click('#size-protect'),grid);
    const before=await width();
    const corner=await target.locator('.size-corner').first().boundingBox();
    assert.ok(corner);
    await check(kind+' drag corner',anchor,()=>drag(corner.x+corner.width/2,corner.y+corner.height/2,-38,-20),grid);
    const resized=await width();
    assert.ok(Math.abs(resized-before)>3,'corner width '+before+' -> '+resized);
    await check(kind+' width field',anchor,async()=>{
      const input=p.locator('#size-width');const value=Number(await input.inputValue());
      await input.fill(String(value+22));await input.press('Enter');
    },grid);
    const changed=await width();
    assert.ok(Math.abs(changed-resized)>3);
    await check(kind+' undo width',anchor,key('Control+z'),grid);
    assert.ok(Math.abs(await width()-resized)<3,'width not restored');
    if(grid){
      await check('table redo width',anchor,key('Control+y'),true);
      assert.ok(Math.abs(await width()-changed)<3,'width redo failed');
      await check('table reset',anchor,()=>p.locator('.size-controls').getByText('Reset Size',{exact:true}).click(),true);
      assert.ok(Math.abs(await width()-before)<3,'reset did not restore automatic size');
      await check('undo table reset',anchor,key('Control+z'),true);
      assert.ok(Math.abs(await width()-changed)<3);
      const fit=p.locator('.size-actions button').first();
      await check('fit widths',anchor,async()=>{
        await fit.click();
        await p.getByText('Fit Widths',{exact:true}).filter({visible:true}).first().click();
      },true);
      assert.equal(await fit.getAttribute('aria-label'),'Fit Widths');
      await check('undo fit widths',anchor,key('Control+z'),true);
      assert.ok(Math.abs(await width()-changed)<3);
      assert.equal(await fit.getAttribute('aria-label'),'AutoFit');
      await check('queued widths',anchor,()=>p.locator('#size-width').evaluate(input=>{
        const original=Number(input.value);
        for(const offset of [10,20,30]){
          input.value=String(original+offset);
          input.dispatchEvent(new Event('change',{bubbles:true}));
        }
      }),true);
      assert.ok(Math.abs(await width()-changed-30)<3);
      await check('undo latest width',anchor,key('Control+z'),true);
      assert.ok(Math.abs(await width()-changed-20)<3);
    }
  });
  await run('grid identities',async()=>{
    await fixture('Track identities',false);
    await p.evaluate(async()=>{
      const a=window.adcNotebook,id=(await a.getState()).sections[0].id;
      const values=Array.from({length:100},(_,i)=>[i,'R'+i,'$x^2$',i+2,'0',5,6,7,8].join('\t'));
      const result=await a.pasteExcelTable(id,values.join('\n'));
      const block=result.state.sections[0].blocks.at(-1).id;
      const sized=await a.edit({action:'resize',section:id,block,size:{kind:'table',
        columnWidthsPx:Array(9).fill(78),rowHeightsPx:Array(100).fill(52)}});
      if(!sized.ok)throw Error(sized.message);
      await window.__adcnRenderFromMain();
    });
    await tick(450);
    const anchor=cell(43,0),focus=cell(44,1);
    await center(focus);await focus.click();await tick(200);
    const go=(label,action)=>check(label,anchor,action,true);
    const command=async (parent,label)=>{
      await focus.click({button:'right'});
      await p.getByText(parent,{exact:true}).filter({visible:true}).first().hover();
      await p.getByText(label,{exact:true}).filter({visible:true}).first().click();
    };
    const dims=async(rows,cols)=>{
      assert.equal(await p.locator('#doc-view .adcn-table tr').count(),rows);
      assert.equal(await p.locator('#doc-view .adcn-table [data-address]').count(),rows*cols);
    };
    await dims(100,9);
    await go('grid bold',key('Control+b'));
    assert.ok(await focus.evaluate(e=>e.style.fontWeight==='700'));
    await go('grid copy',key('Control+c'));
    await go('clear values',key('Delete'));
    assert.equal(await focus.locator('textarea').inputValue(),'');
    await go('grid paste',key('Control+v'));
    assert.equal(await focus.locator('textarea').inputValue(),'R45');
    for(const [label,menu,action,n,m] of [
      ['row below','Insert','Row Below',101,9],['column right','Insert','Column Right',100,10],
      ['remove row','Delete','Delete Rows',99,9],['remove column','Delete','Delete Columns',100,8]]){
      await go(label,()=>command(menu,action));await dims(n,m);
      await go('undo '+label,key('Control+z'));await dims(100,9);
    }
    await focus.click();await tick(240);
    if(await p.isChecked('#size-protect'))await go('unlock grid',()=>click('#size-protect'));
    for(const axis of ['width','height']){
      const b=await focus.boundingBox(),w=axis==='width';
      await go('drag '+axis,()=>w?drag(b.x+b.width-1,b.y+b.height/2,15,0):drag(b.x+b.width/2,b.y+b.height-1,0,16));
      assert.ok((await focus.boundingBox())[axis]-b[axis]>5,'edge drag failed '+axis);
      await focus.click();await tick(220);
      if(w){
        await go('bold after resize',key('Control+b'));
        assert.ok(await focus.evaluate(e=>e.style.fontWeight!=='700'));
        await go('second bold',key('Control+b'));
      }else{
        await go('insert after resize',()=>command('Insert','Row Below'));await dims(101,9);
        await go('undo after resize',key('Control+z'));await dims(100,9);
        assert.ok(await focus.evaluate(e=>e.matches('.cell-picked:is(:focus,:has(> textarea[data-cell-ready]:focus))')));
        const height=(await focus.boundingBox()).height;
        await go('undo row resize',key('Control+z'));
        assert.ok(Math.abs((await focus.boundingBox()).height-b.height)<2);
        await go('redo row resize',key('Control+y'));
        assert.ok(Math.abs((await focus.boundingBox()).height-height)<2);
      }
    }
  });
  if(drifts.length)await run('stationary anchors',async()=>assert.deepEqual(drifts,[]));
  if(rebuilds.length)await run('grid node reuse',async()=>assert.deepEqual(rebuilds,[]));
};
