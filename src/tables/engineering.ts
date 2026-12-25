import type {TableBlock,CellStyle} from '../contracts';

export type Reading={n:number;unit:string};
export type GridResult={numbers:Record<string,Reading>;display:Record<string,string>;fills:Record<string,string>};
const prefixes:Record<string,number>={f:1e-15,p:1e-12,n:1e-9,u:1e-6,'µ':1e-6,'μ':1e-6,m:1e-3,k:1e3,K:1e3,M:1e6,Meg:1e6,G:1e9,T:1e12};
const scalar=(n:number,unit=''):Reading=>{
  if(!Number.isFinite(n))throw Error('#NUM!');
  return {n,unit};
};
export function reading(text:string,engineering=false):Reading|undefined{
  const m=text.trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-zA-ZΩµμ°%][a-zA-Z0-9Ωµμ°%/²³]*)?$/i);
  if(!m)return;
  let n=Number(m[1]),unit=m[2]??'';
  const prefix=unit.startsWith('Meg')?'Meg':unit.charAt(0);
  if(engineering&&Object.hasOwn(prefixes,prefix)&&!['min','mol','Pa'].includes(unit)){
    n*=prefixes[prefix]!;unit=unit.slice(prefix.length);
  }
  if(!Number.isFinite(n))return;
  return {n,unit:unit==='Ohm'?'Ω':unit};
}
export function letters(c:number):string{
  let s='';
  for(c++;c>0;c=Math.floor((c-1)/26))s=String.fromCharCode(65+(c-1)%26)+s;
  return s;
}
function coords(token:string):[number,number]{
  const m=/^\$?([a-z]{1,5})\$?([1-9]\d{0,6})$/i.exec(token);
  if(!m)throw Error('#REF!');
  const c=[...m[1]!.toUpperCase()].reduce((n,l)=>26*n+l.charCodeAt(0)-64,0);
  return [Number(m[2])-2,c-1];
}
export function references(text:string,map:(r:number,c:number,fixR:boolean,fixC:boolean)=>[number,number]|undefined,transpose=false){
  return text.replace(/(?<![\w$])(\$?)[A-Za-z]{1,5}(\$?)[1-9]\d{0,6}(?![\w(])/g,(ref,fc,fr)=>{
    const [r,c]=coords(ref),pair=map(r,c,!!fr,!!fc);
    if(!pair||pair[0]< -1||pair[1]<0)return '#REF!';
    return (transpose?fr:fc)+letters(pair[1])+(transpose?fc:fr)+(pair[0]+2);
  });
}
function same(a:Reading,b:Reading){
  if(a.unit!==b.unit)throw Error('#UNIT!');
}
function aggregate(fn:string,x:Reading[]):Reading{
  if(fn==='COUNT')return scalar(x.length);
  if(!x.length)throw Error('#VALUE!');
  const a=x[0]!,unit=a.unit;
  if(fn==='ABS'&&x.length===1)return scalar(Math.abs(a.n),unit);
  if(fn==='LOG10'&&x.length===1)return scalar(Math.log10(a.n));
  let mean=0,m2=0,low=Infinity,high=-Infinity,sum=0;
  x.forEach((v,i)=>{
    same(a,v);const d=v.n-mean;mean+=d/(i+1);m2+=d*(v.n-mean);
    low=Math.min(low,v.n);high=Math.max(high,v.n);sum+=v.n;
  });
  switch(fn){
    case 'SUM':return scalar(sum,unit);
    case 'AVERAGE':case 'AVG':return scalar(mean,unit);
    case 'MIN':return scalar(low,unit);
    case 'MAX':return scalar(high,unit);
    case 'STDEV':return scalar(Math.sqrt(m2/(x.length-1)),unit);
    case 'MEDIAN':{
      x.sort((a,b)=>a.n-b.n);const i=Math.floor(x.length/2);
      return scalar((x[i]!.n+x[Math.floor((x.length-1)/2)]!.n)/2,unit);
    }
    default:throw Error('#NAME?');
  }
}
// Only arithmetic, A1 references and whitelisted functions. No dynamic JavaScript.
function evaluate(source:string,read:(r:number,c:number)=>Reading|undefined,eng:boolean,tick:()=>void){
  if(source.includes('#REF!'))throw Error('#REF!');
  if(source.length>4096)throw Error('#LIMIT!');
  const tokens=source.match(/\d+\.?\d*(?:e[+-]?\d+)?[a-zΩµμ°%]*|\.\d+(?:e[+-]?\d+)?[a-zΩµμ°%]*|\$?[a-z]+\$?\d*|[^\s]/gi)??[];
  let i=0;
  function take(s:string){if(tokens[i]!==s)return false;i++;return true}
  function requireToken(s:string){if(!take(s))throw Error('#VALUE!')}
  function atom():Reading{
    tick();
    if(take('-')){const v=atom();return scalar(-v.n,v.unit)}
    if(take('+'))return atom();
    if(take('(')){const v=expr();requireToken(')');return v}
    const s=tokens[i++]??'';
    const number=reading(s,eng);
    if(number)return number;
    if(take('(')){
      const args:Reading[]=[];
      do{
        if(tokens[i+1]===':'){
          const [r,c]=coords(tokens[i++]!);i++;
          const [y,x]=coords(tokens[i++]!);
          for(let a=Math.min(r,y);a<=Math.max(r,y);a++)
            for(let b=Math.min(c,x);b<=Math.max(c,x);b++){
              tick();const v=read(a,b);if(v)args.push(v);
            }
        }else args.push(expr());
      }while(take(','));
      requireToken(')');return aggregate(s.toUpperCase(),args);
    }
    const v=read(...coords(s));if(!v)throw Error('#VALUE!');return v;
  }
  function expr(min=1):Reading{
    let a=atom();
    while(true){
      const op=tokens[i]??'';
      const rank=op==='+'||op==='-'?1:op==='*'||op==='/'?2:op==='^'?3:0;
      if(rank<min)return a;
      i++;const b=expr(rank+(op==='^'?0:1));
      if(rank===1){same(a,b);a=scalar(op==='+'?a.n+b.n:a.n-b.n,a.unit)}
      else if(op==='*')a=scalar(a.n*b.n,[a.unit,b.unit].filter(Boolean).join('·'));
      else if(op==='/'){
        if(b.n===0)throw Error('#DIV/0!');
        a=scalar(a.n/b.n,a.unit===b.unit?'':b.unit?(a.unit||'1')+'/'+b.unit:a.unit);
      }else{
        if(b.unit)throw Error('#UNIT!');
        a=scalar(a.n**b.n,a.unit&&b.n!==0?a.unit+'^'+b.n:'');
      }
    }
  }
  const result=expr();if(i!==tokens.length)throw Error('#VALUE!');
  return result;
}

type Rule=NonNullable<CellStyle['rule']>;
export function validRule(rule:Rule){
  return rule&&['<','>','<=','>=','=','!=','between','outside','min','max'].includes(rule.op)&&
    typeof rule.color==='string'&&/^#[a-f\d]{6}$/i.test(rule.color)&&
    [rule.a,rule.b].every(x=>typeof x==='string'&&x.length<=128);
}
const cache=new WeakMap<TableBlock,{result:GridResult;hasFormulasOrRules:boolean}>();

// Called only for a single text edit. Formulas and conditional rules can read
// ranges anywhere in the grid, including cells that were previously blank.
export function calculateCellEdit(previous:TableBlock,next:TableBlock,key:string,text:string):GridResult{
  const prior=cache.get(previous);
  if(!prior||previous.cellStyles!==next.cellStyles||text.startsWith('=')||prior.result.display[key])
    return calculate(next);
  const old=prior.result.numbers[key],value=reading(text,!!next.cellStyles?.[key]?.engineering);
  if(Object.is(old?.n,value?.n)&&old?.unit===value?.unit){
    cache.set(next,prior);
    return prior.result;
  }
  if(prior.hasFormulasOrRules)return calculate(next);
  const numbers={...prior.result.numbers};
  if(value)numbers[key]=value;
  else delete numbers[key];
  const result={...prior.result,numbers};
  cache.set(next,{result,hasFormulasOrRules:false});
  return result;
}

export function calculate(table:TableBlock):GridResult{
  const cached=cache.get(table);if(cached)return cached.result;
  const out:GridResult={numbers:{},display:{},fills:{}};
  const {numbers,display,fills}=out;
  let hasFormulasOrRules=false;
  const pending=new Set<string>(),done=new Set<string>();
  let budget=500000;
  const tick=()=>{if(--budget<0||pending.size>128)throw Error('#LIMIT!')};
  function read(r:number,c:number):Reading|undefined{
    const k=r+':'+c;
    if(numbers[k]||done.has(k)){
      if(display[k]?.startsWith('#'))throw Error(display[k]);
      return numbers[k];
    }
    if(pending.has(k))throw Error('#CYCLE!');
    const text=r===-1?table.headers[c]:table.rows[r]?.[c]?.text;
    if(text===undefined)throw Error('#REF!');
    const eng=!!table.cellStyles?.[k]?.engineering;
    pending.add(k);
    try{
      if(!text.startsWith('=')){
        const value=reading(text,eng);
        if(value)numbers[k]=value;
        return value;
      }
      hasFormulasOrRules=true;
      const v=evaluate(text.slice(1),read,eng,tick);
      numbers[k]=v;display[k]=String(Number(v.n.toPrecision(12)))+(v.unit?' '+v.unit:'');
      return v;
    }catch(err){
      const msg=err instanceof Error&&err.message.startsWith('#')?err.message:'#LIMIT!';
      display[k]=msg;throw Error(msg);
    }finally{pending.delete(k);if(!numbers[k])done.add(k)}
  }
  for(let r=-1;r<table.rows.length;r++)for(let c=0;c<table.headers.length;c++){
    try{read(r,c)}catch{/* Cell errors are displayed in place. */}
  }
  const extrema=new Map<string,number>();
  for(const [key,s] of Object.entries(table.cellStyles??{})){
    const v=numbers[key],rule=s.rule;
    if(rule)hasFormulasOrRules=true;
    if(!rule||!v||!validRule(rule))continue;
    const {op,a,b}=rule;
    const threshold=(t:string)=>{
      const x=reading(t,!!s.engineering)??read(...coords(t));
      if(!x)throw Error('#VALUE!');
      if(x.unit)same(v,x);
      return x.n;
    };
    try{
      let match=false;
      if(op==='min'||op==='max'){
        const id=JSON.stringify([op,a,b,v.unit]);
        if(!extrema.has(id)){
          const [y,x]=coords(a),[endY,endX]=coords(b);
          let n=op==='min'?Infinity:-Infinity;
          for(let r=y;r<=endY;r++)for(let c=x;c<=endX;c++){
            tick();const other=numbers[r+':'+c];
            if(other?.unit===v.unit)n=op==='min'?Math.min(n,other.n):Math.max(n,other.n);
          }
          extrema.set(id,n);
        }
        match=v.n===extrema.get(id);
      }else{
        const x=threshold(a),n=v.n;
        const equal=Math.abs(n-x)<=Number.EPSILON*Math.max(Math.abs(n),Math.abs(x))*4;
        match=op==='<'?n<x&&!equal:op==='>'?n>x&&!equal:op==='<='?n<x||equal:op==='>='?n>x||equal:
          op==='='?equal:op==='!='?!equal:op==='between'?n>=x&&n<=threshold(b):n<x||n>threshold(b);
      }
      if(match)fills[key]=rule.color;
    }catch{/* An unavailable or incompatible threshold leaves the original fill. */}
  }
  cache.set(table,{result:out,hasFormulasOrRules});return out;
}
