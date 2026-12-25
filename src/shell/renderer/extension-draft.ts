// Classic renderer script loaded before renderer.js. All state belongs to a single editor.
namespace ExtensionDraft {
  type Input=import('../ic-records').RecordInput;
  type FieldProps=NonNullable<Input['fieldLayout']>[number];
  export type Session=ReturnType<typeof create>;
  export interface FieldBinding {
    name:string;
    items:NonNullable<Input['screenshots']>;
    resetText?:(value:string)=>void;
  }

  export function fieldWidth(node:HTMLElement){
    return node.dataset.width||(node.classList.contains('wide')?'6':
      node.parentElement?.classList.contains('sim-group')?'2':'3');
  }

  function headingProperties(node:HTMLElement){
    return {removed:node.hidden||undefined,title:node.dataset.label!,level:Number(node.dataset.level),color:node.style.getPropertyValue('--field-tone')};
  }

  function insertionPoint(node:HTMLElement,positions:Map<string,number>){
    for(let next=node.nextElementSibling;next;next=next.nextElementSibling){
      const index=positions.get((next as HTMLElement).dataset.field!);
      if(index!==undefined)return index;
    }
    for(let prev=node.previousElementSibling;prev;prev=prev.previousElementSibling){
      const index=positions.get((prev as HTMLElement).dataset.field!);
      if(index!==undefined)return index+1;
    }
    return positions.size;
  }

