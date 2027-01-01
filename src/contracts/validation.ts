/**
 * Structural validation, cycle/duplicate-ID rejection, section numbering,
 * ID-preserving section moves, UTF-16 offset checks, and JSON round-trip.
 */

import type { SectionId } from './ids.js';
import { isValidStableId } from './ids.js';
import type { InlinePoint, RichTextField } from './inline.js';
import { isSurrogateBoundarySafe } from './inline.js';
import type { Document, Project, Section, SectionLevel } from './model.js';
import { SUPPORTED_CONTRACT_VERSIONS } from './version.js';

export type ValidationErrorCode =
  | 'INVALID_SCHEMA_VERSION'
  | 'INVALID_JSON'
  | 'INVALID_ID'
  | 'DUPLICATE_ID'
  | 'TREE_CYCLE'
  | 'ORPHAN_REFERENCE'
  | 'PARENT_MISMATCH'
  | 'INVALID_SECTION_LEVEL'
  | 'BLOCK_MATH_IN_TITLE'
  | 'INVALID_UTF16_OFFSET'
  | 'INVALID_REVISION';

export interface ValidationIssue {
  readonly code: ValidationErrorCode;
  readonly message: string;
  readonly path: string;
  readonly objectId?: string;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly issues: readonly ValidationIssue[];
}

function registerId(
  seenIds: Map<string, string>,
  id: string,
  path: string,
  issues: ValidationIssue[],
): void {
  if (!isValidStableId(id)) {
    issues.push({
      code: 'INVALID_ID',
      message: `Invalid stable ID ${JSON.stringify(id)}`,
      path,
      objectId: id,
    });
    return;
  }
  const existingPath = seenIds.get(id);
  if (existingPath !== undefined) {
    issues.push({
      code: 'DUPLICATE_ID',
      message: `Duplicate ID "${id}" at ${path} (already defined at ${existingPath})`,
      path,
      objectId: id,
    });
    return;
  }
  seenIds.set(id, path);
}

