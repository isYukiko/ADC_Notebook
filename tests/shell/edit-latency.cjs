// Usage after build: node tests/shell/edit-latency.cjs [optional packaged executable]
// Keep the whole sequence in one project: a large document followed by a
// grid exposes layout regressions not reproducible by opening the grid alone.
const {_electron}=require("playwright"),fs=require('fs'),os=require('os'),path=require('path');
const now=()=>performance.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),round=n=>Math.round(n*10)/10;
const cases=['24','360','1000','360:0:0:3','24:100:9','24:300:10'];
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-fluency-')),data=path.join(root,'data');fs.mkdirSync(data);
 const exe=process.argv[2]?path.resolve(process.argv[2]):require('electron');
 const entry=process.argv[2]?[]:[path.resolve('dist/src/shell/main.js')];
 const t=now();
 const app=await _electron.launch({executablePath:exe,args:[...entry,'--library',path.join(root,'library'),'--user-data-dir='+path.join(root,'profile')],timeout:30000});
 try{
 const p=await app.firstWindow();p.setDefaultTimeout(15000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.waitForSelector('.welcome');
 console.log('welcome',round(now()-t),await p.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]));
 const cdp=await p.context().newCDPSession(p); await cdp.send('Performance.enable');
 const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
 const diff=(a,b)=>Object.fromEntries(['ScriptDuration','LayoutDuration','RecalcStyleDuration','TaskDuration','LayoutCount'].map(k=>[k.replace('Duration',''),round((b[k]-a[k])*(k.includes('Duration')?1000:1))]));
 await app.evaluate(({dialog},dir)=>{
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]});dialog.showMessageBox=async()=>({response:0,checkboxChecked:false});
 },data);
 const open=async (key)=>{
   const [n,r,c,every] = key.split(':').map(Number);
   const file=path.join(root,key.replaceAll(':','-')+'.md');
   const text=Array.from({length:n},(_,i)=>((i%20===0?'# Stage '+i+'\n\n':'')+(every&&i%every===1?'$$\nA(\\omega)=\\frac{1}{\\sqrt{(1-(\\omega/\\omega_n)^2)^2+4\\zeta^2(\\omega/\\omega_n)^2}}\n$$':('Sample '+i+' 增益带宽积与相位裕度 ADC simulation. ').repeat(4)))).join('\n\n');
   fs.writeFileSync(file,text);
   await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})},file);
   const setup=await p.evaluate(async([r,c])=>{
    const a=window.adcNotebook;
    let x=await a.importMarkdown();if(!x?.ok)throw Error(x?.message??'bad import');
    if(r){x=await a.pasteExcelTable(x.state.sections[0].id,Array.from({length:r},(_,y)=>Array.from({length:c},(_,x)=> x===2?'DAC code synchronization, '+y+' 产生一个 1→0→1 的 pulse':String(x*y)).join('\t')).join('\n'));if(!x.ok)throw Error(x.message)}
    await a.saveNow();
    const t=performance.now();await window.__adcnRenderFromMain();document.body.offsetHeight;
    return [Math.round(performance.now()-t),x.state.statusBar.blockCount,Math.round(JSON.stringify(x.state).length/1024)];
   },[r,c]);
   if(await p.locator('#adcn[data-browse]').count())await p.click('#btn-browse');
   await sleep(400);
   const sample=await p.evaluate(async()=>{
     const first=document.querySelector('#doc-view .paragraph textarea'),pane=document.querySelector('#pane-center');
     first.focus({preventScroll:true});first.setSelectionRange(2,2);
     const raf=()=>new Promise(requestAnimationFrame);
     const group=(arr)=>{const a=arr.slice().sort((a,b)=>a-b);return [a[Math.floor(a.length/2)],a[Math.floor(a.length*.95)],a.at(-1)].map(x=>Math.round(x*10)/10)};
     const frames=[],sync=[],scroll=[]; let prev=await raf();
     for(let i=0;i<49;i++){const t=performance.now();document.execCommand('insertText',false,'a');first.getBoundingClientRect();sync.push(performance.now()-t);let end=await raf();frames.push(end-prev);prev=end}
     const t=performance.now();if(!await window.__adcnFlushDrafts())throw Error('Flush failed');first.getBoundingClientRect();
     const flush=performance.now()-t;
     await new Promise(r=>setTimeout(r,280));
     const max=pane.scrollHeight-pane.clientHeight;
     prev=await raf();
     for(let i=0;i<65;i++){pane.scrollTop=Math.min(200*i,max);const end=await raf();scroll.push(end-prev);prev=end}
     pane.scrollTop=0;
     return {dom:document.querySelectorAll('#doc-view *').length,type:group(sync),frames:group(frames),scroll:group(scroll),flush:Math.round(flush*10)/10};
   });
   await sleep(250);
   const stateTimes=await p.evaluate(async()=>{const a=[];for(let i=0;i<6;i++){let t=performance.now();await window.adcNotebook.getState();a.push(Math.round(10*(performance.now()-t))/10)}return a});
   const start=await metrics();
   const replay=[];
   for(const op of ['z','y','z','y','z','y']){
     await p.evaluate(()=>{const prev=document.querySelector('#doc-view .paragraph textarea').value;
       window.done=false;
       window.addEventListener('keydown',()=>{const t=performance.now();const probe=()=>{const el=document.querySelector('#doc-view .paragraph textarea');if(el?.value&&el.value!==prev){el.getBoundingClientRect();window.done=performance.now()-t}else requestAnimationFrame(probe)};requestAnimationFrame(probe)},{capture:true,once:true})
     });
     await p.keyboard.press('Control+'+op);
     await p.waitForFunction(()=>window.done!==false,null,{timeout:4500});replay.push(round(await p.evaluate(()=>window.done)));
     await sleep(45);
   }
   const end=await metrics();
   const cell=r?await p.evaluate(async()=>{
     const field=document.querySelector('#doc-view [data-address="0:1"] textarea');field.focus();const times=[];
     for(let i=0;i<6;i++){document.execCommand('insertText',false,'2');const t=performance.now();if(!await window.__adcnFlushDrafts())throw Error('Flush failed');field.getBoundingClientRect();times.push(Math.round(performance.now()-t))}
     return times;
   }):null;
   console.log(JSON.stringify({key,setup,...sample,stateTimes,replay,cpuFor6:diff(start,end),cell,heap:Math.round(end.JSHeapUsedSize/1048576)}));
 };
 await p.evaluate(async()=>{const a=window.adcNotebook;await a.createProject('Perf',await a.chooseStorage())});
 for(const s of cases)await open(s);
 if(errors.length)throw Error(errors.join('\n'));
 }finally{await app.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
