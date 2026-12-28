const assert = require('node:assert/strict');

// Zoom keeps the point under the pointer at the same height. The block's left
// edge can move to another column, but only when the layout actually changes.
function verifyTransition(name, report, origin, ratio, spread, wheel) {
  const {frames, missing} = report;
  assert.equal(missing, 0, name+' lost the anchor');
  const start = frames[0];
  assert.equal(start.spread, !spread);
  const next = frames.findIndex(f=>f.spread===spread);
  assert.ok(next>0 && frames.length-next>=3, name+' did not settle in the requested layout');
  const x = origin.x+(start.x-origin.x)*ratio;
  const y = origin.y+(start.y-origin.y)*ratio;
  const committed=frames.slice(next);
  const drift=Math.max(...committed.map(f=>Math.abs(f.y-y)));
  console.log('zoom',name,JSON.stringify({samples:frames.length,expectedY:y,peak:drift,
    firstY:committed[0].y,finalY:frames.at(-1).y,scrollY:frames.at(-1).scrollY}));
  const near = (a,b)=>Math.abs(a-b)<2;
  let preview = false;
  for (const [i,f] of frames.entries()) {
    const detail = name+' frame '+i+' at '+f.ms+'ms, expected y='+y+', actual y='+f.y;
    if (i<next) {
      if (!preview && near(f.x,start.x) && near(f.y,start.y)) continue;
      assert.ok(wheel && near(f.x,x) && near(f.y,y), detail);
      preview = true;
    } else {
      assert.ok(f.spread===spread && near(f.x,frames[next].x) && near(f.y,frames[next].y) && near(f.y,y), detail);
    }
  }
}

module.exports = async function zoomBoundaries({p,click,tick,press,fixture,run,check,record,center,measure}) {
  const pane = p.locator('#pane-center');
  const rows = p.locator('#doc-view .paragraph');
  const setZoom = percent=>p.evaluate(async value=>{
    await window.adcNotebook.setZoom(value);
    await window.__adcnRenderFromMain();
  },percent);
  for (const count of [79,96]) await run('page boundary at '+count+' blocks',async()=>{
    await fixture('Zoom boundary '+count,false);
    const initial = await p.evaluate(async()=>(await window.adcNotebook.getState()).layout.zoomPercent);
    try {
      // Use the actual editor width, including its scrollbar and both sidebars.
      const paired = await pane.evaluate(el=>{
        const css = getComputedStyle(el);
        const available = el.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
        const width = Math.floor(Math.min(850,available));
        for (let percent=90; percent>=20; percent-=10) {
          const scale = percent/100;
          if ((2*width+Math.ceil(16/scale))*scale<=available) return percent;
        }
      });
      assert.ok(paired,'No supported zoom level fits two pages');
      const single = paired+10;
      await p.evaluate(async count=>{
        const api = window.adcNotebook, id = (await api.getState()).sections[0].id;
        for (let i=3; i<count; i++) await api.insertParagraph(id,'Reading '+i+'\nGain\nOffset\nTiming');
      },count);
      await setZoom(single);
      await tick(250);
      assert.equal(await rows.count(),count);
      assert.equal(await p.locator('#doc-view.large-doc').count(),Number(count>80));
      assert.equal(await p.locator('#doc-view.spread').count(),0);

      const jumps=[];
      async function cross(label, row, from, to, method) {
        const wheel = method!=='button';
        const origin = await row.evaluate((el,wheel)=>{
          const r = (wheel?el:document.querySelector('#pane-center')).getBoundingClientRect();
          const x = Math.floor(r.left+r.width/2), y = Math.floor(r.top+r.height/2);
          if (!el.contains(document.elementFromPoint(x,y))) throw Error('Zoom origin missed target block');
          return {x,y};
        },wheel);
        const name = count+' blocks '+label+' '+from+'% to '+to+'%';
        record(name);
        const report = await measure(p,row,async()=>{
          if (!wheel) return click('#zoom-out');
          await p.evaluate(({x,y,deltaY})=>{
            document.elementFromPoint(x,y).dispatchEvent(new WheelEvent('wheel',{
              bubbles:true,cancelable:true,ctrlKey:true,clientX:x,clientY:y,deltaY
            }));
          },{...origin,deltaY:Math.sign(from-to)*100});
          if (method==='key') {
            // A key commits a pending preview immediately, before the idle timer.
            await p.keyboard.press('ArrowRight');
            assert.equal(await p.locator('#doc-view.spread').count(),Number(to===paired));
          }
        },400);
        assert.equal(await p.locator('#btn-zoom').innerText(),to+'%');
        try {
          verifyTransition(name,report,origin,to/from,to===paired,wheel);
          assert.ok(await row.evaluate(el=>{
            const r = el.getBoundingClientRect(), sheet = el.closest('#doc-view');
            return !sheet.style.transform && el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
          }),name+' target is clipped or covered');
        } catch (error) {
          // Keep testing the reverse direction even if the first transition jumps.
          jumps.push(error.message);
          await center(row);
        }
      }

      const middle = rows.nth(Math.floor(count/2));
      await center(middle);
      if(count>80)await center(middle);
      await cross('button',middle,single,paired,'button');
      // Pagination depends on font metrics. Pick a real right-page paragraph.
      const index = await rows.evaluateAll(nodes=>nodes.findIndex((n,i)=>i>=36 && Number(n.dataset.page)%2===1));
      assert.ok(index>=36 && index<80,'No middle right-hand page');
      const target = rows.nth(index), input = target.locator('textarea');
      await center(target);
      await input.evaluate(el=>{el.focus({preventScroll:true});el.setSelectionRange(1,1)});
      await tick(180);
      const original = await input.inputValue();
      await cross('right page wheel then key',target,paired,single,'key');
      assert.ok(await input.evaluate(el=>document.activeElement===el && el.selectionStart===2));
      await check('type after leaving spread',target,()=>p.keyboard.insertText('Z'));
      const edited = original.slice(0,2)+'Z'+original.slice(2);
      assert.equal(await input.inputValue(),edited);
      await cross('wheel idle',target,single,paired,'idle');
      for (const [key,value] of [['Control+z',original],['Control+y',edited]]) {
        await check('spread after zoom '+key,target,()=>p.keyboard.press(key));
        assert.equal(await input.inputValue(),value);
        assert.ok(await input.evaluate(el=>document.activeElement===el));
      }
      assert.equal(jumps.length,0,jumps.join('\n'));
    } finally {
      await press('Control+0');
      if (initial!==100) await setZoom(initial);
    }
  });
};