function validateSectionTree(
  doc: Document,
  docPath: string,
  issues: ValidationIssue[],
): void {
  const sections = doc.sections;

  const listed = new Set<string>();
  for (const id of [...doc.rootSectionIds, ...Object.values(sections).flatMap(sec => sec.childSectionIds)]) {
    if (listed.has(id)) {
      issues.push({ code: 'DUPLICATE_ID', message: 'Section listed multiple times', path: docPath, objectId: id });
    }
    listed.add(id);
  }
  for (const rootId of doc.rootSectionIds) {
    const rootSec = sections[rootId];
    if (!rootSec) {
      issues.push({
        code: 'ORPHAN_REFERENCE',
        message: `rootSectionIds references missing section "${rootId}"`,
        path: `${docPath}.rootSectionIds`,
        objectId: rootId,
      });
    } else if (rootSec.parentSectionId !== null) {
      issues.push({
        code: 'PARENT_MISMATCH',
        message: `Root section "${rootId}" has non-null parentSectionId "${rootSec.parentSectionId}"`,
        path: `${docPath}.sections.${rootId}.parentSectionId`,
        objectId: rootId,
      });
    }
  }

  for (const [secKey, sec] of Object.entries(sections)) {
    const secPath = `${docPath}.sections.${secKey}`;

    if (secKey !== sec.id || !listed.has(sec.id) || sec.documentId !== doc.id) {
      issues.push({ code: 'PARENT_MISMATCH', message: 'Section key, order or owner mismatch', path: secPath });
    }
    const parent = sec.parentSectionId === null ? undefined : sections[sec.parentSectionId];
    if (sec.level <= (parent?.level ?? 0)) {
      issues.push({ code: 'INVALID_SECTION_LEVEL', message: 'A child heading must be deeper than its parent', path: secPath });
    }
    if (sec.level !== 1 && sec.level !== 2 && sec.level !== 3 && sec.level !== 4) {
      issues.push({
        code: 'INVALID_SECTION_LEVEL',
        message: `Invalid section level ${String(sec.level)} (expected 1, 2, 3 or 4)`,
        path: `${secPath}.level`,
        objectId: sec.id,
      });
    }

    for (let i = 0; i < sec.title.length; i += 1) {
      const node = sec.title[i];
      if (node && node.kind === 'math' && (node as { display?: boolean }).display !== false) {
        issues.push({
          code: 'BLOCK_MATH_IN_TITLE',
          message: `Section "${sec.id}" title forbids block-level math`,
          path: `${secPath}.title[${i}]`,
          objectId: sec.id,
        });
      }
    }

    if (sec.parentSectionId !== null) {
      const parent = sections[sec.parentSectionId];
      if (!parent) {
        issues.push({
          code: 'ORPHAN_REFERENCE',
          message: `Section "${sec.id}" references missing parent "${sec.parentSectionId}"`,
          path: `${secPath}.parentSectionId`,
          objectId: sec.id,
        });
      } else if (!parent.childSectionIds.includes(sec.id)) {
        issues.push({
          code: 'PARENT_MISMATCH',
          message: `Parent "${parent.id}" does not list child "${sec.id}" in childSectionIds`,
          path: `${secPath}.parentSectionId`,
          objectId: sec.id,
        });
      }
    }

    for (const childId of sec.childSectionIds) {
      const child = sections[childId];
      if (!child) {
        issues.push({
          code: 'ORPHAN_REFERENCE',
          message: `Section "${sec.id}" childSectionIds references missing section "${childId}"`,
          path: `${secPath}.childSectionIds`,
          objectId: childId,
        });
      } else if (child.parentSectionId !== sec.id) {
        issues.push({
          code: 'PARENT_MISMATCH',
          message: `Child "${childId}" parentSectionId is "${String(child.parentSectionId)}", expected "${sec.id}"`,
          path: `${docPath}.sections.${childId}.parentSectionId`,
          objectId: childId,
        });
      }
    }

    for (const blockId of sec.blockIds) {
      if (!doc.blocks[blockId]) {
        issues.push({
          code: 'ORPHAN_REFERENCE',
          message: `Section "${sec.id}" blockIds references missing block "${blockId}"`,
          path: `${secPath}.blockIds`,
          objectId: blockId,
        });
      }
    }
  }

  // Detect cycles via childSectionIds (DFS 3-color) and parentSectionId chains.
  const color = new Map<string, 0 | 1 | 2>();
  const reportedCycles = new Set<string>();

  const dfsChild = (secId: string): void => {
    const state = color.get(secId) ?? 0;
    if (state === 1) {
      if (!reportedCycles.has(secId)) {
        reportedCycles.add(secId);
        issues.push({
          code: 'TREE_CYCLE',
          message: `Cycle detected in section childSectionIds involving "${secId}"`,
          path: `${docPath}.sections.${secId}.childSectionIds`,
          objectId: secId,
        });
      }
      return;
    }
    if (state === 2) {
      return;
    }
    color.set(secId, 1);
    const sec = sections[secId];
    if (sec) {
      for (const childId of sec.childSectionIds) {
        if (sections[childId]) {
          dfsChild(childId);
        }
      }
    }
    color.set(secId, 2);
  };

  for (const secId of Object.keys(sections)) {
    if ((color.get(secId) ?? 0) === 0) {
      dfsChild(secId);
    }
  }

  for (const sec of Object.values(sections)) {
    const visited = new Set<string>();
    let cursor: Section | undefined = sec;
    while (cursor && cursor.parentSectionId !== null) {
      if (visited.has(cursor.id)) {
        if (!reportedCycles.has(cursor.id)) {
          reportedCycles.add(cursor.id);
          issues.push({
            code: 'TREE_CYCLE',
            message: `Cycle detected in section parentSectionId chain involving "${cursor.id}"`,
            path: `${docPath}.sections.${cursor.id}.parentSectionId`,
            objectId: cursor.id,
          });
        }
        break;
      }
      visited.add(cursor.id);
      cursor = sections[cursor.parentSectionId];
    }
  }
}

