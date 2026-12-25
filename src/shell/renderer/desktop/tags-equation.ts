import {ViewBlock} from './contracts.js';
import {insertFromPanel, runAction} from './core-commands.js';
import {editorFocus} from './interaction-focus.js';
import {jumpTo} from './interaction-navigation.js';
import {equationHtml, mountMath} from './render-math.js';
import {api, el, isBrowseMode, pick, sessionState, t} from './runtime.js';
import {paragraphInsert} from './tags-text.js';
import {button, panel, panelActions, showPanel, tip} from './ui-dialogs.js';
import {esc} from './ui-icons.js';
import {expandPath} from './ui-search.js';
import {autoWrap} from './ui-settings.js';

export function numberControl(id:string,checked=false){
  return '<label class="equation-number-option"><input type="checkbox" id="'+id+'" '+(checked?'checked':'')+'> '+t('Show Equation Number')+'</label>';
}

export function equationPicker(field:HTMLTextAreaElement){
  const start=field.selectionStart,end=field.selectionEnd;
  const block=field.closest<HTMLElement>('[data-block]');
  const id=block?.dataset.block;
  if(!id||!block)return;
  const choices=sessionState.currentState?.sections.flatMap(s=>s.blocks.filter(b=>b.equationNumber).map(b=>({b,s})))??[];
  if(!choices.length){tip('Enable Number equation in the properties of a display equation first.');return}
  const source=field.value;
  if(Array.from(source.matchAll(/\[\[eq:[\w-]+\]\]|\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g)).some(m=>
    [start,end].some(p=>p>m.index!&&p<m.index!+m[0].length))){
    tip('Place the cursor outside equations and references.');return;
  }
  showPanel('Insert equation reference','<div id="eq-list"></div>');
  for(const {b,s} of choices){
    const row=button(el('eq-list'),'<strong class="eq-number">('+b.equationNumber+')</strong><span>'+esc(s.number+' '+s.titleText)+'</span><div>'+equationHtml(b)+'</div>',()=>{
      panel.close();
      if(!field.isConnected||field.value!==source)return;
      field.blur();
      const next=source.slice(0,start)+'[[eq:'+b.id+']]'+source.slice(end);
      void runAction(()=>api.updateBlockInlineText(id,block.classList.contains('conclusion')?'conclusion':'body',next));
    },'eq-choice');
    row.title=b.tex??'';
  }
  el('eq-list').querySelector('button')?.focus();
}

export function followEquation(event:MouseEvent,link:HTMLElement){
  event.preventDefault();event.stopPropagation();
  const target=Array.from(document.querySelectorAll<HTMLElement>('.adcn-block-item.math')).find(b=>b.dataset.block===link.dataset.equation);
  if(!target)return;
  const card=target.closest<HTMLElement>('.adcn-section-card')!;
  mountMath(target);
  expandPath(card);
  jumpTo(target,'center');
  target.animate([{backgroundColor:'#dbeafe'},{backgroundColor:'transparent'}],{duration:1500});
}

export function normalizeFieldValue(field:HTMLInputElement|HTMLTextAreaElement,activeCaret?:number){
  const value=field.value;
  const clean=field.id==='tex'?MathPunctuation.tex(value):MathPunctuation.inline(value,activeCaret);
  if(value===clean)return;
  const start=field.selectionStart??value.length,end=field.selectionEnd??start;
  const offset=(pos:number)=>{
    if(clean.length===value.length)return pos;
    let shift=0;
    for(let i=0;i<pos;i++)if(value[i]==='…'&&clean[i+shift]==='.')shift+=2;
    return pos+shift;
  };
  const top=field.scrollTop,left=field.scrollLeft;
  field.value=clean;
  if(document.activeElement===field)field.setSelectionRange(offset(start),offset(end));
  field.scrollTop=top;field.scrollLeft=left;
}

function normalizeFormulaField(event:Event){
  const field=event.target;
  if(!(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)||
    !field.matches('#tex,.adcn-title-input,.adcn-textarea,.table-header-input,.adcn-table-cell-input'))return;
  if(event.type==='input'&&(event as InputEvent).isComposing)return;
  const caret=event.type==='blur'?undefined:(field.selectionEnd??field.selectionStart??field.value.length);
  normalizeFieldValue(field,caret);
}

type MathPreset={label:string;tex:string;tip?:string;katex?:boolean;wrap?:[string,string];caret?:number};

