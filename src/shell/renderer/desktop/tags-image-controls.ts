import type {Input} from './contracts.js';
import {api, t} from './runtime.js';
import {button} from './ui-dialogs.js';

function imageDimensions<T extends {widthPx:number;heightPx:number;lockAspect:boolean}>(image:HTMLImageElement|null,base:T,w:number,h:number,axis:'width'|'height'|'both'):T{
    if(base.lockAspect){
      const ratio=image?.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight:base.widthPx/base.heightPx;
      if(axis==='height'){h=Math.max(1,h);w=h*ratio}
      else{w=Math.max(1,w);h=w/ratio}
      const scale=Math.min(1,32768/Math.max(w,h));
      w*=scale;h*=scale;
    }
    return {...base,widthPx:clampPx(w),heightPx:clampPx(h)};
}

export function imageControls(panel:HTMLElement,frame:HTMLElement,img:HTMLImageElement,item:NonNullable<Input['screenshots']>[number],remember:(reverse:()=>void)=>void,changed:()=>void){
  const box=document.createElement('div');box.className='sim-image-controls';
  box.innerHTML='<strong>'+t('Image')+'</strong><div class="media-align"></div><div class="sim-dims"></div>';
  panel.append(box);frame.classList.add('shot-selected');
  const align=box.querySelector<HTMLElement>('.media-align')!;
  const dims=box.querySelector<HTMLElement>('.sim-dims')!;
  const base=()=>item.size??{widthPx:img.naturalWidth,heightPx:img.naturalHeight,lockAspect:true};
  function repaint(){
    const size=base();
    width.value=String(size.widthPx);height.value=String(size.heightPx);lock.checked=size.lockAspect;
    changed();
    frame.dataset.align=item.alignment??'center';
    img.style.width=size.widthPx+'px';img.style.aspectRatio=size.widthPx+' / '+size.heightPx;
    TableEditing.showAlignment(alignButton,frame.dataset.align,true);
  }
  function checkpoint(){
    return EditorCommands.swap(()=>({size:item.size,alignment:item.alignment}),
      state=>{Object.assign(item,state);repaint()});
  }
  function set(w:number,h:number,axis:'width'|'height'){
    item.size=imageDimensions(img,base(),w,h,axis);
    repaint();
  }
  const alignButton=button(align,'',()=>{
    remember(checkpoint());item.alignment=TableEditing.nextAlignment(item.alignment??'center');repaint();
  });
  alignButton.onmousedown=e=>e.preventDefault();
  function number(axis:'width'|'height'){
    const label=document.createElement('label');label.textContent=t(axis==='width'?'Width':'Height')+' (px)';
    const input=document.createElement('input');input.type='number';input.min='1';input.max='32768';input.required=true;
    input.onchange=()=>{
      if(!input.validity.valid){repaint();return}
      remember(checkpoint());set(axis==='width'?+input.value:base().widthPx,axis==='height'?+input.value:base().heightPx,axis);
    };
    label.append(input);dims.append(label);return input;
  }
  const width=number('width'),height=number('height');
  const lock=document.createElement('input');lock.type='checkbox';
  const label=document.createElement('label');label.className='sim-check';label.append(lock,' '+t('Lock Aspect Ratio'));box.append(label);
  lock.onchange=()=>{remember(checkpoint());item.size={...base(),lockAspect:lock.checked};set(base().widthPx,base().heightPx,'width')};
  button(box,t('Reset Size'),()=>{if(item.size){remember(checkpoint());delete item.size;repaint()}},'outline');
  const grip=document.createElement('span');grip.className='sim-grip';grip.title=t('Resize image');img.parentElement!.append(grip);
  grip.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();grip.setPointerCapture(e.pointerId);
    const undo=checkpoint(),size=base();
    const start=img.getBoundingClientRect(),initial=item.size,alignment=frame.dataset.align;
    const move=(ev:PointerEvent)=>{
      const dx=(ev.clientX-e.clientX)*(alignment==='right'?-1:alignment==='center'?2:1);
      set(Math.min(frame.clientWidth,Math.max(1,start.width+dx)),start.height+ev.clientY-e.clientY,'width');
    };
    function finish(cancel:boolean){
      grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
      if(cancel||size.widthPx===base().widthPx&&size.heightPx===base().heightPx){
        item.size=initial;repaint();
      }else remember(undo);
    }
    grip.onpointermove=move;grip.onpointerup=()=>finish(false);grip.onpointercancel=grip.onlostpointercapture=()=>finish(true);
  };
  repaint();
  return ()=>{box.remove();grip.remove();frame.classList.remove('shot-selected')};
}

export async function loadImage(container: HTMLElement, doc: string, block?: string,ready?:(img:HTMLImageElement)=>void) {
  const src = await api.readImage(doc, block).catch(() => null);
  if(!container.isConnected)return;
  if(!src){
    if(ready)container.querySelector('.image-loading')?.replaceWith(t('Image unavailable'));
    else if(container.classList.contains('reference-preview'))container.textContent=t('Image unavailable');
    return;
  }
  const image = new Image();
  image.alt = block ? 'Document image' : '';
  image.draggable = false;
  image.onload = () => {
    image.onload=image.onerror=null;
    if(!container.isConnected)return;
    if(ready)ready(image);else container.replaceChildren(image);
  };
  image.onerror=()=>{if(ready&&container.isConnected)container.querySelector('.image-loading')?.replaceWith(t('Image unavailable'))};
  image.src = src;
}

export const mediaControls=new WeakMap<HTMLElement,{locked:()=>boolean;properties:(pane:HTMLElement)=>void;reset:()=>void;fit?:()=>void;cycleAlignment?:()=>void}>();

export const clampPx=(value:number,min=1)=>Math.max(min,Math.min(32768,Math.round(value)));