  export function create(host:HTMLElement,groups:HTMLElement,input:Input,existing:boolean,
    binding:WeakMap<HTMLElement,FieldBinding>,pending:Set<Promise<void>>){
    const fields=input.fields;
    function fieldProperties(wrap:HTMLElement,key:string,owner:string,value:string):FieldProps{
        return {key,allowImages:wrap.dataset.allowImages==='true',collapsed:wrap.classList.contains('sim-folded'),removed:wrap.hidden,
          title:wrap.parentElement!.dataset.customTitle||undefined,
          custom:wrap.dataset.custom?{owner,value}:undefined,
          label:!wrap.dataset.custom&&wrap.dataset.label===wrap.dataset.original?undefined:wrap.dataset.label,
          color:wrap.style.getPropertyValue('--field-tone'),width:wrap.dataset.width||undefined};
    }
    let saved:Input=existing||input.fieldLayout?input:{type:'sim',fields:{View:''}};
    // Compare only on exit. Track screenshot objects without serializing their pixel data.
    const imageIds=new WeakMap<object,number>();
    let nextImage=0;
    const draftNodes=()=>Array.from(host.querySelectorAll<HTMLElement>('.sim-heading:not([hidden]),.sim-group,.sim-analysis,.sim-field:not([hidden])'));
    function draftState(node:HTMLElement){
      const data=node.dataset,entry=binding.get(node);
      const images=entry?.items.map(item=>{
        if(!imageIds.has(item))imageIds.set(item,++nextImage);
        return [imageIds.get(item),item.size,item.alignment??'center'];
      });
      return JSON.stringify([data.label,data.level,node.style.getPropertyValue('--field-tone'),
        entry?fieldWidth(node):undefined,
        data.allowImages,node.classList.contains('sim-folded'),entry?node.querySelector('textarea')!.value:undefined,images]);
    }
    const initialOrder=draftNodes();
    const baseline=new Map(initialOrder.map(node=>[node,draftState(node)]));
    function hasChanges(){
      if(pending.size)return true;
      const now=draftNodes();
      return now.length!==initialOrder.length||now.some((node,i)=>initialOrder[i]!==node||baseline.get(node)!==draftState(node));
    }
    // Removed draft-only fields can be collected when their last step expires.
    const boundFields=()=>Array.from(host.querySelectorAll<HTMLElement>('.sim-field'),node=>binding.get(node)!);
    const originalOrder=boundFields().map(field=>field.name);
    async function saveSelected(node:HTMLElement,commit:(draft:Input)=>Promise<Input|undefined>){
      await Promise.all(pending);
      if(!host.contains(node)||node.hidden)return false;
      const heading=node.dataset.headingKey;
      const entry=binding.get(node);
      const values={...saved.fields},headings={...saved.headings};
      const order=[...(saved.fieldLayout??[])];
      const oldShots=saved.screenshots??[];
      let screenshots=oldShots;
      let owner=heading??'';
      if(heading){
        headings[heading]=headingProperties(node);
        if(heading==='Testpath'){
          for(const [i,x] of order.entries())if((x.custom?.owner==='Module'||['Module','Library','Test','View','Config'].includes(x.key))&&x.title)
            order[i]={...x,title:undefined};
        }
      }else if(entry){
        const key=entry.name;
        const parent=node.parentElement!;
        owner=parent.dataset.owner!;
        const value=node.querySelector<HTMLTextAreaElement>('textarea')!.value;
        values[key]=value;
        // A property save must not commit an unrelated title or a pending reorder.
        const positions=new Map(order.map((x,i)=>[x.key,i]));
        for(const id of originalOrder){
          if(id.startsWith('custom-')||positions.has(id))continue;
          positions.set(id,order.length);
          order.push({key:id,removed:false,collapsed:false});
        }
        const old=positions.get(key);
        const props=fieldProperties(node,key,owner,value);
        if(old!==undefined)order[old]={...props,title:order[old]!.title};
        else order.splice(insertionPoint(node,positions),0,{...props,title:undefined});
        screenshots=[...oldShots.filter(x=>x.key!==key),...entry.items.map(x=>({...x,key}))];
      }else return false;
      // New nested tags require empty parent slots, never their siblings' draft contents.
      const prefix=/^Interactive ([0-9]+) · /.exec(owner);
      for(let n=2;n<=Number(prefix?.[1]??1);n++)values['Interactive '+n+' · Corner']??='';
      const count=Number(/Analysis ([0-9]+)$/.exec(owner)?.[1]??0);
      for(let n=1;n<=count;n++)values[(prefix?.[0]??'')+'Analysis '+n]??='';
      const committed=draftState(node);
      const result=await commit({type:'sim',fields:values,headings,fieldLayout:order,screenshots});
      if(!result)return false;
      // The file reference indices change when a screenshot is inserted or removed.
      const refs=result.screenshots??[];
      const uploaded=new Map(screenshots.map((x,i)=>[x.source,refs[i]]));
      const byId=new Map(refs.map(ref=>[ref.fileId,ref]));
      for(const {items} of boundFields())for(const item of items){
        const ref=item.fileId?byId.get(item.fileId):uploaded.get(item.source);
        if(ref){item.source=ref.source;item.fileId=ref.fileId}
      }
      baseline.set(node,committed);
      if(!initialOrder.includes(node)){
        const nodes=draftNodes(),next=nodes.slice(nodes.indexOf(node)+1).find(x=>initialOrder.includes(x));
        initialOrder.splice(next?initialOrder.indexOf(next):initialOrder.length,0,node);
      }
      saved=result;
      return true;
    }
    // Omitting values requests layout only. Do not read text or snapshot image bytes.
    async function collect(values?:Input['fields']){
      const fieldLayout:FieldProps[]=[];
      const shots:NonNullable<Input['screenshots']>=[];
      if(values)await Promise.all(pending);
      if(values)for(const key of ['Cell','Revision','History','Run','Result','Conclusion','Simulator','Environment'])if(fields[key])values[key]=fields[key]!;
      const prefixByGroup=new Map(Array.from(groups.children,(group,i)=>[group,i?'Interactive '+(i+1)+' · ':'']));
      const prefixFor=(node:HTMLElement)=>prefixByGroup.get(node.closest('.sim-group')!)??'';
      const indices=new Map<Element,number>();
      for(const list of groups.querySelectorAll('.sim-list')){
        Array.from(list.children).forEach((card,i)=>indices.set(card,i+1));
      }
      for(const wrap of host.querySelectorAll<HTMLElement>('.sim-field')){
        const {name,items}=binding.get(wrap)!;
        const card=wrap.closest('.sim-analysis');
        const group=wrap.closest('.sim-group');
        const prefix=prefixFor(wrap);
        const raw=name.replace(/^Interactive \d+ · /,'');
        const local=card?raw.replace(/\d+$/,String(indices.get(card))):raw;
        const owner=card?prefix+'Analysis '+indices.get(card):group?prefix+'Corner':'Module';
        const key=wrap.dataset.custom?name:prefix+local;
        const value=values&&!wrap.hidden?wrap.querySelector<HTMLTextAreaElement>('textarea')!.value:'';
        fieldLayout.push(fieldProperties(wrap,key,owner,value));
        if(!values)continue;
        values[key]=value;
        if(wrap.hidden)continue;
        for(const item of items)shots.push({...item,key});
      }
      const headings:NonNullable<Input['headings']>={};
      for(const h of Array.from(host.querySelectorAll<HTMLElement>('.sim-heading'))){
        const key=prefixFor(h)+h.dataset.original;
        headings[key]=headingProperties(h);
      }
      return {screenshots:shots,fieldLayout,headings};
    }
    return {saveSelected,collect,hasChanges};
  }
}