export const MATH_PRESET_GROUPS:readonly {id:string;en:string;zh:string;kind:'greek'|'struct';items:readonly MathPreset[]}[]=[
  {
    id:'greek-lower',en:'Greek (a–z)',zh:'希腊小写',kind:'greek',
    items:[
      {label:'α',tex:'\\alpha'},{label:'β',tex:'\\beta'},{label:'γ',tex:'\\gamma'},{label:'δ',tex:'\\delta'},
      {label:'ε',tex:'\\varepsilon'},{label:'ϵ',tex:'\\epsilon'},{label:'ζ',tex:'\\zeta'},{label:'η',tex:'\\eta'},
      {label:'θ',tex:'\\theta'},{label:'ϑ',tex:'\\vartheta'},{label:'ι',tex:'\\iota'},{label:'κ',tex:'\\kappa'},
      {label:'λ',tex:'\\lambda'},{label:'μ',tex:'\\mu'},{label:'ν',tex:'\\nu'},{label:'ξ',tex:'\\xi'},
      {label:'ο',tex:'\\omicron'},{label:'π',tex:'\\pi'},{label:'ϖ',tex:'\\varpi'},{label:'ρ',tex:'\\rho'},
      {label:'ϱ',tex:'\\varrho'},{label:'σ',tex:'\\sigma'},{label:'ς',tex:'\\varsigma'},{label:'τ',tex:'\\tau'},
      {label:'υ',tex:'\\upsilon'},{label:'φ',tex:'\\varphi'},{label:'ϕ',tex:'\\phi'},{label:'χ',tex:'\\chi'},
      {label:'ψ',tex:'\\psi'},{label:'ω',tex:'\\omega'},
    ],
  },
  {
    id:'greek-upper',en:'Greek (A–Z)',zh:'希腊大写',kind:'greek',
    items:[
      {label:'Α',tex:'\\Alpha'},{label:'Β',tex:'\\Beta'},{label:'Γ',tex:'\\Gamma'},{label:'Δ',tex:'\\Delta'},
      {label:'Ε',tex:'\\Epsilon'},{label:'Ζ',tex:'\\Zeta'},{label:'Η',tex:'\\Eta'},{label:'Θ',tex:'\\Theta'},
      {label:'Ι',tex:'\\Iota'},{label:'Κ',tex:'\\Kappa'},{label:'Λ',tex:'\\Lambda'},{label:'Μ',tex:'\\Mu'},
      {label:'Ν',tex:'\\Nu'},{label:'Ξ',tex:'\\Xi'},{label:'Ο',tex:'\\Omicron'},{label:'Π',tex:'\\Pi'},
      {label:'Ρ',tex:'\\Rho'},{label:'Σ',tex:'\\Sigma'},{label:'Τ',tex:'\\Tau'},{label:'Υ',tex:'\\Upsilon'},
      {label:'Φ',tex:'\\Phi'},{label:'Χ',tex:'\\Chi'},{label:'Ψ',tex:'\\Psi'},{label:'Ω',tex:'\\Omega'},
    ],
  },
  {
    id:'ops-matrix-braces',en:'Sum · Integral · Matrix · Braces',zh:'求和·积分·矩阵·大括号',kind:'struct',
    items:[
      {label:'\\sum_{i=1}^{N}',tex:'\\sum_{i=1}^{N} ',tip:'Sum / 求和',katex:true},
      {label:'\\sum_{n=-\\infty}^{+\\infty}',tex:'\\sum_{n=-\\infty}^{+\\infty} ',tip:'Infinite Sum / 无穷求和',katex:true},
      {label:'\\prod_{i=1}^{N}',tex:'\\prod_{i=1}^{N} ',tip:'Product / 连乘',katex:true},
      {label:'\\int_{a}^{b}',tex:'\\int_{a}^{b}  \\,dx',tip:'Definite Integral / 定积分',katex:true,caret:13},
      {label:'\\int_{-\\infty}^{+\\infty}',tex:'\\int_{-\\infty}^{+\\infty}  \\,dt',tip:'Infinite Integral / 无穷积分',katex:true,caret:26},
      {label:'\\iint_{D}',tex:'\\iint_{D}  \\,dx\\,dy',tip:'Double Integral / 二重积分',katex:true,caret:10},
      {label:'\\oint_{C}',tex:'\\oint_{C}  \\,dl',tip:'Contour Integral / 环路积分',katex:true,caret:10},
      {label:'\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',tex:'\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',tip:'2×2 Matrix ( ) / 2×2 圆括号矩阵',katex:true},
      {label:'\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}',tex:'\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}',tip:'2×2 Matrix [ ] / 2×2 方括号矩阵',katex:true},
      {label:'\\begin{pmatrix}a&b&c\\\\d&e&f\\\\g&h&i\\end{pmatrix}',tex:'\\begin{pmatrix} a_{11} & a_{12} & a_{13} \\\\ a_{21} & a_{22} & a_{23} \\\\ a_{31} & a_{32} & a_{33} \\end{pmatrix}',tip:'3×3 Matrix / 3×3 矩阵',katex:true},
      {label:'\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}',tex:'\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}',tip:'Determinant | | / 行列式',katex:true},
      {label:'\\begin{cases}a,&x\\ge 0\\\\b,&x<0\\end{cases}',tex:'\\begin{cases} a, & x \\ge 0 \\\\ b, & x < 0 \\end{cases}',tip:'Piecewise Brace (2 rows) / 大花括号分段(2行)',katex:true},
      {label:'\\begin{cases}a\\\\b\\\\c\\end{cases}',tex:'\\begin{cases} a, & c_1 \\\\ b, & c_2 \\\\ c, & c_3 \\end{cases}',tip:'Piecewise Brace (3 rows) / 大花括号分段(3行)',katex:true},
      {label:'\\left\\{\\ \\ \\right\\}',tex:'\\left\\{  \\right\\}',tip:'Large Braces / 自适应大花括号',katex:true,wrap:['\\left\\{ ',' \\right\\}'],caret:8},
      {label:'\\begin{aligned}y&=a\\\\&=b\\end{aligned}',tex:'\\begin{aligned} y &= a + b \\\\ &= c \\end{aligned}',tip:'Aligned Equations / 多行对齐公式',katex:true},
    ],
  },
  {
    id:'common',en:'Common',zh:'常用结构与符号',kind:'struct',
    items:[
      {label:'\\frac{a}{b}',tex:'\\frac{a}{b}',tip:'Fraction / 分式',katex:true,wrap:['\\frac{','}{}'],caret:6},
      {label:'\\sqrt{x}',tex:'\\sqrt{x}',tip:'Square Root / 根号',katex:true,wrap:['\\sqrt{','}'],caret:6},
      {label:'\\frac{\\partial y}{\\partial x}',tex:'\\frac{\\partial y}{\\partial x}',tip:'Partial Derivative / 偏导数',katex:true},
      {label:'\\frac{dy}{dt}',tex:'\\frac{dy}{dt}',tip:'Derivative / 微分',katex:true},
      {label:'\\left(\\ \\right)',tex:'\\left(  \\right)',tip:'Auto Parentheses / 自适应括号',katex:true,wrap:['\\left( ',' \\right)'],caret:7},
      {label:'\\left|\\ \\right|',tex:'\\left|  \\right|',tip:'Magnitude / 绝对值与模值',katex:true,wrap:['\\left| ',' \\right|'],caret:7},
      {label:'\\overline{x}',tex:'\\overline{x}',tip:'Overline / 均值或均方上划线',katex:true,wrap:['\\overline{','}'],caret:10},
      {label:'\\vec{x}',tex:'\\vec{x}',tip:'Vector / 向量',katex:true,wrap:['\\vec{','}'],caret:5},
      {label:'\\cdot',tex:'\\cdot ',tip:'Dot / 点乘',katex:true},
      {label:'\\times',tex:'\\times ',tip:'Times / 乘号',katex:true},
      {label:'\\pm',tex:'\\pm ',tip:'Plus-Minus / 正负号',katex:true},
      {label:'\\infty',tex:'\\infty',tip:'Infinity / 无穷大',katex:true},
      {label:'\\le',tex:'\\le ',tip:'Less or Equal / 小于等于',katex:true},
      {label:'\\ge',tex:'\\ge ',tip:'Greater or Equal / 大于等于',katex:true},
      {label:'\\approx',tex:'\\approx ',tip:'Approximately / 约等于',katex:true},
      {label:'\\ne',tex:'\\ne ',tip:'Not Equal / 不等于',katex:true},
      {label:'\\ll',tex:'\\ll ',tip:'Much Less / 远小于',katex:true},
      {label:'\\gg',tex:'\\gg ',tip:'Much Greater / 远大于',katex:true},
      {label:'\\in',tex:'\\in ',tip:'Element of / 属于',katex:true},
      {label:'\\notin',tex:'\\notin ',tip:'Not an element of / 不属于',katex:true},
      {label:'\\subset',tex:'\\subset ',tip:'Proper subset / 真包含于',katex:true},
      {label:'\\subseteq',tex:'\\subseteq ',tip:'Subset or equal / 包含于',katex:true},
      {label:'\\supset',tex:'\\supset ',tip:'Proper superset / 真包含',katex:true},
      {label:'\\supseteq',tex:'\\supseteq ',tip:'Superset or equal / 包含',katex:true},
      {label:'\\cup',tex:'\\cup ',tip:'Union / 并集',katex:true},
      {label:'\\cap',tex:'\\cap ',tip:'Intersection / 交集',katex:true},
      {label:'\\emptyset',tex:'\\emptyset ',tip:'Empty set / 空集',katex:true},
      {label:'\\forall',tex:'\\forall ',tip:'For all / 任意',katex:true},
      {label:'\\exists',tex:'\\exists ',tip:'Exists / 存在',katex:true},
      {label:'\\land',tex:'\\land ',tip:'Logical AND / 逻辑与',katex:true},
      {label:'\\lor',tex:'\\lor ',tip:'Logical OR / 逻辑或',katex:true},
      {label:'\\neg',tex:'\\neg ',tip:'Logical NOT / 逻辑非',katex:true},
      {label:'\\Rightarrow',tex:'\\Rightarrow ',tip:'Implies / 推出',katex:true},
      {label:'\\Leftrightarrow',tex:'\\Leftrightarrow ',tip:'If and only if / 等价于',katex:true},
      {label:'\\partial',tex:'\\partial ',tip:'Partial / 偏微符号',katex:true},
      {label:'^{\\circ}',tex:'^\\circ',tip:'Degree / 度数符号',katex:true},
      {label:'\\to',tex:'\\to ',tip:'Arrow / 趋近箭头',katex:true},
      {label:'\\angle',tex:'\\angle ',tip:'Phase Angle / 相位角',katex:true},
    ],
  },
];

