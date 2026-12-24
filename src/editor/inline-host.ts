import {renderReferences,type Captions} from './equation-refs';
import {styledText} from './text-format';
import type {
  EditorBookmark,
  InlineNode,
  InlinePoint,
  InlineSelection,
  MathSyntaxError,
  Revision,
  RichTextFieldKind,
  SectionId,
  BlockId,
  SectionLevel,
} from '../contracts';
import { isSurrogateBoundarySafe, validateInlinePoint } from '../contracts';
import {
  isMathDisabledContext,
  render,
  renderNodes,
  serialize,
  mathInput, tokenize,
  type InlineNode as MathInlineNode,
  type MathFieldContext,
  type TokenizeContext,
} from '../math';

export interface InsertMathSuccess {
  readonly ok: true;
  readonly nodes: readonly InlineNode[];
  readonly nextPoint: InlinePoint;
}

export interface InsertMathFailure {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
  readonly nodes: readonly InlineNode[];
  readonly error?: MathSyntaxError;
}

export type InsertMathResult = InsertMathSuccess | InsertMathFailure;

export type ResolvePointResult =
  | { readonly ok: true; readonly point: InlinePoint }
  | { readonly ok: false; readonly code: 'INVALID_UTF16_OFFSET'; readonly message: string };

export type ResolveSelectionResult =
  | { readonly ok: true; readonly selection: InlineSelection }
  | { readonly ok: false; readonly code: 'INVALID_UTF16_OFFSET'; readonly message: string };

export type DeleteInlineResult =
  | { readonly ok: true; readonly nodes: readonly InlineNode[]; readonly nextPoint: InlinePoint; readonly changed: boolean }
  | { readonly ok: false; readonly code: string; readonly message: string; readonly nodes: readonly InlineNode[] };

function toMathNodes(nodes: readonly InlineNode[]): MathInlineNode[] {
  return nodes.map((n) =>
    n.kind === 'math'
      ? { ...n }
      : { kind: 'text', text: n.text, marks: n.marks ? [...n.marks] : undefined },
  );
}

function toContractField(field: RichTextFieldKind): MathFieldContext {
  switch (field) {
    case 'title':
      return 'title';
    case 'conclusion':
      return 'conclusion';
    case 'caption':
    case 'note':
    case 'description':
      return 'note';
    default:
      return 'body';
  }
}

/**
 * Strips one matching pair of $...$ or $$...$$ if present, returning inner TeX.
 */
export function normalizeFormulaInput(rawInput: string): { tex: string; hadBlockDelimiters: boolean } {
  const trimmed = mathInput.tex(rawInput).trim();
  if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4) {
    return { tex: trimmed.slice(2, -2).trim(), hadBlockDelimiters: true };
  }
  if (trimmed.startsWith('$') && trimmed.endsWith('$') && trimmed.length >= 2) {
    return { tex: trimmed.slice(1, -1).trim(), hadBlockDelimiters: false };
  }
  return { tex: trimmed, hadBlockDelimiters: false };
}

/**
 * Inserts an inline math node at `point` inside the same paragraph/title/conclusion host
 * without splitting paragraphs or adding extra section numbering.
 */
