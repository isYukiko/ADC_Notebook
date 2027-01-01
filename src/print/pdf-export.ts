import {printGroups} from './paragraph';
import {isUnboundAttachment,paragraphAlignment} from '../contracts/model';
import {imageHtml} from './image-crop';
import { exportRecord } from '../shell/ic-records';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  Block,
  BlockId,
  Document,
  InlineNode,
  Project,
  SectionId,
  TableBlock,
} from '../contracts';
import { computeSectionNumbers } from '../contracts';
import { renderRichTextReadOnly } from '../editor';
import { escapeHtml, render, serialize, type InlineNode as MathInlineNode } from '../math';
import {
  computeDocumentCaptions,
  readManagedImageDataUri,
  sanitizeExportPathText,
  sanitizeInlineNodesForExport,
  verifyManagedImageExists,
  type CaptionEntry,
} from '../media';
import { renderTableForPrint } from '../tables';
import { assertNoCdnReferences } from '../shell/offline-policy';

export interface DocumentStyleConfig {
  readonly docTitlePt: number;
  readonly h1Pt: number;
  readonly h2Pt: number;
  readonly h3Pt: number;
  readonly bodyPt: number;
  /** Fixed print length by default. Numeric overrides are legacy CSS multipliers. */
  readonly bodyLineHeight: `${number}pt` | number;
  readonly bodyFirstLineIndentCh: number;
  readonly showSectionNumbers: boolean;
}

export const DEFAULT_PRINT_STYLE: DocumentStyleConfig = {
  docTitlePt: 20,
  h1Pt: 16,
  h2Pt: 14,
  h3Pt: 12,
  bodyPt: 11,
  bodyLineHeight: '19.5pt',
  bodyFirstLineIndentCh: 2,
  showSectionNumbers: true,
};

export interface PrintPreflightIssue {
  readonly kind: 'MISSING_IMAGE' | 'INVALID_FORMULA';
  readonly blockId: BlockId;
  readonly message: string;
}

export interface PrintRenderOutput {
  readonly html: string;
  readonly preflightIssues: readonly PrintPreflightIssue[];
}

export interface PdfPrintPageOptions {
  readonly pageSize?: 'A4' | 'Letter';
  readonly landscape?: boolean;
  readonly printBackground?: boolean;
  readonly marginsType?: 0 | 1 | 2;
}

export type PdfRenderDriver = (
  html: string,
  options: PdfPrintPageOptions,
) => Promise<Uint8Array | Buffer>;

export interface PrintJobPayload {
  readonly html: string;
  readonly preflightIssues: readonly PrintPreflightIssue[];
  readonly pageOptions: PdfPrintPageOptions;
}

export interface ExportDocumentPdfOptions {
  readonly outputPath: string;
  readonly uniqueName?: boolean;
  readonly style?: DocumentStyleConfig;
  readonly libraryFilesDir?: string;
  readonly pageOptions?: PdfPrintPageOptions;
  readonly allowPreflightWarnings?: boolean;
  readonly renderPdf: PdfRenderDriver;
}

export interface ExportDocumentPdfResult {
  readonly ok: boolean;
  readonly outputPath?: string;
  readonly byteLength?: number;
  readonly preflightIssues: readonly PrintPreflightIssue[];
  readonly html: string;
  readonly error?: string;
}

function escapeAndSanitize(raw: string): string {
  return escapeHtml(sanitizeExportPathText(raw));
}

function renderSafeInline(nodes: readonly InlineNode[]): { html: string; errorCount: number } {
  return renderRichTextReadOnly(sanitizeInlineNodesForExport(nodes));
}

function loadOfflineKatexCss(): string {
  const candidates = [
    // Print with the original KaTeX font metrics, independent of screen-only font overrides.
    path.resolve(__dirname, '..', '..', '..', 'node_modules', 'katex', 'dist', 'katex.min.css'),
    path.resolve(__dirname, '..', '..', 'assets', 'katex', 'katex.min.css'),
    path.resolve(process.cwd(), 'node_modules', 'katex', 'dist', 'katex.min.css'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const css = fs.readFileSync(candidate, 'utf8');
      // The isolated print page cannot resolve relative font paths.
      return css.replace(/src:url\(fonts\/((?:KaTeX_[\w-]+|mjx-tex-(?:n|mi))\.woff2)\)[^}]+/g,(_src,name:string)=>{
        const font=fs.readFileSync(path.join(path.dirname(candidate),'fonts',name));
        return 'src:url(data:font/woff2;base64,'+font.toString('base64')+') format("woff2")';
      });
    }
  }
  return '';
}

