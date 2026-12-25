import {ViewBlock} from './contracts.js';
import {runAction} from './core-commands.js';
import {wireImeDraftInput} from './core-drafts.js';
import {insertTextTag} from './interaction-insert.js';
import {clearSelection, selectTag} from './interaction-selection.js';
import {api, interaction, isBrowseMode, t} from './runtime.js';
import {esc} from './ui-icons.js';
import {selectCard} from './ui-properties.js';

export type Language=import('../../../contracts').ScriptLanguage;

export const languages:Record<Language,string>={
  matlab:'MATLAB',systemverilog:'SystemVerilog',verilog:'Verilog',veriloga:'Verilog-A',
  verilogams:'Verilog-AMS',python:'Python',bash:'Bash',tcl:'Tcl',skill:'SKILL',
  ocean:'OCEAN',spectre:'Spectre netlist',shell:'Shell',text:'Plain text'
};

const keywords:Record<Language,string>={
  matlab:'function end if else elseif for while switch case otherwise break continue return try catch classdef global persistent parfor zeros ones plot fft abs size length disp linspace figure hold',
  python:'as async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or and pass raise return try while with yield True False None print range len self',
  systemverilog:'logic always_ff always_comb always_latch interface endinterface typedef enum class endclass package endpackage struct assert property endproperty bit int string virtual automatic modport import export unique foreach constraint randomize covergroup endgroup',
  verilog:'module endmodule input output inout wire reg assign always initial begin end if else for while case endcase default parameter localparam function endfunction task endtask posedge negedge generate endgenerate integer real timescale include define',
  veriloga:'analog electrical branch discipline enddiscipline nature endnature potential flow ground V I transition ddt idt cross timer absdelay laplace_nd white_noise flicker_noise limexp analysis initial_step final_step',
  verilogams:'connectmodule endconnectmodule connectrules endconnectrules wreal discrete continuous',
  bash:'if then else elif fi while for in do done case esac function export local echo printf read set source exit test cd grep awk sed',
  tcl:'proc set puts expr if then else elseif for foreach while return break continue source switch catch global variable incr list lappend namespace eval',
  skill:'procedure let prog if then else when unless cond case foreach for while return nil t car cdr cons list setq printf sprintf dbOpenCellViewByType dbCreateInst geGetEditCellView',
  ocean:'simulator design resultsDir modelFile analysis desVar option temp run save selectResult openResults getData plot ocnPrint output results value v i clip db20 phase',
  spectre:'simulator lang spectre global include section endsection library endlibrary parameters subckt ends model inline save saveOptions options tran ac dc stb noise pss pac pnoise montecarlo statistics vary process mismatch resistor capacitor inductor vsource isource bsource',
  shell:'',text:''
};

export function languageOptions(selected:Language){
  return Object.entries(languages).map(([id,label])=>'<option value="'+id+'" '+(selected===id?'selected':'')+'>'+esc(t(label))+'</option>').join('');
}

export function highlight(source:string,lang:Language){
  if(lang==='text')return esc(source);
  if(!Object.hasOwn(keywords,lang))return esc(source);
  const words=new Set(keywords[lang].split(' '));
  const comment=lang==='matlab'?/%\{[\s\S]*?%\}|%.*/:
    ['bash','shell','tcl','python'].includes(lang)?/#.*/:
    ['skill','ocean'].includes(lang)?/;.*/:lang==='spectre'?/^\s*\*.*|\/\/.*|\/\*[\s\S]*?\*\//:
    /\/\/.*|\/\*[\s\S]*?\*\//;
  const tokens=new RegExp('('+comment.source+')|'+
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+'[bBodDhH][0-9a-fA-F_xXzZ]+|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[a-zA-Z]*)|([\x60$]?[a-zA-Z_]\w*)/.source,'gm');
  let html='',pos=0;
  for(const match of source.matchAll(tokens)){
    const token=match[0];
    const type=match[1]?'comment':match[2]?'string':match[3]?'number':
      words.has(token)||/^[\x60$]/.test(token)?'keyword':source[match.index+token.length]==='('?'call':'';
    html+=esc(source.slice(pos,match.index))+(type?'<span class="syn-'+type+'">'+esc(token)+'</span>':esc(token));
    pos=match.index+token.length;
  }
  return html+esc(source.slice(pos));
}

export function initializeLanguageKeywords(){
  keywords.shell=keywords.bash;
  keywords.systemverilog+=' '+keywords.verilog;
  keywords.veriloga+=' '+keywords.verilog;
  keywords.verilogams+=' '+keywords.veriloga;
  keywords.ocean+=' '+keywords.skill;
}

export function mountCode(blkEl:HTMLElement,blk:ViewBlock,owner:()=>string,documentId:string){
  const lang=document.createElement('select');
  lang.setAttribute('aria-label','Code language');
  lang.innerHTML=languageOptions(blk.language??'text');
  const editor=document.createElement('div');editor.className='source';
  const pre=document.createElement('pre');pre.setAttribute('aria-hidden','true');
  const area=document.createElement('textarea');
  area.setAttribute('aria-label','Source code');area.spellcheck=false;area.wrap='off';area.value=blk.text;
  const paint=()=>{
    pre.innerHTML=highlight(area.value,lang.value as Language)+'\n';
    area.style.height=Math.min(480,Math.max(86,area.value.split('\n').length*21+28))+'px';
    pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft;
  };
  wireImeDraftInput(area,'code:'+blk.id,blk.text,code=>api.edit({action:'code',section:owner(),block:blk.id,code,language:lang.value as Language}));
  lang.onchange=()=>{if(!isBrowseMode())void runAction(()=>api.edit({action:'code',section:owner(),block:blk.id,code:area.value,language:lang.value as Language}))};
  area.oninput=paint;area.onscroll=()=>{pre.scrollTop=area.scrollTop;pre.scrollLeft=area.scrollLeft};
  // Commit selection on click, after a possible group drag has been ruled out.
  EditorFocus.selectBeforeEdit(area);
  area.onfocus=()=>{clearSelection();interaction.block=blk.id;selectCard(owner());interaction.host=null};
  area.onclick=e=>{
    e.stopPropagation();
    if(document.activeElement===area&&!area.readOnly)return;
    if(isBrowseMode()&&area.selectionStart!==area.selectionEnd)return;
    selectTag(e,blkEl,owner(),blk.id);
  };
  area.onpaste=e=>{e.stopPropagation();if(isBrowseMode())e.preventDefault()};
  area.onkeydown=e=>{
    if(isBrowseMode())return;
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();document.execCommand('insertText',false,'    ')}
    if(e.key==='Enter'&&!e.isComposing&&area.selectionStart===area.value.length&&/(^|\n)\x60{3}$/.test(area.value)){
      e.preventDefault();area.value=area.value.slice(0,-3);area.dispatchEvent(new Event('input'));
      void insertTextTag(blk.id);
    }
  };
  const language=document.createElement('span');
  language.className='code-language';language.textContent=lang.selectedOptions[0]?.textContent??lang.value;
  editor.append(pre,area);blkEl.append(language,lang,editor);paint();
}
