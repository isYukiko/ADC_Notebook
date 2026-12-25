import {paragraphAlignment} from '../contracts/model';
import type {Block,Document,Project,TableBlock,MathBlock} from '../contracts';
import type {DesktopBlockView,DesktopSectionView} from './desktop-session';
import {readRecord} from './ic-records';
import {renderRichTextReadOnly} from '../editor';
import {mathWrap,render,serialize,type InlineNode as MathInlineNode} from '../math';
import {calculate,calculateCellEdit} from '../tables/engineering';
import {cellText,renderCellMath,renderTableForPrint} from '../tables';
import {buildOutlineItems} from '../outline';
import {computeDocumentCaptions} from '../media';

export function serializeNodes(nodes: readonly { kind: string; text?: string; tex?: string }[]): string {
  return serialize(nodes as unknown as MathInlineNode[]);
}

// Offsets include inline TeX delimiters in the editable source.
export function formatRuns(nodes:readonly import('../contracts').InlineNode[]){
  if(!nodes.some(n=>n.kind==='text'&&n.marks?.length))return;
  const runs:[number,number,readonly string[]][]=[];
  let offset=0;
  for(const n of nodes){
    const start=offset;
    offset+=n.kind==='text'?n.text.length:serializeNodes([n]).length;
    if(n.kind==='text')runs.push([start,offset,n.marks??[]]);
  }
  return runs;
}


// An empty caption map keeps body list rendering enabled without scanning the document on each edit.
const emptyCaptions:ReturnType<typeof computeDocumentCaptions>=new Map();

// A projection never owns a document. Identity changes invalidate immutable inputs.
function usesCaptions(block:Block){
  return 'nodes' in block&&block.nodes.some(n=>n.kind==='text'&&n.text.includes('[[eq:'));
}
export class EditorProjection {
  private nextViewToken=0;
  private readonly stable=new WeakMap<Block,{view:DesktopBlockView;token:number}>();
  private readonly numbering=new WeakMap<Document,ReturnType<typeof computeDocumentCaptions>>();
  private readonly outlines=new WeakMap<Document,ReturnType<typeof buildOutlineItems>>();
  private captions(doc:Document){
    let value=this.numbering.get(doc);
    if(!value)this.numbering.set(doc,value=computeDocumentCaptions(doc));
    return value;
  }
  outline(doc:Document){
    let value=this.outlines.get(doc);
    if(!value)this.outlines.set(doc,value=buildOutlineItems(doc));
    return value;
  }
  primeMath(block:MathBlock){
    this.renderedBlocks.set(block,this.renderMathHtml(block.tex,block.tags.wrapEquation));
  }
  cachedTable(block:TableBlock):DesktopBlockView|undefined{
    return this.stable.get(block)?.view;
  }
  // Only the single-cell editTableCells path supplies this hint. An edit can
  // also clear the original lengths on a merged cell's span.
  primeCell(previous:TableBlock,next:TableBlock,row:number,col:number){
    const prior=this.cachedTable(previous);
    if(!prior?.rows||!prior.cellMath||this.stable.has(next)||previous.id!==next.id||
      previous.rows.length!==next.rows.length||previous.headers.length!==next.headers.length||
      previous.cellStyles!==next.cellStyles||previous.tags!==next.tags)return;
    const text=cellText(next,row,col);
    if(text===undefined||col>=next.headers.length)return;
    let rows=prior.rows;
    if(row!==-1){
      const updated=rows.slice(),cells=rows[row]!.slice();
      cells[col]={id:next.rows[row]![col]!.id,text};
      updated[row]=cells;
      rows=updated;
    }
    const key=row+':'+col,html=renderCellMath(text,true);
    let cellMath=prior.cellMath;
    if(html!==cellMath[key]){
      const previews={...cellMath};
      if(html)previews[key]=html;
      else delete previews[key];
      cellMath=previews;
    }
    const computed=calculateCellEdit(previous,next,key,text);
    const view={...prior,headers:next.headers,rows,spans:next.spans,cellMath,computed};
    this.stable.set(next,{view,token:++this.nextViewToken});
  }
  // Blocks are immutable. Reference numbering is document-dependent and must
  // be resolved again on reorder, even when the referencing text is unchanged.
  private renderedCells(table:TableBlock){
    const previews:Record<string,string>={};
    const add=(source:string,row:number,col:number)=>{
      const html=renderCellMath(source,true);
      if(html)previews[row+':'+col]=html;
    };
    table.headers.forEach((h,c)=>add(h,-1,c));
    table.rows.forEach((row,r)=>row.forEach((cell,c)=>add(cell.text,r,c)));
    const view={cellMath:previews,computed:calculate(table)};
    return view;
  }
  private readonly renderedBlocks=new WeakMap<Block,string>();
  private renderMathHtml(tex:string,wrap?:boolean){
    return mathWrap.layout(tex,wrap!==false,t=>render(t,true),r=>r.ok).html;
  }
  private blockHtml(block:Extract<Block,{kind:'math'|'paragraph'|'conclusion'}>,
    captions:ReturnType<typeof computeDocumentCaptions>){
    const cached=this.renderedBlocks.get(block);
    if(cached!==undefined)return cached;
    const html=block.kind==='math'?this.renderMathHtml(block.tex,block.tags.wrapEquation):renderRichTextReadOnly(block.nodes,captions).html;
    if(block.kind==='math'||!usesCaptions(block))
      this.renderedBlocks.set(block,html);
    return html;
  }


