import {ArchiveAction} from './contracts.js';
import {draftsReady} from './core-drafts.js';
import {saveDocument} from './core-history.js';
import {renderState} from './render-document.js';
import {refreshEquationViews} from './render-refresh.js';
import {api, el, homeView, isBrowseMode, pick, sessionState, t} from './runtime.js';
import {MATH_PRESET_GROUPS} from './tags-equation.js';
import {branch, panel, placeMenu, popup, showPanel, tip} from './ui-dialogs.js';
import {populateTextSizes} from './ui-formatting.js';
import {esc} from './ui-icons.js';
import {MenuChoices, bindMenu} from './ui-menus.js';
import {importDocument, updateLocation} from './ui-projects.js';
import {binding, customizeShortcuts} from './ui-shortcuts.js';
import {saveTemplate} from './ui-templates.js';
import {renderTools} from './ui-tools.js';
import {newDocumentMenu, restoreWorkspace} from './ui-workspace.js';

async function switchLanguage(next:UiI18n.Lang){
  if(!UiI18n.setLang(next))return;
  populateTextSizes();
  renderTools();
  updateLocation();
  if(!sessionState.currentState)return;
  if(sessionState.currentState.layout.activeView==='document')await draftsReady();
  if(sessionState.currentState)renderState(sessionState.currentState);
}

