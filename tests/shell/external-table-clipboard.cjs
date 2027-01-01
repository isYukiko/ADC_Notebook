const assert=require('node:assert/strict');

module.exports=async function({p,fixture,tick,run,record}){
  const cell=key=>p.locator('#doc-view .adcn-table [data-address="'+key+'"]').first();
  async function paste(clip){
    await p.evaluate(({text,html,image})=>{
      const data=new DataTransfer();
      if(text!==undefined)data.setData('text/plain',text);
      data.setData('text/html',html);
      if(image)data.items.add(new File(['preview'],'preview.png',{type:'image/png'}));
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
  const word={
    text:'名称\tB\r\nC\r\n第一段\r\n第二段\tB1\tC1\r\nC2\r\nA2\tB2\t\r\n',
    html:'<table class=MsoNormalTable><tr><td><p>名称</p></td><td colspan=2><p>B</p><p>C</p></td></tr>'+
      '<tr><td><p>第一段<br>第二段</p></td><td><p><span style="color:red">B1<o:p></o:p></span></p></td>'+
      '<td rowspan=2><p>C1</p><p>C2</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>'
  };
  const value=key=>cell(key).locator('textarea').inputValue();
  await run('Word merged cells and paragraphs survive insertion, undo, redo and reopen',async()=>{
    await fixture('Word body',false);
    const first=p.locator('#doc-view .paragraph > .tag-gutter').first();
    await first.click();await p.keyboard.press('Enter');await tick();
    await p.locator('#doc-view .paragraph textarea').first().evaluate(el=>el.setSelectionRange(2,2));
    await paste(word);
    const paragraphs=()=>p.locator('#doc-view .paragraph textarea').evaluateAll(nodes=>nodes.map(el=>el.value));
    assert.deepEqual(await paragraphs(),['al','pha','beta','gamma']);
    assert.equal(await p.locator('#doc-view .adcn-table [data-address]').count(),7);
    assert.equal(await value('-1:1'),'B\nC');
    assert.equal(await value('0:0'),'第一段\n第二段');
    assert.equal(await value('0:2'),'C1\nC2');
    assert.equal(await cell('-1:1').getAttribute('colspan'),'2');
    await p.keyboard.press('Control+z');await tick(220);
    assert.deepEqual(await paragraphs(),['alpha','beta','gamma']);
    assert.equal(await p.locator('#doc-view .adcn-table').count(),0);
    await p.keyboard.press('Control+y');await tick(220);
    await saveAndReopen();
    assert.equal(await cell('0:2').getAttribute('rowspan'),'2');
    assert.equal(await value('1:1'),'B2');
    await checkFont('0:1','rgb(255, 0, 0)');
  });
  await run('HTML-only Word table wins over a preview, standalone drawings stay images',async()=>{
    await fixture('Word selection',false);
    await p.locator('#doc-view .paragraph > .tag-gutter').first().click();
    await paste({html:word.html,image:true});
    assert.equal(await value('0:2'),'C1\nC2');
    assert.equal(await p.evaluate(()=>TableEditing.clipboardTable('','<table><tr><td><img></td></tr></table>',{image:true})),undefined);
    record('Word CF_HTML and image');
  });
  await run('Word single column pastes into selected and editing cells without flattening',async()=>{
    await fixture('Word cells',true);
    await cell('0:0').click();
    const html='<table><tr><td><p>标\n 题</p></td></tr><tr><td><p>"A"</p><p>第二行</p></td></tr></table>';
    await paste({html});
    assert.equal(await value('0:0'),'标题');
    assert.equal(await value('1:0'),'"A"\n第二行');
    await cell('0:1').dblclick();
    await paste({html,text:'标题\r\n"A"\r\n第二行\r\n'});
    assert.equal(await value('1:1'),'"A"\n第二行');
    assert.equal(await p.locator('#doc-view .adcn-table').count(),1);
    record('single column');
  });
  await run('Merged fragments with missing TSV slots keep the cells after each merge',async()=>{
    await fixture('Compact clipboard',false);
    await p.locator('#doc-view .paragraph > .tag-gutter').first().click();
    const fragment={
      html:'<table><tr><td colspan=2>Group</td><td style="color:red">Tail</td></tr>'+
        '<tr><td rowspan=2>V</td><td>First</td><td>1</td></tr><tr><td>Second</td><td>2</td></tr></table>',
      text:'Group\tTail\r\nV\tFirst\t1\r\nSecond\t2\r\n'
    };
    await paste(fragment);
    assert.equal(await p.locator('#doc-view .adcn-table [data-address]').count(),7);
    assert.equal(await cell('-1:0').getAttribute('colspan'),'2');
    assert.equal(await value('-1:2'),'Tail');
    await checkFont('-1:2','rgb(255, 0, 0)');
    assert.equal(await cell('0:0').getAttribute('rowspan'),'2');
    assert.equal(await value('1:1'),'Second');
    assert.equal(await value('1:2'),'2');
    await fixture('Compact cell paste',true);
    await cell('0:1').click();
    await paste(fragment);
    assert.equal(await value('0:0'),'A');
    assert.equal(await cell('0:1').getAttribute('colspan'),'2');
    assert.equal(await value('0:3'),'Tail');
    assert.equal(await cell('1:1').getAttribute('rowspan'),'2');
    assert.equal(await value('2:2'),'Second');
    assert.equal(await value('2:3'),'2');
    record('shifted paste');
  });
  await run('A horizontal merge must fit completely beside a vertical merge',async()=>{
    await fixture('Irregular Word merges',false);
    await p.locator('#doc-view .paragraph > .tag-gutter').first().click();
    await paste({text:'A\tB\tC\tD\r\nE\r\n',
      html:'<table class=MsoNormalTable><tr><td>A</td><td rowspan=2>B</td><td>C</td><td>D</td></tr>'+
        '<tr><td colspan=2 style="color:red">E</td></tr></table>'});
    assert.equal(await cell('-1:1').getAttribute('rowspan'),'2');
    assert.equal(await value('-1:1'),'B');
    assert.equal(await value('0:0'),'');
    assert.equal(await cell('0:2').getAttribute('colspan'),'2');
    assert.equal(await value('0:2'),'E');
    await checkFont('0:2','rgb(255, 0, 0)');
    await saveAndReopen();
    assert.equal(await value('0:2'),'E');
  });
  await run('Excel merged TSV keeps exact whitespace, quoted line breaks and tabs',async()=>{
    await fixture('Merged TSV',false);
    await p.locator('#doc-view .paragraph > .tag-gutter').first().click();
    await paste({text:'Title\t\tEnd\r\n"A\nB"\t"Tab\t""text"""\t  padded  \r\n',
      html:'<table><tr><td colspan=2>Title</td><td>End</td></tr>'+
        '<tr><td>A<br>B</td><td>Tab "text"</td><td>padded</td></tr></table>'});
    assert.equal(await value('0:0'),'A\nB');
    assert.equal(await value('0:1'),'Tab\t"text"');
    assert.equal(await value('0:2'),'  padded  ');
    assert.equal(await cell('-1:0').getAttribute('colspan'),'2');
    record('Excel quoted merged TSV');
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
