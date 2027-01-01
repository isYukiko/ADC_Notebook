import {printGroups,type AnnotationRow} from './paragraph';
import {isUnboundAttachment,paragraphAlignment} from '../contracts/model';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import type { BlockId, Document, InlineNode, InlineTextMark, Project, TableBlock } from '../contracts';
import { renderReferences, type Captions } from '../editor/equation-refs';
import { mathWrap, render, tokenize } from '../math';
import { computeDocumentCaptions } from '../media';
import { buildOutlineItems } from '../outline';
import { exportRecord } from '../shell/ic-records';
import { calculate } from '../tables/engineering';
import { coveredCells } from '../tables';
import { texToOmml } from './tex-omml';

const crc32 = require('buffer-crc32') as { unsigned(data: Buffer): number };

const PRINTABLE_WIDTH_TWIPS = 8306; // A4 (11906) - left (1800) - right (1800)
const MATH_EM_TWIPS = 10.5 * 20; // Inherited from the Normal style.
const MAX_IMAGE_WIDTH_PX = 553;     // 8306 twips / 15
const MAX_IMAGE_HEIGHT_PX = 760;
const EMU_PER_PX = 9525;

const HIGHLIGHT_BY_HEX: Record<string, string> = {
  ffff00: 'yellow',
  '00ff00': 'green',
  '00ffff': 'cyan',
  ff00ff: 'magenta',
  ff0000: 'red',
  '0000ff': 'blue',
  c0c0c0: 'lightGray',
};

function xmlEsc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wText(text: string): string {
  const preserve = /^\s|\s$|\s{2}/.test(text) ? ' xml:space="preserve"' : '';
  return `<w:t${preserve}>${xmlEsc(text)}</w:t>`;
}

const DEFAULT_RFONTS = '<w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';

function buildRunProps(marks?: readonly InlineTextMark[], extra?: { bold?: boolean; italic?: boolean; color?: string; halfPt?: number }): string {
  const parts: string[] = [DEFAULT_RFONTS];
  const list = marks ?? [];
  if (extra?.bold || list.includes('bold')) parts.push('<w:b/><w:bCs/>');
  if (extra?.italic || list.includes('italic')) parts.push('<w:i/><w:iCs/>');
  if (list.includes('underline')) parts.push('<w:u w:val="single"/>');
  if (list.includes('strike')) parts.push('<w:strike/>');
  if (list.includes('superscript')) parts.push('<w:vertAlign w:val="superscript"/>');
  else if (list.includes('subscript')) parts.push('<w:vertAlign w:val="subscript"/>');

  const colorMark = list.find((m) => /^color:#[0-9a-f]{6}$/i.test(m));
  const color = colorMark ? colorMark.slice(7).toUpperCase() : extra?.color;
  if (color) parts.push(`<w:color w:val="${color}"/>`);

  const bgMark = list.find((m) => /^background:#[0-9a-f]{6}$/i.test(m));
  if (bgMark) {
    const hex = bgMark.slice(12).toLowerCase();
    const hl = HIGHLIGHT_BY_HEX[hex];
    if (hl) parts.push(`<w:highlight w:val="${hl}"/>`);
    else parts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${hex.toUpperCase()}"/>`);
  }

  const sizeMark = list.find((m) => /^font-size:(\d+)px$/i.test(m));
  const halfPt = sizeMark ? Math.max(12, Math.min(144, Math.round(Number(sizeMark.slice(10, -2)) * 1.5))) : extra?.halfPt;
  if (halfPt) parts.push(`<w:sz w:val="${halfPt}"/><w:szCs w:val="${halfPt}"/>`);

  return parts.length ? `<w:rPr>${parts.join('')}</w:rPr>` : '';
}

function textRuns(text: string, marks?: readonly InlineTextMark[], extra?: Parameters<typeof buildRunProps>[1]): string {
  if (!text) return '';
  const rPr = buildRunProps(marks, extra);
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) out.push(`<w:r>${rPr}<w:br/></w:r>`);
    if (line.length > 0) {
      const tabs = line.split('\t');
      tabs.forEach((seg, ti) => {
        if (ti > 0) out.push(`<w:r>${rPr}<w:tab/></w:r>`);
        if (seg.length > 0) out.push(`<w:r>${rPr}${wText(seg)}</w:r>`);
      });
    }
  });
  return out.join('');
}

function resolveEqRefs(text: string, captions?: Captions): string {
  if (!captions || !text.includes('[[eq:')) return text;
  // renderReferences escapes HTML when callback escapes; pass identity and keep plain text.
  return renderReferences(text, (s) => s, captions, true);
}

function wordDisplayTex(tex: string, widthTwips: number): string {
  if (widthTwips <= 0) return tex;
  // Offline export estimates two visual units per em. Word lays out the final OMML.
  const wrapped = mathWrap.wrap(tex, widthTwips * 2 / MATH_EM_TWIPS);
  return wrapped !== tex && render(wrapped, true).ok ? wrapped : tex;
}

