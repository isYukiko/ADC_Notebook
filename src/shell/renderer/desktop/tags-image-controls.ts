import {api,t} from './runtime.js';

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

export const mediaControls=new WeakMap<HTMLElement,{properties:(pane:HTMLElement)=>void;transpose?:()=>void;cycleAlignment?:()=>void}>();
