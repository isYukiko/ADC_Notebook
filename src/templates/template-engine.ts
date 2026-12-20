import {remapEquations} from '../editor/equation-refs';
import type {
  Block,
  BlockId,
  Document,
  DocumentId,
  DocumentPatch,
  FileId,
  FileVersionId,
  ProjectId,
  Section,
  SectionId,
  TemplateId,
  TransactionId,
  TransactionRecord,
} from '../contracts';

export type TemplateScope = 'document' | 'section' | 'composite';

export interface TemplateExtractionOptions {
  readonly templateId: TemplateId;
  readonly name: string;
  readonly description?: string;
  readonly preserveFormulas?: boolean;
  readonly preserveGeneralNotes?: boolean;
}

export interface NotebookTemplate {
  readonly id: TemplateId;
  readonly scope: TemplateScope;
  readonly name: string;
  readonly description: string;
  readonly rootSectionIds: readonly SectionId[];
  readonly sections: Readonly<Record<SectionId, Section>>;
  readonly blocks: Readonly<Record<BlockId, Block>>;
  readonly childTemplateIds: readonly TemplateId[];
  readonly createdAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function freshId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function cleanseBlockForTemplate(
  block: Block,
  preserveFormulas: boolean,
  preserveGeneralNotes: boolean,
): Block {
  const baseTags = block.tags;

  switch (block.kind) {
    case 'paragraph':
      return {
        ...block,
        tags: baseTags,
        nodes: preserveGeneralNotes ? block.nodes : [],
      };
    case 'math':
      return {
        ...block,
        tags: baseTags,
        tex: preserveFormulas ? block.tex : '',
      };
    case 'conclusion':
      return {
        ...block,
        tags: baseTags,
        nodes: [],
        status: 'unchecked',
      };
    case 'table': {
      // A merge spanning the header and body may have promoted data into a header.
      const headers=block.headers.slice();
      const spans=block.spans&&Object.fromEntries(Object.entries(block.spans).map(([key,span])=>{
        if(key.startsWith('-1:')&&span.rows===1)return [key,span];
        if(key.startsWith('-1:')){
          const col=Number(key.slice(3));
          const lengths=span.lengths?.slice(0,span.cols);
          const count=lengths?.filter(Boolean).length??0;
          const length=(lengths?.reduce((a,b)=>a+b,0)??0)+Math.max(0,count-1);
          headers[col]=headers[col]!.slice(0,length);
          return [key,{rows:span.rows,cols:span.cols,lengths:span.lengths?.map((v,i)=>i<span.cols?v:0)}];
        }
        return [key,{rows:span.rows,cols:span.cols}];
      }));
      return {...block, headers, spans, tags:baseTags,
        rows:block.rows.map(row=>row.map(c=>({id:c.id,text:''})))};
    }
    case 'simulation':
      return {
        ...block,
        tags: baseTags,
        circuitRevision: '',
        history: undefined,
        run: undefined,
        fileRefs: [],
        conclusion: [],
      };
    case 'custom':
      return {...block,tags:baseTags,fields:Object.fromEntries(Object.keys(block.fields).map(k=>[k,''])),note:undefined};
    case 'pvt':
      return {
        note:undefined,
        ...block,
        tags: baseTags,
        validPoints: 0,
        records: block.records.map((r) => ({
          ...r,
          rawValue: '',
          margin: undefined,
          status: 'unchecked',
          reason: undefined,
        })),
      };
    case 'script':
      return {
        ...block,
        tags: baseTags,
        fileId: '' as FileId,
        versionId: '' as FileVersionId,
        parameters: undefined,
        note: preserveGeneralNotes ? block.note : undefined,
      };
    case 'file':
      return {
        ...block,
        tags: baseTags,
        fileId: '' as FileId,
        versionId: undefined,
        note: preserveGeneralNotes ? block.note : undefined,
      };
    case 'image':
      return {
        ...block,
        tags: baseTags,
        fileId: '' as FileId,
        caption: preserveGeneralNotes ? block.caption : undefined,
      };
    default:
      return { ...block, tags: baseTags };
  }
}

/**
 * Extracts a document or section template while applying PRD 4.2 cleansing rules:
 * strips project results, history, conclusions, and PASS/checked states by default,
 * while optionally preserving formulas and general notes.
 */
export function extractSectionSubtreeTemplate(
  doc: Document,
  rootSectionIds: readonly SectionId[],
  scope: TemplateScope,
  opts: TemplateExtractionOptions,
): NotebookTemplate {
  const preserveFormulas = Boolean(opts.preserveFormulas);
  const preserveGeneralNotes = Boolean(opts.preserveGeneralNotes);
  const sections: Record<SectionId, Section> = {};
  const blocks: Record<BlockId, Block> = {};

  const collect = (secId: SectionId): void => {
    const sec = doc.sections[secId];
    if (!sec) {
      return;
    }
    sections[secId] = {
      ...sec,
      tags: sec.tags,
    };
    for (const bId of sec.blockIds) {
      const blk = doc.blocks[bId];
      if (blk) {
        blocks[bId] = cleanseBlockForTemplate(blk, preserveFormulas, preserveGeneralNotes);
      }
    }
    for (const cId of sec.childSectionIds) {
      collect(cId);
    }
  };

  for (const rId of rootSectionIds) {
    collect(rId);
  }

  return {
    id: opts.templateId,
    scope,
    name: opts.name,
    description: opts.description ?? '',
    rootSectionIds: [...rootSectionIds],
    sections,
    blocks,
    childTemplateIds: [],
    createdAt: nowIso(),
  };
}

/**
 * Extracts a composite Tag template from selected adjacent blocks (e.g. "OTA Design").
 */
export function extractCompositeBlockTemplate(
  doc: Document,
  blockIds: readonly BlockId[],
  opts: TemplateExtractionOptions,
): NotebookTemplate {
  const preserveFormulas = Boolean(opts.preserveFormulas);
  const preserveGeneralNotes = Boolean(opts.preserveGeneralNotes);
  const blocks: Record<BlockId, Block> = {};
  for (const bId of blockIds) {
    const blk = doc.blocks[bId];
    if (blk) {
      blocks[bId] = cleanseBlockForTemplate(blk, preserveFormulas, preserveGeneralNotes);
    }
  }
  return {
    id: opts.templateId,
    scope: 'composite',
    name: opts.name,
    description: opts.description ?? '',
    rootSectionIds: [],
    sections: {},
    blocks,
    childTemplateIds: [],
    createdAt: nowIso(),
  };
}

/**
 * Detects direct or indirect cyclic template nesting.
 */
export function hasTemplateCycle(
  templates: Readonly<Record<TemplateId, NotebookTemplate>>,
  rootId: TemplateId,
  candidateChildId: TemplateId,
): boolean {
  if (rootId === candidateChildId) {
    return true;
  }
  const visited = new Set<TemplateId>();
  const stack: TemplateId[] = [candidateChildId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === rootId) {
      return true;
    }
    if (visited.has(curr)) {
      continue;
    }
    visited.add(curr);
    const tpl = templates[curr];
    if (tpl) {
      for (const child of tpl.childTemplateIds) {
        stack.push(child);
      }
    }
  }
  return false;
}