function inlineNodesToXml(nodes: readonly InlineNode[], captions?: Captions, extra?: Parameters<typeof buildRunProps>[1], displayWidth = 0): string {
  return nodes
    .map((n) => {
      if (n.kind === 'math') {
        return texToOmml(n.display ? wordDisplayTex(n.tex, displayWidth) : n.tex, false);
      }
      const resolved = resolveEqRefs(n.text, captions);
      return textRuns(resolved, n.marks, extra);
    })
    .join('');
}

function readImageDimensions(data: Buffer): { width: number; height: number } {
  if(data.length>=88&&data.readUInt32LE(0)===1&&data.toString('ascii',40,44)===' EMF'){
    const width=(data.readInt32LE(32)-data.readInt32LE(24))*96/2540;
    const height=(data.readInt32LE(36)-data.readInt32LE(28))*96/2540;
    if(width>0&&height>0)return {width,height};
  }
  // PNG IHDR
  if (data.length >= 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    const width = data.readUInt32BE(16);
    const height = data.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }
  // JPEG SOF
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
    let i = 2;
    while (i + 9 < data.length) {
      if (data[i] !== 0xff) {
        i++;
        continue;
      }
      while (i < data.length && data[i] === 0xff) i++;
      if (i >= data.length) break;
      const marker = data[i++]!;
      if (marker === 0xd9 || marker === 0xda) break;
      if (i + 2 > data.length) break;
      const len = data.readUInt16BE(i);
      if (len < 2 || i + len > data.length) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (i + 7 < data.length) {
          const height = data.readUInt16BE(i + 3);
          const width = data.readUInt16BE(i + 5);
          if (width > 0 && height > 0) return { width, height };
        }
        break;
      }
      i += len;
    }
  }
  return { width: 480, height: 300 };
}

function clampImagePx(width: number, height: number): { width: number; height: number } {
  let w = Math.max(1, width);
  let h = Math.max(1, height);
  if (w > MAX_IMAGE_WIDTH_PX) {
    const ratio = MAX_IMAGE_WIDTH_PX / w;
    w = MAX_IMAGE_WIDTH_PX;
    h = Math.max(1, Math.round(h * ratio));
  }
  if (h > MAX_IMAGE_HEIGHT_PX) {
    const ratio = MAX_IMAGE_HEIGHT_PX / h;
    h = MAX_IMAGE_HEIGHT_PX;
    w = Math.max(1, Math.round(w * ratio));
  }
  return { width: Math.round(w), height: Math.round(h) };
}

function splitParagraphLines(nodes: readonly InlineNode[]): InlineNode[][] {
  const lines: InlineNode[][] = [[]];
  for (const node of nodes) {
    if (node.kind === 'math') {
      lines.at(-1)!.push(node);
      continue;
    }
    const parts = node.text.split(/\r\n?|\n/);
    parts.forEach((part, idx) => {
      if (idx > 0) lines.push([]);
      if (part) lines.at(-1)!.push({ ...node, text: part });
    });
  }
  return lines;
}

function stripPrefix(line: InlineNode[], count: number): InlineNode[] {
  let skip = count;
  const out: InlineNode[] = [];
  for (const node of line) {
    if (skip <= 0 || node.kind !== 'text') {
      out.push(node);
      continue;
    }
    if (node.text.length <= skip) {
      skip -= node.text.length;
    } else {
      out.push({ ...node, text: node.text.slice(skip) });
      skip = 0;
    }
  }
  return out;
}

function paragraphXml(inner: string, pPrInner = ''): string {
  const pPr = pPrInner ? `<w:pPr>${pPrInner}</w:pPr>` : '';
  return `<w:p>${pPr}${inner}</w:p>`;
}

// Each explicit text newline is an editable Word paragraph, including blank
// lines. Keep block spacing at the outer edges, not between code lines.
function tagParagraphs<T>(lines: T[], props: string, render: (line: T, i: number) => string): string {
  return lines.map((line, i) => {
    let pPr = props;
    if (i > 0) pPr = pPr.replace(/w:before="[0-9]+"/, 'w:before="0"');
    if (i < lines.length - 1) pPr = pPr.replace(/w:after="[0-9]+"/, 'w:after="0"');
    return paragraphXml(render(line, i), pPr);
  }).join('');
}

function cellInlineXml(rawText: string, captions?: Captions, bold = false, halfPt = 19, ink?: string): string {
  const color=ink&&/^#[0-9a-f]{6}$/i.test(ink)?ink.slice(1).toUpperCase():'000000';
  const lines = rawText.split(/\r?\n/);
  return lines
    .map((line) => {
      if (!line) return '<w:p/>';
      if (line.includes('$')) {
        const parsed = tokenize(line, 'body');
        if (!parsed.errors.length && parsed.nodes.some((n) => n.kind === 'math')) {
          return paragraphXml(
            inlineNodesToXml(parsed.nodes as InlineNode[], captions, { bold, halfPt, color }),
            '<w:spacing w:before="40" w:after="40" w:line="280" w:lineRule="auto"/>',
          );
        }
      }
      return paragraphXml(
        textRuns(resolveEqRefs(line, captions), undefined, { bold, halfPt, color }),
        '<w:spacing w:before="40" w:after="40" w:line="280" w:lineRule="auto"/>',
      );
    })
    .join('');
}

