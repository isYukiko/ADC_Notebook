import {setBrowseMode} from './interaction-browse.js';
import {isBrowseMode, isDocReadOnly} from './runtime.js';

export async function editPreview(e:MouseEvent,field:HTMLInputElement|HTMLTextAreaElement,preview:HTMLElement){
  if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
    (e.target as Element).closest('.eq-ref,a,button'))return;
  e.preventDefault();e.stopPropagation();
  window.getSelection()?.removeAllRanges();
  positionCaret(field,preview,e.clientX,e.clientY);
  if(isBrowseMode())await setBrowseMode(false,false);
  if(field.isConnected&&!isDocReadOnly())field.focus({preventScroll:true});
}

export function positionCaret(input:HTMLInputElement|HTMLTextAreaElement,preview:Element,x:number,y:number) {
  const range=document.caretRangeFromPoint(x,y);
  if(!range||!preview.contains(range.startContainer))return;
  const offset=sourceOffset(preview,range.startContainer,range.startOffset);
  input.setSelectionRange(offset,offset);
}

export function sourceOffset(preview:Element,container:Node,position:number){
  const before=document.createRange();
  before.selectNodeContents(preview);
  before.setEnd(container,position);
  const part=before.cloneContents();
  part.querySelector('.adcn-section-num')?.remove();
  part.querySelectorAll<HTMLElement>('[data-equation]').forEach(a=>a.replaceWith('[[eq:'+a.dataset.equation+']]'));
  part.querySelectorAll<HTMLElement>('[data-display-tex]').forEach(n=>n.replaceWith('$$'+n.dataset.displayTex+'$$'));
  part.querySelectorAll('.katex-display,.katex').forEach(k=>{
    const tex=k.querySelector('annotation')?.textContent;
    const marker=k.matches('.katex-display')?'$$':'$';
    k.replaceWith(tex?marker+tex+marker:'');
  });
  return part.textContent?.length??0;
}