/**
 * Instantiates a composite template into a target section with brand-new IDs
 * and a single atomic TransactionRecord for 1-step undo.
 */
export function instantiateCompositeIntoSection(
  doc: Document,
  projectId: ProjectId,
  targetSectionId: SectionId,
  template: NotebookTemplate,
  insertIndex?: number,
): { ok: true; document: Document; insertedBlockIds: BlockId[]; transaction: TransactionRecord } | { ok: false; message: string } {
  const targetSec = doc.sections[targetSectionId];
  if (!targetSec) {
    return { ok: false, message: `目标章节 "${targetSectionId}" 不存在` };
  }

  const ts = nowIso();
  const idMap = new Map<BlockId, BlockId>();
  const newBlocks: Block[] = [];

  for (const oldBlk of Object.values(template.blocks)) {
    const newId = freshId('blk') as BlockId;
    idMap.set(oldBlk.id, newId);
    newBlocks.push({
      ...JSON.parse(JSON.stringify(oldBlk)) as Block,
      id: newId,
      revision: 1,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  // Re-wire internal ReferenceBlocks if they pointed to blocks inside the same template.
  const wiredBlocks: Block[] = newBlocks.map((blk) => {
    if (blk.kind === 'reference') {
      const remapped = idMap.get(blk.targetBlockId);
      if (remapped) {
        return { ...blk, targetBlockId: remapped, targetDocumentId: doc.id };
      }
    }
    return remapEquations(blk,idMap);
  });

  const baseIdx = insertIndex ?? targetSec.blockIds.length;
  const nextBlockIds = [...targetSec.blockIds];
  const insertedIds = wiredBlocks.map((b) => b.id);
  nextBlockIds.splice(baseIdx, 0, ...insertedIds);

  const nextBlocksMap: Record<BlockId, Block> = { ...doc.blocks };
  const ops: DocumentPatch[] = [];
  const invOps: DocumentPatch[] = [];

  wiredBlocks.forEach((blk, idx) => {
    nextBlocksMap[blk.id] = blk;
    ops.push({ op: 'insert_block', block: blk, sectionId: targetSectionId, index: baseIdx + idx });
  });
  // Undo in reverse order
  for (let i = wiredBlocks.length - 1; i >= 0; i -= 1) {
    const blk = wiredBlocks[i]!;
    invOps.push({
      op: 'delete_block',
      blockId: blk.id,
      sectionId: targetSectionId,
      index: baseIdx + i,
      removedBlock: blk,
    });
  }

  const nextDoc: Document = {
    ...doc,
    revision: doc.revision + 1,
    sections: {
      ...doc.sections,
      [targetSectionId]: { ...targetSec, blockIds: nextBlockIds },
    },
    blocks: nextBlocksMap,
    updatedAt: ts,
  };

  return {
    ok: true,
    document: nextDoc,
    insertedBlockIds: insertedIds,
    transaction: {
      id: freshId('tx') as TransactionId,
      projectId,
      documentId: doc.id,
      targetId: targetSectionId,
      baseRevision: doc.revision,
      resultRevision: nextDoc.revision,
      operations: ops,
      inverseOperations: invOps,
      timestamp: ts,
      label: `插入组合模板 ${template.name}`,
    },
  };
}

/**
 * Instantiates a document template into a fresh Document with new IDs (PRD 14).
 */
export function instantiateDocumentFromTemplate(
  template: NotebookTemplate,
  targetProjectId: ProjectId,
  newDocumentId: DocumentId,
  newDocumentName: string,
  order = 0,
): Document {
  const ts = nowIso();
  const secIdMap = new Map<SectionId, SectionId>();
  const blkIdMap = new Map<BlockId, BlockId>();

  for (const oldSecId of Object.keys(template.sections) as SectionId[]) {
    secIdMap.set(oldSecId, freshId('sec') as SectionId);
  }
  for (const oldBlkId of Object.keys(template.blocks) as BlockId[]) {
    blkIdMap.set(oldBlkId, freshId('blk') as BlockId);
  }

  const sections: Record<SectionId, Section> = {};
  for (const [oldId, oldSec] of Object.entries(template.sections) as [SectionId, Section][]) {
    const newId = secIdMap.get(oldId)!;
    sections[newId] = {
      ...oldSec,
      id: newId,
      documentId: newDocumentId,
      parentSectionId: oldSec.parentSectionId ? (secIdMap.get(oldSec.parentSectionId) ?? null) : null,
      childSectionIds: oldSec.childSectionIds.map((cid) => secIdMap.get(cid)!),
      blockIds: oldSec.blockIds.map((bid) => blkIdMap.get(bid)!),
      revision: 1,
    };
  }

  const blocks: Record<BlockId, Block> = {};
  for (const [oldId, oldBlk] of Object.entries(template.blocks) as [BlockId, Block][]) {
    const newId = blkIdMap.get(oldId)!;
    blocks[newId] = remapEquations({
      ...(JSON.parse(JSON.stringify(oldBlk)) as Block),
      id: newId,
      revision: 1,
      createdAt: ts,
      updatedAt: ts,
    },blkIdMap);
  }

  return {
    id: newDocumentId,
    projectId: targetProjectId,
    name: newDocumentName,
    order,
    revision: 1,
    rootSectionIds: template.rootSectionIds.map((id) => secIdMap.get(id)!),
    sections,
    blocks,
    tags: { labels: [] },
    createdAt: ts,
    updatedAt: ts,
  };
}