let activeMathPresetTab='ops-matrix-braces';

export function editEquation(section:string,block:ViewBlock){
  formula(section,null,undefined,{id:block.id,tex:block.tex??'',numbered:block.tags.numberEquation});
}

export function formula(section:string,host:HTMLInputElement|HTMLTextAreaElement|null,index?:number,existing?:{id:string;tex:string;numbered?:boolean},onDisplay?:(tex:string,numbered:boolean)=>void){
  if(isBrowseMode())return;
  const target=host?.isConnected&&host.closest('section')?.dataset.section===section?host:null;
  const start=target?.selectionStart??0,end=target?.selectionEnd??start;
  showPanel(existing?'Edit equation':'Insert equation','<div class="math-presets" id="math-presets"></div><label>'+t('Markdown Math')+'</label><textarea id="tex" rows="3" placeholder="'+pick('Example: A_0 or \\frac{V_{ref}}{2}','例如：A_0 或 \\frac{V_{ref}}{2}')+'"></textarea><div id="math-view"></div>',true);
  const insert=target instanceof HTMLTextAreaElement?paragraphInsert.get(target):undefined;
  let display=!target||!!insert&&index!==undefined;
  let insertedBlock=false;
  if(!target||insert){
    el('math-view').insertAdjacentHTML('afterend',
      '<div class="dialog-math-opts">'+
        (insert?'<div class="math-preset-tabs" id="math-placement"></div>':'')+
        numberControl('dialog-number',existing?.numbered)+
      '</div>');
  }
  const input=el('tex') as HTMLTextAreaElement;
  editorFocus.attachEquation(input);
  input.value=MathPunctuation.tex(existing?.tex??target?.value.slice(start,end)??'');
  const source=()=>{
    const raw=MathPunctuation.tex(input.value).trim();
    const marker=raw.startsWith('$$')?'$$':'$';
    return raw.startsWith(marker)&&raw.endsWith(marker)&&raw.length>=marker.length*2
      ?raw.slice(marker.length,-marker.length).trim():raw;
  };
  const actions=panelActions();
  const apply=button(actions,t(existing?'Save':'Insert'),()=>{
    const tex=source();
    const numbered=display&&(el('dialog-number') as HTMLInputElement).checked;
    insertedBlock=display;
    panel.close();
    if(display&&onDisplay){onDisplay(tex,numbered);return}
    if(display&&target&&insert){
      if(!target.isConnected)return;
      const from=start>0&&target.value[start-1]==='\n'?start-1:start;
      const to=target.value[end]==='\n'?end+1:end;
      insert({kind:'math',tex,numbered},from,to);
    }else if(target){
      target.focus();target.setSelectionRange(start,end);
      if(!document.execCommand('insertText',false,'$'+tex+'$')){
        target.setRangeText('$'+tex+'$',start,end,'end');
        target.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }else {
      if(existing)void runAction(()=>api.editMathBlock(existing.id,tex,numbered));
      else void insertFromPanel(section,index,()=>api.insertMathBlock(section,tex,index,numbered));
    }
  },'solid');
  const katexApi=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
  const preview=()=>{
    const tex=source();
    apply.disabled=true;
    if(!tex){el('math-view').textContent='';return}
    const renderOpts={displayMode:display||!!insert,trust:false,throwOnError:true,maxExpand:500,maxSize:25};
    try{
      MathWrap.layout(tex,display&&autoWrap,t=>katexApi.render(MathPunctuation.forRender(t),el('math-view'),renderOpts));
      apply.disabled=false;
    }catch{el('math-view').textContent=t('Check the formula syntax.')}
  };
  if(insert){
    const modes=el('math-placement');
    const refreshMode=()=>{
      modes.querySelectorAll('button').forEach((btn,i)=>{
        const active=display===(i===1);
        btn.classList.toggle('sel',active);
        btn.setAttribute('aria-pressed',String(active));
      });
      el('dialog-number').closest('label')!.hidden=!display;
    };
    for(const mode of [false,true]){
      button(modes,t(mode?'Display':'Inline'),()=>{display=mode;refreshMode();preview()});
    }
    refreshMode();
  }
  const insertPreset=(item:MathPreset)=>{
    const s=input.selectionStart??input.value.length;
    const e=input.selectionEnd??s;
    const selected=input.value.slice(s,e);
    let insertion=item.tex;
    let caretPos=s+(item.caret??insertion.length);
    if(selected&&item.wrap){
      insertion=item.wrap[0]+selected+item.wrap[1];
      caretPos=s+insertion.length;
    }else if(item.tex.startsWith('\\')&&/[A-Za-z]$/.test(item.tex)){
      const nextChar=input.value[e]??'';
      if(/[A-Za-z]/.test(nextChar)){insertion+=' ';caretPos=s+insertion.length}
    }
    input.focus();
    input.setSelectionRange(s,e);
    if(!document.execCommand('insertText',false,insertion)){
      input.setRangeText(insertion,s,e,'end');
    }
    input.setSelectionRange(caretPos,caretPos);
    preview();
  };
  const presetHost=el('math-presets');
  const tabBar=document.createElement('div');tabBar.className='math-preset-tabs';
  const grid=document.createElement('div');grid.className='math-preset-grid';
  presetHost.append(tabBar,grid);
  const renderPresetTab=(groupId:string)=>{
    activeMathPresetTab=groupId;
    tabBar.querySelectorAll<HTMLButtonElement>('button').forEach(btn=>btn.classList.toggle('sel',btn.dataset.group===groupId));
    const group=MATH_PRESET_GROUPS.find(g=>g.id===groupId)??MATH_PRESET_GROUPS[0]!;
    grid.className='math-preset-grid '+group.kind;
    grid.replaceChildren();
    for(const item of group.items){
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='math-preset-btn';
      btn.title=(item.tip?item.tip+' · ':'')+item.tex.trim();
      btn.onmousedown=e=>e.preventDefault();
      btn.onclick=()=>insertPreset(item);
      if(item.katex){
        try{katexApi.render(MathPunctuation.forRender(item.label),btn,{displayMode:false,strict:'ignore',trust:false,throwOnError:false})}
        catch{btn.textContent=item.tex.trim()}
      }else{
        btn.textContent=item.label;
      }
      grid.append(btn);
    }
  };
  for(const group of MATH_PRESET_GROUPS){
    const tab=document.createElement('button');
    tab.type='button';
    tab.dataset.group=group.id;
    tab.textContent=pick(group.en,group.zh);
    tab.onmousedown=e=>e.preventDefault();
    tab.onclick=()=>renderPresetTab(group.id);
    tabBar.append(tab);
  }
  renderPresetTab(activeMathPresetTab);
  input.onkeydown=event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229||event.defaultPrevented||
       event.ctrlKey||event.metaKey||event.shiftKey)return;
    event.preventDefault();event.stopPropagation();
    if(event.repeat)return;
    if(event.altKey){
      if(!document.execCommand('insertLineBreak')){
        input.setRangeText('\n',input.selectionStart,input.selectionEnd,'end');
        input.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }else if(!apply.disabled)apply.click();
  };
  input.oninput=preview;input.addEventListener('compositionend',preview);preview();
  panel.onclose=()=>{panel.onclose=null;if(!insertedBlock&&target?.isConnected)target.focus()};
}

export function bindTagsEquation(){
  document.addEventListener('input',normalizeFormulaField,true);
  document.addEventListener('compositionend',normalizeFormulaField,true);
  document.addEventListener('blur',normalizeFormulaField,true);
}