function sanitizeTableBlockForPrint(block: TableBlock): TableBlock {
  return {
    ...block,
    headers: block.headers.map((h) => sanitizeExportPathText(h)),
    rows: block.rows.map((row) =>
      row.map((cell) => ({
        ...cell,
        text: sanitizeExportPathText(cell.text),
      })),
    ),
  };
}

export function preflightDocumentForPrint(
  doc: Document,
  project: Project,
  libraryFilesDir?: string,
): PrintPreflightIssue[] {
  const issues: PrintPreflightIssue[] = [];

  for (const blk of Object.values(doc.blocks)) {
    if (blk.kind === 'image' && libraryFilesDir && !isUnboundAttachment(blk)) {
      if (!verifyManagedImageExists(libraryFilesDir, project, blk.fileId)) {
        issues.push({
          kind: 'MISSING_IMAGE',
          blockId: blk.id,
          message: `Missing image: ${sanitizeExportPathText(blk.fileId)}`,
        });
      }
    } else if (blk.kind === 'math' && blk.tex.trim()) {
      const res = render(blk.tex, true);
      if (!res.ok) {
        issues.push({
          kind: 'INVALID_FORMULA',
          blockId: blk.id,
          message: `Formula error: ${res.error.message}`,
        });
      }
    } else if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
      const rendered = renderRichTextReadOnly(blk.nodes);
      if (rendered.errorCount > 0) {
        issues.push({
          kind: 'INVALID_FORMULA',
          blockId: blk.id,
          message: `Inline math contains ${rendered.errorCount}  syntax errors`,
        });
      }
    }
  }

  return issues;
}