export function validateProject(project: Project): ValidationResult {
  const issues: ValidationIssue[] = [];
  const seenIds = new Map<string, string>();

  if (!SUPPORTED_CONTRACT_VERSIONS.includes(project.schemaVersion)) {
    issues.push({
      code: 'INVALID_SCHEMA_VERSION',
      message: `Unsupported schemaVersion "${String(project.schemaVersion)}"`,
      path: 'project.schemaVersion',
    });
  }

  registerId(seenIds, project.id, 'project.id', issues);
  if (!Number.isInteger(project.revision) || project.revision < 0) {
    issues.push({
      code: 'INVALID_REVISION',
      message: `Invalid project revision ${String(project.revision)}`,
      path: 'project.revision',
      objectId: project.id,
    });
  }

  if(project.deletedDocuments!==undefined){
    if(!Array.isArray(project.deletedDocuments)){
      issues.push({code:'INVALID_JSON',path:'project.deletedDocuments',message:'Invalid document recycle bin'});
    }else{
      const ids=new Set(project.documentOrder);
      for(const doc of project.deletedDocuments as readonly Document[]){
        if(!doc||typeof doc.name!=='string'||!doc.id||ids.has(doc.id)||doc.projectId!==project.id||
          !Array.isArray(doc.rootSectionIds)||!doc.sections||!doc.blocks){
          issues.push({code:'INVALID_JSON',path:'project.deletedDocuments',message:'Invalid archived document'});
          break;
        }
        ids.add(doc.id);
      }
    }
  }
  if (new Set(project.documentOrder).size !== project.documentOrder.length) {
    issues.push({ code: 'DUPLICATE_ID', message: 'Repeated document in order', path: 'project.documentOrder' });
  }
  const ordered = new Set(project.documentOrder);
  for (const docId of project.documentOrder) {
    if (!project.documents[docId]) {
      issues.push({
        code: 'ORPHAN_REFERENCE',
        message: `documentOrder references missing document "${docId}"`,
        path: 'project.documentOrder',
        objectId: docId,
      });
    }
  }

  for (const [docKey, doc] of Object.entries(project.documents)) {
    const docPath = `project.documents.${docKey}`;
    if (docKey !== doc.id || !ordered.has(doc.id) || doc.projectId !== project.id) {
      issues.push({ code: 'PARENT_MISMATCH', message: 'Document key, order or owner mismatch', path: docPath });
    }
    registerId(seenIds, doc.id, `${docPath}.id`, issues);

    if (!Number.isInteger(doc.revision) || doc.revision < 0) {
      issues.push({
        code: 'INVALID_REVISION',
        message: `Invalid document revision ${String(doc.revision)}`,
        path: `${docPath}.revision`,
        objectId: doc.id,
      });
    }

    for (const [secKey, sec] of Object.entries(doc.sections)) {
      registerId(seenIds, sec.id, `${docPath}.sections.${secKey}.id`, issues);
      if (!Number.isInteger(sec.revision) || sec.revision < 0) {
        issues.push({
          code: 'INVALID_REVISION',
          message: `Invalid section revision ${String(sec.revision)}`,
          path: `${docPath}.sections.${secKey}.revision`,
          objectId: sec.id,
        });
      }
    }

    for (const [blockKey, block] of Object.entries(doc.blocks)) {
      registerId(seenIds, block.id, `${docPath}.blocks.${blockKey}.id`, issues);
      if (!Number.isInteger(block.revision) || block.revision < 0) {
        issues.push({
          code: 'INVALID_REVISION',
          message: `Invalid block revision ${String(block.revision)}`,
          path: `${docPath}.blocks.${blockKey}.revision`,
          objectId: block.id,
        });
      }
    }

    validateSectionTree(doc, docPath, issues);
  }

  for (const [fileKey, file] of Object.entries(project.files)) {
    const filePath = `project.files.${fileKey}`;
    registerId(seenIds, file.id, `${filePath}.id`, issues);
    for (let i = 0; i < file.versions.length; i += 1) {
      const ver = file.versions[i];
      if (ver) {
        registerId(seenIds, ver.versionId, `${filePath}.versions[${i}].versionId`, issues);
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Computes hierarchical display numbers ("1", "2", "2.1", "2.1.1")
 * purely from section order. Never stored as source of truth.
 */
export function computeSectionNumbers(doc: Document): Record<SectionId, string> {
  const result: Record<SectionId, string> = {};
  const visited = new Set<SectionId>();

  // A free drag can leave a missing ancestor. Keep that level's place
  // without incrementing the next real heading or creating a dummy title.
  const counters=[0,0,0,0];
  const walk = (ids: readonly SectionId[]): void => {
    for(const id of ids){
      const sec=doc.sections[id];
      if(!sec||visited.has(id))continue;
      visited.add(id);
      if(sec.preamble)result[id]='';
      else{
        counters.fill(0,sec.level);
        counters[sec.level-1]=counters[sec.level-1]!+1;
        result[id]=counters.slice(0,sec.level).join('.');
      }
      walk(sec.childSectionIds);
    }
  };
  walk(doc.rootSectionIds);
  return result;
}

function isDescendant(
  sections: Readonly<Record<SectionId, Section>>,
  ancestorId: SectionId,
  candidateId: SectionId,
): boolean {
  const visited = new Set<SectionId>();
  const stack: SectionId[] = [ancestorId];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || visited.has(current)) {
      continue;
    }
    visited.add(current);
    const sec = sections[current];
    if (!sec) {
      continue;
    }
    for (const childId of sec.childSectionIds) {
      if (childId === candidateId) {
        return true;
      }
      stack.push(childId);
    }
  }
  return false;
}

function getSubtreeDepth(
  sections: Readonly<Record<SectionId, Section>>,
  rootId: SectionId,
): number {
  const visited = new Set<SectionId>();
  const walk = (id: SectionId): number => {
    if (visited.has(id)) {
      return 0;
    }
    visited.add(id);
    const sec = sections[id];
    if (!sec || sec.childSectionIds.length === 0) {
      return 0;
    }
    let maxChild = 0;
    for (const childId of sec.childSectionIds) {
      maxChild = Math.max(maxChild, 1 + walk(childId));
    }
    return maxChild;
  };
  return walk(rootId);
}

export type MoveSectionResult =
  | { readonly ok: true; readonly document: Document }
  | { readonly ok: false; readonly code: ValidationErrorCode; readonly message: string };

/**
 * Moves a section (and its subtree) without changing any section or block IDs.
 * Rejects moving a section into itself or its own descendant (TREE_CYCLE).
 */
export function moveSection(
  doc: Document,
  sectionId: SectionId,
  targetParentId: SectionId | null,
  targetIndex: number,
  rootLevel: SectionLevel = 1,
): MoveSectionResult {
  const section = doc.sections[sectionId];
  if (!section) {
    return {
      ok: false,
      code: 'ORPHAN_REFERENCE',
      message: `Section "${sectionId}" not found`,
    };
  }

  if (targetParentId !== null) {
    if (targetParentId === sectionId || isDescendant(doc.sections, sectionId, targetParentId)) {
      return {
        ok: false,
        code: 'TREE_CYCLE',
        message: `Cannot move section "${sectionId}" into itself or its descendant "${targetParentId}"`,
      };
    }
    if (!doc.sections[targetParentId]) {
      return {
        ok: false,
        code: 'ORPHAN_REFERENCE',
        message: `Target parent section "${targetParentId}" not found`,
      };
    }
  }

  const nextLevelNum = targetParentId === null ? rootLevel : doc.sections[targetParentId]!.level + 1;
  const subtreeDepth = getSubtreeDepth(doc.sections, sectionId);
  if (nextLevelNum + subtreeDepth > 4) {
    return {
      ok: false,
      code: 'INVALID_SECTION_LEVEL',
      message: `Moving section "${sectionId}" under "${String(targetParentId)}" would exceed max depth 4`,
    };
  }
  const nextLevel = nextLevelNum as SectionLevel;

  const nextSections: Record<SectionId, Section> = { ...doc.sections };
  let nextRootSectionIds = [...doc.rootSectionIds];

  // Remove from old parent
  if (section.parentSectionId === null) {
    nextRootSectionIds = nextRootSectionIds.filter((id) => id !== sectionId);
  } else {
    const oldParent = nextSections[section.parentSectionId];
    if (oldParent) {
      nextSections[section.parentSectionId] = {
        ...oldParent,
        childSectionIds: oldParent.childSectionIds.filter((id) => id !== sectionId),
      };
    }
  }

  // Insert into new parent
  if (targetParentId === null) {
    const clamped = Math.max(0, Math.min(targetIndex, nextRootSectionIds.length));
    nextRootSectionIds.splice(clamped, 0, sectionId);
  } else {
    const newParent = nextSections[targetParentId]!;
    const updatedChildren = newParent.childSectionIds.filter((id) => id !== sectionId);
    const clamped = Math.max(0, Math.min(targetIndex, updatedChildren.length));
    updatedChildren.splice(clamped, 0, sectionId);
    nextSections[targetParentId] = {
      ...newParent,
      childSectionIds: updatedChildren,
    };
  }

  nextSections[sectionId] = {
    ...section,
    parentSectionId: targetParentId,
    level: nextLevel,
    revision: section.revision + 1,
  };

  const updateDescendantLevels = (parentId: SectionId, parentLevel: SectionLevel): void => {
    const parent = nextSections[parentId];
    if (!parent) {
      return;
    }
    const childLevel = (parentLevel + 1) as SectionLevel;
    for (const childId of parent.childSectionIds) {
      const child = nextSections[childId];
      if (child && child.level !== childLevel) {
        nextSections[childId] = {
          ...child,
          level: childLevel,
          revision: child.revision + 1,
        };
      }
      updateDescendantLevels(childId, childLevel);
    }
  };
  updateDescendantLevels(sectionId, nextLevel);

  return {
    ok: true,
    document: {
      ...doc,
      revision: doc.revision + 1,
      rootSectionIds: nextRootSectionIds,
      sections: nextSections,
    },
  };
}

export function validateInlinePoint(
  field: RichTextField,
  point: InlinePoint,
): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (point.hostId !== field.hostId || point.field !== field.field) {
    issues.push({
      code: 'ORPHAN_REFERENCE',
      message: `InlinePoint host/field (${point.hostId}.${point.field}) does not match field (${field.hostId}.${field.field})`,
      path: 'point',
      objectId: point.hostId,
    });
    return { valid: false, issues };
  }

  if (
    !Number.isInteger(point.nodeIndex) ||
    point.nodeIndex < 0 ||
    point.nodeIndex >= field.nodes.length
  ) {
    issues.push({
      code: 'INVALID_UTF16_OFFSET',
      message: `nodeIndex ${point.nodeIndex} out of bounds [0, ${field.nodes.length - 1}]`,
      path: 'point.nodeIndex',
      objectId: point.hostId,
    });
    return { valid: false, issues };
  }

  const node = field.nodes[point.nodeIndex]!;
  if (node.kind === 'text') {
    if (!isSurrogateBoundarySafe(node.text, point.utf16Offset)) {
      issues.push({
        code: 'INVALID_UTF16_OFFSET',
        message: `UTF-16 offset ${point.utf16Offset} is out of bounds or splits a surrogate pair`,
        path: 'point.utf16Offset',
        objectId: point.hostId,
      });
    }
  } else if (point.utf16Offset !== 0 && point.utf16Offset !== 1) {
    issues.push({
      code: 'INVALID_UTF16_OFFSET',
      message: `Inline math node offset must be 0 or 1, got ${point.utf16Offset}`,
      path: 'point.utf16Offset',
      objectId: point.hostId,
    });
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

export function serializeProject(project: Project): string {
  return JSON.stringify(project, null, 2);
}

export type DeserializeProjectResult =
  | { readonly ok: true; readonly project: Project }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

export function deserializeProject(json: string): DeserializeProjectResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    return {
      ok: false,
      issues: [
        {
          code: 'INVALID_JSON',
          message: err instanceof Error ? err.message : 'Invalid JSON',
          path: '$',
        },
      ],
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return {
      ok: false,
      issues: [
        {
          code: 'INVALID_JSON',
          message: 'Deserialized project must be a non-null JSON object',
          path: '$',
        },
      ],
    };
  }

  const project = parsed as Project;
  const invalid = { ok: false, issues: [
    { code: 'INVALID_JSON', message: 'Malformed project structure', path: '$' },
  ] } as const;
  const isRecord = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  try {
    if (!Array.isArray(project.documentOrder) || !isRecord(project.documents) ||
        !isRecord(project.files) || typeof project.name !== 'string') return invalid;
    for (const doc of Object.values(project.documents)) {
      if (!isRecord(doc.sections) || !isRecord(doc.blocks) || !Array.isArray(doc.rootSectionIds)) return invalid;
      for (const sec of Object.values(doc.sections)) {
        if (![sec.title, sec.childSectionIds, sec.blockIds].every(Array.isArray)) return invalid;
      }
    }
    const validation = validateProject(project);
    return validation.valid ? { ok: true, project } : { ok: false, issues: validation.issues };
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return invalid;
    throw error;
  }
}
