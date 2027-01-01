const assert=require('node:assert/strict');

module.exports=async function({p,app,fixture,tick,press,click,run,record}){
  const cell=key=>p.locator('#doc-view .adcn-table [data-address="'+key+'"]').first();
  const value=key=>cell(key).locator('textarea').inputValue();
  const native=process.env.ADC_CELL_CLIPBOARD_NATIVE==='1';
  const text='  "DAC" & <VDD>\n第二行\t±1  ';
  const grid=[[text,'kept','plain','0'],['"quoted"','intact','=D3+1','10'],['A','B','C','D'],['a','b','c','d']];
  const source=['w\tx\ty\tz',...grid.map(row=>row.map(s=>'"'+s.replace(/"/g,'""')+'"').join('\t'))].join('\n');

  async function transfer(action){
    if(native){
      await press('Control+'+{copy:'c',paste:'v',cut:'x'}[action]);
      return;
    }
    const handled=await p.evaluate(action=>{
      const data=action==='paste'?window.cellClip:new DataTransfer();
      const e=new ClipboardEvent(action,{clipboardData:data,cancelable:true,bubbles:true});
      document.activeElement.dispatchEvent(e);
      if(action!=='paste')window.cellClip=data;
      return e.defaultPrevented;
    },action);
    assert.ok(handled,action);
    await tick();
  }
  async function verify(expected){
    const actual=native?await app.evaluate(({clipboard})=>clipboard.readText()):await p.evaluate(()=>window.cellClip.getData('text/plain'));
    assert.equal(actual.replace(/\r\n/g,'\n'),expected);
  }
  await run('Cell copy keeps external plain text literal and internal rows intact',async()=>{
    await fixture('Cell clipboard',false);
    await p.evaluate(async tsv=>{
      const api=window.adcNotebook;
      await api.pasteExcelTable((await api.getState()).sections[0].id,tsv);
      await window.__adcnRenderFromMain();
    },source);
    await tick();
    let receiver;
    if(native)receiver=await app.evaluateHandle(async({BrowserWindow,clipboard})=>{
      const w=new BrowserWindow({show:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true}});
      await w.loadURL('data:text/html,<textarea id="dest"></textarea>');
      const before={text:clipboard.readText(),html:clipboard.readHTML(),rtf:clipboard.readRTF()};
      const image=clipboard.readImage();
      if(!image.isEmpty())before.image=image;
      return {w,before};
    });
    if(!native)await p.evaluate(()=>{
      // Exercise both ClipboardEvent and async menu paths without changing the system clipboard.
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        async write([item]){
          const d=new DataTransfer();
          for(const type of item.types)d.setData(type,await (await item.getType(type)).text());
          window.cellClip=d;
        },
        async writeText(s){window.cellClip=new DataTransfer();window.cellClip.setData('text/plain',s)}
      }});
    });
    try{
      assert.equal(await value('0:0'),text);
      await cell('0:0').click();await transfer('copy');await verify(text);
      if(native){
        // Separate WebContents, plain textarea, native paste. No Notebook paste handler.
        const received=await receiver.evaluate(async({w})=>{
          // Register before paste so even an immediate input event cannot be missed.
          await w.webContents.executeJavaScript(`{
            const dest=document.getElementById('dest');
            dest.focus();
            window.pasted=new Promise((resolve,reject)=>{
              const timeout=setTimeout(()=>reject(new Error('No native paste input within 3s')),3000);
              dest.addEventListener('input',()=>{
                clearTimeout(timeout);
                resolve(dest.value);
              },{once:true});
            });
            void 0;
          }`);
          w.webContents.paste();
          return w.webContents.executeJavaScript('window.pasted');
        });
        assert.equal(received,text);record('native paste in a separate plain text window');
      }
      await cell('2:0').click();await transfer('paste');
      assert.equal(await value('2:0'),text);assert.equal(await value('2:1'),'B');assert.equal(await value('3:0'),'a');
      record('multiline, tabs, literal quotes, spaces');
      await cell('1:0').click();await transfer('cut');await verify('"quoted"');assert.equal(await value('1:0'),'');
      await cell('1:0').click();await transfer('paste');assert.equal(await value('1:0'),'"quoted"');
      record('cut and restore');
      for(const label of ['Copy','Copy Values']){
        const menu=p.locator('#adcn-context-menu');
        await cell('0:0').click({button:'right'});
        if(label==='Copy Values')await menu.getByText('More',{exact:true}).hover();
        await menu.getByText(label,{exact:true}).click();await tick(160);await verify(text);
        await cell('2:2').click();await transfer('paste');
        assert.equal(await value('2:2'),text);assert.equal(await value('2:3'),'D');record(label);
      }
      await cell('0:0').click();await cell('1:1').click({modifiers:['Shift']});await transfer('copy');
      await verify(text+'\tkept\n"quoted"\tintact');
      await cell('2:2').click();await transfer('paste');
      for(const [key,expected] of [['2:2',text],['2:3','kept'],['3:2','"quoted"'],['3:3','intact']])assert.equal(await value(key),expected);
      record('rectangular range');
      if(!native){
        await cell('1:2').click();await transfer('copy');await verify('=D3+1');
        await cell('2:2').click();await transfer('paste');assert.equal(await value('2:2'),'=D4+1');
        record('relative formula references');
        await cell('0:0').dblclick();await tick();
        const handled=await cell('0:0').locator('textarea').evaluate(input=>{
          input.setSelectionRange(2,7);
          const event=new ClipboardEvent('copy',{bubbles:true,cancelable:true,clipboardData:new DataTransfer()});
          input.dispatchEvent(event);
          return event.defaultPrevented;
        });
        assert.equal(handled,false);await press('Escape');record('native editing selection');
      }
      await cell('0:2').click();await cell('0:3').click({modifiers:['Shift']});await click('#cell-bar [data-tool=merge]');
      await cell('0:2').click();await transfer('copy');await verify('plain\n0');
      await cell('3:0').click();await transfer('paste');
      assert.equal(await value('3:0'),'plain\n0');assert.equal(await cell('3:0').evaluate(n=>n.colSpan),2);
      record('merged cell');
      if(!native){
        await cell('1:0').click();await transfer('copy');
        await p.evaluate(()=>window.cellClip.clearData('text/html'));
        await cell('2:0').click();await transfer('paste');assert.equal(await value('2:0'),'quoted');
        record('external TSV of the same text does not reuse internal metadata');
      }
    }finally{
      if(receiver){
        await app.evaluate(({clipboard},[{w,before},expected])=>{
          w.destroy();
          const current=clipboard.readText().replace(/\r\n/g,'\n');
          if([expected,expected+'\tkept\n"quoted"\tintact','"quoted"','plain\n0'].includes(current))clipboard.write(before);
        },[receiver,text]);
        await receiver.dispose();
      }
      if(!native)await p.evaluate(()=>{delete window.cellClip;delete navigator.clipboard});
    }
  });
};
