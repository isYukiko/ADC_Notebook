const assert=require('node:assert/strict');

// A tab change is intentional. Compare each presented frame to that document's
// own reading position, including the first frame before async images arrive.
async function observeTabs(p,targets,action){
  await p.evaluate(targets=>{
    const pane=document.querySelector('#pane-center'),start=performance.now();
    const frames=[];
    let raf;
    function frame(){
      const name=document.querySelector('#doc-tag-list .tab.sel')?.getAttribute('aria-label');
      const target=targets.find(t=>t.name===name);
      const node=target&&document.querySelector('#doc-view [data-block="'+CSS.escape(target.block)+'"]');
      const box=node?.getBoundingClientRect(),paneBox=pane.getBoundingClientRect();
      frames.push({name,ms:Math.round(performance.now()-start),top:pane.scrollTop,
        dx:box?box.left-paneBox.left-target.x:null,dy:box?box.top-paneBox.top-target.y:null,
        pending:document.querySelectorAll('#doc-view .image-loading').length});
      raf=requestAnimationFrame(frame);
    }
    frame();
    window.__stopTabProbe=()=>{cancelAnimationFrame(raf);delete window.__stopTabProbe;return frames};
  },targets);
  let frames;
  try{await action()}finally{frames=await p.evaluate(()=>window.__stopTabProbe())}
  return frames;
}

function verifyFrames(label,frames,expected){
  const peak=frames.reduce((a,b)=>Math.max(Math.abs(a.dx),Math.abs(a.dy))>=Math.max(Math.abs(b.dx),Math.abs(b.dy))?a:b);
  const path=frames.map(f=>f.name).filter((name,i,names)=>name!==names[i-1]);
  console.log('tabs',label,path.join(' > '),'samples',frames.length,'peak',JSON.stringify(peak));
  assert.deepEqual(path,expected);
  assert.ok(frames.length>=3);
  const bad=frames.find(f=>f.dx===null||f.dy===null||Math.abs(f.dx)>=2||Math.abs(f.dy)>=2);
  assert.ok(!bad,'first jump '+JSON.stringify(bad)+' peak '+JSON.stringify(peak)+' final '+JSON.stringify(frames.at(-1)));
}

// Delay src assignment only. IPC, image loading, decoding and layout use the
// real portable app. Release the images out of order after scroll restoration.
async function holdImages(p){
  await p.evaluate(()=>{
    const proto=HTMLImageElement.prototype,descriptor=Object.getOwnPropertyDescriptor(proto,'src');
    const pending=[];
    Object.defineProperty(proto,'src',{...descriptor,set(value){
      if(this.alt==='Document image')pending.push(()=>descriptor.set.call(this,value));
      else descriptor.set.call(this,value);
    }});
    window.__imageGate={pending,restore(){
      Object.defineProperty(proto,'src',descriptor);
      for(const release of pending.splice(0))release();
      delete window.__imageGate;
    }};
  });
}

