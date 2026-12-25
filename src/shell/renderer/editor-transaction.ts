// One ordered commit for document edits. Drafts and non-document commands
// still own their IPC and validation. A failed or stale result never paints.
namespace EditorTransaction {
  export type Effects<Point>={
    prepare?:()=>void;
    // Tables and live text fields update the existing DOM instead of rendering the document.
    patch?:()=>void;
    settle?:()=>void;
    after?:Point;
    format?:boolean;
  };
  export function create<Result extends {ok:boolean;state:State},State,Point>(hooks:{
    current:()=>string|null|undefined;
    record:(point:Point|undefined,state:State,format?:boolean)=>boolean|undefined;
    render:(result:Result)=>void;
    finish:(state:State,after?:Point)=>void;
  }){
    return (result:Result,point:Point|undefined,effects:Effects<Point>={},owner?:string|null)=>{
      if(!result.ok||owner!==undefined&&hooks.current()!==owner)return false;
      const recorded=hooks.record(point,result.state,effects.format);
      effects.prepare?.();
      if(effects.patch)effects.patch();else hooks.render(result);
      effects.settle?.();
      if(recorded)hooks.finish(result.state,effects.after);
      return true;
    };
  }
}
