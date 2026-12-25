import {api,sessionState} from './runtime.js';
import {materialize,revision} from './view-materialize.js';

// Only the interactive renderer opts in. Export, scripts and direct bridge
// consumers continue to receive the complete public result.
export function bindViewChanges(){
  if(!api.changes)return;
  for(const [name,send] of Object.entries(api.changes)){
    const original=Reflect.get(api,name);
    if(typeof original!=='function')continue;
    Reflect.set(api,name,async(...args:unknown[])=>{
      const base=revision(sessionState.currentState);
      if(!base)return original(...args);
      const response=await send(base,...args);
      if(!response||'state' in response)return response;
      const current=sessionState.currentState;
      const restored=current&&materialize(current,response);
      if(restored)return restored;
      // The command has already run. Refresh the snapshot, never repeat it.
      const {patch,meta,base:ignored,...flags}=response;
      return {...flags,state:await api.getState()};
    });
  }
}