const openMathReference=()=>{
  type RefItem={en:string;zh:string;tex:string;code?:string;display?:boolean};
  type RefSection={id:string;en:string;zh:string;greek?:boolean;items:readonly RefItem[]};
  const sections:readonly RefSection[]=[
    {
      id:'basic',en:'Basic Syntax',zh:'基础语法',
      items:[
        {en:'Inline equation',zh:'行内公式',tex:'V_{ref}=1.2\\text{ V}',code:'$V_{ref}=1.2\\text{ V}$'},
        {en:'Display equation',zh:'独立公式',tex:'H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}',code:'$$H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}$$',display:true},
        {en:'Subscript & superscript',zh:'上下标',tex:'V_{BE},\\ T^{3},\\ n_{i}^{2}',code:'V_{BE}, T^{3}, n_{i}^{2}'},
        {en:'Fraction',zh:'分式',tex:'\\frac{a+b}{c+d}',code:'\\frac{a+b}{c+d}',display:true},
        {en:'Square & nth root',zh:'平方根与 n 次根',tex:'\\sqrt{x},\\ \\sqrt[n]{x}',code:'\\sqrt{x}, \\sqrt[n]{x}'},
        {en:'Auto-sized parentheses',zh:'自适应括号',tex:'\\left(\\frac{a}{b}\\right)',code:'\\left(\\frac{a}{b}\\right)',display:true},
        {en:'Magnitude / absolute value',zh:'绝对值与模值',tex:'\\left|H(j\\omega)\\right|',code:'\\left|H(j\\omega)\\right|'},
        {en:'Overline / mean square',zh:'上划线 / 均方值',tex:'\\overline{V_n^2}',code:'\\overline{V_n^2}'},
        {en:'Accents (hat, tilde, vector)',zh:'帽子、波浪与向量',tex:'\\hat{x},\\ \\tilde{x},\\ \\vec{E},\\ \\dot{x}',code:'\\hat{x}, \\tilde{x}, \\vec{E}, \\dot{x}'},
        {en:'Upright text in math',zh:'公式内正体文本',tex:'\\text{for } 0 \\le t < T_s',code:'\\text{for } 0 \\le t < T_s'},
      ],
    },
    {
      id:'greek',en:'Greek Letters',zh:'希腊字母（大小写）',greek:true,
      items:[
        ...MATH_PRESET_GROUPS[0]!.items.map(it=>({en:it.tex.slice(1),zh:it.tex.slice(1),tex:it.tex})),
        ...MATH_PRESET_GROUPS[1]!.items.map(it=>({en:it.tex.slice(1),zh:it.tex.slice(1),tex:it.tex})),
      ],
    },
    {
      id:'calculus',en:'Sum, Integral & Calculus',zh:'求和、积分与微积分',
      items:[
        {en:'Summation',zh:'有限求和',tex:'\\sum_{i=1}^{N} x_i',code:'\\sum_{i=1}^{N} x_i',display:true},
        {en:'Infinite summation',zh:'无穷求和',tex:'\\sum_{n=-\\infty}^{+\\infty} M_n',code:'\\sum_{n=-\\infty}^{+\\infty} M_n',display:true},
        {en:'Product',zh:'连乘符号',tex:'\\prod_{i=1}^{N} a_i',code:'\\prod_{i=1}^{N} a_i',display:true},
        {en:'Definite integral',zh:'定积分',tex:'\\int_{a}^{b} f(x)\\,dx',code:'\\int_{a}^{b} f(x)\\,dx',display:true},
        {en:'Infinite integral',zh:'无穷积分',tex:'\\int_{-\\infty}^{+\\infty} x(t)e^{-j\\omega t}\\,dt',code:'\\int_{-\\infty}^{+\\infty} x(t)e^{-j\\omega t}\\,dt',display:true},
        {en:'Double & contour integral',zh:'二重与环路积分',tex:'\\iint_{D} f\\,dx\\,dy,\\ \\oint_{C} \\vec{E}\\cdot d\\vec{l}',code:'\\iint_{D} f\\,dx\\,dy, \\oint_{C} \\vec{E}\\cdot d\\vec{l}',display:true},
        {en:'Derivative & partial',zh:'微分与偏导数',tex:'\\frac{dy}{dt},\\ \\frac{\\partial V_{bg}}{\\partial T}',code:'\\frac{dy}{dt}, \\frac{\\partial V_{bg}}{\\partial T}',display:true},
        {en:'Limit',zh:'极限',tex:'\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1',code:'\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1',display:true},
      ],
    },
    {
      id:'matrix',en:'Matrix, Braces & Align',zh:'矩阵、大花括号与对齐',
      items:[
        {en:'Piecewise brace (cases)',zh:'大花括号分段函数',tex:'h(t)=\\begin{cases}1,&\\text{for }0\\le t<T_s\\\\0,&\\text{otherwise}\\end{cases}',code:'h(t)=\\begin{cases}1,&\\text{for }0\\le t<T_s\\\\0,&\\text{otherwise}\\end{cases}',display:true},
        {en:'Large curly braces',zh:'自适应大花括号',tex:'\\left\\{\\frac{a}{b}\\right\\}',code:'\\left\\{\\frac{a}{b}\\right\\}',display:true},
        {en:'Multi-line alignment',zh:'多行等号对齐',tex:'\\begin{aligned}y &= ax + b \\\\ &= cx + d\\end{aligned}',code:'\\begin{aligned}y &= ax + b \\\\ &= cx + d\\end{aligned}',display:true},
        {en:'Matrix ( )',zh:'圆括号矩阵',tex:'\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}',code:'\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}',display:true},
        {en:'Matrix [ ]',zh:'方括号矩阵',tex:'\\begin{bmatrix}1 & 0 \\\\ 0 & 1\\end{bmatrix}',code:'\\begin{bmatrix}1 & 0 \\\\ 0 & 1\\end{bmatrix}',display:true},
        {en:'Determinant | |',zh:'行列式',tex:'\\begin{vmatrix}a & b \\\\ c & d\\end{vmatrix}',code:'\\begin{vmatrix}a & b \\\\ c & d\\end{vmatrix}',display:true},
      ],
    },
    {
      id:'symbols',en:'Operators & Relations',zh:'常用算符与关系符号',
      items:[
        {en:'Dot & cross multiply',zh:'点乘与叉乘',tex:'a \\cdot b,\\ a \\times b',code:'\\cdot , \\times'},
        {en:'Plus-minus & infinity',zh:'正负号与无穷大',tex:'\\pm,\\ \\mp,\\ \\infty',code:'\\pm , \\mp , \\infty'},
        {en:'Inequalities',zh:'不等号与约等于',tex:'\\le,\\ \\ge,\\ \\ne,\\ \\approx,\\ \\equiv,\\ \\propto',code:'\\le , \\ge , \\ne , \\approx , \\equiv , \\propto'},
        {en:'Much less / greater',zh:'远小于 / 远大于',tex:'\\ll,\\ \\gg',code:'\\ll , \\gg'},
        {en:'Arrows',zh:'箭头与推导符号',tex:'\\to,\\ \\leftarrow,\\ \\Rightarrow,\\ \\Leftrightarrow',code:'\\to , \\leftarrow , \\Rightarrow , \\Leftrightarrow'},
        {en:'Set relations',zh:'集合运算与包含关系',tex:'\\in,\\ \\notin,\\ \\subset,\\ \\subseteq,\\ \\supset,\\ \\supseteq,\\ \\cup,\\ \\cap,\\ \\emptyset',code:'\\in , \\notin , \\subset , \\subseteq , \\supset , \\supseteq , \\cup , \\cap , \\emptyset'},
        {en:'Logic operators',zh:'逻辑量词与运算符',tex:'\\forall,\\ \\exists,\\ \\land,\\ \\lor,\\ \\neg',code:'\\forall , \\exists , \\land , \\lor , \\neg'},
        {en:'Circuit & geometry',zh:'并联、垂直、相角与度数',tex:'R_1 \\parallel R_2,\\ \\perp,\\ \\angle 60^\\circ',code:'\\parallel , \\perp , \\angle 60^\\circ'},
        {en:'Partial & nabla',zh:'偏导与梯度算符',tex:'\\partial,\\ \\nabla',code:'\\partial , \\nabla'},
      ],
    },
    {
      id:'ic',en:'Analog / IC Examples',zh:'模拟与 IC 常用示例',
      items:[
        {en:'kT/C sampling noise',zh:'kT/C 采样热噪声',tex:'\\overline{V_n^2} = \\frac{kT}{C}',code:'\\overline{V_n^2} = \\frac{kT}{C}',display:true},
        {en:'Resistor thermal noise',zh:'电阻热噪声',tex:'\\overline{V_n^2} = 4kTR\\Delta f',code:'\\overline{V_n^2} = 4kTR\\Delta f'},
        {en:'Gain in dB',zh:'分贝增益',tex:'A_{dB} = 20\\log_{10}\\left|\\frac{V_{out}}{V_{in}}\\right|',code:'A_{dB} = 20\\log_{10}\\left|\\frac{V_{out}}{V_{in}}\\right|',display:true},
        {en:'BJT collector current',zh:'BJT 集电极电流',tex:'I_C = I_S \\exp\\left(\\frac{V_{BE}}{V_T}\\right)',code:'I_C = I_S \\exp\\left(\\frac{V_{BE}}{V_T}\\right)',display:true},
        {en:'ADC ideal SQNR',zh:'ADC 理想信噪比',tex:'\\text{SQNR} = 6.02N + 1.76\\text{ dB}',code:'\\text{SQNR} = 6.02N + 1.76\\text{ dB}'},
        {en:'Temp. coefficient',zh:'温漂系数 TC',tex:'TC = \\frac{V_{max}-V_{min}}{V_{nominal}(T_{max}-T_{min})}\\times 10^6',code:'TC = \\frac{V_{max}-V_{min}}{V_{nominal}(T_{max}-T_{min})}\\times 10^6',display:true},
      ],
    },
  ];
  showPanel('Markdown Math Reference',
    '<div id="math-help-doc">' +
      '<p class="help-note">'+pick(
        'Use <code>$...$</code> for inline equations inside text, headings or tables, and <code>$$...$$</code> (or the Math tag / <code>'+binding('Alt+=')+'</code>) for display equations. Click Copy to copy any TeX snippet.',
        '正文、标题或表格中使用 <code>$...$</code> 输入行内公式；独立公式可使用 <code>$$...$$</code>、Math 标签或快捷键 <code>'+binding('Alt+=')+'</code>。点击“复制”可直接复制对应代码。'
      )+'</p>'+
      '<div class="help-bar"><input id="math-help-q" type="search" placeholder="'+esc(t('Search formulas or TeX…'))+'"></div>'+
      '<div class="help-tabs" id="math-help-tabs"></div>'+
      '<div class="help-list" id="math-help-list"></div>'+
    '</div>',true);
  const katexApi=(window as Window & typeof globalThis & {katex:typeof import('katex')}).katex;
  const qInput=el('math-help-q') as HTMLInputElement;
  const tabsEl=el('math-help-tabs');
  const listEl=el('math-help-list');
  let activeCat='all';
  const copySnippet=(code:string,btn:HTMLButtonElement)=>{
    const old=btn.textContent;
    void navigator.clipboard.writeText(code).then(()=>{
      btn.textContent=t('Copied');
      window.setTimeout(()=>{if(btn.isConnected)btn.textContent=old},1000);
    },()=>tip('Could not copy to the clipboard.'));
  };
  const renderList=()=>{
    const q=qInput.value.trim().toLowerCase();
    listEl.replaceChildren();
    let shown=0;
    for(const sec of sections){
      if(activeCat!=='all'&&sec.id!==activeCat)continue;
      const matched=sec.items.filter(it=>!q||it.en.toLowerCase().includes(q)||it.zh.toLowerCase().includes(q)||it.tex.toLowerCase().includes(q)||(it.code?.toLowerCase().includes(q)??false));
      if(!matched.length)continue;
      const hdr=document.createElement('div');hdr.className='help-sec';hdr.textContent=pick(sec.en,sec.zh);
      listEl.append(hdr);
      if(sec.greek){
        const grid=document.createElement('div');grid.className='help-greek-grid';
        for(const it of matched){
          const btn=document.createElement('button');btn.type='button';btn.className='help-greek-item';
          btn.title=pick('Click to copy ','点击复制 ')+it.tex;
          const sym=document.createElement('span');
          try{katexApi.render(MathPunctuation.forRender(it.tex),sym,{displayMode:false,strict:'ignore',trust:false,throwOnError:false})}catch{sym.textContent=it.tex}
          const code=document.createElement('code');code.textContent=it.tex;
          btn.append(sym,code);
          btn.onclick=()=>{
            void navigator.clipboard.writeText(it.tex).then(()=>{
              const orig=code.textContent;code.textContent=t('Copied');
              window.setTimeout(()=>{if(code.isConnected)code.textContent=orig},900);
            },()=>tip('Could not copy to the clipboard.'));
          };
          grid.append(btn);shown++;
        }
        listEl.append(grid);
        continue;
      }
      for(const it of matched){
        const row=document.createElement('div');row.className='help-row';
        const desc=document.createElement('div');desc.className='help-desc';desc.textContent=pick(it.en,it.zh);
        const preview=document.createElement('div');preview.className='help-render';
        try{katexApi.render(MathPunctuation.forRender(it.tex),preview,{displayMode:!!it.display,strict:'ignore',trust:false,throwOnError:false})}
        catch{preview.textContent=it.tex}
        const codeText=it.code??it.tex;
        const codeEl=document.createElement('code');codeEl.className='help-code';codeEl.textContent=codeText;
        const cp=document.createElement('button');cp.type='button';cp.className='help-copy';cp.textContent=t('Copy');
        cp.onclick=()=>copySnippet(codeText,cp);
        row.append(desc,preview,codeEl,cp);
        listEl.append(row);shown++;
      }
    }
    if(!shown){
      const empty=document.createElement('div');empty.className='help-empty';empty.textContent=t('No matches');
      listEl.append(empty);
    }
  };
  const tabDefs:[string,string,string][]=[['all','All','全部'],...sections.map(s=>[s.id,s.en,s.zh] as [string,string,string])];
  for(const [id,en,zh] of tabDefs){
    const b=document.createElement('button');b.type='button';b.dataset.cat=id;b.textContent=pick(en,zh);
    if(id===activeCat)b.classList.add('sel');
    b.onclick=()=>{
      activeCat=id;
      tabsEl.querySelectorAll('button').forEach(x=>x.classList.toggle('sel',x.dataset.cat===id));
      renderList();
    };
    tabsEl.append(b);
  }
  qInput.oninput=renderList;
  renderList();
};

