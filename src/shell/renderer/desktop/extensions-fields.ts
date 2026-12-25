import {pick, sessionState, t} from './runtime.js';
import {button, tip} from './ui-dialogs.js';

function adeSources(kind:string){
  return (sessionState.currentState?.sections??[]).flatMap(s=>s.blocks.flatMap(b=>b.record?.type===kind?[b.record.fields]:[]));
}

export function adeField(form:HTMLFormElement,type:string,key:string,label:HTMLLabelElement,field:HTMLElement){
  const section=key==='Test'?({sim:'Test Setup',spec:'Output Spec',pvt:'Results Setup'} as Record<string,string>)[type]:
    key==='Corner'?'Corners & History':key==='Analyses'?'Analyses & Outputs':key==='Unit'?'Limits':undefined;
  if(section){
    const h=document.createElement('strong');h.className='wide ade-heading';h.textContent=section;form.append(h);
  }
  const labels:Record<string,string>={Parameter:'Output / Parameter',Expression:'Output Expression',Minimum:'Min ≥',Maximum:'Max ≤',Typical:'Typ · Reference',Module:'DUT / Module',Environment:'ADE',Corner:'Process / Corners',Supply:'VDD (V)',Temperature:'Temperature (°C)',Options:'Analysis / Run Options',Notes:t('Notes'),Variables:'Design Variables',Outputs:'Outputs / Expressions'};
  label.textContent=labels[key]??label.textContent;
  const hints:Record<string,string>={Test:'AC_gain',Module:'OTA',View:'maestro',Cell:'tb_ota',Corner:'TT, SS, FF',Supply:'1.62, 1.8, 1.98',Temperature:'-40, 27, 125',Options:'tran stop=10u maxstep=1n',Variables:'VDD=1.8\nCL=2p',Outputs:'Gain = …\nPM = …',History:'Interactive.0',Result:'/work/.../psf',Parameter:'Gain',Conditions:'CL=2p, VDD=1.8 V',Expression:'Calculator / OCEAN expression',Planned:'Auto'};
  if(key==='Parameter')field.setAttribute('required','');
  if(hints[key])field.setAttribute('placeholder',hints[key]!);
  if(key==='Test'&&type==='spec'){
    const list=document.createElement('datalist');list.id='ade-tests';
    for(const s of adeSources('sim'))list.append(new Option('',s.Test||s.Module));
    field.setAttribute('list',list.id);form.append(list);
  }

}

export function cornerSweep(form:HTMLFormElement,body:HTMLTableSectionElement,row:(values:string[])=>void){
  const get=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
  const sims=adeSources('sim'),specs=adeSources('spec');
  const panel=document.createElement('details');panel.className='wide ade-generator';panel.open=!!specs.length;form.append(panel);
  const title=document.createElement('summary');title.textContent=pick('Generate Corner Sweep','生成工艺角扫描');panel.append(title);
  const group=document.createElement('div');group.className='ade-sweep';panel.append(group);
  function choose(label:string,items:string[]){
    const select=document.createElement('select');select.setAttribute('aria-label',label);
    select.add(new Option(label,''));
    items.forEach((v,i)=>select.add(new Option(v,String(i))));
    group.append(select);return select;
  }
  const setup=choose('Simulation Setup',sims.map(s=>[s.Test,s.Module,s.History].filter(Boolean).join(' · ')||'Simulation'));
  const spec=choose('Output Spec',specs.map(s=>[s.Test,s.Parameter,s.Unit,s.Conditions].filter(Boolean).join(' · ')));
  const axes=['Process','VDD (V)','Temp (°C)'].map((name,i)=>{
    const label=document.createElement('label');label.textContent=name;
    const input=document.createElement('input');input.placeholder=['TT, SS, FF','1.62, 1.8, 1.98','-40, 27, 125'][i]!;
    label.append(input);group.append(label);return input;
  });
  const values=()=>axes.map(a=>[...new Set(a.value.split(/[,;，；]+/).map(x=>x.trim()).filter(Boolean))]);
  const count=()=>{
    const n=values().reduce((n,v)=>n*Math.max(1,v.length),1);
    generate.textContent=pick('Append '+n+' Points','追加 '+n+' 个点');
    generate.disabled=spec.value===''||n>2000;
    generate.title=n>2000?'Maximum 2,000 points per sweep':'';
  };
  setup.onchange=()=>{
    if(!setup.value)return;
    const s=sims[+setup.value]!;
    if(Array.from(body.rows).some(tr=>Array.from(tr.querySelectorAll('input')).some(input=>input.value))&&
      (get('Test').value&&get('Test').value!==(s.Test||s.Module)||get('History').value&&get('History').value!==s.History)){
      setup.value='';tip('Keep the original test and history for existing measurements.');return;
    }
    get('Test').value=s.Test||s.Module||'';get('History').value=s.History||'';
    [s.Corner,s.Supply,s.Temperature].forEach((v,j)=>axes[j]!.value=v??'');count();
  };
  const key=(v:string[])=>JSON.stringify([v[0],v[1],v[5]]);
  const generate=button(group,'',()=>{
    const s=specs[+spec.value]!;
    if(!s?.Parameter||!s.Minimum?.trim()&&!s.Maximum?.trim()){tip('Choose a Spec with a parameter and at least one limit.');return}
    const test=get('Test');
    if(test.value&&s.Test&&test.value!==s.Test){tip('Choose a Spec for the same test.');return}
    if(!test.value)test.value=s.Test??'';
    const [ps,vs,ts]=values().map(v=>v.length?v:['']);
    if(!values().some(v=>v.length)){tip('Enter a process, voltage or temperature.');return}
    const unit=(s:string,u:string)=>s&&Number.isFinite(Number(s))?s+' '+u:s;
    const existing=new Set<string>();
    for(const tr of Array.from(body.rows)){
      const v=Array.from(tr.querySelectorAll('input'),x=>x.value);
      if(v.some(Boolean))existing.add(key(v));else tr.remove();
    }
    const before=body.rows.length;
    for(const p of ps!)for(const v of vs!)for(const temp of ts!){
      const corner=[p,unit(v,'V'),unit(temp,'°C')].filter(Boolean).join(' · ');
      const data=[s.Parameter,s.Unit??'',s.Minimum??'',s.Maximum??'','',corner];
      if(existing.has(key(data)))continue;
      row(data);existing.add(key(data));
    }
    if(body.rows.length===before)tip('These points are already in the grid.');
    const plan=get('Planned');
    if(!plan.value||+plan.value===before)plan.value=String(body.rows.length);
  },'outline');
  axes.forEach(a=>a.oninput=count);spec.onchange=count;count();
  if(!specs.length)spec.options[0]!.text='Add a Spec Tag first';
}
