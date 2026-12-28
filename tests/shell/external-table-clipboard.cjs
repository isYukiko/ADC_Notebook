const assert=require('node:assert/strict');

module.exports=async function({p,fixture,tick,run,record}){
  const cell=key=>p.locator('#doc-view .adcn-table [data-address="'+key+'"]').first();
  async function paste(clip){
    await p.evaluate(({text,html})=>{
      const data=new DataTransfer();
      data.setData('text/plain',text);
      data.setData('text/html',html);
      document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true,bubbles:true}));
    },clip);
    await tick(240);
  }
  async function check(key,fill,bold,align){
    const actual=await cell(key).evaluate(el=>{
      const css=getComputedStyle(el);
      return [css.backgroundColor,css.fontWeight,css.textAlign];
    });
    assert.deepEqual(actual,[fill,bold?'700':'400',align],key+' '+actual.join(' '));
    record(key);
  }
  async function checkFont(key,color,size=''){
    const actual=await cell(key).evaluate(el=>[
      getComputedStyle(el.querySelector('textarea')).color,el.style.fontSize
    ]);
    assert.deepEqual(actual,[color,size],key);
    record(key+' font');
  }
  async function saveAndReopen(){
    await p.evaluate(async()=>{
      const a=window.adcNotebook;
      // Earlier cases can leave other drafts in this isolated test project.
      const {activeProjectId,activeDocumentId}=await a.getState();
      const check=result=>{if(!result.ok)throw Error(result.message)};
      check(await a.switchProject(activeProjectId,true));
      check(await a.saveNow(activeProjectId));
      check(await a.openDocument(activeDocumentId));
      const reopened=await a.reopenLibrary();
      if(!reopened.ok)throw Error(reopened.message);
      await window.__adcnRenderFromMain();
    });
    await tick();
  }
  await run('Paste external styles into existing cells',async()=>{
    await fixture('Foreign styles',true);
    await cell('0:0').click();
    await p.locator('#cell-bar select').first().selectOption('12');
    await tick(200);
    await paste({text:'A\tB',html:'<style>.xl3{background:#abc;font-weight:700;text-align:right;color:#c43;font-size:22pt}</style><table><tr><td class="xl3">A</td><td bgcolor="#d9d9d9" align="center"><b><font color="#0478cd" size="7">B</font></b></td></tr></table>'});
    await check('0:0','rgb(170, 187, 204)',true,'right');
    await check('0:1','rgb(217, 217, 217)',true,'center');
    await checkFont('0:0','rgb(204, 68, 51)','16px');
    await checkFont('0:1','rgb(4, 120, 205)');
    await cell('0:0').click();
    await paste({text:'C\tD',html:'<table><tr><td style="color:transparent">C</td><td>D</td></tr></table>'});
    await saveAndReopen();
    await checkFont('0:0','rgb(204, 68, 51)','16px');
    await checkFont('0:1','rgb(4, 120, 205)');
  });
  await run('Paste external table colors without font sizes',async()=>{
    await fixture('Foreign font colors',false);
    await p.locator('#doc-view .paragraph > .tag-gutter').first().click();
    await paste({text:'A\tB\nC\tD',html:'<style>td{color:#185;font-size:18pt}td.xl5{color:blue}</style><table><tr><td>A</td><td class="xl5">B</td></tr><tr><td class="xl5" style="color:rgb(80,30,10);font-size:28px">C</td><td><span style="color:red">D</span></td></tr></table>'});
    await checkFont('-1:0','rgb(17, 136, 85)');
    await checkFont('-1:1','rgb(0, 0, 255)');
    await saveAndReopen();
    await checkFont('0:0','rgb(80, 30, 10)');
    await checkFont('0:1','rgb(255, 0, 0)');
  });
  if(!process.env.REGMAP_HTML)return;
  const browser=await require('playwright').chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    await page.goto(require('node:url').pathToFileURL(process.env.REGMAP_HTML).href);
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{write:async ([item])=>{window.payload=item}}}));
    for(const [tab,list] of [[3,false],[3,true],[4,false],[4,true]]){
      await run('regMap '+tab+(list?' List':' Map')+' styled HTML to Notebook',async()=>{
        await page.locator('[data-a="page:'+tab+'"]').first().click();
        if(list)await page.locator('.list-switch').click();
        await page.evaluate(()=>window.payload=null);
        await page.locator('[data-a="copy"]').first().click();
        await page.waitForFunction(()=>window.payload);
        const clip=await page.evaluate(async()=>({
          text:await (await payload.getType('text/plain')).text(),
          html:await (await payload.getType('text/html')).text()
        }));
        await fixture('Clipboard '+tab+' '+list,false);
        await p.locator('#doc-view .paragraph > .tag-gutter').first().click();
        await paste(clip);
        const gray='rgb(217, 217, 217)';
        const r=tab===4&&list?0:-1;
        if(tab===4&&list){
          const addresses=await p.locator('#doc-view .adcn-table [data-address]').evaluateAll(cells=>
            cells.filter(c=>c.querySelector('textarea')?.value.startsWith('Address 0x')).map(c=>Number(c.dataset.row)));
          assert.equal(addresses.length,6);
          for(const row of addresses){
            await check(row+':0',gray,true,'left');
            if(row===-1)continue;
            const gap=await p.locator('#doc-view .adcn-table [data-row="'+(row-1)+'"][data-address] textarea').evaluateAll(nodes=>nodes.map(n=>n.value));
            assert.deepEqual(gap,['']);
            assert.equal(await cell((row-1)+':0').getAttribute('colspan'),'10');
          }
        }
        await check(r+':0',gray,true,'center');
        if(!list||tab===4)await check((r+1)+':0',gray,true,'center');
        if(tab===4){
          await check((r+1)+':1','rgb(255, 255, 255)',false,'center');
          assert.equal(await cell((r+1)+':0').getAttribute('rowspan'),'3');
        }
        await p.evaluate(()=>window.__adcnRenderFromMain());
        await check(r+':0',gray,true,'center');
      });
    }
  }finally{await browser.close()}
}
