// Stationary operations use check(). Intentional transitions inspect the frame trace.
const assert=require('node:assert/strict');

async function measure(p,anchor,action,delay=450,trackBlockX=false){
  await anchor.evaluate((node,blockX)=>{
    const pane=document.querySelector('#pane-center');
    const owner=node.closest('[data-block]')||node.closest('[data-section]');
    const id=owner.dataset.block||owner.dataset.section;
    const attr=owner.dataset.block?'data-block':'data-section';
    const address=node.dataset.address;
    const selector='#doc-view ['+attr+'="'+CSS.escape(id)+'"]'+
      (address?' [data-address="'+CSS.escape(address)+'"]':'');
    const origin=performance.now();
    let raf,count=0,missing=0,last,base;
    const peaks={},frames=[];
    const sheet=document.querySelector('#doc-view');
    function sample(){
      const n=node.isConnected?node:document.querySelector(selector);
      if(!n||!n.getClientRects().length){missing++;return}
      const r=n.getBoundingClientRect(),bounds=pane.getBoundingClientRect();
      const inner=n.closest('.size-viewport');
      if(!base && (r.top>=bounds.bottom||r.bottom<=bounds.top||r.left>=bounds.right||r.right<=bounds.left))
        throw Error('Probe must start on a visible anchor: '+selector);
      const pos={x:blockX?n.closest('[data-block]').getBoundingClientRect().left:r.left,
        cellX:r.left,y:r.top,scrollX:pane.scrollLeft,scrollY:pane.scrollTop,
        tableX:inner?.scrollLeft||0,tableY:inner?.scrollTop||0};
      const ms=Math.round(performance.now()-origin);
      frames.push({...pos,ms,spread:sheet.classList.contains('spread')});
      base??=pos;
      last={};
      for(const [key,value] of Object.entries(pos)){
        const delta=value-base[key];
        last[key]=delta;
        if(!peaks[key]||Math.abs(delta)>Math.abs(peaks[key].delta))
          peaks[key]={delta,ms};
      }
      count++;
    }
    function frame(){sample();raf=requestAnimationFrame(frame)}
    frame();
    window.__stopViewportProbe=()=>{
      cancelAnimationFrame(raf);sample();delete window.__stopViewportProbe;
      return {id,address,count,missing,peaks,last,frames};
    };
  },trackBlockX);
  let report;
  try{
    await action();
    await p.waitForTimeout(delay);
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  }finally{report=await p.evaluate(()=>window.__stopViewportProbe())}
  return report;
}
function deviations(result){
  const drift=Object.entries(result.peaks).filter(([key,v])=>['x','y'].includes(key)&&Math.abs(v.delta)>=2);
  if(result.missing||result.count<3)drift.push(['lost anchor',{frames:result.missing,samples:result.count}]);
  return drift;
}
module.exports=async function viewport({p,click,tick,press,fixture,run,record,operations,boundaries}){
  if(operations)return require('./viewport-operations.cjs')({p,click,tick,fixture,run,record,measure,deviations});
  const cell=(r,c=0)=>p.locator('.adcn-table [data-address="'+r+':'+c+'"]').first();
  const center=async n=>{
    await n.evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
    await tick(300);
  };
  const pane=p.locator('#pane-center');
  const check=async(name,n,fn,delay)=>{
    record(name);
    const report=await measure(p,n,fn,delay);
    const drift=deviations(report);
    const peak=Math.max(...['x','y'].map(k=>Math.abs(report.peaks[k]?.delta||0)));
    const scroll=Math.max(...['scrollX','scrollY','tableX','tableY'].map(k=>Math.abs(report.peaks[k]?.delta||0)));
    console.log('viewport',name,'peak',peak.toFixed(2),'px, scroll',scroll.toFixed(2),'px',report.count,'samples');
    assert.equal(drift.length,0,name+' '+JSON.stringify({drift,final:report.last,cell:report.address}));
  };
  const group=boundaries?process.env.ADC_BOUNDARY:undefined;
  const enabled=name=>!group||group===name;
  const make=async(name,rows,columns,merged=false)=>{
    await fixture(name,false);
    await p.evaluate(async({rows,columns,merged})=>{
      const a=window.adcNotebook,section=(await a.getState()).sections[0].id;
      const values=Array.from({length:rows},(_,i)=>Array.from({length:columns},(_,j)=>
        merged?['group','DAC','VDD','Signal timing and synchronization. '.repeat(3),'0','source','0','0','0'][j]:String(i+j)).join('\t'));
      const result=await a.pasteExcelTable(section,values.join('\n'));
      if(!result.ok)throw Error(result.message);
      const block=result.state.sections[0].blocks.at(-1).id;
      const edit=async cmd=>{
        const res=await a.edit({section,block,...cmd});if(!res.ok)throw Error(res.message)
      };
      if(merged)await edit({action:'cells',keys:values.map((_,i)=>(i-1)+':0'),change:{op:'merge'}});
      await edit({action:'resize',size:{kind:'table',
        columnWidthsPx:merged?[52,75,62,183,55,66,53,52,53]:Array(columns).fill(105),
        rowHeightsPx:Array(rows).fill(merged?244:48)}});
      await window.__adcnRenderFromMain();
    },{rows,columns,merged});
    await tick(450);
  };
  if(enabled('calibration'))await run('detector calibration',async()=>{
    await make('calibration',60,4);
    const anchor=cell(22);await center(anchor);
    const still=await measure(p,anchor,()=>{},140);
    assert.deepEqual(deviations(still),[]);
    record('stable baseline');
    // Calibrate both sides of the 2px threshold, even for a one-frame shift.
    for(const [axis,px] of [['scrollY',15],['x',1],['x',2]]){
      const r=await measure(p,anchor,()=>anchor.evaluate((node,{axis,px})=>new Promise(done=>{
        const pane=document.querySelector('#pane-center'),top=pane.scrollTop,old=node.style.translate;
        requestAnimationFrame(()=>{
          if(axis==='scrollY')pane.scrollTop+=px;else node.style.translate=px+'px 0';
          requestAnimationFrame(()=>{pane.scrollTop=top;node.style.translate=old;done()});
        });
      }),{axis,px}),140);
      const key=axis==='scrollY'?'y':axis;
      assert.ok(Math.abs(Math.abs(r.peaks[key].delta)-px)<0.1);
      assert.deepEqual(deviations(r).map(([k])=>k),px>=2?[key]:[]);
      assert.ok(Math.abs(r.last[axis])<2);
      record('calibrate '+axis+' '+px+'px');
    }
  });
  // Start below, at and above the switching point, including a second edit
  // across the threshold and history replay back to the initial state.
  if(enabled('heading'))for(const count of [79,80,81])await run('heading viewport at '+count+' blocks',async()=>{
    await fixture('Heading threshold '+count,false);
    await p.evaluate(async count=>{
      const a=window.adcNotebook,root=(await a.getState()).sections[0].id;
      for(let i=3;i<60;i++){
        if(i%5===0)await a.insertMathBlock(root,'\\frac{1}{1+s}',undefined,false);
        else await a.insertParagraph(root,'ADC gain $A_0$\n'.repeat(4));
      }
      const h=await a.insertSection({parentSectionId:root,level:2,titleText:'Response'});
      const id=h.state.sections.at(-1).id;
      for(let i=60;i<count;i++)await a.insertParagraph(id,'Body '+i+'\nSecond line');
      await window.__adcnRenderFromMain();
    },count);
    const card=p.locator('#doc-view .adcn-section-card').last();
    const title=card.locator('.adcn-title-preview'),rows=card.locator('.paragraph');
    await center(title);
    // Offscreen formulas above the heading can finish layout after navigation.
    if(count>80)await center(title);
    const insert=count<=80;
    if(insert)await title.dblclick();
    else await rows.first().locator('.tag-gutter').click();
    await tick(150);
    const keys=count===79?['Enter','Alt+Enter','Control+z','Control+z','Control+y','Control+y']:
      [insert?'Enter':'Delete','Control+z','Control+y'];
    let expected=count;
    for(const key of keys){
      await check(expected+' blocks '+key,card,()=>p.keyboard.press(key));
      expected+=(key==='Control+z'?-1:1)*(insert?1:-1);
      const state=await p.evaluate(()=>window.adcNotebook.getState());
      assert.equal(state.statusBar.blockCount,expected);
      assert.equal(state.windowed,expected>80);
      if(insert){
        const added=expected>count;
        const field=added?rows.nth(expected-count-1).locator('textarea'):card.locator('.adcn-title-input');
        assert.ok(await field.evaluate(n=>document.activeElement===n));
        assert.equal(await rows.first().locator('textarea').inputValue(),added?'':'Body 60\nSecond line');
      }
    }
  });
  if(enabled('fill-preview'))await run('Fill preview follows the grid at fractional zoom',async()=>{
    await make('Fill preview',110,9,true);
    const zoom=async value=>{
      await p.evaluate(async value=>{
        await window.adcNotebook.setZoom(value);
        await window.__adcnRenderFromMain();
      },value);
      await tick(180);
    };
    const source=cell(84,4);
    try{
      for(const [percent,row,col] of [[90,85,4],[110,83,4],[80,84,5],[125,84,3],[70,99,4]]){
        await zoom(percent);
        await center(source);await source.click();await tick(120);
        if(percent===80){
          await p.locator('#coordinates').check();await tick(250);
          await p.locator('.size-frame.with-axes').waitFor();
          await source.click();await tick(90);
        }
        const target=cell(row,col),grip=await p.locator('.cell-fill').boundingBox();
        await p.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);await p.mouse.down();
        try{
          if(row===99)await center(target);
          const to=await target.boundingBox();
          await p.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:5});await tick();
          const a=await source.boundingBox(),b=await target.boundingBox();
          const box=await p.locator('.fill-preview').boundingBox();
          assert.ok(box,'Missing preview at '+percent+'%');
          const error=Math.max(Math.abs(box.x-Math.min(a.x,b.x)),Math.abs(box.y-Math.min(a.y,b.y)),
            Math.abs(box.x+box.width-Math.max(a.x+a.width,b.x+b.width)),
            Math.abs(box.y+box.height-Math.max(a.y+a.height,b.y+b.height)));
          assert.ok(error<0.5,percent+'% preview off by '+error+'px');
          record('fill preview '+percent+'%');
          if(row===99){
            await check('fill across screens',target,()=>p.mouse.up());
            assert.equal(await p.locator('.cell-picked').count(),16);
            await press('Control+z');
          }else await press('Escape');
        }finally{await p.mouse.up()}
        assert.equal(await p.locator('.fill-preview').count(),0);
      }
    }finally{await zoom(100)}
  });
  const context={p,click,tick,press,fixture,run,check,record,center,measure};
  if(enabled('switch'))await require('./viewport-switch-boundaries.cjs')(context);
  if(enabled('fold'))await require('./viewport-fold-boundaries.cjs')(context);
  if(enabled('grid'))await require('./viewport-grid-boundaries.cjs')(context);
  if(enabled('grid-size')){
    const initial=await p.evaluate(async()=>(await window.adcNotebook.getState()).layout.zoomPercent);
    try{await require('./viewport-grid-size.cjs')(context)}
    finally{await setDragZoom(initial)}
  }
  if(enabled('zoom'))await require('./viewport-zoom-boundaries.cjs')(context);
  if(boundaries)return;
  // A scroll offset may need to change by one row to keep the reading position.
  for(const key of ['Delete','Alt+Enter'])await run('history after wheel '+key,async()=>{
    await fixture('history '+key,false);
    await p.evaluate(async()=>{
      const api=window.adcNotebook,id=(await api.getState()).sections[0].id;
      await api.insertParagraph(id,'reading position\n'.repeat(110));
      await window.__adcnRenderFromMain();
    });
    await tick(300);
    const rows=p.locator('#doc-view .paragraph');
    await rows.nth(1).locator('.tag-gutter').click();
    await press(key);await tick(300);
    const count=key==='Delete'?3:5;
    assert.equal(await rows.count(),count);
    const top=await pane.evaluate(n=>n.scrollTop);
    await p.mouse.wheel(0,850);await tick(350);
    assert.ok(await pane.evaluate(n=>n.scrollTop)>top+500);
    for(const k of ['Control+z','Control+y']){
      await check(key+' then scroll then '+k,rows.last(),()=>p.keyboard.press(k));
      assert.equal(await rows.count(),k==='Control+z'?4:count);
    }
  });
  async function setDragZoom(percent){
    await p.evaluate(async z=>{await window.adcNotebook.setZoom(z);await window.__adcnRenderFromMain()},percent);
    await tick(220);
  }
  async function dropX(){
    const view=await pane.boundingBox();
    return view.x+view.width/2;
  }
  const originalZoom=await p.evaluate(async()=>(await window.adcNotebook.getState()).layout.zoomPercent);
  try{
    for(const zoom of [100,150])await checkDragAtZoom(zoom);
  }finally{await setDragZoom(originalZoom)}

  async function checkDragAtZoom(zoom){
    for(const action of ['insert','move','copy'])await run('before first heading '+action+' '+zoom+'%',async()=>{
      await setDragZoom(zoom);
      await fixture('front '+action+' '+zoom,false);await click('#tools-tab');
      const card=p.locator('#doc-view .adcn-section-card').first();
      const source=action==='insert'?p.locator('#toolbox-list [data-tag="tag-paragraph"]'):
        p.locator('#doc-view .paragraph > .tag-gutter').nth(1);
      await source.scrollIntoViewIfNeeded();await tick(220);
      const src=await source.boundingBox(),box=await card.boundingBox();
      if(action==='copy')await p.keyboard.down('Control');
      let guide;
      try{
        await p.mouse.move(src.x+src.width/2,src.y+7);await p.mouse.down();
        await p.mouse.move(await dropX(),box.y-4,{steps:14});await tick(120);
        guide=await card.getAttribute('data-drop');
      }finally{
        await p.mouse.up();
        if(action==='copy')await p.keyboard.up('Control');
      }
      await tick(430);
      const snapshot=()=>p.evaluate(async()=>(await window.adcNotebook.getState()).sections.map(
        s=>[s.number,...s.blocks.map(b=>b.text)]));
      assert.equal(guide,'before');
      assert.deepEqual(await snapshot(),[['',action==='insert'?'':'beta'],
        ['1','alpha',...(action==='move'?[]:['beta']),'gamma']]);
      await press('Control+z');await tick(300);
      assert.deepEqual(await snapshot(),[['1','alpha','beta','gamma']]);
      record('front '+action);
    });

    const rows=p.locator('#doc-view .paragraph');
    const order=()=>p.evaluate(async()=>(await window.adcNotebook.getState()).sections.flatMap(s=>
      [s.titleText,...s.blocks.map(b=>b.text)]));
    async function nestedDocument(label){
      label+=' '+zoom;
      await setDragZoom(zoom);
      await p.evaluate(async name=>{
        const a=window.adcNotebook;
        await a.createDocument(name);
        const heading=async(level,titleText,parentSectionId=null)=>{
          const r=await a.insertSection({level,titleText,parentSectionId});
          return r.state.sections.find(s=>s.titleText===titleText).id;
        };
        const root=await heading(1,'Root');
        await a.insertParagraph(root,'Intro\n'.repeat(60));
        for(let i=1;i<=6;i++)await a.insertParagraph(root,'t'+i);
        const first=await heading(2,'First',root);
        await a.insertParagraph(first,'body');
        await a.insertParagraph(await heading(3,'Child',first),'nested');
        await a.insertParagraph(await heading(2,'Second',root),'End\n'.repeat(60));
        await window.__adcnRenderFromMain();
      },label);
      await tick(300);
      if(await p.locator('#adcn[data-browse]').count())await click('#btn-browse');
    }
    for(const folded of [false,true])await run('nested gap '+folded+' '+zoom+'%',async()=>{
      await nestedDocument('Nested gap '+folded);
      const first=p.locator('#doc-view .adcn-section-card').nth(1);
      await center(first);
      if(folded){await first.locator('.adcn-title-preview .adcn-section-num').click();await tick()}
      const original=await order();
      await click('#tools-tab');
      const src=await p.locator('#toolbox-list [data-tag="tag-paragraph"]').boundingBox();
      const dest=await p.locator('#doc-view .adcn-title-preview:visible').last().boundingBox();
      await p.mouse.move(src.x+10,src.y+10);await p.mouse.down();
      await p.mouse.move(await dropX(),dest.y-3,{steps:15});await tick(110);
      const anchor=rows.nth(6);
      await check('nested drop '+folded,anchor,()=>p.mouse.up());
      const expected=original.slice();
      expected.splice(expected.indexOf('Second'),0,'');
      assert.deepEqual(await order(),expected);
      assert.equal(await rows.locator('textarea:focus').count(),1);
      await check('nested undo '+folded,anchor,()=>p.keyboard.press('Control+z'));
      assert.deepEqual(await order(),original);
    });
    await run('drag after wheel '+zoom+'%',async()=>{
      await nestedDocument('Drag after wheel');
      await center(rows.nth(3));
      const handle=rows.nth(2).locator('.tag-gutter');
      await handle.click();await tick();
      const original=await order(),src=await handle.boundingBox();
      const block=await rows.nth(2).getAttribute('data-block');
      await p.mouse.move(src.x+src.width/2,src.y+7);await p.mouse.down();
      await p.mouse.move(src.x-180,src.y+20,{steps:10});
      await p.mouse.wheel(0,370);await tick(300);
      const anchor=rows.last(),dest=await anchor.boundingBox();
      await p.mouse.move(await dropX(),dest.y+14,{steps:10});await tick(100);
      const guide=await anchor.getAttribute('data-drop');
      await check('cross screen drop',anchor,()=>p.mouse.up());
      assert.equal(guide,'before');
      const expected=original.filter(x=>x!=='t2');
      expected.splice(-1,0,'t2');
      for(const [key,target] of [['Control+z',original],['Control+y',expected]]){
        assert.deepEqual(await order(),key==='Control+z'?expected:original);
        await check('cross screen '+key,anchor,()=>p.keyboard.press(key));
        assert.deepEqual(await order(),target);
        assert.equal(await p.locator('#doc-view .paragraph.picked').getAttribute('data-block'),block);
      }
    });
  }

  for(const spread of [false,true]){
    const view=spread?'spread':'single';
    await run(view+' table',async()=>{
      await make(view,110,4);
      await press('Control+0');
      if(spread)await p.evaluate(()=>{
        for(let i=0;i<7;i++)window.dispatchEvent(new WheelEvent('wheel',{deltaY:100,ctrlKey:true,cancelable:true}));
      });
      await tick(550);
      assert.equal(await p.locator('#doc-view.spread').count(),Number(spread));
      const source=cell(42);
      await center(source);await source.click();await tick(250);
      for(const key of ['Control+c','Delete','Control+v']){
        await check(view+' '+key,source,()=>p.keyboard.press(key));
        assert.equal(await source.locator('textarea').inputValue(),key==='Delete'?'':'43');
      }
      const grip=await p.locator('.cell-fill').boundingBox(),end=await cell(45).boundingBox();
      await p.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);
      await p.mouse.down();
      await p.mouse.move(end.x+end.width/2,end.y+end.height/2,{steps:12});
      await check(view+' fill release',source,()=>p.mouse.up());
      assert.equal(await p.locator('.cell-picked').count(),4);
      for(const key of ['Control+z','Control+y'])await check(view+' '+key,source,()=>p.keyboard.press(key));
      await source.click();await tick(180);
      for(const tool of ['align','borders','bold']){
        await check(view+' '+tool,source,()=>click('#cell-bar [data-tool='+tool+']'));
      }
      await press('Control+0');await tick(350);
    });
  }
  await run('locked merged column',async()=>{
    await press('Control+0');await tick(300);await make('locked',100,9,true);
    const bounds=await pane.boundingBox();
    await center(cell(14,4));
    const x=(await cell(14,4).boundingBox()).x+15,y=bounds.y+bounds.height/2;
    for(const delta of [0,2300,-1650]){
      await p.mouse.move(x,y);
      if(delta){await p.mouse.wheel(0,delta);await tick(260)}
      const row=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-address]')?.dataset.row,{x,y});
      assert.ok(row,'wheel missed row');
      const n=cell(row,4);
      await check('select zero '+delta,n,()=>p.mouse.click(x,y));
      assert.equal(await n.locator('textarea').inputValue(),'0');
      assert.ok(await n.evaluate(e=>e.classList.contains('cell-picked')));
      assert.ok(await p.isChecked('#size-protect'));
      await check('row below '+delta,n,async()=>{
        await p.mouse.click(x,y,{button:'right'});
        await p.getByText('Insert',{exact:true}).filter({visible:true}).first().hover();
        await p.getByText('Row Below',{exact:true}).filter({visible:true}).first().click();
      });
      assert.equal(await cell(-1).evaluate(n=>n.rowSpan),101);
      await check('undo row '+delta,n,()=>p.keyboard.press('Control+z'));
      assert.equal(await cell(-1).evaluate(n=>n.rowSpan),100);
      assert.ok(await n.evaluate(e=>e.matches('.cell-picked:is(:focus,:has(> textarea[data-cell-ready]:focus))')));
    }
  });
  await run('clipped wide table',async()=>{
    await make('wide',90,16);
    const n=cell(47,12);
    await center(n);await n.click();await tick(200);
    await n.evaluate(e=>{
      const pane=document.querySelector('#pane-center');
      pane.scrollTop+=e.getBoundingClientRect().top-pane.getBoundingClientRect().top+10;
    });
    await tick(230);
    const b=await n.boundingBox(),box=await pane.boundingBox();
    assert.ok(b.y<box.y&&b.y+b.height>box.y);
    assert.ok(await n.evaluate(e=>e.closest('.size-viewport').scrollLeft>0));
    for(const key of ['Control+c','Delete','Control+v','Control+z','Control+y']){
      await check('clipped '+key,n,()=>p.keyboard.press(key));
    }
    assert.equal(await n.locator('textarea').inputValue(),'60');
  });
  for(const [first,last] of [[12,58],[58,12]]){
    await run('offscreen range '+first+' to '+last,async()=>{
      await make('range '+first,95,5);
      const start=cell(first,1),end=cell(last,1);
      await center(start);await start.click();await tick(180);
      await center(end);await end.click({modifiers:['Shift']});await tick(200);
      assert.equal(await p.locator('.cell-picked').count(),Math.abs(first-last)+1);
      const b=await start.boundingBox(),bounds=await pane.boundingBox();
      assert.ok(b.y+b.height<bounds.y||b.y>bounds.y+bounds.height);
      for(const key of ['Control+c','Control+b','Control+z','Control+y','Delete','Control+z']){
        await check('range '+first+' to '+last+' '+key,end,()=>p.keyboard.press(key));
        if(key==='Delete')assert.equal(await end.locator('textarea').inputValue(),'');
      }
      assert.equal(await end.locator('textarea').inputValue(),String(last+2));
    });
  }
  await run('document tags',async()=>{
    await fixture('long document',false);
    await p.evaluate(async()=>{
      const a=window.adcNotebook,id=(await a.getState()).sections[0].id;
      await a.insertParagraph(id,'Intro line\n'.repeat(55));
      const h=await a.insertSection({parentSectionId:id,level:2,titleText:'Middle'});
      const mid=h.state.sections.at(-1).id;
      await a.insertParagraph(mid,'Visible text');
      await a.insertConclusion(mid,'Result');
      await a.insertMathBlock(mid,'x^2');
      await a.edit({action:'code',section:mid,language:'python',code:'gain=77'});
      const canvas=document.createElement('canvas');canvas.width=420;canvas.height=820;
      const png=await new Promise(done=>canvas.toBlob(done));
      await a.pasteImage(mid,4,new Uint8Array(await png.arrayBuffer()));
      await a.insertParagraph(mid,'Tail line\n'.repeat(55));
      await window.__adcnRenderFromMain();
    });
    await tick(480);
    const section=p.locator('#doc-view .adcn-section-card').last();
    const para=section.locator('.paragraph').first();
    for(const kind of ['heading','paragraph','math','code','conclusion','image']){
      const n=kind==='heading'?section:section.locator('.adcn-block-item.'+kind).first();
      if(kind==='heading')await center(n.locator('.adcn-title-preview'));
      else await center(n);
      await check('select '+kind,n,()=>n.locator(':scope > .tag-gutter').click());
      assert.ok(await n.evaluate(el=>el.classList.contains('picked')));
      if(kind==='image'){
        for(const selector of ['#size-protect','#show-labels','#number-figure','.media-align button[data-align]']){
          await check('image '+selector,n,()=>click(selector),650);
        }
      }
    }
    await center(para);await para.locator('textarea').focus();await press('Control+a');
    for(const selector of ['[data-format=bold]','#center-text']){
      await check('format '+selector,para,()=>click(selector));
    }
    for(const key of ['Control+z','Control+y']){
      await check('text '+key,para,()=>p.keyboard.press(key));
    }
  });
};

module.exports.measure=measure;
module.exports.deviations=deviations;
