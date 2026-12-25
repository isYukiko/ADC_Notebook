import {ViewBlock} from './contracts.js';
import {recordView} from './extensions-preview.js';
import {addSelectionBar} from './interaction-selection.js';
import {equationHtml} from './render-math.js';
import {SectionView, renderedBlocks} from './render-reuse.js';
import {interaction, pick, t} from './runtime.js';
import {mountCode} from './tags-code.js';
import {loadImage, mountMedia} from './tags-images.js';
import {mountTable} from './tags-table.js';
import {mountParagraph} from './tags-text.js';
import {tagType} from './ui-tools.js';

export function syncCaption(node:HTMLElement,block:ViewBlock){
  const existing=node.querySelector<HTMLElement>(':scope > .block-labels');
  const text=block.tags.showLabels?(block.tablePrefix??block.figurePrefix??'')+block.tags.labels.join(' · '):'';
  if(!text){existing?.remove();return}
  if(existing?.textContent===text)return;
  const label=existing??document.createElement('small');
  label.className='block-labels';label.textContent=text;
  if(!existing){
    if(block.kind==='table')node.prepend(label);
    else node.append(label);
  }
}

export function createBlock({id:sectionId}:Pick<SectionView,"id">,blk:ViewBlock,documentId:string,loadedImages:Map<string,HTMLImageElement>,deferMath:boolean):HTMLElement{
    const blkEl = document.createElement('div');
    blkEl.className = `adcn-block-item ${blk.kind}${blk.id === interaction.block ? ' selected' : ''}`;
    blkEl.dataset.block=blk.id;
    // A surviving block can move to a new section without being re-mounted.
    const owner=()=>blkEl.closest<HTMLElement>('.adcn-section-card')?.dataset.section??sectionId;
    blkEl.dataset.kind=tagType(blk);
    if(blk.link){
      const link=blk.link;
      const ref=document.createElement('div');ref.className='reference-card';
      blkEl.append(ref);
      if(!link.kind){
        ref.classList.add('broken');
        ref.textContent=pick('Source tag unavailable','源标签不可用')+(link.name?' · '+link.name:'');
      }else{
        const preview=document.createElement('div');preview.className='reference-preview';ref.append(preview);
        if(link.kind==='image'){
          preview.textContent=t('Loading image…');
          void loadImage(preview,link.document,link.block);
        }
        else if(link.kind==='math')preview.innerHTML=equationHtml({...blk,tex:link.tex,html:''});
        else if(blk.html&&['paragraph','conclusion','table'].includes(link.kind))preview.innerHTML=blk.html;
        else preview.textContent=blk.text;
      }
    }else if(blk.record)recordView(blkEl,owner,blk,documentId);
    else if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
      mountParagraph(blkEl,blk,owner,documentId);

    } else if(blk.kind==='code'){
      mountCode(blkEl,blk,owner,documentId);

    } else if (blk.kind === 'table' && blk.headers && blk.rows) {
      mountTable(blkEl,blk,owner,documentId);

    } else {
      mountMedia(blkEl,blk,owner,documentId,loadedImages,deferMath);

    }
    if(['image','table','code'].includes(blk.kind))syncCaption(blkEl,blk);
    addSelectionBar(blkEl,sectionId,blk.id);
    renderedBlocks.set(blkEl,blk);
    return blkEl;
}

export const openedThisSession=new Set<string>();