module.exports=async function({p,click,tick,press,fixture,run,check,record,center}){
  const tab=name=>'#doc-tag-list .tab[aria-label="'+name+'"]';
  const active=async name=>p.locator(tab(name)+'.sel').waitFor();
  const row=t=>p.locator('#doc-view [data-block="'+t.block+'"]');
  async function prepare(name,images,count=0,tall=false){
    await fixture(name,false);
    const data=await p.evaluate(async({images,count,tall})=>{
      const a=window.adcNotebook,s=await a.getState(),id=s.sections[0].id;
      const add=async text=>{
        const r=await a.insertParagraph(id,text);
        if(!r.ok)throw Error(r.message);
        return r.state.sections[0].blocks.at(-1).id;
      };
      for(let i=0;i<images;i++){
        const canvas=document.createElement('canvas');canvas.width=380;canvas.height=180+i*80;
        const ctx=canvas.getContext('2d');ctx.fillRect(0,0,380,canvas.height);
        const data=Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0));
        const block=await add('image');
        const r=await a.edit({action:'body',section:id,block,source:'image',start:0,end:5,content:{kind:'image',data}});
        if(!r.ok)throw Error(r.message);
      }
      // Separate an offscreen tall paragraph from the async-image tests.
      const lead=images?32:1;
      for(let i=0;i<lead;i++)await add('Lead\n'.repeat(images?2:tall?68:44));
      const block=await add('Read here');
      await add('Tail\n'.repeat(74));
      for(let i=5+lead+images;i<count;i++)await add('Appendix '+i);
      await window.__adcnRenderFromMain();
      return {block,doc:s.activeDocumentId,count:(await a.getState()).statusBar.blockCount};
    },{images,count,tall});
    if(count)assert.equal(data.count,count);
    await p.waitForFunction(n=>document.querySelectorAll('#doc-view .image img').length===n,images);
    await center(row(data));
    await row(data).locator('.tag-gutter').click();await tick(140);
    const pos=await row(data).evaluate(n=>{
      const box=n.getBoundingClientRect(),pane=document.querySelector('#pane-center');
      return {x:box.left-pane.getBoundingClientRect().left,y:box.top-pane.getBoundingClientRect().top,top:pane.scrollTop};
    });
    assert.ok(pos.top>300);
    return {...data,...pos,name};
  }

  await run('rapid tab changes with different reading positions',async()=>{
    const a=await prepare('Read A',0),b=await prepare('Read B',0);
    const shift=await p.locator('#pane-center').evaluate(n=>{
      const before=n.scrollTop;n.scrollTop+=130;return n.scrollTop-before;
    });
    assert.ok(shift>100);await tick(120);b.y-=shift;
    const visits=[a,b,a,b,a];
    const frames=await observeTabs(p,[a,b],async()=>{
      for(const t of visits){
        await p.locator(tab(t.name)).click();
        await active(t.name);
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      }
      await tick(550);
    });
    record('rapid tab round trips');
    verifyFrames('rapid',frames,[b,...visits].map(t=>t.name));
    assert.ok(await row(a).evaluate(n=>n.classList.contains('picked')));
    for(const key of ['Alt+Enter','Control+z','Control+y']){
      await check('returned tab '+key,row(a),()=>p.keyboard.press(key));
      const state=await p.evaluate(()=>window.adcNotebook.getState());
      assert.equal(state.activeDocumentId,a.doc);
      assert.equal(state.statusBar.blockCount,key==='Control+z'?6:7);
    }
    await click(tab(b.name));await active(b.name);await tick(400);
    assert.equal(await p.locator('#doc-view .paragraph').count(),6);
    assert.ok(await row(b).evaluate(n=>n.classList.contains('picked')));
  });

  for(const count of [80,81])await run('tall text on return at '+count+' blocks',async()=>{
    const a=await prepare('Tall '+count,0,count,true),b=await prepare('Short '+count,0);
    const frames=await observeTabs(p,[a,b],async()=>{
      await click(tab(a.name));await active(a.name);await tick(700);
    });
    record('restore tall text '+count);
    verifyFrames('tall '+count,frames,[b.name,a.name]);
  });

  for(const count of [80,81])await run('late images on return at '+count+' blocks',async()=>{
    const a=await prepare('Images '+count,2,count),b=await prepare('Other '+count,0);
    await holdImages(p);
    try{
      const frames=await observeTabs(p,[a,b],async()=>{
        await click(tab(a.name));await active(a.name);
        await p.waitForFunction(()=>window.__imageGate.pending.length===2);
        await tick(460);
        for(const remaining of [1,0]){
          await p.evaluate(()=>window.__imageGate.pending.pop()());
          await p.waitForFunction(n=>document.querySelectorAll('#doc-view .image img').length===2-n,remaining);
          await tick(250);
        }
      });
      record('two deferred images '+count);
      for(const n of [2,1,0])assert.ok(frames.some(f=>f.name===a.name&&f.pending===n),'missing image phase '+n);
      verifyFrames('images '+count,frames,[b.name,a.name]);
    }finally{await p.evaluate(()=>window.__imageGate?.restore())}
  });
};
