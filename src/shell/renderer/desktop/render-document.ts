import type {DesktopViewStateLike} from './contracts.js';
import type {CellDelta, InsertionFocus} from './editor-store.js';
import {browseState, folded, tagFilter} from './core-view-state.js';
import {syncBrowseMode} from './interaction-browse.js';
import {tagCommand} from './interaction-clipboard.js';
import {resetEnter} from './interaction-focus.js';
import {addTag, appendText} from './interaction-insert.js';
import {cancelJump} from './interaction-navigation.js';
import {editorPoint} from './interaction-point.js';
import {focusInsertion, restorePoint} from './interaction-restore.js';
import {paintClipboard, selectCard, syncOutlineSelection} from './interaction-selection.js';
import {patchLocalField} from './render-field.js';
import {tableSpace} from './render-layout.js';
import {formulaBlocks, formulaHtml, mathMeasure, mathSizes, nearbyMath} from './render-math.js';
import {refreshEquationViews} from './render-refresh.js';
import {
  cardOrder,
  documentBlocks,
  documentCards,
  forgetBlock,
  renderStateFlags,
  renderTokens,
  renderedHeadings,
  reuseBlock,
  sameSurvivors,
  sameView,
  tablePatches
} from './render-reuse.js';
import {
  clearWheelPreview,
  layoutFrame,
  layoutPages,
  observed,
  paintZoomLabel,
  showZoom,
  sizes,
  spread,
  viewZoom,
  wheelPreview
} from './render-zoom.js';
import {
  activeIdleTimers,
  docView,
  el,
  interaction,
  isBrowseMode,
  offlineStatus,
  pick,
  sessionState,
  t,
  unlockedDocs
} from './runtime.js';
import {createBlock, openedThisSession} from './tags-block.js';
import {createSectionCard} from './tags-heading.js';
import {button, hideContextMenu, popup} from './ui-dialogs.js';
import {applyFold} from './ui-folding.js';
import {clearFormat} from './ui-format-selection.js';
import {initPaint} from './ui-formatting.js';
import {esc, icon} from './ui-icons.js';
import {type TabView, projectOpenTabs, renderNavigation, restoreTabView, tabKey, tabViews} from './ui-navigation.js';
import {navigationState} from './ui-project-list.js';
import {closeFind, findPanel, findReturn, restoreCells, scan, searchLayout} from './ui-search.js';
import {sidebarScroll} from './ui-sidebar.js';
import {countTimer, updateChromeFromState, updateCount} from './ui-status.js';
import {renderTools} from './ui-tools.js';

let lastLocationMarkup='';