function renderBlockForPrint(
  blk: Block,
  project: Project,
  style: DocumentStyleConfig,
  captions: ReadonlyMap<BlockId, CaptionEntry>,
  libraryFilesDir?: string,
  visitedRefIds = new Set<BlockId>(),
): string {
  const capInfo=captions.get(blk.id);
  const wrapOff=blk.tags.wrapEquation===false?' data-wrap-off':'';
  const prefix=capInfo?.tablePrefix??capInfo?.figurePrefix;
  const labels=blk.tags.showLabels&&(blk.tags.labels.length||prefix)
    ? '<div class="block-labels">'+escapeAndSanitize((prefix??'')+blk.tags.labels.join(' · '))+'</div>' : '';
  if (blk.kind === 'paragraph' || blk.kind === 'conclusion') {
    const body = renderRichTextReadOnly(sanitizeInlineNodesForExport(blk.nodes),captions);
    const cls = blk.kind === 'conclusion' ? 'adcn-body adcn-conclusion' : 'adcn-body';
    const badge =
      blk.kind === 'conclusion' && blk.status
        ? `<span class="adcn-badge">[${escapeAndSanitize(blk.status)}]</span> `
        : '';
    return `<div class="${cls}" style="font-size:${style.bodyPt}pt;text-indent:${blk.kind==='paragraph'&&paragraphAlignment(blk)?'0;text-align:'+paragraphAlignment(blk):style.bodyFirstLineIndentCh+'ch'}"${wrapOff}>${badge}${body.html}</div>`;
  }

  if (blk.kind === 'math') {
    if(!blk.tex.trim()){
      const number=capInfo?'<div class="adcn-math-block" id="eq-'+capInfo.number+'" style="text-align:right">('+capInfo.number+')</div>':'';
      const caption=blk.tags.showLabels&&blk.caption?'<div class="block-labels">'+renderSafeInline(blk.caption).html+'</div>':'';
      return number+caption;
    }
    // Measure original TeX after the print page has loaded its own fonts.
    const res=render(blk.tex,true);
    const source=' data-display-tex="'+escapeHtml(blk.tex)+'"';
    const cap = captions.get(blk.id);
    if(cap)return '<div class="adcn-math-block numbered" id="eq-'+cap.number+'"'+wrapOff+'><div'+source+'>'+res.html+
      '</div><span class="eq-number" aria-label="'+cap.label+'">('+cap.number+')</span></div>';
    return '<div class="adcn-math-block"'+wrapOff+source+'>'+res.html+'</div>';
  }

  if (blk.kind === 'table') {
    return `<div class="adcn-table-wrap">${labels}${renderTableForPrint(sanitizeTableBlockForPrint(blk))}</div>`;
  }

  if (blk.kind === 'code') {
    return `<pre class="adcn-code" data-lang="${escapeAndSanitize(blk.language)}">${escapeAndSanitize(blk.code)}</pre>${labels}`;
  }

  if (blk.kind === 'image') {
    const capText = blk.tags.showLabels && blk.caption
      ? serialize(sanitizeInlineNodesForExport(blk.caption) as unknown as MathInlineNode[])
      : '';
    if(isUnboundAttachment(blk)){
      return (capText?'<div class="block-labels">'+escapeAndSanitize(capText)+'</div>':'')+labels;
    }
    const rec = project.files[blk.fileId];
    const safeAlt = escapeAndSanitize(rec?.displayName ?? blk.fileId);
    const dataUri = libraryFilesDir
      ? readManagedImageDataUri(libraryFilesDir, project, blk.fileId)
      : null;
    const sizeAttrs = [
      Number.isSafeInteger(blk.widthPx)&&Number.isSafeInteger(blk.heightPx)
        ?'style="aspect-ratio:'+blk.widthPx+' / '+blk.heightPx+'"':'',
      Number.isSafeInteger(blk.widthPx) ? `width="${blk.widthPx}"` : '',
      Number.isSafeInteger(blk.heightPx) ? `height="${blk.heightPx}"` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const mediaHtml = dataUri
      ? imageHtml(blk,dataUri,safeAlt)||`<img src="${dataUri}" alt="${safeAlt}" ${sizeAttrs} />`
      : `<div class="adcn-img-placeholder">[Waveform: ${safeAlt}]</div>`;
    const align=blk.alignment==='left'||blk.alignment==='right'?blk.alignment:'center';
    return `<figure class="adcn-figure" style="text-align:${align}">${mediaHtml}${capText?'<figcaption>'+escapeAndSanitize(capText)+'</figcaption>':''}${labels}</figure>`;
  }

  if (blk.kind === 'file') {
    const rec = project.files[blk.fileId];
    const safeName = escapeAndSanitize(rec ? rec.displayName : blk.fileId);
    const verHtml = blk.versionId ? ` (${escapeAndSanitize(blk.versionId)})` : '';
    const noteHtml = blk.note ? `<div class="adcn-note">${renderSafeInline(blk.note).html}</div>` : '';
    return `<div class="adcn-file-ref">Linked file: ${safeName}${verHtml}${noteHtml}</div>`;
  }

  if (blk.kind === 'script') {
    const rec = project.files[blk.fileId];
    const safeFile = escapeAndSanitize(rec ? rec.displayName : blk.fileId);
    const paramsHtml = blk.parameters
      ? `<div><strong>Parameters:</strong> <code>${escapeAndSanitize(blk.parameters)}</code></div>`
      : '';
    const noteHtml = blk.note ? `<div><strong>Description:</strong> ${renderSafeInline(blk.note).html}</div>` : '';
    return [
      '<div class="adcn-script-block">',
      `<div><strong>Script:</strong> ${safeFile} (${escapeAndSanitize(blk.language)}, ${escapeAndSanitize(blk.versionId)})</div>`,
      `<div><strong>Purpose:</strong> ${escapeAndSanitize(blk.purpose)}</div>`,
      paramsHtml,
      noteHtml,
      '</div>',
    ].join('');
  }

  if (blk.kind === 'simulation') {
    const record=exportRecord(blk,project)!;
    const metaItems=Object.entries(record.fields).filter(([k])=>!['Result','Module','Conclusion'].includes(k))
      .map(([k,v])=>'<div><strong>'+escapeAndSanitize(k)+'</strong> '+escapeAndSanitize(v)+'</div>');
    const shots=record.screenshots?.map(shot=>{
      const ref=blk.fileRefs[Number(shot.source)]!;
      const url=libraryFilesDir&&readManagedImageDataUri(libraryFilesDir,project,ref.fileId);
      if(!url)throw Error('Missing simulation screenshot.');
      const size=shot.size?'width:'+shot.size.widthPx+'px;aspect-ratio:'+shot.size.widthPx+'/'+shot.size.heightPx+';height:auto;':'';
      return '<div>'+escapeAndSanitize(shot.key)+'<div style="text-align:'+(shot.alignment??'center')+'"><img style="'+size+'max-width:100%" src="'+url+'"></div></div>';
    }).join('');
    const fileNames = blk.fileRefs.filter(ref=>!ref.screenshot).map((ref) => {
      const rec = project.files[ref.fileId];
      return escapeAndSanitize(rec ? rec.displayName : ref.fileId);
    });
    const conclusionHtml =
      blk.conclusion.length > 0 ? renderSafeInline(blk.conclusion).html : 'None';
    return [
      '<div class="adcn-sim-block">',
      `<div><strong>${escapeAndSanitize(blk.extensionStyle?.name||blk.extensionName||'Simulation')}:</strong> ${escapeAndSanitize(blk.name)}</div>`,
      metaItems.length > 0 ? `<div>${metaItems.join('')}</div>` : '',
      shots,
      fileNames.length > 0 ? `<div><strong>Linked file:</strong> ${fileNames.join(', ')}</div>` : '',
      `<div><strong>Conclusion:</strong> ${conclusionHtml}</div>`,
      '</div>',
    ].join('');
  }

  if (blk.kind === 'pvt') {
    const rowsHtml = blk.records
      .map((r) => {
        const limits = [r.lowerLimit ?? '-', r.upperLimit ?? '-'].join(' .. ');
        return `<tr><td>${escapeAndSanitize(r.parameter)}</td><td>${escapeAndSanitize(r.corner)}</td><td>${escapeAndSanitize(limits)} ${escapeAndSanitize(r.unit)}</td><td>${escapeAndSanitize(r.rawValue)}</td><td>${r.margin !== undefined ? String(r.margin) : '-'}</td><td>${escapeAndSanitize(r.status)}</td><td>${escapeAndSanitize(r.reason ?? '')}</td></tr>`;
      })
      .join('');
    const noteHtml = blk.note ? `<div class="adcn-note">${renderSafeInline(blk.note).html}</div>` : '';
    return [
      '<div class="adcn-pvt-block">',
      [blk.test,blk.history].filter(Boolean).map(x=>escapeAndSanitize(x!)).join(' · '),
      `<div><strong>PVT Verification:</strong> Planned ${blk.plannedPoints} / Valid ${blk.validPoints}</div>`,
      '<table class="adcn-table"><thead><tr><th>Parameters</th><th>Corner</th><th>Limit</th><th>Result</th><th>Margin</th><th>Status</th><th>Description</th></tr></thead>',
      `<tbody>${rowsHtml}</tbody></table>`,
      noteHtml,
      '</div>',
    ].join('');
  }

  if (blk.kind === 'reference') {
    if (blk.mode === 'frozen' && blk.frozenSnapshot) {
      return `<div class="adcn-ref-block">${renderBlockForPrint(blk.frozenSnapshot, project, style, captions, libraryFilesDir, visitedRefIds)}</div>`;
    }
    if (visitedRefIds.has(blk.id)) {
      return '<div class="adcn-ref-broken">[Circular reference skipped]</div>';
    }
    const targetDoc = project.documents[blk.targetDocumentId];
    const targetBlk = targetDoc?.blocks[blk.targetBlockId];
    if (!targetBlk) {
      return '<div class="adcn-ref-broken">[Broken reference]</div>';
    }
    const nextVisited = new Set(visitedRefIds);
    nextVisited.add(blk.id);
    return `<div class="adcn-ref-block">${renderBlockForPrint(targetBlk, project, style, captions, libraryFilesDir, nextVisited)}</div>`;
  }

  if (blk.kind === 'custom') {
    const entries = Object.entries(blk.fields)
      .map(([k, v]) => `<div><strong>${escapeAndSanitize(k)}:</strong> ${escapeAndSanitize(String(v ?? ''))}</div>`)
      .join('');
    const noteHtml = blk.note ? `<div class="adcn-note">${renderSafeInline(blk.note).html}</div>` : '';
    return `<div class="adcn-custom-block"><div><strong>Custom entry (${escapeAndSanitize(blk.templateId)})</strong></div>${entries}${noteHtml}</div>`;
  }

  return '';
}

/**
 * Renders an entire Document to self-contained offline print HTML (for Electron printToPDF).
 * Always exports the full document regardless of UI collapse/filter state (PRD 4.8).
 * Never exposes full internal file paths.
 */
export function renderDocumentForPrint(
  doc: Document,
  project: Project,
  style: DocumentStyleConfig = DEFAULT_PRINT_STYLE,
  libraryFilesDir?: string,
): PrintRenderOutput {
  const preflightIssues = preflightDocumentForPrint(doc, project, libraryFilesDir);
  const numbers = computeSectionNumbers(doc);
  const captions = computeDocumentCaptions(doc);
  const katexCss = loadOfflineKatexCss();

  const chunks: string[] = [];
  chunks.push(`<h1 class="doc-title" style="font-size:${style.docTitlePt}pt">${escapeAndSanitize(doc.name)}</h1>`);

  const renderSection = (sectionId: SectionId): void => {
    const sec = doc.sections[sectionId];
    if (!sec) {
      return;
    }
    const numPrefix = style.showSectionNumbers && numbers[sec.id] ? `${numbers[sec.id]} ` : '';
    const titleRendered = renderSafeInline(sec.title);
    const fontPt = sec.level === 1 ? style.h1Pt : sec.level === 2 ? style.h2Pt : sec.level === 3 ? style.h3Pt : Math.max(10, style.h3Pt - 1);
    const indentCh = sec.level - 1;
    const tag = sec.level === 1 ? 'h2' : sec.level === 2 ? 'h3' : sec.level === 3 ? 'h4' : 'h5';

    if(!sec.preamble)chunks.push(
      `<${tag} style="font-size:${fontPt}pt;margin-left:${indentCh}ch">${numPrefix}${titleRendered.html}</${tag}>`,
    );

    for (const blk of printGroups(doc,sec.blockIds)) {
      if(Array.isArray(blk)){
        for(const row of blk){
          const cells=row.map(({block,span,name})=>'<div style="grid-column:span '+span+'"><strong>'+
            escapeAndSanitize(name)+'</strong>'+
            renderBlockForPrint(block,project,style,captions,libraryFilesDir)+'</div>');
          chunks.push('<div class="annotation-row" style="font-size:'+style.bodyPt+'pt">'+cells.join('')+'</div>');
        }
        continue;
      }
      chunks.push(renderBlockForPrint(blk, project, style, captions, libraryFilesDir));
    }

    for (const childId of sec.childSectionIds) {
      renderSection(childId);
    }
  };

  for (const rootId of doc.rootSectionIds) {
    renderSection(rootId);
  }

  const html = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<style>',
    katexCss,
    'body{font-family:"Microsoft YaHei UI","Segoe UI",sans-serif;color:#111;margin:24px;line-height:'+style.bodyLineHeight+';}',
    'h1,h2,h3,h4,h5,.adcn-math-block{line-height:normal;}',
    '.adcn-body:not(.adcn-conclusion),.adcn-table{color:#000000;}',
    '.annotation-row{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10pt;break-inside:avoid;overflow-wrap:anywhere;color:#000;margin:5pt 0;}',
    '.annotation-row .adcn-body{min-height:1.4em;text-indent:0!important;margin:0;}',
    '.adcn-body{white-space:pre-wrap;overflow-wrap:anywhere;}',
    '.adcn-body [data-display-tex]{display:block;text-indent:0;break-inside:avoid;}',
    '.adcn-body :is(sup,sub){line-height:0;}',
    '.adcn-body span[style*="font-size:"]:not(.katex *){line-height:max(1.15em,19.5pt);}',
    '.adcn-table{border-collapse:collapse;width:100%;font-size:10pt;page-break-inside:auto;margin:8px 0;}',
    '.adcn-table thead{display:table-row-group}.adcn-table th{font-weight:400}.adcn-table tr{page-break-inside:avoid;}',
    '.adcn-table th,.adcn-table td{border:1px solid #000;padding:6px 8px;text-align:left;}',
    '.ordered{margin:0;padding-left:3em;text-indent:0}.ordered li{white-space:pre-wrap}.ordered [hidden]{display:none}',
    '@page{margin:10mm}.adcn-math-block{break-inside:avoid}.katex-display{width:max-content;margin-inline:auto;}',
    '.adcn-math-block.numbered{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;break-inside:avoid;gap:12px;}',
    '.eq-number{font:normal 1.21em/1.2 KaTeX_Main,serif}.katex{white-space:normal;text-indent:0;letter-spacing:normal;}',
    '.eq-ref{color:#235ed4;text-decoration:none}.eq-broken{color:#b43229}',
    '.adcn-table-wrap{break-inside:avoid}.adcn-table-wrap .adcn-table{max-width:none!important;overflow-wrap:anywhere;}',
    '.adcn-table-wrap>.block-labels{break-before:auto;break-after:avoid}',
    '.block-labels{text-align:center;font-size:9pt;color:#61738d;overflow-wrap:anywhere;break-before:avoid;margin:3pt 0 6pt;}',
    '.adcn-code{white-space:pre-wrap;font-family:Consolas,monospace;background:#f8fafc;padding:8px;}',
    '.adcn-figure{margin:12px 0;page-break-inside:avoid;}',
    '.adcn-figure img{max-width:100%;height:auto;}',
    '.adcn-script-block,.adcn-sim-block,.adcn-pvt-block,.adcn-custom-block,.adcn-file-ref{border-left:3px solid #94a3b8;padding:6px 10px;margin:8px 0;background:#f8fafc;}',
    '</style></head><body>',
    ...chunks,
    '</body></html>',
  ].join('\n');

  // TeX source can also contain plain text URLs. Check the rendered resource attributes.
  assertNoCdnReferences(katexCss, 'print styles');
  const markup=html.match(/<[^>]+>/g)?.join('')??'';
  assertNoCdnReferences(markup.replace(/ data-display-tex="[^"]*"/g,''), 'print markup');
  return { html, preflightIssues };
}

/**
 * Prepares a print job payload that Electron shell can pass to BrowserWindow + printToPDF.
 */
export function preparePrintJob(
  doc: Document,
  project: Project,
  style: DocumentStyleConfig = DEFAULT_PRINT_STYLE,
  libraryFilesDir?: string,
  pageOptions: PdfPrintPageOptions = { pageSize: 'A4', printBackground: true, marginsType: 0 },
): PrintJobPayload {
  const rendered = renderDocumentForPrint(doc, project, style, libraryFilesDir);
  return {
    html: rendered.html,
    preflightIssues: rendered.preflightIssues,
    pageOptions,
  };
}

/**
 * Shell-callable PDF export API: renders offline HTML, checks preflight issues,
 * invokes the caller-provided PDF driver (e.g. Electron webContents.printToPDF),
 * and writes the PDF bytes safely to disk.
 */
export async function exportDocumentToPdf(
  doc: Document,
  project: Project,
  options: ExportDocumentPdfOptions,
): Promise<ExportDocumentPdfResult> {
  const job = preparePrintJob(
    doc,
    project,
    options.style ?? DEFAULT_PRINT_STYLE,
    options.libraryFilesDir,
    options.pageOptions,
  );

  if (job.preflightIssues.length > 0 && !options.allowPreflightWarnings) {
    const numbers=computeSectionNumbers(doc);
    return {
      ok: false,
      preflightIssues: job.preflightIssues,
      html: job.html,
      error: job.preflightIssues.slice(0,3).map(issue=>{
        const section=Object.values(doc.sections).find(s=>s.blockIds.includes(issue.blockId));
        const location=section?' in section '+numbers[section.id]:'';
        return (issue.kind==='MISSING_IMAGE'?'Missing image':'Invalid formula')+location+'.';
      }).join(' ')+' Check the affected tags and retry.',
    };
  }

  try {
    const pdfBytes = await options.renderPdf(job.html, job.pageOptions);
    if (!pdfBytes || pdfBytes.byteLength === 0) {
      return {
        ok: false,
        preflightIssues: job.preflightIssues,
        html: job.html,
        error: 'The print engine returned an empty PDF.',
      };
    }

    const outDir = path.dirname(options.outputPath);
    fs.mkdirSync(outDir, { recursive: true });
    let outputPath = options.outputPath;
    const parsed = path.parse(outputPath);
    for (let version = 2; ; version++) {
      try {
        fs.writeFileSync(outputPath, pdfBytes, {flag: options.uniqueName ? 'wx' : 'w'});
        break;
      } catch (err) {
        if (!options.uniqueName || (err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
        outputPath = path.join(outDir, parsed.name + ' (' + version + ')' + parsed.ext);
      }
    }

    return {
      ok: true,
      outputPath,
      byteLength: pdfBytes.byteLength,
      preflightIssues: job.preflightIssues,
      html: job.html,
    };
  } catch (err) {
    return {
      ok: false,
      preflightIssues: job.preflightIssues,
      html: job.html,
      error: ['EBUSY','EPERM','EACCES'].includes((err as NodeJS.ErrnoException)?.code??'')
        ? 'Close the PDF if it is open or choose another writable folder.'
        : (err as NodeJS.ErrnoException)?.code==='ENOSPC'?'Not enough disk space to save the PDF.'
        : err instanceof Error ? err.message.slice(0,240) : 'Unable to write the PDF.',
    };
  }
}