const cellEdges=['top','left','bottom','right'];
const blackLine=' w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
const tableBorders='<w:tblBorders>'+[...cellEdges,'insideH','insideV'].map(edge=>'<w:'+edge+blackLine).join('')+'</w:tblBorders>';
function cellBorders(mask=15){
  if(mask===15)return '';
  const bits=[1,8,4,2];
  return '<w:tcBorders>'+cellEdges.map((edge,i)=>'<w:'+edge+((mask & bits[i]!) ? blackLine:' w:val="nil"/>')).join('')+'</w:tcBorders>';
}

function buildTableXml(table: TableBlock, captions?: Captions): string {
  const fills = Object.values(table.cellStyles ?? {}).some(style => style.rule) ? calculate(table).fills : undefined;
  const colCount = Math.max(1, table.headers.length);
  const colWidths = (() => {
    if (table.columnWidthsPx && table.columnWidthsPx.length === colCount) {
      const sum = table.columnWidthsPx.reduce((a, b) => a + Math.max(20, b), 0);
      return table.columnWidthsPx.map((w) => Math.max(400, Math.round((Math.max(20, w) / sum) * PRINTABLE_WIDTH_TWIPS)));
    }
    const base = Math.floor(PRINTABLE_WIDTH_TWIPS / colCount);
    return Array.from({ length: colCount }, (_, i) => (i === colCount - 1 ? PRINTABLE_WIDTH_TWIPS - base * (colCount - 1) : base));
  })();

  const covered = coveredCells(table);
  const allRows: { rowIdx: number; isHeader: boolean; cells: string[] }[] = [
    { rowIdx: -1, isHeader: true, cells: [...table.headers] },
    ...table.rows.map((r, ri) => ({ rowIdx: ri, isHeader: false, cells: r.map((c) => c.text) })),
  ];

  // Track vertical merges that span into subsequent rows
  const activeVmerge = new Map<number, { remaining: number; cols: number; borders?: number }>();

  const rowsXml = allRows
    .map(({ rowIdx, isHeader, cells }) => {
      const tcs: string[] = [];
      let col = 0;
      while (col < colCount) {
        const key = `${rowIdx}:${col}`;
        const vCont = activeVmerge.get(col);
        if (vCont && vCont.remaining > 0) {
          vCont.remaining -= 1;
          if (vCont.remaining === 0) activeVmerge.delete(col);
          const spanCols = vCont.cols;
          const spanWidth = colWidths.slice(col, col + spanCols).reduce((a, b) => a + b, 0);
          const tcPrParts = [
            `<w:tcW w:w="${spanWidth}" w:type="dxa"/>`,
            spanCols > 1 ? `<w:gridSpan w:val="${spanCols}"/>` : '',
            '<w:vMerge/>',
            cellBorders(vCont.borders),
            '<w:vAlign w:val="center"/>',
          ].join('');
          tcs.push(`<w:tc><w:tcPr>${tcPrParts}</w:tcPr><w:p/></w:tc>`);
          col += spanCols;
          continue;
        }
        if (covered.has(key)) {
          col += 1;
          continue;
        }
        const span = table.spans?.[key];
        const spanCols = Math.min(colCount - col, Math.max(1, span?.cols ?? 1));
        const spanRows = Math.max(1, span?.rows ?? 1);
        if (spanRows > 1) {
          activeVmerge.set(col, { remaining: spanRows - 1, cols: spanCols, borders:table.cellStyles?.[key]?.borders });
        }
        const style = table.cellStyles?.[key];
        const fill = (fills?.[key] ?? style?.fill)?.replace(/^#/, '').toUpperCase();
        const align = style?.align ?? (isHeader ? 'center' : undefined);
        const spanWidth = colWidths.slice(col, col + spanCols).reduce((a, b) => a + b, 0);
        const tcPrParts = [
          `<w:tcW w:w="${spanWidth}" w:type="dxa"/>`,
          spanCols > 1 ? `<w:gridSpan w:val="${spanCols}"/>` : '',
          spanRows > 1 ? '<w:vMerge w:val="restart"/>' : '',
          cellBorders(style?.borders),
          fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '',
          '<w:vAlign w:val="center"/>',
        ].join('');
        let content = cellInlineXml(cells[col] ?? '', captions, Boolean(style?.bold), style?.size ? Math.round(style.size * 1.5) : 20, style?.color);
        if (align) {
          content = content.replace(/<w:pPr>/g, `<w:pPr><w:jc w:val="${align}"/>`).replace(/<w:p\/>/g, `<w:p><w:pPr><w:jc w:val="${align}"/></w:pPr></w:p>`);
        }
        tcs.push(`<w:tc><w:tcPr>${tcPrParts}</w:tcPr>${content}</w:tc>`);
        col += spanCols;
      }
      return `<w:tr>${tcs.join('')}</w:tr>`;
    })
    .join('');

  const tblGrid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  return `<w:tbl><w:tblPr><w:tblStyle w:val="a1"/><w:tblW w:w="${PRINTABLE_WIDTH_TWIPS}" w:type="dxa"/><w:jc w:val="center"/>${tableBorders}<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${tblGrid}</w:tblGrid>${rowsXml}</w:tbl>`;
}

function buildSimpleTableXml(headers: string[], rows: string[][]): string {
  const colCount = Math.max(1, headers.length);
  const base = Math.floor(PRINTABLE_WIDTH_TWIPS / colCount);
  const colWidths = Array.from({ length: colCount }, (_, i) => (i === colCount - 1 ? PRINTABLE_WIDTH_TWIPS - base * (colCount - 1) : base));
  const tblGrid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  const makeRow = (cells: string[], header: boolean) => {
    const tcs = cells
      .map((val, i) => {
        const shd = header ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>' : '';
        return `<w:tc><w:tcPr><w:tcW w:w="${colWidths[i]}" w:type="dxa"/>${shd}<w:vAlign w:val="center"/></w:tcPr>${cellInlineXml(val)}</w:tc>`;
      })
      .join('');
    return `<w:tr>${tcs}</w:tr>`;
  };
  return `<w:tbl><w:tblPr><w:tblStyle w:val="a1"/><w:tblW w:w="${PRINTABLE_WIDTH_TWIPS}" w:type="dxa"/><w:jc w:val="center"/>${tableBorders}<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${tblGrid}</w:tblGrid>${makeRow(headers, true)}${rows.map((r) => makeRow(r, false)).join('')}</w:tbl>`;
}

function buildDrawingXml(rId: string, docPrId: number, name: string, widthPx: number, heightPx: number, svgId?:string, crop?:import('../contracts').ImageBlock['crop']): string {
  const left=crop?.left??0,top=crop?.top??0;
  const pct=(value:number)=>Math.max(0,Math.round(value*100000));
  const rect=crop?`<a:srcRect l="${pct(left)}" t="${pct(top)}" r="${pct(1-left-crop.width)}" b="${pct(1-top-crop.height)}"/>`:'';
  const svg=svgId?'<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="'+svgId+'"/></a:ext></a:extLst>':'';
  const cx = widthPx * EMU_PER_PX;
  const cy = heightPx * EMU_PER_PX;
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${xmlEsc(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${xmlEsc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}">${svg}</a:blip>${rect}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

function captionParagraphXml(text: string): string {
  return tagParagraphs(text.split(/\r\n?|\n/),
    '<w:jc w:val="center"/><w:spacing w:before="80" w:after="160" w:line="280" w:lineRule="auto"/>',
    line => textRuns(line, undefined, { color: '475569', halfPt: 19 }));
}

// Styles matching bandgap设计.docx: A4, Times New Roman + 宋体, 10.5pt (五号), 1.5x line spacing, justified body, bold H1-H4 (16/14/12/10.5pt).
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:kern w:val="2"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="22"/>
        <w:lang w:val="en-US" w:eastAsia="zh-CN" w:bidi="ar-SA"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault/>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="a">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:widowControl w:val="0"/>
      <w:spacing w:line="360" w:lineRule="auto"/>
      <w:jc w:val="both"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="a"/>
    <w:next w:val="a"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:keepLines/>
      <w:spacing w:before="340" w:after="330" w:line="578" w:lineRule="auto"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:b/>
      <w:bCs/>
      <w:kern w:val="44"/>
      <w:sz w:val="32"/>
      <w:szCs w:val="44"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="a"/>
    <w:next w:val="a"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:keepLines/>
      <w:spacing w:before="260" w:after="260" w:line="416" w:lineRule="auto"/>
      <w:outlineLvl w:val="1"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:b/>
      <w:bCs/>
      <w:sz w:val="28"/>
      <w:szCs w:val="32"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="a"/>
    <w:next w:val="a"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:keepLines/>
      <w:spacing w:before="260" w:after="260" w:line="416" w:lineRule="auto"/>
      <w:outlineLvl w:val="2"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:b/>
      <w:bCs/>
      <w:sz w:val="24"/>
      <w:szCs w:val="24"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="4">
    <w:name w:val="heading 4"/>
    <w:basedOn w:val="a"/>
    <w:next w:val="a"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:keepLines/>
      <w:spacing w:before="280" w:after="290" w:line="376" w:lineRule="auto"/>
      <w:outlineLvl w:val="3"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:b/>
      <w:bCs/>
      <w:sz w:val="21"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="character" w:default="1" w:styleId="a0">
    <w:name w:val="Default Paragraph Font"/>
  </w:style>
  <w:style w:type="table" w:default="1" w:styleId="a1">
    <w:name w:val="Normal Table"/>
    <w:tblPr>
      <w:tblInd w:w="0" w:type="dxa"/>
      <w:tblCellMar>
        <w:top w:w="0" w:type="dxa"/>
        <w:left w:w="108" w:type="dxa"/>
        <w:bottom w:w="0" w:type="dxa"/>
        <w:right w:w="108" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="a8">
    <w:name w:val="List Paragraph"/>
    <w:basedOn w:val="a"/>
    <w:pPr>
      <w:ind w:firstLineChars="200" w:firstLine="420"/>
    </w:pPr>
  </w:style>
</w:styles>`;

// Keep the outline independent of bullets and ordered lists in body paragraphs.
const headingLevels=[0,1,2,3].map(level=>{
  const pattern=Array.from({length:level+1},(_,i)=>'%'+(i+1)).join('.');
  return '<w:lvl w:ilvl="'+level+'"><w:start w:val="1"/><w:numFmt w:val="decimal"/>'+
    '<w:suff w:val="space"/><w:lvlText w:val="'+pattern+'"/><w:lvlJc w:val="left"/></w:lvl>';
}).join('');

const NUMBERING_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0">
    <w:multiLevelType w:val="hybridMultilevel"/>
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="decimal"/>
      <w:lvlText w:val="%1."/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="420" w:hanging="420"/></w:pPr>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/></w:rPr>
    </w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1">
    <w:multiLevelType w:val="hybridMultilevel"/>
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="•"/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="420" w:hanging="420"/></w:pPr>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/></w:rPr>
    </w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="multilevel"/>${headingLevels}</w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="3"><w:abstractNumId w:val="2"/></w:num>
</w:numbering>`;

const SETTINGS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:defaultTabStop w:val="420"/>
  <w:drawingGridVerticalSpacing w:val="156"/>
  <w:characterSpacingControl w:val="compressPunctuation"/>
  <m:mathPr>
    <m:mathFont m:val="Cambria Math"/>
    <m:brkBin m:val="before"/>
    <m:brkBinSub m:val="--"/>
    <m:smallFrac m:val="0"/>
    <m:dispDef/>
    <m:lMargin m:val="0"/>
    <m:rMargin m:val="0"/>
    <m:defJc m:val="centerGroup"/>
    <m:wrapIndent m:val="1440"/>
    <m:intLim m:val="subSup"/>
    <m:naryLim m:val="undOvr"/>
  </m:mathPr>
</w:settings>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

function buildZip(entries: { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32.unsigned(data);
    const deflated = zlib.deflateRawSync(data, { level: 6 });
    const useDeflate = deflated.length < data.length;
    const payload = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    locals.push(local, payload);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centrals.push(central);

    offset += local.length + payload.length;
  }

  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

/**
 * Exports an ADC Notebook document as a standalone offline Word (.docx) file
 * matching the A4 typography, Times New Roman + 宋体 normal text, bold H1-H4 headings,
 * and native editable OOXML Math (OMML) layout of bandgap设计.docx.
 */
function annotationTable(rows:AnnotationRow[],captions:Captions){
  const edge=(i:number)=>Math.round(PRINTABLE_WIDTH_TWIPS*i/12);
  const grid=Array.from({length:12},(_,i)=>'<w:gridCol w:w="'+(edge(i+1)-edge(i))+'"/>').join('');
  const borders=['top','bottom','left','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="nil"/>').join('');
  const content=rows.map(row=>{
    let col=0;
    const cell=(span:number,body:string)=>{
      const width=edge(col+span)-edge(col);
      col+=span;
      return '<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/><w:gridSpan w:val="'+span+'"/></w:tcPr>'+body+'</w:tc>';
    };
    const cells=row.map(({block,span,name:label})=>{
      const name=textRuns(label,undefined,{bold:true,color:'000000'});
      const align=paragraphAlignment(block);
      const value=tagParagraphs(splitParagraphLines(block.nodes),align?'<w:jc w:val="'+align+'"/>':'',
        line=>inlineNodesToXml(line,captions,{color:'000000'},edge(span)-216));
      return cell(span,paragraphXml(name,'<w:keepNext/>')+value);
    }).join('');
    return '<w:tr><w:trPr><w:cantSplit/></w:trPr>'+cells+(col<12?cell(12-col,'<w:p/>'):'')+'</w:tr>';
  }).join('');
  return '<w:tbl><w:tblPr><w:tblW w:w="'+PRINTABLE_WIDTH_TWIPS+'" w:type="dxa"/><w:tblBorders>'+borders+
    '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>'+content+'</w:tbl>';
}

export function writeWord(
  doc: Document,
  project: Project,
  target: string,
  imagePath: (id: BlockId) => string | null,
  svgFallbacks?:ReadonlyMap<string,Buffer>,
): void {
  const captions = computeDocumentCaptions(doc);
  const bodyParts: string[] = [];
  const mediaEntries: { name: string; data: Buffer; rId: string; ext: 'png' | 'jpeg' | 'emf' | 'svg' }[] = [];
  let nextRelId = 4; // rId1=styles, rId2=numbering, rId3=settings
  let nextDocPrId = 1;
  let nextNumId = 4;
  // Dragging can leave gaps such as 1.0.1. Isolate these from Word's automatic
  // parent counters, which would otherwise invent missing ancestors.
  const skipped=new Map<string,number>();
  const extraNums: { numId: number; start: number }[] = [];

  for (const item of buildOutlineItems(doc)) {
    const sec = doc.sections[item.sectionId]!;
    if (!sec.preamble) {
      const styleId = String(Math.min(4, Math.max(1, sec.level)));
      let numId=3,depth=sec.level-1;
      if(item.number.split('.').includes('0')){
        const prefix=item.number.slice(0,item.number.lastIndexOf('.')+1);
        numId=skipped.get(prefix)??nextNumId++;
        skipped.set(prefix,numId);
        depth=0;
      }
      const props='<w:pStyle w:val="'+styleId+'"/><w:numPr><w:ilvl w:val="'+depth+'"/><w:numId w:val="'+numId+'"/></w:numPr>';
      bodyParts.push(paragraphXml(inlineNodesToXml(sec.title, captions),props));
    }

    for (const b of printGroups(doc,sec.blockIds)) {
      if(Array.isArray(b)){bodyParts.push(annotationTable(b,captions));continue}
      const id=b.id;
      const displayWidth = b.tags.wrapEquation === false ? 0 : PRINTABLE_WIDTH_TWIPS;
      if (b.kind === 'table' && b.tags.showLabels) {
        const label = captions.get(id)?.tablePrefix;
        if (label || b.tags.labels.length) {
          bodyParts.push(captionParagraphXml((label ?? '') + b.tags.labels.join(' · ')));
        }
      }

      switch (b.kind) {
        case 'paragraph': {
          const lines = splitParagraphLines(b.nodes);
          const lineXml = (line: InlineNode[], indent = 0) =>
            inlineNodesToXml(line, captions, {color:'000000'}, displayWidth - indent);
          const hasOrdered = lines.some((l) => l[0]?.kind === 'text' && /^\d{1,9}\. /.test(l[0].text));
          const hasBullet = lines.some((l) => l[0]?.kind === 'text' && /^• /.test(l[0].text));
          const alignment=paragraphAlignment(b);
          if (!alignment && (hasOrdered || hasBullet)) {
            let activeOrderedId: number | null = null;
            for (const line of lines) {
              const firstText = line[0]?.kind === 'text' ? line[0].text : '';
              const ordMatch = /^(\d{1,9})\. /.exec(firstText);
              const bulMatch = /^• /.exec(firstText);
              if (ordMatch) {
                const startVal = Number(ordMatch[1]);
                if (activeOrderedId === null) {
                  activeOrderedId = nextNumId++;
                  extraNums.push({ numId: activeOrderedId, start: Number.isSafeInteger(startVal) && startVal > 0 ? startVal : 1 });
                }
                const stripped = stripPrefix(line, ordMatch[0].length);
                bodyParts.push(
                  paragraphXml(
                    lineXml(stripped, 420),
                    `<w:pStyle w:val="a8"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${activeOrderedId}"/></w:numPr>`,
                  ),
                );
              } else if (bulMatch) {
                activeOrderedId = null;
                const stripped = stripPrefix(line, bulMatch[0].length);
                bodyParts.push(
                  paragraphXml(
                    lineXml(stripped, 420),
                    '<w:pStyle w:val="a8"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr>',
                  ),
                );
              } else {
                activeOrderedId = null;
                bodyParts.push(paragraphXml(lineXml(line)));
              }
            }
          } else {
            const pPr = alignment ? '<w:jc w:val="'+alignment+'"/>' : '';
            bodyParts.push(tagParagraphs(lines, pPr, line => lineXml(line)));
          }
          break;
        }

        case 'conclusion': {
          const pPr =
            '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="2563EB"/></w:pBdr>' +
            '<w:shd w:val="clear" w:color="auto" w:fill="EFF6FF"/>' +
            '<w:ind w:left="240" w:right="120"/>' +
            '<w:spacing w:before="120" w:after="120" w:line="360" w:lineRule="auto"/>';
          const label = textRuns('Annotation: ', undefined, { bold: true, color: '1D4ED8' });
          bodyParts.push(tagParagraphs(splitParagraphLines(b.nodes), pPr,
            (line, i) => (i === 0 ? label : '') + inlineNodesToXml(line, captions, undefined, displayWidth - 240 - 120)));
          break;
        }

        case 'math': {
          const num = captions.get(id)?.number;
          if (!b.tex.trim()) {
            if (num !== undefined) bodyParts.push(paragraphXml(textRuns(`(${num})`), '<w:jc w:val="right"/>'));
            break;
          }
          // Reserve half an em per number character on both sides of the center tab.
          const reserved = num === undefined ? 0 : `(${num})`.length * MATH_EM_TWIPS;
          const tex = wordDisplayTex(b.tex, displayWidth - reserved);
          if (num !== undefined) {
            // Centered equation with flush-right equation number via tab stops.
            const pPr =
              `<w:tabs><w:tab w:val="center" w:pos="${Math.floor(PRINTABLE_WIDTH_TWIPS / 2)}"/><w:tab w:val="right" w:pos="${PRINTABLE_WIDTH_TWIPS}"/></w:tabs>` +
              '<w:spacing w:before="120" w:after="120" w:line="360" w:lineRule="auto"/>';
            const inner =
              '<w:r><w:tab/></w:r>' +
              texToOmml(tex, false) +
              '<w:r><w:tab/></w:r>' +
              textRuns(`(${num})`);
            bodyParts.push(paragraphXml(inner, pPr));
          } else {
            bodyParts.push(
              paragraphXml(
                texToOmml(tex, true),
                '<w:spacing w:before="100" w:after="100" w:line="360" w:lineRule="auto"/>',
              ),
            );
          }
          break;
        }

        case 'code': {
          const pPr =
            '<w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="8" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="8" w:color="CBD5E1"/></w:pBdr>' +
            '<w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>' +
            '<w:spacing w:before="100" w:after="100" w:line="280" w:lineRule="auto"/>' +
            '<w:jc w:val="left"/>';
          bodyParts.push(tagParagraphs(b.code.split(/\r\n?|\n/), pPr,
            line => textRuns(line, undefined, { halfPt: 19 })));
          break;
        }

        case 'table': {
          bodyParts.push(buildTableXml(b, captions));
          bodyParts.push(paragraphXml('', '<w:spacing w:before="0" w:after="120" w:line="240" w:lineRule="auto"/>'));
          break;
        }

        case 'image': {
          if (isUnboundAttachment(b)) break;
          const file = imagePath(id);
          if (!file || !fs.existsSync(file)) {
            throw new Error('A linked image is missing. Check the library before exporting.');
          }
          const data = fs.readFileSync(file);
          const isPng = data.length >= 8 && data[0] === 0x89 && data[1] === 0x50;
          const ext = /[.]svg$/i.test(file)?'svg':/[.]emf$/i.test(file)?'emf':isPng?'png':'jpeg';
          const mediaIndex = mediaEntries.length + 1;
          const mediaName = `word/media/image${mediaIndex}.${ext}`;
          const rId = `rId${nextRelId++}`;
          mediaEntries.push({ name: mediaName, data, rId, ext });

          const fallback=ext==='svg'?svgFallbacks?.get(file):undefined;
          const fallbackId=fallback?'rId'+nextRelId++:undefined;
          if(fallback&&fallbackId)mediaEntries.push({name:'word/media/image'+mediaIndex+'.png',data:fallback,rId:fallbackId,ext:'png'});
          const natural = readImageDimensions(fallback??data);
          const rawW = b.widthPx && b.widthPx > 0 ? b.widthPx : natural.width;
          const rawH = b.heightPx && b.heightPx > 0 ? b.heightPx : natural.height;
          const sized = clampImagePx(rawW, rawH);
          const align = b.alignment === 'left' || b.alignment === 'right' ? b.alignment : 'center';
          bodyParts.push(
            paragraphXml(
              buildDrawingXml(fallbackId??rId, nextDocPrId++, `Image ${mediaIndex}`, sized.width, sized.height,fallbackId?rId:undefined,b.crop),
              `<w:jc w:val="${align}"/><w:spacing w:before="80" w:after="80" w:line="240" w:lineRule="auto"/>`,
            ),
          );
          break;
        }

        case 'reference': {
          bodyParts.push(paragraphXml(textRuns(`Reference: ${project.documents[b.targetDocumentId]?.name??'Missing document'} / ${b.targetBlockId}`)));
          break;
        }

        default: {
          const record = exportRecord(b, project);
          const fields = { ...(record?.fields ?? (b.kind === 'custom' ? b.fields : {})) };
          for (const key of b.kind === 'simulation' ? ['Result'] : b.kind === 'file' || b.kind === 'script' ? ['Path'] : []) {
            if (typeof fields[key] === 'string') fields[key] = path.win32.basename(fields[key]);
          }
          if (b.kind === 'pvt') delete fields.Results;
          bodyParts.push(paragraphXml(textRuns(b.kind==='simulation'&&(b.extensionStyle||b.extensionName)?record!.type:(record?.type ?? b.kind).toUpperCase(), undefined, { bold: true })));
          const kvRows = Object.entries(fields).map(([k, v]) => [k, String(v ?? '')]);
          if (kvRows.length) {
            bodyParts.push(buildSimpleTableXml(['Field', 'Value'], kvRows));
          }
          for(const shot of record?.screenshots??[]){
            const file=imagePath((id+'~shot'+shot.source) as BlockId);
            if(!file)throw Error('Missing simulation screenshot.');
            const data=fs.readFileSync(file),natural=readImageDimensions(data);
            const size=clampImagePx(shot.size?.widthPx??natural.width,shot.size?.heightPx??natural.height);
            const rId='rId'+nextRelId++;
            mediaEntries.push({name:'word/media/image'+(mediaEntries.length+1)+'.png',data,rId,ext:'png'});
            bodyParts.push(paragraphXml(textRuns(shot.key)),paragraphXml(buildDrawingXml(rId,nextDocPrId++,shot.key,size.width,size.height),'<w:jc w:val="'+(shot.alignment??'center')+'"/>'));
          }
          if (b.kind === 'pvt' && b.records.length) {
            bodyParts.push(
              buildSimpleTableXml(
                ['Parameter', 'Unit', 'Min', 'Max', 'Value', 'Corner', 'Margin', 'Status', 'Reason'],
                b.records.map((x) => [
                  x.parameter,
                  x.unit,
                  x.lowerLimit ?? '',
                  x.upperLimit ?? '',
                  x.rawValue,
                  x.corner,
                  String(x.margin ?? ''),
                  x.status,
                  x.reason ?? '',
                ]),
              ),
            );
          }
          break;
        }
      }

      if (b.tags.showLabels && 'caption' in b && b.caption) {
        bodyParts.push(tagParagraphs(splitParagraphLines(b.caption),
          '<w:jc w:val="center"/><w:spacing w:before="60" w:after="120" w:line="280" w:lineRule="auto"/>',
          line => inlineNodesToXml(line, captions, { color: '475569', halfPt: 19 })));
      }
      const prefix = captions.get(id)?.figurePrefix;
      if (b.tags.showLabels && (b.tags.labels.length || prefix) && (b.kind === 'image' || b.kind === 'code')) {
        bodyParts.push(captionParagraphXml((prefix ?? '') + b.tags.labels.join(' · ')));
      }
    }
  }

  if (!bodyParts.length) {
    bodyParts.push('<w:p/>');
  }

  const sectPr =
    '<w:sectPr>' +
    '<w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="851" w:footer="992" w:gutter="0"/>' +
    '<w:cols w:space="425"/>' +
    '<w:docGrid w:type="lines" w:linePitch="312"/>' +
    '</w:sectPr>';

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"' +
    ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"' +
    ' xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"' +
    ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
    `<w:body>${bodyParts.join('')}${sectPr}</w:body></w:document>`;

  const docRels = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>',
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>',
    ...mediaEntries.map(
      (m) =>
        `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.name.slice(5)}"/>`,
    ),
  ];
  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docRels.join('')}</Relationships>`;

  const hasPng = mediaEntries.some((m) => m.ext === 'png');
  const hasJpeg = mediaEntries.some((m) => m.ext === 'jpeg');
  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    (mediaEntries.some(m=>m.ext==='svg')?'<Default Extension="svg" ContentType="image/svg+xml"/>':'') +
    (mediaEntries.some(m=>m.ext==='emf')?'<Default Extension="emf" ContentType="image/x-emf"/>':'') +
    (hasPng ? '<Default Extension="png" ContentType="image/png"/>' : '') +
    (hasJpeg ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : '') +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
    '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
    '</Types>';

  const missingParents=Array.from(skipped,([prefix,id])=>
    '<w:num w:numId="'+id+'"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/>'+
    '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:suff w:val="space"/>'+
    '<w:lvlText w:val="'+prefix+'%1"/></w:lvl></w:lvlOverride></w:num>').join('');
  const numberingXml = extraNums.length||skipped.size
    ? NUMBERING_XML.replace(
        '</w:numbering>',
        extraNums
          .map(
            ({ numId, start }) =>
              `  <w:num w:numId="${numId}"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="${start}"/></w:lvlOverride></w:num>\n`,
          )
          .join('') + missingParents + '</w:numbering>',
      )
    : NUMBERING_XML;

  const entries: { name: string; data: Buffer }[] = [
    { name: '[Content_Types].xml', data: Buffer.from(contentTypesXml, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(ROOT_RELS_XML, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') },
    { name: 'word/_rels/document.xml.rels', data: Buffer.from(docRelsXml, 'utf8') },
    { name: 'word/styles.xml', data: Buffer.from(STYLES_XML, 'utf8') },
    { name: 'word/numbering.xml', data: Buffer.from(numberingXml, 'utf8') },
    { name: 'word/settings.xml', data: Buffer.from(SETTINGS_XML, 'utf8') },
    ...mediaEntries.map((m) => ({ name: m.name, data: m.data })),
  ];

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, buildZip(entries));
}
