import type {
  BlockDropPoint,
  BlockId,
  BlockKind,
  InlinePoint,
  SectionId,
  SectionLevel,
  TagMetadata,
} from '../contracts';

export type ToolboxTagGroup = 'section' | 'basic' | 'ic' | 'process' | 'knowledge' | 'attribute';

export interface ToolboxTagItem {
  readonly id: string;
  readonly level: 2 | 3 | 'attr';
  readonly group: ToolboxTagGroup;
  readonly labelZh: string;
  readonly labelEn: string;
  readonly keywords: readonly string[];
  readonly sectionLevel?: SectionLevel;
  readonly blockKind?: BlockKind;
  readonly attributeLabel?: string;
}

export const BUILTIN_TOOLBOX_TAGS: readonly ToolboxTagItem[] = [
  { id: 'sec-h1', level: 2, group: 'section', labelZh: '章 H1', labelEn: 'Heading 1', keywords: ['h1', '章', 'chapter'], sectionLevel: 1 },
  { id: 'sec-h2', level: 2, group: 'section', labelZh: '节 H2', labelEn: 'Heading 2', keywords: ['h2', '节', 'section'], sectionLevel: 2 },
  { id: 'sec-h3', level: 2, group: 'section', labelZh: '小节 H3', labelEn: 'Heading 3', keywords: ['h3', '小节', 'subsection'], sectionLevel: 3 },
  { id: 'sec-h4', level: 2, group: 'section', labelZh: '四级标题', labelEn: 'Heading 4', keywords: ['h4'], sectionLevel: 4 },
  { id: 'tag-paragraph', level: 3, group: 'basic', labelZh: '正文', labelEn: 'Paragraph', keywords: ['text', '正文', '段落'], blockKind: 'paragraph' },
  { id: 'tag-math', level: 3, group: 'basic', labelZh: '公式', labelEn: 'Formula', keywords: ['math', 'formula', '公式', 'katex'], blockKind: 'math' },
  { id: 'tag-image', level: 3, group: 'basic', labelZh: '图片', labelEn: 'Image', keywords: ['image', '波形', 'png'], blockKind: 'image' },
  { id: 'tag-table', level: 3, group: 'basic', labelZh: '表格', labelEn: 'Table', keywords: ['table', 'excel', '表格'], blockKind: 'table' },
  { id: 'tag-code', level: 3, group: 'basic', labelZh: '代码', labelEn: 'Code', keywords: ['code', '代码'], blockKind: 'code' },
  { id: 'tag-sim', level: 3, group: 'ic', labelZh: '仿真', labelEn: 'Simulation', keywords: ['sim', 'simulation', '仿真', 'history'], blockKind: 'simulation' },
  { id: 'tag-pvt', level: 3, group: 'ic', labelZh: 'PVT 验证', labelEn: 'PVT', keywords: ['pvt', 'corner', '余量'], blockKind: 'pvt' },
  { id: 'tag-script', level: 3, group: 'ic', labelZh: '脚本', labelEn: 'Script', keywords: ['script', 'python', 'ocean', 'skill', '脚本'], blockKind: 'script' },
  { id: 'tag-file', level: 3, group: 'ic', labelZh: '文件/路径', labelEn: 'Path', keywords: ['path', 'file', '路径', '文件'], blockKind: 'file' },
  { id: 'tag-conclusion', level: 3, group: 'process', labelZh: '注释', labelEn: 'Annotation', keywords: ['annotation', '注释', 'conclusion', '结论', 'debug'], blockKind: 'conclusion' },
  { id: 'attr-int1', level: 'attr', group: 'attribute', labelZh: '#INT1', labelEn: 'INT1', keywords: ['int1', '模块'], attributeLabel: 'INT1' },
  { id: 'attr-retest', level: 'attr', group: 'attribute', labelZh: '#待复测', labelEn: 'Retest', keywords: ['待复测', 'retest'], attributeLabel: '待复测' },
];

export type DropTarget =
  | { readonly kind: 'inline'; readonly point: InlinePoint; readonly readOnly?: boolean }
  | { readonly kind: 'block_gap'; readonly dropPoint: BlockDropPoint; readonly readOnly?: boolean }
  | { readonly kind: 'existing_object'; readonly targetId: SectionId | BlockId; readonly readOnly?: boolean }
  | { readonly kind: 'invalid'; readonly reason: string };

export interface DropOptions {
  readonly cancelled?: boolean;
  readonly isSelectingText?: boolean;
}

