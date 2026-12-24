import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  BlockId,
  Document,
  FileId,
  ImageBlock,
  InlineNode,
  Project,
  SectionId,
} from '../contracts';
import { saveManagedFileVersion } from '../files';

function roman(n:number){
  let text='';
  for(const [value,symbol] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']] as const){
    while(n>=value){text+=symbol;n-=value}
  }
  return text;
}

export type CaptionKind = 'figure' | 'table' | 'equation';

export interface CaptionEntry {
  readonly blockId: BlockId;
  readonly kind: CaptionKind;
  readonly number: number | string;
  readonly figurePrefix?: string;
  readonly tablePrefix?: string;
  readonly label: string;
}

export interface CrossReferenceResolution {
  readonly valid: boolean;
  readonly targetId: BlockId;
  readonly displayText: string;
}

/**
 * Imports a waveform PNG/JPEG as a managed copy inside the library
 * so deleting the original temporary image does not break viewing or PDF export.
 */
export function importWaveformImage(
  project: Project,
  libraryFilesDir: string,
  input: {
    fileId: FileId;
    blockId: BlockId;
    sourcePath: string;
    bytes?: Buffer;
    displayName: string;
    captionText?: string;
    widthPx?: number;
    heightPx?: number;
  },
): { project: Project; block: ImageBlock } {
  const saved = saveManagedFileVersion(project, libraryFilesDir, {
    fileId: input.fileId,
    sourcePath: input.sourcePath,
    bytes: input.bytes,
    displayName: input.displayName,
    versionLabel: 'img-v1',
    blockId: input.blockId,
  });

  const ts = new Date().toISOString();
  const block: ImageBlock = {
    id: input.blockId,
    kind: 'image',
    revision: 1,
    fileId: input.fileId,
    caption: input.captionText ? [{ kind: 'text', text: input.captionText }] : undefined,
    widthPx: input.widthPx,
    heightPx: input.heightPx,
    tags: { labels: [] },
    createdAt: ts,
    updatedAt: ts,
  };

  return { project: saved.project, block };
}

/**
 * Computes auto-numbered captions for image ("Figure N"), table ("Table N"),
 * and opted-in standalone math ("Equation (H1.N)") blocks in document reading order.
 * Inline $...$ math inside titles/paragraphs/conclusions is NEVER counted.
 */
export function computeDocumentCaptions(doc: Document): Map<BlockId, CaptionEntry> {
  const result = new Map<BlockId, CaptionEntry>();
  let figCount = 0;
  let tblCount = 0, labeledTables = 0;
  let chapter = 0, eqCount = 0, labeledFigures = 0;

  const visitSection = (sectionId: SectionId): void => {
    const sec = doc.sections[sectionId];
    if (!sec) {
      return;
    }
    if (sec.level === 1 && !sec.preamble) {
      chapter++;
      eqCount = 0;
    }
    for (const blockId of sec.blockIds) {
      const blk = doc.blocks[blockId];
      if (!blk) {
        continue;
      }
      if (blk.kind === 'image') {
        figCount += 1;
        const figurePrefix = blk.tags.numberFigure && blk.tags.showLabels
          ? 'Fig. ' + (++labeledFigures) + (blk.tags.labels.length ? '. ' : '.') : undefined;
        result.set(blk.id, { blockId: blk.id, kind: 'figure', figurePrefix, number: figCount, label: `Figure ${figCount}` });
      } else if (blk.kind === 'table') {
        tblCount += 1;
        const tablePrefix=blk.tags.showLabels&&blk.tags.numberTable
          ? 'TABLE '+roman(++labeledTables)+'.'+(blk.tags.labels.length?' ':'') : undefined;
        result.set(blk.id, { blockId: blk.id, kind: 'table', tablePrefix, number: tblCount, label: `Table ${tblCount}` });
      } else if (blk.kind === 'math' && blk.tags.numberEquation === true) {
        const number = chapter + '.' + (++eqCount);
        result.set(blk.id, { blockId: blk.id, kind: 'equation', number, label: `Equation (${number})` });
      }
    }
    for (const childId of sec.childSectionIds) {
      visitSection(childId);
    }
  };

  for (const rootId of doc.rootSectionIds) {
    visitSection(rootId);
  }
  return result;
}

/**
 * Resolves a cross-reference to a captioned block.
 * If the target was deleted, returns a broken-reference indicator without jumping to another item.
 */
export function resolveCrossReference(
  captions: ReadonlyMap<BlockId, CaptionEntry>,
  targetBlockId: BlockId,
): CrossReferenceResolution {
  const entry = captions.get(targetBlockId);
  if (!entry) {
    return {
      valid: false,
      targetId: targetBlockId,
      displayText: '[Broken reference]',
    };
  }
  return {
    valid: true,
    targetId: targetBlockId,
    displayText: entry.label,
  };
}

/**
 * Strips Windows/UNC/Linux absolute paths from export labels so PDF export never leaks internal paths.
 */
export function sanitizeExportPathText(rawText: string): string {
  return rawText
    .replace(/[A-Za-z]:\\[^\s"'<>]+/g, (m) => path.win32.basename(m))
    .replace(/\\\\[^\s"'<>]+\\[^\s"'<>]+/g, (m) => path.win32.basename(m))
    .replace(/\/(?:home|sim|eda|opt|usr|var|tmp|mnt)\/[^\s"'<>]+/g, (m) => path.posix.basename(m));
}

/**
 * Sanitizes text nodes inside an InlineNode array for export without altering math TeX.
 */
export function sanitizeInlineNodesForExport(nodes: readonly InlineNode[]): InlineNode[] {
  return nodes.map((node) =>
    node.kind === 'text' ? { ...node, text: sanitizeExportPathText(node.text) } : node,
  );
}

const IMAGE_MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.emf': 'image/emf',
};

export function resolveManagedImagePath(
  libraryFilesDir: string,
  project: Project,
  fileId: FileId,
): { expectedPath: string; displayName: string } | null {
  const rec = project.files[fileId];
  if (!rec || !rec.currentVersionId) {
    return null;
  }
  const safeName = path.basename(rec.displayName).replace(/[<>:"/\\|?*]/g, '_');
  return {
    expectedPath: path.join(libraryFilesDir, fileId, `${rec.currentVersionId}_${safeName}`),
    displayName: rec.displayName,
  };
}

export function verifyManagedImageExists(
  libraryFilesDir: string,
  project: Project,
  fileId: FileId,
): boolean {
  const resolved = resolveManagedImagePath(libraryFilesDir, project, fileId);
  return resolved ? fs.existsSync(resolved.expectedPath) : false;
}

/**
 * Reads a managed waveform image from disk as an offline base64 data URI
 * so print/PDF HTML renders real images without exposing local file:// paths.
 */
export function readManagedImageDataUri(
  libraryFilesDir: string,
  project: Project,
  fileId: FileId,
): string | null {
  const resolved = resolveManagedImagePath(libraryFilesDir, project, fileId);
  if (!resolved || !fs.existsSync(resolved.expectedPath)) {
    return null;
  }
  const ext = path.extname(resolved.displayName || resolved.expectedPath).toLowerCase();
  const mime = IMAGE_MIME_BY_EXT[ext] ?? 'image/png';
  const bytes = fs.readFileSync(resolved.expectedPath);
  return `data:${mime};base64,${bytes.toString('base64')}`;
}
