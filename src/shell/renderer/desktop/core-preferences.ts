import {sessionState} from './runtime.js';
import {tip} from './ui-dialogs.js';

export function wave(i:number) {
  let d='';
  for(let x=0;x<=510;x+=2) {
    const v=[Math.sin(x/26)*Math.exp(-x/330)*44,Math.tanh(Math.sin(x/35)*5)*32,
      Math.sin(x/15)*8+Math.sin(x/3)*4+Math.sin(x/63)*23,Math.sin(x/23)*Math.cos(x/95)*39][i%4]!;
    d+=(x?'L':'M')+x+' '+(78+v).toFixed(2);
  }
  return '<svg viewBox="0 0 510 152" preserveAspectRatio="none" aria-hidden="true"><path d="'+d+'" fill="none" stroke="currentColor" stroke-width="4"/></svg>';
}

export function pref(key:string){
  const s=sessionState.currentState;
  return 'adc:'+(s?.extensionEditor?.preferencesRoot??s?.libraryRoot)+':'+key;
}

export function stored<T>(key:string,fallback:T):T{
  try{
    const id=pref(key);
    const override=sessionState.currentState?.extensionEditor?sessionStorage.getItem(id):null;
    return JSON.parse(override??localStorage.getItem(id)??'null')??fallback;
  }catch{return fallback}
}

export function persist(key:string,value:unknown){
  try{
    const target=sessionState.currentState?.extensionEditor?sessionStorage:localStorage;
    target.setItem(pref(key),JSON.stringify(value));return true;
  }
  catch{tip('Unable to save local preferences.');return false}
}