  draft(doc:Document,project:Project,block:Block){
    const numbered=usesCaptions(block);
    return this.view(block,project,numbered?this.captions(doc):emptyCaptions,false);
  }
  // Text-only edits preserve the document's caption order and numbering flags.
  projectChangedBlock(previous:Document,current:Document,project:Project,block:Block,windowed:boolean,
    tokens:Record<string,number>):DesktopBlockView{
    const captions=this.captions(previous);
    this.numbering.set(current,captions);
    return this.view(block,project,captions,windowed,tokens);
  }
  sections(doc:Document,project:Project,windowed:boolean,tokens?:Record<string,number>):DesktopSectionView[]{
    const captions=this.captions(doc);
    return this.outline(doc).map(item=>{
      const sec=doc.sections[item.sectionId]!;
      const blocks:DesktopBlockView[]=[];
      for(const id of sec.blockIds){
        const block=doc.blocks[id];
        if(block)blocks.push(this.view(block,project,captions,windowed,tokens));
      }
      return {tags:sec.tags,id:sec.id,level:item.level,number:item.number,titleText:item.titleText,
        titleHtml:item.titleHtml,formatRuns:formatRuns(sec.title),collapsed:item.collapsed,blocks};
    });
  }
  private view(b:Block,project:Project,captions:ReturnType<typeof computeDocumentCaptions>,windowed:boolean,
    tokens?:Record<string,number>){
    const cached=this.stable.get(b);
    if(cached&&(b.kind!=='table'||cached.view.tablePrefix===captions.get(b.id)?.tablePrefix)){
      if(tokens)tokens[b.id]=cached.token;
      return cached.view;
    }
    const reusable=b.kind==='table'||b.kind==='code'||((b.kind==='paragraph'||b.kind==='conclusion')&&
      !usesCaptions(b));
    if(!reusable)return this.block(b,project,captions,windowed);
    const view=cached?{...cached.view,tablePrefix:captions.get(b.id)?.tablePrefix}:this.block(b,project,captions,windowed);
    // Cache identities can change on undo even when the projected content is identical.
    const token=++this.nextViewToken;
    this.stable.set(b,{view,token});
    if(tokens)tokens[b.id]=token;
    return view;
  }
  private block(b:Block,activeProj:Project,captions:ReturnType<typeof computeDocumentCaptions>,windowed:boolean):DesktopBlockView{
    if(b.kind==='reference'){
      const doc=activeProj.documents[b.targetDocumentId];
      const source=b.mode==='frozen'?b.frozenSnapshot:doc?.blocks[b.targetBlockId];
      const target=source?.kind==='reference'?undefined:source;
      const link={document:b.targetDocumentId,block:b.targetBlockId,name:doc?.name??'',kind:target?.kind,
        tex:target?.kind==='math'?target.tex:undefined};
      if(!target)return {id:b.id,kind:b.kind,tags:b.tags,link,text:'',html:''};
      const view=this.block(target,activeProj,doc?this.captions(doc):captions,windowed);
      return {id:b.id,kind:b.kind,tags:b.tags,link,text:view.text,
        html:target.kind==='table'?renderTableForPrint(target):view.html};
    }
    const record=readRecord(b,activeProj!);
    if(record)return {id:b.id,kind:b.kind,tags:b.tags,record,html:'',text:Object.values(record.fields).join(' '),
      metrics:b.kind==='pvt'?b.records:undefined,
      versions:b.kind==='script'?activeProj!.files[b.fileId]?.versions.map(v=>v.versionLabel):undefined};
    if (b.kind === 'code') return {id:b.id, tags:b.tags, kind:b.kind, text:b.code, language:b.language, html:''};
    if (b.kind === 'paragraph' || b.kind === 'conclusion') {
      return {
        id: b.id, tags:b.tags,
        kind: b.kind,
        alignment:b.kind==='paragraph'?paragraphAlignment(b):undefined,
        text: serializeNodes(b.nodes),formatRuns:formatRuns(b.nodes),
        html: this.blockHtml(b,captions),
      };
    }
    if (b.kind === 'math') {
      return {
        id: b.id, tags:b.tags,
        kind: b.kind,
        text: `$$${b.tex}$$`,
        equationNumber:captions.has(b.id)?String(captions.get(b.id)!.number):undefined,
        // The bundled renderer lays out large documents on demand.
        html: windowed?'':this.blockHtml(b,captions),
        tex: b.tex,
      };
    }
    if (b.kind === 'table') {
      return {
        id: b.id, tags:b.tags,
        kind: b.kind,
        text: `[Table ${b.headers.length} columns×${b.rows.length} rows]`,
        html: '',
        tablePrefix:captions.get(b.id)?.tablePrefix,
        alignment:'center' as const,
        size:b.columnWidthsPx&&b.rowHeightsPx?{kind:'table',...(b.fitMode?{fitMode:b.fitMode}:{}),columnWidthsPx:b.columnWidthsPx,rowHeightsPx:b.rowHeightsPx}:undefined,
        headers: b.headers,cellStyles:b.cellStyles,spans:b.spans,...this.renderedCells(b),
        rows: b.rows.map((r) => r.map((c) => ({ id: c.id, text: c.text }))),
      };
    }
    return {
      id: b.id, tags:b.tags,
      kind: b.kind,
      figurePrefix:captions.get(b.id)?.figurePrefix,
      alignment:b.kind==='image'?b.alignment:undefined,
      size:b.kind==='image'&&b.widthPx&&b.heightPx?
        {kind:'image',widthPx:b.widthPx,heightPx:b.heightPx,lockAspect:b.lockAspect!==false,...(b.crop?{crop:b.crop}:{})}:undefined,
      text: `[${b.kind}]`,
      html: `<span class="adcn-block-tag">${b.kind}</span>`,
    };
  }
}