export let autoWrap=localStorage.getItem('adc:wrap-equations')!=='off';

function toggleEquationWrap(){
  autoWrap=!autoWrap;
  localStorage.setItem('adc:wrap-equations',autoWrap?'on':'off');
  if(sessionState.currentState)refreshEquationViews(sessionState.currentState);
}

export async function archiveProject(action:ArchiveAction,id=''){
  if(!await draftsReady())return;
  tip(pick('Checking project files…','正在检查项目文件…'));
  const result=await api.archive(action,id).catch((e):import('../../archive-service').ArchiveResult=>({error:String(e)}));
  if(!result){el('notice').hidden=true;return}
  el('notice').hidden=true;
  const {error,audit,folder}=result;
  const failed=error||audit?.errors.length;
  const heading=failed?pick('Check Failed','检查失败'):folder?
    action==='recover'?pick('Project Recovered','项目已恢复'):pick('Project Exported','项目已导出'):
    audit?.warnings.length?pick('Check Completed with Warnings','检查完成，存在警告'):pick('Integrity Verified','完整性检查通过');
  const lines:string[]=[];
  if(error)lines.push(error);
  if(audit){
    lines.push(pick(audit.documents+' documents · '+audit.versions+' file versions · '+audit.references+' references',
      audit.documents+' 篇文档 · '+audit.versions+' 个文件版本 · '+audit.references+' 个引用'));
    lines.push(...audit.errors,...audit.warnings);
  }
  if(folder)lines.push(folder,action==='recover'?pick('Use Open Project to open this copy.','通过“打开项目”打开此副本。'):
    pick('Open index.html to read offline. Keep the entire folder together.','打开 index.html 离线阅读，请保留整个目录。'));
  if(panel.open){tip(heading+' · '+lines.join(' · '));return}
  showPanel(heading,'<div class="audit-report">'+lines.map(line=>'<p>'+esc(line)+'</p>').join('')+'</div>');
}

