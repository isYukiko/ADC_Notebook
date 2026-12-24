import type { ImageBlock } from '../contracts';

// Keep the original image (including SVG) and clip it to the visible rectangle.
export function imageHtml(block:ImageBlock,src:string,alt:string){
  const {crop,widthPx:w,heightPx:h}=block;
  const left=crop?.left??0,top=crop?.top??0;
  if(!crop||![left,top].every(v=>Number.isFinite(v)&&v>=0)||!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||
    ![crop.width,crop.height].every(v=>Number.isFinite(v)&&v>0&&v<=1))return '';
  return `<span style="display:inline-block;vertical-align:top;overflow:hidden;width:${w}px;max-width:100%;aspect-ratio:${w}/${h}"><img src="${src}" alt="${alt}" style="display:block;max-width:none;width:${100/crop.width}%;height:${100/crop.height}%;margin:0;transform:translate(${-100*left}%,${-100*top}%)"></span>`;
}
