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
