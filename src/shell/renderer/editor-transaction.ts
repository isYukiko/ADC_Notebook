// Capture the owner before IPC. Resolve the plan only after validation, in one
// synchronous turn, so rejected responses cannot mutate history or move focus.
namespace EditorTransaction {
  type Mode='local'|'transition';
  export type Effects<Point,Render>={
    before?:Point;
    after?:Point;
    format?:boolean;
    prepare?:()=>void;
    patch?:()=>void;
    render?:Render;
    settle?:()=>void;
  };
  type Recovery={refresh:'patch'|'render';settle?:()=>void};
  type Failure={error?:()=>void|Recovery;stale?:()=>void};
  type Response<State>={ok:boolean;state:State};

  export function create<State,Point,Ticket,Render>(hooks:{
    begin:()=>Ticket;
    accept:(request:Ticket,state:State,mode:Mode)=>boolean;
    record:(point:Point,state:State,format?:boolean)=>boolean|undefined;
    render:(state:State,options?:Render)=>void;
    patch:(state:State)=>void;
    finish:(state:State,after?:Point)=>void;
  }){
    type Plan=Effects<Point,Render>;
    return (mode:Mode='local')=>{
      const ticket=hooks.begin();
      let consumed=false;
      return (result:Response<State>,plan:Plan|(()=>Plan|false)={},failure?:Failure):boolean=>{
        if(consumed)return false;
        consumed=true;
        const {state}=result;
        if(!hooks.accept(ticket,state,mode)){
          failure?.stale?.();
          return false;
        }
        if(!result.ok){
          // Only an explicit rollback can repaint a failed command. Never record it.
          const recovery=failure?.error?.();
          if(recovery){
            if(recovery.refresh==='patch')hooks.patch(state);
            else hooks.render(state);
            recovery.settle?.();
          }
          return false;
        }
        const effects=typeof plan==='function'?plan():plan;
        if(!effects)return false;
        const recorded=effects.before!==undefined&&hooks.record(effects.before,state,effects.format);
        effects.prepare?.();
        if(effects.patch){
          hooks.patch(state);
          effects.patch();
        }else hooks.render(state,effects.render);
        effects.settle?.();
        if(recorded)hooks.finish(state,effects.after);
        return true;
      };
    };
  }
}