export function insertInlineMathAtPoint(
  nodes: readonly InlineNode[],
  point: InlinePoint,
  rawTex: string,
): InsertMathResult {
  if (!(nodes.length === 0 && point.nodeIndex === 0 && point.utf16Offset === 0 && point.hostId && point.field)) {
    const pointCheck = validateInlinePoint({ hostId: point.hostId, field: point.field, nodes }, point);
    if (!pointCheck.valid) {
      return {
        ok: false,
        code: 'INVALID_INLINE_POINT',
        message: pointCheck.issues.map((i) => i.message).join('; ') || '非法行内插入点',
        nodes,
      };
    }
  }

  const { tex, hadBlockDelimiters } = normalizeFormulaInput(rawTex);
  if (point.field === 'title' && hadBlockDelimiters) {
    return {
      ok: false,
      code: 'BLOCK_MATH_IN_TITLE',
      message: '标题只支持行内公式，请改用单美元符 $...$',
      nodes,
    };
  }

  const rendered = render(tex, false);
  if (!rendered.ok) {
    return {
      ok: false,
      code: rendered.error.code,
      message: rendered.error.message,
      nodes,
      error: {
        code: rendered.error.code === 'EMPTY_TEX' ? 'EMPTY_MATH' : 'INVALID_TEX',
        message: rendered.error.message,
        startUtf16: rendered.error.range.start,
        endUtf16: rendered.error.range.end,
        sourceText: rendered.error.sourceText,
      },
    };
  }

  const mathNode: InlineNode = { kind: 'math', tex, display: false };
  const nextNodes: InlineNode[] = [];
  let insertedIndex = 0;

  if (nodes.length === 0) {
    nextNodes.push(mathNode);
    insertedIndex = 0;
  } else {
    nodes.forEach((node, idx) => {
      if (idx !== point.nodeIndex) {
        nextNodes.push(node);
        return;
      }
      if (node.kind === 'text') {
        const before = node.text.slice(0, point.utf16Offset);
        const after = node.text.slice(point.utf16Offset);
        if (before.length > 0) {
          nextNodes.push({ kind: 'text', text: before, marks: node.marks });
        }
        insertedIndex = nextNodes.length;
        nextNodes.push(mathNode);
        if (after.length > 0) {
          nextNodes.push({ kind: 'text', text: after, marks: node.marks });
        }
      } else {
        if (point.utf16Offset === 0) {
          insertedIndex = nextNodes.length;
          nextNodes.push(mathNode, node);
        } else {
          nextNodes.push(node);
          insertedIndex = nextNodes.length;
          nextNodes.push(mathNode);
        }
      }
    });
  }

  // Ensure a trailing text node exists or cursor sits cleanly right after the math node.
  let nextPoint: InlinePoint;
  const afterNode = nextNodes[insertedIndex + 1];
  if (afterNode && afterNode.kind === 'text') {
    nextPoint = {
      hostId: point.hostId,
      field: point.field,
      nodeIndex: insertedIndex + 1,
      utf16Offset: 0,
    };
  } else {
    nextNodes.splice(insertedIndex + 1, 0, { kind: 'text', text: '' });
    nextPoint = {
      hostId: point.hostId,
      field: point.field,
      nodeIndex: insertedIndex + 1,
      utf16Offset: 0,
    };
  }

  return { ok: true, nodes: nextNodes, nextPoint };
}

/**
 * Opens the formula editor popup/drawer and saves a selection bookmark.
 */
