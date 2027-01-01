import {tagId,paintSelection} from './interaction-selection.js';
import {interaction,isDocReadOnly,pick,t} from './runtime.js';
import {button,tip} from './ui-dialogs.js';
import {icon} from './ui-icons.js';
import {fitMenu} from './table-autofit.js';
import {clampPx,dimensions,resize,track,type MediaSizing} from './media-size.js';

export function mediaProperties(ctx:MediaSizing,pane:HTMLElement,corner:HTMLButtonElement,
  actions:{updateFitLabel:()=>void;resetSize:()=>void;cycleAlignment:()=>void;paintAlignment:()=>void}){
  const {image,table,node,frame,locked,block,rows,columns,save,saveRows,measure}=ctx;
  const {updateFitLabel,resetSize,cycleAlignment,paintAlignment}=actions;
    const box=document.createElement('div');box.className=image?'size-controls image-properties':'size-controls';
    pane.querySelector('.sep')!.after(box);
    const sizeTitle=document.createElement('div');
    sizeTitle.className=image?'image-size-head':'label';
    sizeTitle.textContent=t('Size (px)');box.append(sizeTitle);
    const protect=document.createElement('input');
    protect.type='checkbox';protect.role='switch';protect.id='size-protect';protect.checked=locked();
    const lockLabel=document.createElement('label');
    lockLabel.append(protect,' '+pick('Lock Stretch','锁定尺寸'));
    if(!table)box.addEventListener('focusin',()=>{interaction.replace([tagId(node)]);paintSelection()});
    const grid=document.createElement('div');grid.className='size-grid';box.append(grid);
    const number=(id:string,title:string,min:number,change:(v:number)=>void)=>{
      const label=document.createElement('label');label.textContent=title;
      const input=document.createElement('input');input.type='number';input.min=String(min);
      input.id='size-'+id;input.step='1';input.max=String(table&&id==='width'?columns.children.length*32768:table&&id==='height'?rows.length*32768:32768);
      label.append(input);grid.append(label);
      input.onchange=()=>{
        if(!input.checkValidity()||!input.value){tip(pick('Enter a whole number from '+min+' to '+input.max+'.','请输入 '+min+' 到 '+input.max+' 之间的整数。'));ctx.refresh(measure());return}
        change(input.valueAsNumber);
      };
      input.onkeydown=e=>{
        if(e.key==='Escape'){ctx.refresh(measure());input.blur()}
        if(e.key==='Enter'||(e.ctrlKey&&e.key.toLowerCase()==='s')){e.preventDefault();input.blur()}
      };
      return input;
    };
    const total=(axis:'width'|'height',value:number)=>{
      const base=measure(),[w,h]=dimensions(base);
      const next=resize(image,base,axis==='width'?value:w,axis==='height'?value:h,axis);
      if(table&&axis==='height')saveRows(next);
      else save(next);
    };
    const width=number('width',t('Width'),table?columns.children.length*32:1,v=>total('width',v));
    const height=number('height',t('Height'),table?rows.length*24:1,v=>total('height',v));
    if(image){
      const lock=document.createElement('input');lock.type='checkbox';lock.role='switch';lock.id='size-lock';
      const label=document.createElement('label');label.append(lock,' '+pick('Lock Aspect Ratio','锁定纵横比'));
      box.append(lockLabel,label);
      lock.onchange=()=>{
        const base=measure();
        if(base.kind==='image')save(resize(image,{...base,lockAspect:lock.checked},base.widthPx,base.heightPx,'width'));
      };
      ctx.refresh=size=>{if(size.kind==='image'){
        width.value=String(size.widthPx);height.value=String(size.heightPx);lock.checked=size.lockAspect;
      }};
    }else{
      const select=(axis:string,title:string,count:number,change:(i:number)=>void)=>{
        const label=document.createElement('label');label.textContent=title;
        const list=document.createElement('select');list.id='size-'+axis;
        for(let i=0;i<count;i++)list.add(new Option(block.tags.showCoordinates?(axis==='row'?String(i+1):GridTools.letters(i)):axis==='row'&&!i?t('Header'):String(axis==='row'?i:i+1),String(i)));
        list.onchange=()=>{change(list.selectedIndex);ctx.refresh(measure())};
        label.append(list);grid.append(label);return list;
      };
      const column=select('column',t('Column'),columns.children.length,i=>ctx.col=i);
      const cw=number('column-width',t('Column Width'),32,v=>save(track(measure(),'col',ctx.col,v)));
      const line=select('row',t('Row'),rows.length,i=>ctx.row=i);
      const rh=number('row-height',t('Row Height'),24,v=>saveRows(track(measure(),'row',ctx.row,v)));
      ctx.refresh=size=>{if(size.kind==='table'){
        const [w,h]=dimensions(size);width.value=String(w);height.value=String(h);
        column.selectedIndex=ctx.col;line.selectedIndex=ctx.row;
        cw.value=String(size.columnWidthsPx[ctx.col]);rh.value=String(size.rowHeightsPx[ctx.row]);
      }};
    }
    if(table){
      box.append(lockLabel);
      const axes=document.createElement('div');axes.className='size-grid size-actions';box.append(axes);
      const auto=button(axes,t('AutoFit')+' '+icon('ChevronDown'),()=>{},'outline',t('AutoFit'));
      auto.setAttribute('aria-haspopup','menu');
      ctx.fitProperty=auto;updateFitLabel();
      auto.onclick=e=>{e.stopPropagation();fitMenu(ctx,auto)};
      button(axes,t('Reset Size'),()=>save(null),'outline');
    }else{
      const resetIcon='<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/></svg>';
      button(sizeTitle,resetIcon+t('Reset Size'),resetSize,'image-reset');
      const restore=button(box,resetIcon+pick('Reset Crop','重置裁剪'),()=>{
        const saved=ctx.saved;
        if(saved?.kind!=='image'||!saved.crop)return;
        const {crop,...size}=saved;
        save({...size,widthPx:clampPx(size.widthPx/crop.width),heightPx:clampPx(size.heightPx/crop.height)});
      },'image-reset');
      const update=ctx.refresh;
      restore.dataset.resetCrop='';
      ctx.refresh=size=>{update(size);restore.hidden=size.kind!=='image'||!size.crop};
    }
    const sizes=box.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input:not(#size-protect),select,button:not([data-reset-crop])');
    const syncLock=()=>{
      corner.hidden=locked()&&!frame.hasAttribute('data-cropping');
      if(locked())delete node.dataset.resize;
      sizes.forEach(control=>control.disabled=locked()||isDocReadOnly());
    };
    protect.onchange=()=>{
      ctx.setLocked(protect.checked);
      syncLock();
    };
    syncLock();
    if(image){
      const bar=document.createElement('div');bar.className='media-align';
      bar.textContent=t('Alignment');box.append(bar);
      ctx.alignButton=button(bar,'',cycleAlignment);
      ctx.alignButton.disabled=isDocReadOnly();
      ctx.alignButton.onmousedown=e=>e.preventDefault();
      paintAlignment();
    }
    ctx.refresh(measure());
    if(isDocReadOnly()){
      box.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>{control.disabled=true});
    }
  }
