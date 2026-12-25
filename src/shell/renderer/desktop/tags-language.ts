import {t} from './runtime.js';
import {esc} from './ui-icons.js';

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
