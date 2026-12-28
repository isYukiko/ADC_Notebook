const assert = require('node:assert/strict');

const adc = String.raw`\frac{D_{out}[11:0] + ADC_{OFS}}{4096}\cdot V_{ref} =\frac{1}{10}V_{dac}+\frac{1}{2}V_{ref}=\frac{D_{dac}[11:0]}{4096}\cdot 2.5V-1.25V+\frac{1}{2}V_{ref}=\frac{D_{dac}[11:0]}{4096}\cdot 2.5V`;
const short = 'A=B+C+D+E=F+G+H+I';
const manual = String.raw`\begin{aligned}V&=a+b+c+d+e\\&=f+g+h+i+j\end{aligned}`;
const body = 'Inline $'+adc+'$ and display $$'+adc+'$$';

module.exports = async function equationWidth({p,click,tick,press,fixture,run,record,measure,deviations}) {
  const math = p.locator('#doc-view .adcn-block-item.math');
  const preview = p.locator('#doc-view .paragraph .adcn-rich-preview:has([data-display-tex])');
  const toggle = async enabled=>{
    await click('#settings');
    const item = p.getByRole('menuitemcheckbox',{name:'Equation Auto Wrap'});
    assert.equal(await item.getAttribute('aria-checked'),String(!enabled));
    await item.click();
    await tick(100);
  };

  await run('Equation Auto Wrap follows available width',async()=>{
    await fixture('Equation width',false);
    await press('Control+0');
    await p.evaluate(async({adc,short,manual,body})=>{
      const api = window.adcNotebook, id = (await api.getState()).sections[0].id;
      for (const [tex,numbered] of [[adc,false],[adc,true],[short,false],[manual,false]]) {
        const result = await api.insertMathBlock(id,tex,undefined,numbered);
        if (!result.ok) throw Error(result.message);
      }
      await api.insertParagraph(id,body);
      await window.__adcnRenderFromMain();
      await document.fonts.ready;
    },{adc,short,manual,body});
    await tick(150);
    const inline = preview.locator(':scope > .katex');
    const inlineHtml = await inline.innerHTML();
    assert.equal(await inline.locator('.mtable').count(),0);
    const displays = p.locator('#doc-view .math .equation-content, #doc-view .paragraph [data-display-tex] .katex-display');
    const read = ()=>displays.evaluateAll(nodes=>nodes.map(n=>({
      available:n.clientWidth, overflow:n.scrollWidth-n.clientWidth, wrapped:!!n.querySelector('.mtable')
    })));
    const initial = await read();
    await toggle(false);
    // Read unwrapped KaTeX at the actual font size. A numbered equation has
    // less room than an unnumbered one even when their outer boxes match.
    const natural = await math.locator('.equation-content > .katex-display').evaluateAll(ns=>ns.map(n=>n.offsetWidth));
    const unwrapped = await read();
    await toggle(true);
    assert.equal(natural.length,4);
    assert.ok(natural.every(w=>w>0));
    assert.deepEqual(unwrapped.map(n=>n.wrapped),[false,false,false,true,false]);
    const [long,,small] = natural;
    const check = async (label,rows)=>{
      record(label);
      for (const [i,width] of [[0,long],[1,long],[2,small],[4,long]]) {
        const {available,overflow,wrapped} = rows[i];
        const detail = label+' display '+i+' '+JSON.stringify({width,available,overflow,wrapped});
        assert.equal(wrapped,width>available+1,detail);
        assert.ok(overflow<=1,detail);
      }
      assert.ok(rows[3].wrapped);
      assert.equal(await math.last().locator('annotation').textContent(),manual);
      assert.equal(await inline.innerHTML(),inlineHtml);
      assert.equal(await preview.locator('[data-display-tex]').getAttribute('data-display-tex'),adc);
      assert.equal(await math.locator('.eq-number').innerText(),'(1.1)');
    };
    await check('default width',initial);
    for (const swap of [false,true,false]) {
      await math.evaluateAll(([plain,numbered,brief,aligned],{long,small,swap})=>{
        const inset = n=>n.offsetWidth-n.querySelector('.equation-content').clientWidth;
        const nearFit = long+inset(plain)+6;
        plain.style.width = (swap?long*0.6:nearFit)+'px';
        numbered.style.width = (swap?long+inset(numbered)+6:nearFit)+'px';
        brief.style.width = (swap?small+inset(brief)+6:small*0.7)+'px';
        aligned.style.width = (swap?100:long)+'px';
      },{long,small,swap});
      await preview.evaluate((n,w)=>n.style.width=w+'px',swap?long+6:long*0.6);
      await tick(140);
      const rows = await read();
      assert.deepEqual(rows.map(n=>n.wrapped),[swap,!swap,!swap,true,!swap],JSON.stringify(rows));
      await check(swap?'narrow standalone':'number consumes remaining width',rows);
    }
    const blocks = await p.evaluate(async()=>(await window.adcNotebook.getState()).sections[0].blocks);
    assert.deepEqual(blocks.filter(b=>b.kind==='math').map(b=>b.tex),[adc,adc,short,manual]);
    assert.equal(blocks.at(-1).text,body);
  });

  for(const count of [79,80,81])await run('Equation Auto Wrap keeps the reading position at '+count+' blocks',async()=>{
    await fixture('Equation reading position '+count,false);
    await p.evaluate(async ({tex,count})=>{
      const api = window.adcNotebook, id = (await api.getState()).sections[0].id;
      for(let i=3;i<count-4;i++)await api.insertParagraph(id,'Filler '+i);
      await api.insertMathBlock(id,tex);
      await api.insertParagraph(id,'Display $$'+tex+'$$');
      for (const text of ['Reading position','After\n'.repeat(60)]) await api.insertParagraph(id,text);
      await window.__adcnRenderFromMain();
    },{tex:adc,count});
    assert.equal(await p.locator('#doc-view.large-doc').count(),Number(count>80));
    const anchor = p.locator('#doc-view .paragraph').filter({hasText:'Reading position'});
    const locate = ()=>anchor.evaluate(n=>n.scrollIntoView({block:'start',behavior:'instant'}));
    await locate();
    await tick(220);
    for (const host of [math.locator('.equation-content'),preview]) await host.evaluate(n=>n.style.width='480px');
    await tick(150);
    await locate();
    await tick(180);
    const tables = p.locator('#doc-view .mtable');
    assert.equal(await tables.count(),2);
    const traces = [];
    for (const enabled of [false,true]) {
      const name = 'toggle wrap '+enabled;
      record(name);
      const result = await measure(p,anchor,()=>toggle(enabled));
      traces.push({name,enabled,result,count:await tables.count()});
    }
    for (const {name,enabled,result,count} of traces) {
      console.log('equation viewport',name,result.count,'samples',result.peaks.y.delta,'px');
      assert.equal(count,enabled?2:0);
      assert.deepEqual(deviations(result),[],name+' '+JSON.stringify(result.peaks));
    }
  });
};