export function renderDocument(state: DesktopViewStateLike,publish:()=>void,delta?:CellDelta,insertionFocus?:InsertionFocus): void {
  if(!insertionFocus&&!wheelPreview&&patchLocalField(state,publish)){
    hideContextMenu();
    clearTimeout(countTimer);
    updateCount(true);
    updateChromeFromState(state);
    if(!findPanel.hidden)scan(false);
    if(spread)layoutPages();
    return;
  }
  // Only a verified single-table history transaction may skip document layout.
  if(delta&&sessionState.sameView(state)&&TableEditing.selection()?.id===delta.block){
    const node=docView?.querySelector<HTMLElement>('[data-block="'+CSS.escape(delta.block)+'"]');
    const section=node?.closest<HTMLElement>('.adcn-section-card')?.dataset.section;
    const next=state.sections.find(s=>s.id===section)?.blocks.find(b=>b.id===delta.block);
    if(node&&next&&tablePatches.get(node)?.(next,delta)==='cells'){
      hideContextMenu();
      publish();
      updateChromeFromState(state);
      if(delta.checkResults)updateCount(true);
      if(!findPanel.hidden)scan(false);
      if(spread)layoutPages();
      return;
    }
  }
  if(wheelPreview&&state.activeDocumentId!==sessionState.currentState?.activeDocumentId)clearWheelPreview();
  TableEditing.clear();hideContextMenu();
  if(document.getElementById('undo-delete')){el('notice').hidden=true;el('notice').replaceChildren()}
  const pane=el('pane-center');
  const sameDoc=!!state.activeDocumentId&&state.activeDocumentId===sessionState.currentState?.activeDocumentId&&
    state.activeProjectId===sessionState.currentState?.activeProjectId&&
    state.layout.activeView==='document'&&!pane.hidden;
  cancelJump();clearTimeout(countTimer);
  if(!sameDoc){
    nearbyMath.disconnect();mathMeasure.disconnect();
    documentCards.clear();documentBlocks.clear();
  }
  let returning:TabView|undefined;
  if(!sameDoc){
    const old=sessionState.currentState;
    if(old?.activeDocumentId&&old.layout.activeView==='document'&&
       projectOpenTabs(old.activeProjectId).has(old.activeDocumentId)){
      tabViews.set(tabKey(old.activeProjectId,old.activeDocumentId),{
        ...ViewportController.capture(pane,spread),outline:sidebarScroll.scrollTop,
        point:findReturn??(navigationState.tabOrigin?.doc===old.activeDocumentId?navigationState.tabOrigin:editorPoint()),browsing:browseState.browseReturn,
        folds:[...(searchLayout?.folded??folded)],filters:[...(searchLayout?.filters??tagFilter)]
      });
    }
    if(state.activeDocumentId&&state.layout.activeView==='document'){
      const key=tabKey(state.activeProjectId,state.activeDocumentId);
      returning=tabViews.get(key);tabViews.delete(key);
    }
    tableSpace.remove();
    closeFind(false);folded.clear();tagFilter.clear();mathSizes.clear();formulaHtml.clear();
    interaction.reset();navigationState.tabOrigin=undefined;browseState.browseReturn=returning?.browsing;resetEnter();
    returning?.folds.forEach(id=>folded.add(id));
    returning?.filters.forEach(id=>tagFilter.add(id));
  }
  const deferMath=state.windowed;
  clearFormat();
  const zoomChanged=viewZoom!==state.layout.zoomPercent;
  const scrollTop=sameDoc?pane.scrollTop:0;
  const scrollLeft=sameDoc?pane.scrollLeft:0;
  const propertiesTop=sameDoc?el('pane-right').scrollTop:0;
  // Rebuilding a table replaces its own scroll container independently of the page.
  const tableOffsets=new Map<string,number>();
  if(sameDoc)for(const view of pane.querySelectorAll<HTMLElement>('.table > .size-viewport')){
    if(view.scrollLeft)tableOffsets.set(view.parentElement!.dataset.block!,view.scrollLeft);
  }
  const outlineTop=sameDoc?sidebarScroll.scrollTop:0;
  // Retain loaded images while rebuilding, so their height is available before scrolling.
  const loadedImages=new Map<string,HTMLImageElement>();
  if(sameDoc)for(const img of Array.from(pane.querySelectorAll<HTMLImageElement>('.adcn-block-item.image img'))){
    const id=img.closest<HTMLElement>('[data-block]')?.dataset.block;
    if(id)loadedImages.set(id,img);
  }
  const field=interaction.target?.field;
  const activeEl=field&&EditorFocus.textEditor(field)?field:null;
  const activeDraftKey=activeEl?.dataset.draftKey;
  const activeSelStart = activeEl?.selectionStart ?? null;
  const activeSelEnd = activeEl?.selectionEnd ?? null;

  const firstLoad=!sessionState.currentState;
  const home=state.layout.activeView==='home'||!state.activeDocumentId;
  const openingDocument=!home&&!!docView&&!sameDoc;
  if(home){
    unlockedDocs.clear();
    sessionState.setBrowseMode(true);
  }else if(!sameDoc){
    sessionState.setBrowseMode(!unlockedDocs.has(state.activeDocumentId!));
  }
  publish();
  if(firstLoad){initPaint('color');initPaint('background')}
  if(firstLoad||!el('toolbox-list').childElementCount)renderTools();
  for (const timer of activeIdleTimers.values()) {
    clearTimeout(timer);
  }
  activeIdleTimers.clear();

  if (!interaction.section || !state.sections.some((s) => s.id === interaction.section)) {
    interaction.section = state.sections.find(s=>s.number)?.id ?? null;
  }

  showZoom(state.layout.zoomPercent);
  if(wheelPreview)paintZoomLabel(wheelPreview.percent);
  if (offlineStatus) {
    const folder=state.projects.find(p=>p.id===state.activeProjectId)?.folder;
    const name=home?undefined:state.documents.find(d=>d.id===state.activeDocumentId)?.name;
    // Documents share their project's physical file. Keep the name separate from the disk path.
    const location=(state.readOnly?'<span>'+esc(t('Read only'))+'</span>':'')+
      (folder?icon('FolderOpen')+'<span class="status-folder">'+esc(folder)+'</span>':'')+
      (name?'<span>›</span><span class="status-document">'+esc(name)+'</span>':'');
    if(lastLocationMarkup!==location){
      offlineStatus.innerHTML=location;
      lastLocationMarkup=location;
    }
    offlineStatus.hidden=!location;
    offlineStatus.disabled=!folder;
    offlineStatus.title=folder?[t('Show in Explorer'),folder,name,name&&state.activeProjectFile].filter(Boolean).join('\n'):'';
  }
  const retain=!!(sameDoc&&docView?.querySelector('.doc-heading'));
  if(!retain){documentCards.clear();documentBlocks.clear()}
  const mounted:HTMLElement[]=[];
  if(retain&&!findPanel.hidden)restoreCells();
  renderNavigation(state,home,retain);
  docView?.classList.toggle('large-doc',deferMath&&!home);
  if(home){
    docView?.replaceChildren();
    for(const node of observed)sizes.unobserve(node);
    observed.clear();
  }
  el('zoom-controls').hidden=home;
  if (!home && docView) {
      if (state.sections.length === 0) {
        const tip = document.createElement('p');tip.className='empty-sheet';
        tip.textContent = pick('Click or drag a tag to start.','点击或拖入标签开始编写。');
        tip.oncontextmenu=event=>{
          event.preventDefault();
          if(isBrowseMode())return;
          const items:[string,()=>void][]=[[t('Add content'),appendText],[t('Add heading'),()=>addTag('sec-h1')]];
          if(sessionState.currentState?.tagClipboard)items.push([t('Paste tags here'),()=>void tagCommand('paste',undefined,true)]);
          popup(event.clientX,event.clientY,items);
        };
        docView.insertBefore(tip,docView.querySelector(':scope > .end'));
      }

      // Remove only IDs absent from the entire snapshot. A section split may
      // move an arbitrarily large table into a card that does not exist yet.
      const liveTags=new Set<string>(),sections=new Set<string>();
      for(const section of state.sections){
        sections.add(section.id);
        if(section.number)liveTags.add(section.id);
        for(const block of section.blocks)liveTags.add(block.id);
      }
      for(const [id,node] of documentBlocks)if(!liveTags.has(id)){
        forgetBlock(node);documentBlocks.delete(id);
      }
      let structureChanged=!retain||documentCards.size!==sections.size;
      for(const [id,card] of documentCards)if(!sections.has(id)){
        card.remove();documentCards.delete(id);
      }
      const selection=new Set(interaction.ids);
      if(interaction.block)selection.add(interaction.block);
      for(const n of docView.querySelectorAll<HTMLElement>('.adcn-block-item.picked,.adcn-block-item.selected,.table-tag-picked')){
        if(n.dataset.block)renderStateFlags.lastSelection.add(n.dataset.block);
      }
      let cursor=docView.querySelector<HTMLElement>('.doc-heading')!;
      for(const {blocks,...heading} of state.sections){
        const old=documentCards.get(heading.id);
        const card=old&&sameView(renderedHeadings.get(old),heading)?old:createSectionCard(heading);
        if(old!==card){
          structureChanged=true;
          old?.remove();documentCards.set(heading.id,card);mounted.push(card.firstElementChild as HTMLElement);
        }
        if(card!==cursor.nextElementSibling){structureChanged=true;cursor.after(card)}
        cursor=card;
        card.classList.toggle('selected',heading.id===interaction.section);
        card.classList.toggle('picked',interaction.ids.has(heading.id));
        const ordered=sameSurvivors(card,blocks);
        cardOrder.set(card,blocks.map(b=>b.id));
        let last:HTMLElement|null=null;
        for(const block of blocks){
          const token=state.renderTokens?.[block.id];
          if(typeof token==='number')renderTokens.set(block,token);
          const prior=documentBlocks.get(block.id);
          let node=prior;
          if(!node||!reuseBlock(node,block,deferMath,delta)){
            if(prior)forgetBlock(prior);
            node=createBlock(heading,block,state.activeDocumentId!,loadedImages,deferMath);
            documentBlocks.set(block.id,node);
            mounted.push(node);
            if(formulaBlocks.has(node)){nearbyMath.observe(node);mathMeasure.observe(node)}
          }
          if(node!==prior||renderStateFlags.lastSelection.has(block.id)||selection.has(block.id)){
            node.classList.toggle('selected',block.id===interaction.block);
            node.classList.toggle('picked',interaction.ids.has(block.id));
            if(block.kind==='table')node.classList.toggle('table-tag-picked',interaction.ids.has(block.id));
          }
          if(ordered&&prior===node){last=node;continue}
          if(last){if(last.nextElementSibling!==node)last.after(node)}
          else if(node.parentElement!==card||node.previousElementSibling?.classList.contains('adcn-block-item')){
            const first=card.querySelector(':scope > .adcn-block-item');
            if(first)first.before(node);else card.append(node);
          }
          last=node;
        }
      }
      renderStateFlags.lastSelection=selection;
      if(interaction.ids.size||interaction.block)interaction.retain(liveTags);
      if(interaction.host&&!interaction.host.isConnected)interaction.host=null;
      syncOutlineSelection();
      loadedImages.clear();
      if(!docView.querySelector(':scope > .end'))button(docView,icon('Plus')+t('Add content'),appendText,'dim end');
      if(structureChanged||renderStateFlags.lastFilter||folded.size||tagFilter.size)applyFold();
      updateCount(true);
      // Measure the new document with its final browse styles and field locks.
      // Applying them later forces another layout when restoring the scroll position.
      if(openingDocument)syncBrowseMode();
      if(!retain||spread||viewZoom<100||layoutFrame||zoomChanged)layoutPages();
      if(state.activeDocumentId&&!openedThisSession.has(state.activeDocumentId)){
        openedThisSession.add(state.activeDocumentId);
        if(!state.readOnly&&state.sections.some(s=>s.blocks.some(b=>b.kind==='math')))
          refreshEquationViews(state);
      }
      if(!findPanel.hidden)requestAnimationFrame(()=>scan(false));
      if(interaction.section)selectCard(interaction.section);
      else el('properties').textContent=t('Select a section or block.');
  }
  paintClipboard();
  if(!openingDocument)syncBrowseMode(retain?mounted:undefined);
  updateChromeFromState(state);
  if(sameDoc){
    pane.scrollTop=scrollTop;
    pane.scrollLeft=scrollLeft;
    sidebarScroll.scrollTop=outlineTop;
    el('pane-right').scrollTop=propertiesTop;
    for(const [id,x] of tableOffsets){
      const view=pane.querySelector<HTMLElement>('[data-block="'+CSS.escape(id)+'"] > .size-viewport');
      if(view)view.scrollLeft=x;
    }
  }

  if(!sameDoc&&!returning){pane.scrollTop=0;pane.scrollLeft=0}
  if(insertionFocus&&!isBrowseMode()){
    focusInsertion(insertionFocus);
  } else if(returning){
    if(isBrowseMode())browseState.browseReturn??=returning.point;
    else restorePoint(returning.point,false);
    restoreTabView(pane,returning);
  } else if (sameDoc && activeDraftKey && !isBrowseMode()) {
    const targetEl = document.querySelector(
      `[data-draft-key="${activeDraftKey}"]`,
    ) as HTMLInputElement | HTMLTextAreaElement | null;
    if (targetEl) {
      targetEl.focus({preventScroll:true});
      if (activeSelStart !== null && activeSelEnd !== null) {
        const s = Math.min(activeSelStart, targetEl.value.length);
        const e = Math.min(activeSelEnd, targetEl.value.length);
        targetEl.setSelectionRange(s, e);
      }
    }
  }
}