export function openFormulaEditor(
  selection: InlineSelection,
  savedRevision: Revision,
): EditorBookmark {
  return {
    id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    hostId: selection.anchor.hostId,
    field: selection.anchor.field,
    selection,
    savedRevision,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Cancels formula editing and restores the original selection with zero changes.
 */
export function cancelFormulaEditor(bookmark: EditorBookmark): InlineSelection {
  return bookmark.selection;
}

/**
 * Confirms an inline or re-edited math node from a saved bookmark.
 * Rejects stale/invalidated hosts and preserves last valid content on parse error.
 */
export function confirmFormulaEditor(
  bookmark: EditorBookmark,
  nodes: readonly InlineNode[],
  currentRevision: Revision,
  rawTex: string,
  editExistingNodeIndex?: number,
): InsertMathResult {
  if (currentRevision < bookmark.savedRevision) {
    return {
      ok: false,
      code: 'HOST_INVALIDATED',
      message: '宿主对象已失效，已取消插入',
      nodes,
    };
  }

  if (editExistingNodeIndex !== undefined) {
    const target = nodes[editExistingNodeIndex];
    if (!target || target.kind !== 'math') {
      return {
        ok: false,
        code: 'HOST_INVALIDATED',
        message: '目标公式节点已不存在',
        nodes,
      };
    }
    const { tex, hadBlockDelimiters } = normalizeFormulaInput(rawTex);
    if (bookmark.field === 'title' && hadBlockDelimiters) {
      return {
        ok: false,
        code: 'BLOCK_MATH_IN_TITLE',
        message: '标题只支持行内公式',
        nodes,
      };
    }
    const rendered = render(tex, false);
    if (!rendered.ok) {
      return {
        ok: false,
        code: rendered.error.code,
        message: rendered.error.message,
        nodes,
      };
    }
    const nextNodes = nodes.map((n, i) =>
      i === editExistingNodeIndex ? ({ kind: 'math', tex, display: false } as InlineNode) : n,
    );
    const nextPoint: InlinePoint = {
      hostId: bookmark.hostId,
      field: bookmark.field,
      nodeIndex: editExistingNodeIndex,
      utf16Offset: 1,
    };
    return { ok: true, nodes: nextNodes, nextPoint };
  }

  return insertInlineMathAtPoint(nodes, bookmark.selection.anchor, rawTex);
}

/**
 * Detects `# `, `## `, `### ` at paragraph start.
 * Never triggers while IME composition is active (`isComposing === true`) or in code/path contexts.
 */
export function detectHeadingShortcut(
  lineText: string,
  isComposing: boolean,
  context: TokenizeContext = 'body',
): { level: SectionLevel; titleText: string } | null {
  if (isComposing || isMathDisabledContext(context)) {
    return null;
  }
  const match = /^(#{1,4})\s(.*)$/.exec(lineText);
  if (!match) {
    return null;
  }
  const level = match[1]!.length as SectionLevel;
  return {
    level,
    titleText: match[2] ?? '',
  };
}

/**
 * Tokenizes user text via src/math (single source of truth) into contract InlineNode[].
 */
export function parseRichTextInput(
  source: string,
  field: RichTextFieldKind,
): { nodes: InlineNode[]; sourceText: string; hasErrors: boolean } {
  const ctx = toContractField(field);
  const tokenized = tokenize(source, ctx);
  const nodes: InlineNode[] = tokenized.nodes.map((n) =>
    n.kind === 'math'
      ? { ...n }
      : { kind: 'text', text: n.text },
  );
  return {
    nodes,
    sourceText: serialize(tokenized.nodes),
    hasErrors: tokenized.errors.length > 0,
  };
}

/**
 * Read-only HTML rendering for inline nodes (zero edit handles, trust=false).
 */
export function renderRichTextReadOnly(nodes: readonly InlineNode[],captions?:Captions): {
  html: string;
  errorCount: number;
} {
  if(captions&&nodes.some(n=>n.kind==='text'&&/(?:^|\n)\d{1,9}\. /.test(n.text))){
    return renderListLines(nodes,captions);
  }
  return renderRun(nodes,captions);
}

function renderRun(nodes:readonly InlineNode[],captions?:Captions){
  if(nodes.some(n=>n.kind==='text'&&(n.marks?.length||(captions&&n.text.includes('[[eq:'))))){
    let errorCount=0;
    const html=nodes.map(n=>{
      if(n.kind==='text')return renderReferences(n.text,s=>styledText(s,n.marks),captions);
      const out=renderNodes(toMathNodes([n]),undefined,!!captions);
      errorCount+=out.errors.length;
      return out.html;
    }).join('');
    return {html,errorCount};
  }
  const out = renderNodes(toMathNodes(nodes),undefined,!!captions);
  return {
    html: out.html,
    errorCount: out.errors.length,
  };
}

/**
 * 将多节点宿主中的纯文本扁平 UTF-16 偏移量解析为稳定的 `InlinePoint`。
 * 跳过行内公式节点，并校验不截断 UTF-16 代理对。
 */
export function resolveInlinePointFromTextOffset(
  nodes: readonly InlineNode[],
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
  textUtf16Offset: number,
): ResolvePointResult {
  if (!Number.isInteger(textUtf16Offset) || textUtf16Offset < 0) {
    return {
      ok: false,
      code: 'INVALID_UTF16_OFFSET',
      message: `非法的 UTF-16 偏移量: ${textUtf16Offset}`,
    };
  }

  if (nodes.length === 0) {
    if (textUtf16Offset === 0) {
      return { ok: true, point: { hostId, field, nodeIndex: 0, utf16Offset: 0 } };
    }
    return {
      ok: false,
      code: 'INVALID_UTF16_OFFSET',
      message: `偏移量 ${textUtf16Offset} 超出空字段范围`,
    };
  }

  let remaining = textUtf16Offset;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!;
    if (node.kind !== 'text') {
      continue;
    }
    if (remaining <= node.text.length) {
      if (!isSurrogateBoundarySafe(node.text, remaining)) {
        return {
          ok: false,
          code: 'INVALID_UTF16_OFFSET',
          message: `偏移量 ${textUtf16Offset} 截断了 UTF-16 代理对`,
        };
      }
      return {
        ok: true,
        point: { hostId, field, nodeIndex: i, utf16Offset: remaining },
      };
    }
    remaining -= node.text.length;
  }

  if (remaining === 0) {
    return {
      ok: true,
      point: { hostId, field, nodeIndex: 0, utf16Offset: 0 },
    };
  }

  return {
    ok: false,
    code: 'INVALID_UTF16_OFFSET',
    message: `偏移量 ${textUtf16Offset} 超出文本总长度`,
  };
}

/**
 * 将 `InlinePoint` 还原为宿主纯文本的扁平 UTF-16 偏移量。
 */
export function getTextOffsetFromInlinePoint(
  nodes: readonly InlineNode[],
  point: InlinePoint,
): number {
  let offset = 0;
  for (let i = 0; i < nodes.length && i < point.nodeIndex; i++) {
    const node = nodes[i]!;
    if (node.kind === 'text') {
      offset += node.text.length;
    }
  }
  const target = nodes[point.nodeIndex];
  if (target && target.kind === 'text') {
    offset += Math.max(0, Math.min(point.utf16Offset, target.text.length));
  }
  return offset;
}

/**
 * 根据起止纯文本 UTF-16 偏移量构建跨节点 `InlineSelection`。
 */
export function resolveInlineSelectionFromTextRange(
  nodes: readonly InlineNode[],
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
  anchorTextOffset: number,
  focusTextOffset: number,
): ResolveSelectionResult {
  const anchor = resolveInlinePointFromTextOffset(nodes, hostId, field, anchorTextOffset);
  if (!anchor.ok) {
    return anchor;
  }
  const focus = resolveInlinePointFromTextOffset(nodes, hostId, field, focusTextOffset);
  if (!focus.ok) {
    return focus;
  }
  return {
    ok: true,
    selection: {
      kind: 'inline',
      anchor: anchor.point,
      focus: focus.point,
    },
  };
}

/**
 * 按宿主纯文本扁平 UTF-16 偏移量插入行内公式，支持多节点（已含公式）同段连续插入。
 */
export function insertInlineMathAtTextOffset(
  nodes: readonly InlineNode[],
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
  textUtf16Offset: number,
  rawTex: string,
): InsertMathResult {
  const resolved = resolveInlinePointFromTextOffset(nodes, hostId, field, textUtf16Offset);
  if (!resolved.ok) {
    return {
      ok: false,
      code: resolved.code,
      message: resolved.message,
      nodes,
    };
  }
  return insertInlineMathAtPoint(nodes, resolved.point, rawTex);
}

/**
 * 在行内插入点继续输入普通文本（例如插入公式后继续输入中文）。
 */
export function insertInlineTextAtPoint(
  nodes: readonly InlineNode[],
  point: InlinePoint,
  text: string,
): InsertMathResult {
  if (nodes.length === 0 && point.nodeIndex === 0 && point.utf16Offset === 0) {
    return {
      ok: true,
      nodes: [{ kind: 'text', text }],
      nextPoint: { ...point, nodeIndex: 0, utf16Offset: text.length },
    };
  }
  const pointCheck = validateInlinePoint({ hostId: point.hostId, field: point.field, nodes }, point);
  if (!pointCheck.valid) {
    return {
      ok: false,
      code: 'INVALID_INLINE_POINT',
      message: pointCheck.issues.map((i) => i.message).join('; ') || '非法行内插入点',
      nodes,
    };
  }
  if (text.length === 0) {
    return { ok: true, nodes, nextPoint: point };
  }

  const nextNodes: InlineNode[] = [];
  let nextPoint: InlinePoint = point;

  nodes.forEach((node, idx) => {
    if (idx !== point.nodeIndex) {
      nextNodes.push(node);
      return;
    }
    if (node.kind === 'text') {
      const updated = node.text.slice(0, point.utf16Offset) + text + node.text.slice(point.utf16Offset);
      nextNodes.push({ kind: 'text', text: updated, marks: node.marks });
      nextPoint = { ...point, utf16Offset: point.utf16Offset + text.length };
    } else if (point.utf16Offset === 0) {
      const prev = nextNodes[nextNodes.length - 1];
      if (prev && prev.kind === 'text') {
        nextNodes[nextNodes.length - 1] = { kind: 'text', text: prev.text + text, marks: prev.marks };
        nextPoint = { ...point, nodeIndex: nextNodes.length - 1, utf16Offset: prev.text.length + text.length };
      } else {
        nextNodes.push({ kind: 'text', text });
        nextPoint = { ...point, nodeIndex: nextNodes.length - 1, utf16Offset: text.length };
      }
      nextNodes.push(node);
    } else {
      nextNodes.push(node);
      nextNodes.push({ kind: 'text', text });
      nextPoint = { ...point, nodeIndex: nextNodes.length - 1, utf16Offset: text.length };
    }
  });

  return { ok: true, nodes: nextNodes, nextPoint };
}

/**
 * 在文本编辑态执行字符级 Delete / Backspace，保护 UTF-16 代理对不被截断，绝不删除宿主对象。
 */
export function deleteInlineAtPoint(
  nodes: readonly InlineNode[],
  point: InlinePoint,
  direction: 'backward' | 'forward',
): DeleteInlineResult {
  const pointCheck = validateInlinePoint({ hostId: point.hostId, field: point.field, nodes }, point);
  if (!pointCheck.valid) {
    return {
      ok: false,
      code: 'INVALID_INLINE_POINT',
      message: pointCheck.issues.map((i) => i.message).join('; ') || '非法行内插入点',
      nodes,
    };
  }

  const target = nodes[point.nodeIndex];
  if (!target) {
    return { ok: true, nodes, nextPoint: point, changed: false };
  }

  if (target.kind === 'math') {
    const nextNodes = nodes.filter((_, idx) => idx !== point.nodeIndex);
    const nextIdx = Math.max(0, Math.min(point.nodeIndex, nextNodes.length - 1));
    const nextTarget = nextNodes[nextIdx];
    const nextOffset =
      nextTarget && nextTarget.kind === 'text' && point.nodeIndex > 0 ? nextTarget.text.length : 0;
    return {
      ok: true,
      nodes: nextNodes,
      nextPoint: { ...point, nodeIndex: nextIdx, utf16Offset: nextOffset },
      changed: true,
    };
  }

  if (direction === 'backward') {
    if (point.utf16Offset > 0) {
      let step = 1;
      if (point.utf16Offset >= 2) {
        const low = target.text.charCodeAt(point.utf16Offset - 1);
        const high = target.text.charCodeAt(point.utf16Offset - 2);
        if (high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff) {
          step = 2;
        }
      }
      const nextText =
        target.text.slice(0, point.utf16Offset - step) + target.text.slice(point.utf16Offset);
      const nextNodes = nodes.map((n, idx) =>
        idx === point.nodeIndex
          ? ({ kind: 'text', text: nextText, ...(target.marks ? { marks: target.marks } : {}) } as InlineNode)
          : n,
      );
      return {
        ok: true,
        nodes: nextNodes,
        nextPoint: { ...point, utf16Offset: point.utf16Offset - step },
        changed: true,
      };
    }
    if (point.nodeIndex > 0 && nodes[point.nodeIndex - 1]?.kind === 'math') {
      const removeIdx = point.nodeIndex - 1;
      const nextNodes = nodes.filter((_, idx) => idx !== removeIdx);
      return {
        ok: true,
        nodes: nextNodes,
        nextPoint: { ...point, nodeIndex: removeIdx, utf16Offset: 0 },
        changed: true,
      };
    }
    return { ok: true, nodes, nextPoint: point, changed: false };
  }

  // forward Delete
  if (point.utf16Offset < target.text.length) {
    let step = 1;
    if (point.utf16Offset + 1 < target.text.length) {
      const high = target.text.charCodeAt(point.utf16Offset);
      const low = target.text.charCodeAt(point.utf16Offset + 1);
      if (high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff) {
        step = 2;
      }
    }
    const nextText =
      target.text.slice(0, point.utf16Offset) + target.text.slice(point.utf16Offset + step);
    const nextNodes = nodes.map((n, idx) =>
      idx === point.nodeIndex ? ({ kind: 'text', text: nextText, marks: target.marks } as InlineNode) : n,
    );
    return {
      ok: true,
      nodes: nextNodes,
      nextPoint: point,
      changed: true,
    };
  }
  if (point.nodeIndex + 1 < nodes.length && nodes[point.nodeIndex + 1]?.kind === 'math') {
    const nextNodes = nodes.filter((_, idx) => idx !== point.nodeIndex + 1);
    return {
      ok: true,
      nodes: nextNodes,
      nextPoint: point,
      changed: true,
    };
  }
  return { ok: true, nodes, nextPoint: point, changed: false };
}

/**
 * 为双击已有公式节点打开编辑器并保存书签。
 */
export function openFormulaEditorForNode(
  hostId: SectionId | BlockId,
  field: RichTextFieldKind,
  mathNodeIndex: number,
  savedRevision: Revision,
): EditorBookmark {
  const selection: InlineSelection = {
    kind: 'inline',
    anchor: { hostId, field, nodeIndex: mathNodeIndex, utf16Offset: 0 },
    focus: { hostId, field, nodeIndex: mathNodeIndex, utf16Offset: 1 },
  };
  return openFormulaEditor(selection, savedRevision);
}

/**
 * 判断是否允许触发 `/` 快捷插入菜单（中文输入法组词期间及代码/路径上下文禁止触发）。
 */
export function shouldTriggerSlashMenu(
  textBeforeCursor: string,
  isComposing: boolean,
  context: TokenizeContext = 'body',
): boolean {
  if (isComposing || isMathDisabledContext(context)) {
    return false;
  }
  return /(?:^|\s)\/[^\s/]*$/.test(textBeforeCursor);
}

/**
 * 判断当前输入事件是否允许即时解析行内公式（中文输入法组词期间延迟解析）。
 */
export function shouldParseInlineMathOnInput(
  isComposing: boolean,
  context: TokenizeContext = 'body',
): boolean {
  return !isComposing && !isMathDisabledContext(context);
}

// Preserve source prefixes and newlines for editor caret and find/replace offsets.
// Keep math opaque and split only text nodes, including styled marker fragments.
function renderListLines(nodes:readonly InlineNode[],captions:Captions){
  const lines:InlineNode[][]=[[]];
  for(const node of nodes){
    if(node.kind==='math'){lines.at(-1)!.push(node);continue}
    node.text.split('\n').forEach((text,index)=>{
      if(index)lines.push([]);
      if(text)lines.at(-1)!.push({...node,text});
    });
  }
  let html='',errorCount=0,inList=false;
  for(const [index,line] of lines.entries()){
    const prefix=/^(\d{1,9})\. /.exec(line.map(n=>n.kind==='text'?n.text:'\uFFFC').join(''));
    if(inList&&!prefix){html+='</ol>';inList=false}
    if(prefix){
      if(!inList)html+='<ol class="ordered" start="'+Number(prefix[1])+'">';
      inList=true;
      html+='<li><span hidden data-list-source>'+prefix[0]+'</span>';
      let skip=prefix[0].length;
      while(skip){
        const n=line[0]!;
        if(n.kind!=='text')break;
        if(n.text.length<=skip){skip-=n.text.length;line.shift()}
        else{line[0]={...n,text:n.text.slice(skip)};skip=0}
      }
    }
    const run=renderRun(line,captions);
    html+=run.html;errorCount+=run.errorCount;
    if(index<lines.length-1)html+=prefix?'<span hidden data-list-source>\n</span>':'\n';
    if(prefix)html+='</li>';
  }
  if(inList)html+='</ol>';
  return {html,errorCount};
}