export type ResolvedDropAction =
  | { readonly ok: true; readonly action: 'insert_inline_math'; readonly point: InlinePoint }
  | { readonly ok: true; readonly action: 'insert_section'; readonly level: SectionLevel; readonly dropPoint: BlockDropPoint }
  | { readonly ok: true; readonly action: 'insert_block'; readonly blockKind: BlockKind; readonly dropPoint: BlockDropPoint }
  | { readonly ok: true; readonly action: 'add_attribute_label'; readonly targetId: SectionId | BlockId; readonly label: string }
  | { readonly ok: false; readonly code: string; readonly message: string };

/**
 * Searches Level-2/Level-3/Attribute tags by Chinese/English name or `/query` prefix.
 */
export function searchToolboxTags(
  rawQuery: string,
  extraTags: readonly ToolboxTagItem[] = [],
): ToolboxTagItem[] {
  const query = rawQuery.replace(/^\/+/, '').trim().toLowerCase();
  const all = [...BUILTIN_TOOLBOX_TAGS, ...extraTags];
  if (!query) {
    return all;
  }
  return all.filter(
    (item) =>
      item.labelZh.toLowerCase().includes(query) ||
      item.labelEn.toLowerCase().includes(query) ||
      item.keywords.some((kw) => kw.toLowerCase().includes(query)),
  );
}

/**
 * Resolves a drag-and-drop or slash-insert action according to PRD 4.4 & 5.2 rules.
 */
export function resolveTagDropAction(
  tag: ToolboxTagItem,
  target: DropTarget,
  options: DropOptions = {},
): ResolvedDropAction {
  if (options.cancelled) {
    return { ok: false, code: 'DROP_CANCELLED', message: '已按 Esc 取消拖放' };
  }
  if (options.isSelectingText) {
    return { ok: false, code: 'TEXT_SELECTION_ACTIVE', message: '划选正文期间不触发对象拖放' };
  }
  if (target.kind === 'invalid') {
    return { ok: false, code: 'INVALID_DROP_TARGET', message: target.reason };
  }
  if (target.readOnly) {
    return { ok: false, code: 'READ_ONLY_TARGET', message: '只读快照或只读区域不允许修改' };
  }

  if (tag.level === 'attr') {
    if (target.kind !== 'existing_object') {
      return { ok: false, code: 'INVALID_DROP_TARGET', message: '属性标签只能拖放到已有章节或条目' };
    }
    return {
      ok: true,
      action: 'add_attribute_label',
      targetId: target.targetId,
      label: tag.attributeLabel ?? tag.labelZh,
    };
  }

  if (tag.id === 'tag-math' && target.kind === 'inline') {
    return { ok: true, action: 'insert_inline_math', point: target.point };
  }

  if (target.kind === 'block_gap') {
    if (tag.level === 2 && tag.sectionLevel) {
      return { ok: true, action: 'insert_section', level: tag.sectionLevel, dropPoint: target.dropPoint };
    }
    if (tag.level === 3 && tag.blockKind) {
      return { ok: true, action: 'insert_block', blockKind: tag.blockKind, dropPoint: target.dropPoint };
    }
  }

  return { ok: false, code: 'INVALID_DROP_TARGET', message: '该 Tag 不支持当前落点类型' };
}

/**
 * Adds an attribute label to TagMetadata without creating duplicates.
 */
export function addAttributeLabel(tags: TagMetadata, label: string): TagMetadata {
  const trimmed = label.trim();
  if (!trimmed || tags.labels.includes(trimmed)) {
    return tags;
  }
  return {
    ...tags,
    labels: [...tags.labels, trimmed],
  };
}

export interface DropPreview {
  readonly visible: boolean;
  readonly indicator: 'inline_bookmark' | 'block_insertion_line' | 'object_highlight' | 'none';
  readonly reason?: string;
}

/**
 * Computes the pre-drop visual preview state (inline bookmark vs blue block insertion line)
 * without mutating the document.
 */
export function previewTagDrop(
  tag: ToolboxTagItem,
  target: DropTarget,
  options: DropOptions = {},
): DropPreview {
  const resolved = resolveTagDropAction(tag, target, options);
  if (!resolved.ok) {
    return { visible: false, indicator: 'none', reason: resolved.message };
  }
  if (resolved.action === 'insert_inline_math') {
    return { visible: true, indicator: 'inline_bookmark' };
  }
  if (resolved.action === 'add_attribute_label') {
    return { visible: true, indicator: 'object_highlight' };
  }
  return { visible: true, indicator: 'block_insertion_line' };
}