export function bindUiSettings(){
  newDocumentMenu(el('new-tab'));
  bindMenu(el('settings'),()=>{
    const rect=el('settings').getBoundingClientRect(),menu=el('adcn-context-menu');
    const langLabel=t('Language');
    const helpLabel=t('Help');
    popup(rect.left,rect.bottom+5,[
      [langLabel,()=>{}],
      [t('Equation Auto Wrap'),toggleEquationWrap],
      [t('Restore Default Workspace'),restoreWorkspace],
      [pick('Project Recovery','项目恢复'),()=>{}],
      [helpLabel,()=>{}],
    ]);
    branch(menu.querySelectorAll('button')[3]!,child=>popup(rect.left,rect.bottom+5,[
      [pick('Verify Archive…','校验归档…'),()=>void archiveProject('verify')],
      [pick('Restore a Copy…','恢复为副本…'),()=>void archiveProject('recover')],
    ],child));
    const wrapBtn=menu.querySelectorAll('button')[1]!;
    wrapBtn.setAttribute('role','menuitemcheckbox');
    wrapBtn.setAttribute('aria-checked',String(autoWrap));
    const langBtn=Array.from(menu.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent===langLabel);
    if(langBtn){
      branch(langBtn,child=>{
        const options:Array<[UiI18n.Lang,string]>=[['en','English'],['zh-CN','简体中文']];
        popup(rect.left,rect.bottom+5,options.map(([code,label])=>[label,()=>void switchLanguage(code)]),child);
        child.querySelectorAll('button').forEach((item,i)=>{
          const selected=options[i]?.[0]===UiI18n.getLang();
          item.setAttribute('role','menuitemradio');
          item.setAttribute('aria-checked',String(selected));
          item.classList.toggle('current-sort',selected);
        });
      });
    }
    const helpBtn=Array.from(menu.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent===helpLabel);
    if(helpBtn){
      branch(helpBtn,child=>{
        popup(rect.left,rect.bottom+5,[
          [pick('Customize Shortcuts','自定义快捷键'),customizeShortcuts],
          [t('Markdown Math Reference'),openMathReference],
        ],child);
      });
    }
    placeMenu(menu,rect.right-menu.offsetWidth,rect.bottom+5);
  });
  bindMenu(el('save-menu'),()=>{
    const rect=el('save-menu').getBoundingClientRect();
    const items:MenuChoices=[[t('Save'),saveDocument]];
    if(!isBrowseMode())items.push([t('Save as Template…'),saveTemplate]);
    popup(rect.left,rect.bottom+5,items);
  });
  homeView!.addEventListener('dragover',event=>{
    if(!event.dataTransfer?.types.includes('Files'))return;
    event.preventDefault();event.dataTransfer.dropEffect='copy';
  });
  homeView!.addEventListener('drop',event=>{
    const files=event.dataTransfer?.files;
    if(!files?.length)return;
    event.preventDefault();event.stopPropagation();
    if(!sessionState.currentState?.activeProjectId){tip('Select a project first.');return}
    if(files.length!==1||!/[.](md|markdown|docx|doc)$/i.test(files[0]!.name)){tip('Drop one Markdown or Word (.docx) file at a time.');return}
    void importDocument(/[.]docx?$/i.test(files[0]!.name)?'word':'markdown',files[0]);
  },true);
}
