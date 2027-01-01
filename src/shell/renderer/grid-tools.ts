namespace GridTools {
  export function submenu(btn:HTMLButtonElement){
    btn.setAttribute('aria-haspopup','menu');
    btn.insertAdjacentHTML('beforeend','<svg aria-hidden="true" class="lucide"><use href="#ic-ChevronRight"/></svg>');
  }
  export const fontSizes=['Larger','Normal','Smaller'];
  export function fontPixels(name:string,base:number){
    return Math.round(base*(name==='Smaller'?0.8:name==='Larger'?1.2:1));
  }
  // Mixed is a display-only option. Never offer it as a formatting choice.
  export function showFontSize(select:HTMLSelectElement,value:string){
    const mixed=select.querySelector('option[value=""]');
    if(value) mixed?.remove();
    else if(!mixed){
      const hint=new Option('—','');
      hint.hidden=hint.disabled=true;
      select.add(hint);
    }
    select.value=value;
  }
  export function fontName(value:number,base:number){
    return value<base?'Smaller':value>base?'Larger':'Normal';
  }
  type Cell=HTMLTableCellElement;
  type Data=import('../../tables/engineering').GridResult;
  type Rule=NonNullable<import('../../contracts').CellStyle['rule']>;
  export function letters(i:number){
    let s='';
    for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;
    return s;
  }
  const status=document.getElementById('cell-stats')!;
  const format=(n:number)=>Number(n.toPrecision(7)).toString();
  export function stats(selected?:Set<Cell>,data?:Data){
    status.hidden=true;status.textContent='';
    if(!selected||!data)return;
    const groups=new Map<string,number[]>();
    for(const cell of selected){
      const v=data.numbers[cell.dataset.address!];
      if(!v)continue;
      if(!groups.has(v.unit))groups.set(v.unit,[]);
      groups.get(v.unit)!.push(v.n);
    }
    const lines:string[]=[];
    for(const [unit,x] of groups){
      x.sort((a,b)=>a-b);
      const n=x.length,lo=x[0]!,hi=x[n-1]!;
      let sum=0,mean=0,m2=0;
      x.forEach((v,i)=>{sum+=v;const d=v-mean;mean+=d/(i+1);m2+=d*(v-mean)});
      const median=(x[Math.floor(n/2)]!+x[Math.floor((n-1)/2)]!)/2;
      lines.push((unit?'['+unit+']  ':'')+UiI18n.pick(
        'Count '+n+'   Avg '+format(mean)+'   Min '+format(lo)+'   Max '+format(hi)+
          '   Sum '+format(sum)+'   σ '+format(Math.sqrt(m2/n))+'   P–P '+format(hi-lo)+'   Median '+format(median),
        '计数 '+n+'   均值 '+format(mean)+'   最小 '+format(lo)+'   最大 '+format(hi)+
          '   总和 '+format(sum)+'   σ '+format(Math.sqrt(m2/n))+'   峰峰值 '+format(hi-lo)+'   中位数 '+format(median),
      ));
    }
    if(!lines.length)return;
    status.hidden=false;status.title=UiI18n.pick(
      'Population standard deviation (σ) · Peak-to-peak (P–P)\n',
      '总体标准差 (σ) · 峰峰值 (P–P)\n',
    )+lines.join('\n');
    status.textContent=lines.join('     |     ');
  }
  // Layout is fractional. Only quantize at the integer track storage boundary,
  // carrying the remainder so the Nth divider stays at the measured position.
  export function trackSizes(elements:ArrayLike<Element>,axis:'width'|'height',zoom:number,extra=0){
    let edge=0;
    const minimum=axis==='width'?32:24;
    return Array.from(elements,el=>{
      const start=Math.round(edge);
      edge+=el.getBoundingClientRect()[axis]/zoom;
      return Math.max(minimum,Math.round(edge)-start+extra);
    });
  }
  export function coordinates(table:HTMLTableElement,select:(axis:string,index:number,e:MouseEvent)=>void){
    const frame=table.parentElement!;
    frame.classList.add('with-axes');
    const axes=document.createElement('div');axes.className='grid-axes';frame.append(axes);
    function create(axis:string,i:number,text:string){
      const b=document.createElement('button');b.textContent=text;b.dataset.axis=axis;
      b.title=axis==='all'?UiI18n.t('Select Table'):UiI18n.pick((axis==='row'?'Row ':'Column ')+text,(axis==='row'?'第 '+text+' 行':'第 '+text+' 列'));
      b.onpointerdown=e=>{e.stopPropagation();e.preventDefault();if(e.button===0)select(axis,i,e)};
      b.onclick=e=>{e.stopPropagation();if(!e.detail)select(axis,i,e)};
      b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();select(axis,i,e)};
      axes.append(b);return b;
    }
    create('all',0,'◩');
    const rows=Array.from(table.rows,(el,i)=>({el,b:create('row',i-1,String(i+1))}));
    const cols=Array.from(table.querySelectorAll('col'),(el,i)=>({el,b:create('col',i,letters(i))}));
    const observer=new ResizeObserver(()=>{
      // Match real edges, including collapsed borders and the axes' own inset.
      // Read everything before writing styles to avoid per-button reflows.
      const origin=frame.getBoundingClientRect(),zoom=table.currentCSSZoom||1;
      const x=cols.map(({el})=>el.getBoundingClientRect());
      const y=rows.map(({el})=>el.getBoundingClientRect());
      cols.forEach(({b},i)=>{
        b.style.left=(x[i]!.left-origin.left)/zoom+'px';
        b.style.width=x[i]!.width/zoom+'px';
      });
      rows.forEach(({b},i)=>{
        b.style.top=(y[i]!.top-origin.top)/zoom+'px';
        b.style.height=y[i]!.height/zoom+'px';
      });
    });
    observer.observe(table);rows.forEach(({el})=>observer.observe(el));cols.forEach(({el})=>observer.observe(el));
    return ()=>{observer.disconnect();axes.remove()};
  }
  export function rulePanel(current:Rule|undefined,palette:readonly (readonly [string,string,string])[],show:(title:string,html:string)=>void,apply:(rule?:Rule)=>void){
    const t=UiI18n.t;
    show(t('Conditional Formatting'),
      '<div class="rule-fields"><label>'+t('Highlight Cells If')+'<select id="rule-op"></select></label>'+
      '<label>'+t('Value or Reference')+'<input id="rule-a" maxlength="128" placeholder="'+UiI18n.pick('80, 1.2V or $B2','80、1.2V 或 $B2')+'"></label>'+
      '<label>'+t('Upper Bound')+'<input id="rule-b" maxlength="128"></label>'+
      '<div class="dim">'+UiI18n.pick('References adjust from the top-left cell. Use $B$2 to fix both axes.','单元格引用会随左上角自动偏移，使用 $B$2 可锁定行列。')+'</div>'+
      '<label>'+t('Fill')+'</label><div class="row" id="rule-colors"></div><div class="actions">'+
      '<button id="rule-remove">'+t('Remove Rule')+'</button><button class="solid" id="rule-apply">'+t('Apply')+'</button></div></div>');
    const dialog=document.querySelector<HTMLDialogElement>('#panel')!;
    const op=dialog.querySelector<HTMLSelectElement>('#rule-op')!;
    for(const [key,name] of Object.entries({'<':'Less Than','<=':'At Most','>':'Greater Than','>=':'At Least','=':'Equal To','!=':'Not Equal To',
      between:'Between',outside:'Outside',min:'Minimum',max:'Maximum'}))op.add(new Option(t(name),key));
    const a=dialog.querySelector<HTMLInputElement>('#rule-a')!,b=dialog.querySelector<HTMLInputElement>('#rule-b')!;
    const update=()=>{
      a.parentElement!.hidden=['min','max'].includes(op.value);
      b.parentElement!.hidden=!['between','outside'].includes(op.value);
    };
    if(current){
      op.value=current.op;
      if(!['min','max'].includes(current.op)){a.value=current.a;b.value=current.b}
    }
    op.onchange=update;update();
    const colors=dialog.querySelector<HTMLElement>('#rule-colors')!;
    let color=current?.color??'#ff0000';
    for(const [name,hex,tick] of palette){
      const swatch=document.createElement('button');
      const label=t(name);
      swatch.title=label;swatch.setAttribute('aria-label',label);swatch.dataset.color=hex;swatch.style.setProperty('--tick-ink',tick);swatch.style.background=hex;
      swatch.setAttribute('aria-pressed',String(color.toLowerCase()===hex));
      swatch.onclick=()=>{color=hex;colors.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el===swatch)))};
      colors.append(swatch);
    }
    dialog.querySelector<HTMLButtonElement>('#rule-remove')!.onclick=()=>{dialog.close();apply()};
    dialog.querySelector<HTMLButtonElement>('#rule-apply')!.onclick=()=>{
      dialog.close();apply({op:op.value,a:a.value.trim(),b:b.value.trim(),color});
    };
  }
}
