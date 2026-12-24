// Shared by the sandboxed editor (classic script) and the import/tokenizer code.
namespace MathPunctuation {
  const equivalent:Record<string,string>={
    '。':'.','、':',','【':'[','】':']','〔':'[','〕':']','﹙':'(','﹚':')',
    '〖':'[','〗':']','〘':'[','〙':']','〚':'[','〛':']','﹝':'[','﹞':']',
    '“':'"','”':'"','‘':"'",'’':"'",'「':'"','」':'"','『':'"','』':'"',
    '〝':'"','〞':'"','〟':'"','｢':'"','｣':'"',
    '《':'<','》':'>','〈':'<','〉':'>','﹤':'<','﹥':'>',
    '—':'-','–':'-','―':'-','‒':'-','﹘':'-','﹣':'-',
    '…':'...','　':' ','·':'.','･':'.','﹒':'.','｡':'.',
    '﹐':',','﹑':',','､':',','﹔':';','﹕':':','﹖':'?','﹗':'!',
    '﹛':'{','﹜':'}','﹟':'#','﹠':'&','﹡':'*','﹢':'+','﹦':'=',
    '﹨':'\\','﹩':'$','﹪':'%','﹫':'@',
  };
  const pattern=/[·–―‒—…\u3000。、【】〔〕〖〗〘〙〚〛“”‘’「」『』《》〈〉〝〞〟﹐﹑﹒﹔﹕﹖﹗﹘﹙﹚﹛﹜﹝﹞﹟﹠﹡﹢﹣﹤﹥﹦﹨﹩﹪﹫！-／：-＠［-｀｛-～｡｢｣､･]/g;
  const quickCheck=/[·\u2010-\u206f\u3000-\u303f\ufe50-\uff65]/;
  export function tex(source:string){
    return source.replace(pattern,
      c=>equivalent[c]??String.fromCharCode(c.charCodeAt(0)-0xfee0));
  }
  // Display only. KaTeX treats raw <, > and : as relations, including bus slices.
  export function forRender(source:string):string{
    if(!/[<:]/.test(source))return source;
    const edits=new Map<number,string>();
    let open=-1,depth=0,atDepth=0;
    for(let i=0;i<source.length;i++){
      const c=source[i];
      if(c==='\\'){
        const command=/^\\([a-zA-Z]+|.)/.exec(source.slice(i))?.[1]??'';
        i+=command.length;
        if(/^(?:text[a-z]*|operatorname|url|verb|begin|end|color|textcolor|html[a-zA-Z]+)$/.test(command)){
          while(/\s/.test(source[i+1]??''))i++;
          if(command==='verb'){
            const end=source.indexOf(source[i+1]!,i+2);
            if(end<0)return source;
            i=end;
          }else if(source[i+1]==='{'){
            let nesting=0;
            do{
              const ch=source[++i];
              if(ch==='\\')i++;
              else if(ch==='{')nesting++;
              else if(ch==='}')nesting--;
            }while(nesting&&i<source.length);
          }
        }else if(/^(?:left|right|middle|[bB]igg?[lrm]?)$/.test(command)){
          while(/\s/.test(source[i+1]??''))i++;
          if(/[<>:]/.test(source[i+1]??''))i++;
        }
        continue;
      }
      if(c==='%'){
        const end=source.indexOf('\n',i);
        if(end<0)break;
        i=end;continue;
      }
      if(c===':'){
        if(source[i+1]!=='='&&source[i-1]!=='=')edits.set(i,'\\mathord{:}');
      }else if(c==='{')depth++;
      else if(c==='}'){if(--depth<atDepth)open=-1}
      else if(c==='<'){open=i;atDepth=depth}
      else if(c==='>'&&open>=0){
        // A following operand indicates a comparison chain, e.g. a < b > c.
        if(depth===atDepth&&i>open+1&&!/^\s*(?:[a-zA-Z0-9(]|\\[a-zA-Z])/.test(source.slice(i+1))){
          edits.set(open,'\\mathopen{<}');
          edits.set(i,'\\mathclose{>}');
        }
        open=-1;
      }else if(c==='='||c==='&'||c===';')open=-1;
    }
    if(!edits.size)return source;
    return source.replace(/[<>:]/g,(c,i)=>edits.get(i)??c);
  }

  function findClose(source:string,from:number,delimiter:'$'|'$$'){
    if(delimiter==='$$'){
      for(let j=from;j<source.length-1;j++){
        if(source[j]==='\\'){j++;continue}
        if(source[j]==='$'&&source[j+1]==='$')return j;
      }
      return -1;
    }
    for(let j=from;j<source.length;j++){
      const ch=source[j];
      if(ch==='\n'||ch==='\r')return -1;
      if(ch==='\\'){j++;continue}
      if(ch==='$')return j;
    }
    return -1;
  }
  // Match only a delimiter touched by this edit. Skip inline math, including adjacent spans.
  export function completedDisplay(source:string,from:number,to:number){
    if(!source.includes('$$')||/^\s*\x60{3}/.test(source))return;
    for(let i=0;i<to;i++){
      if(source[i]==='\\'){i++;continue}
      if(source[i]!=='$')continue;
      const delimiter=source[i+1]==='$'?'$$':'$';
      const close=findClose(source,i+delimiter.length,delimiter);
      if(close<0){if(delimiter==='$$')return;continue}
      if(delimiter==='$$'&&((from<i+2&&to>i)||(from<close+2&&to>close))){
        const raw=source.slice(i+2,close);
        if(!/(?<!\\)\$/.test(raw))return {start:i,end:close+2,tex:raw.trim()};
      }
      i=close+delimiter.length-1;
    }
  }
  // Normalize paired, unescaped $...$ / $$...$$ spans in prose.
  // When activeCaret is supplied during live editing, also normalize an unclosed
  // formula up to the caret (single $ only within the same line) without touching prose.
  export function inline(source:string,activeCaret?:number){
    if(!source.includes('$')||!quickCheck.test(source))return source;
    const caret=activeCaret===undefined?-1:Math.max(0,Math.min(source.length,activeCaret));
    let last=0,result='';
    for(let i=0;i<source.length;i++){
      if(source[i]==='\\'){i++;continue}
      if(source[i]!=='$')continue;
      const delimiter:'$'|'$$'=source[i+1]==='$'?'$$':'$';
      const contentStart=i+delimiter.length;
      const close=findClose(source,contentStart,delimiter);
      if(close>=0){
        result+=source.slice(last,contentStart)+tex(source.slice(contentStart,close));
        last=close;
        i=close+delimiter.length-1;
        continue;
      }
      if(caret>=contentStart){
        const lineBreak=delimiter==='$$'?-1:source.slice(contentStart,caret).search(/[\r\n]/);
        if(lineBreak<0){
          result+=source.slice(last,contentStart)+tex(source.slice(contentStart,caret));
          last=caret;
          i=Math.max(i,caret-1);
          continue;
        }
      }
      i=contentStart-1;
    }
    return last?result+source.slice(last):source;
  }
}
if(typeof module!=='undefined')module.exports=MathPunctuation;
