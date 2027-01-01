import type {ViewBlock} from './contracts.js';
import {recordView} from './extensions-preview.js';
import {addSelectionBar} from './interaction-block-actions.js';
import {equationHtml, watchDisplay} from './render-math.js';
import {type SectionView, renderedBlocks} from './render-reuse.js';
import {interaction, pick, t} from './runtime.js';
import {mountCode} from './tags-code.js';
import {loadImage} from './tags-image-controls.js';
import {mountMedia} from './tags-images.js';
import {mountTable} from './tags-table.js';
import {mountParagraph} from './tags-text.js';
import {syncCaption} from './ui-properties.js';
import {editorKind} from './ui-tool-schema.js';

export function createBlock({id:sectionId}:Pick<SectionView,"id">,blk:ViewBlock,documentId:string,loadedImages:Map<string,HTMLImageElement>,deferMath:boolean):HTMLElement{
    const blkEl = document.createElement('div');
    blkEl.className = `adcn-block-item ${blk.kind}${blk.id === interaction.block ? ' selected' : ''}`;
    blkEl.dataset.block=blk.id;
    // A surviving block can move to a new section without being re-mounted.
    const owner=()=>blkEl.closest<HTMLElement>('.adcn-section-card')?.dataset.section??sectionId;
    blkEl.dataset.kind=editorKind(blk);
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
        else if(link.kind==='math'){
          preview.innerHTML=equationHtml({...blk,tex:link.tex,html:''});
          watchDisplay(preview,link.tex??'');
        }
        else if(blk.html&&['paragraph','conclusion','table'].includes(link.kind))preview.innerHTML=blk.html;
        else preview.textContent=blk.text;
      }
    }else if(blk.record)recordView(blkEl,blk,documentId);
    else if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
      mountParagraph(blkEl,blk,owner,documentId,deferMath);

    } else if(blk.kind==='code'){
      mountCode(blkEl,blk,owner,documentId);

    } else if (blk.kind === 'table' && blk.headers && blk.rows) {
      mountTable(blkEl,blk,owner,documentId,
        (section,next)=>createBlock(section,next,documentId,new Map(),false));

    } else {
      mountMedia(blkEl,blk,owner,documentId,loadedImages,deferMath);

    }
    if(['image','table','code'].includes(blk.kind))syncCaption(blkEl,blk);
    addSelectionBar(blkEl,sectionId,blk.id);
    renderedBlocks.set(blkEl,blk);
    return blkEl;
}
