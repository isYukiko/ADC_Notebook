import type {
  InlineNode,
  MathDiagnostic,
  MathFieldContext,
  MathNode,
  TokenizeContext,
  TokenizeResult,
} from './types';

export const mathInput:typeof MathPunctuation=require('./punctuation');

const DISABLED_CONTEXTS: ReadonlySet<MathFieldContext> = new Set([
  'script',
  'code',
  'path',
  'filename',
  'dataCell',
]);

function resolveFieldContext(context?: TokenizeContext): MathFieldContext {
  if (!context) {
    return 'body';
  }
  return typeof context === 'string' ? context : context.field;
}

/** 判断指定字段上下文是否禁止解析数学公式。 */
export function isMathDisabledContext(context?: TokenizeContext): boolean {
  return DISABLED_CONTEXTS.has(resolveFieldContext(context));
}

function isEscapedAt(source: string, index: number): boolean {
  let backslashes = 0;
  for (let p = index - 1; p >= 0 && source[p] === '\\'; p--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

function findClosingDoubleDollar(source: string, fromIndex: number): number {
  for (let j = fromIndex; j < source.length - 1; j++) {
    if (source[j] === '$' && source[j + 1] === '$' && !isEscapedAt(source, j)) {
      return j;
    }
  }
  return -1;
}

function findClosingSingleDollar(source: string, fromIndex: number): number {
  for (let j = fromIndex; j < source.length; j++) {
    const ch = source[j];
    if (ch === '\n' || ch === '\r') {
      return -1;
    }
    if (ch === '$' && !isEscapedAt(source, j)) {
      return j;
    }
  }
  return -1;
}

function appendText(nodes: InlineNode[], text: string): void {
  if (!text) {
    return;
  }
  const last = nodes[nodes.length - 1];
  if (last && last.kind === 'text') {
    last.text += text;
    return;
  }
  nodes.push({ kind: 'text', text });
}

function createMathNode(tex: string, display: boolean, raw: string): MathNode {
  tex=mathInput.tex(tex);
  raw=mathInput.tex(raw);
  const delimiter = display ? '$$' : '$';
  const canonical = `${delimiter}${tex}${delimiter}`;
  if (raw === canonical) {
    return { kind: 'math', tex, display };
  }
  return { kind: 'math', tex, display, raw };
}

/**
 * 将包含 Markdown 数学分隔符的源文本分词为有序的 text 与 math 节点。
 * - 双美元符 `$$...$$` 优先匹配；
 * - 单美元符 `$...$` 仅限行内且不跨行；
 * - 转义 `\$`、未闭合分隔符、空公式保留原文并记录诊断区间；
 * - 标题禁用块级公式；脚本、代码、路径、文件名与纯数据单元格不解析。
 */
export function tokenize(source: string, context?: TokenizeContext): TokenizeResult {
  const field = resolveFieldContext(context);
  if (source.length === 0) {
    return { nodes: [], errors: [], source };
  }

  if (DISABLED_CONTEXTS.has(field)) {
    return {
      nodes: [{ kind: 'text', text: source }],
      errors: [],
      source,
    };
  }

  const nodes: InlineNode[] = [];
  const errors: MathDiagnostic[] = [];
  let textStart = 0;
  let i = 0;

  while (i < source.length) {
    if (source[i] !== '$' || isEscapedAt(source, i)) {
      i++;
      continue;
    }

    if (source[i + 1] === '$') {
      const closeIndex = findClosingDoubleDollar(source, i + 2);
      if (closeIndex === -1) {
        errors.push({
          code: 'UNCLOSED_DELIMITER',
          message: '未闭合的块级公式分隔符 $$',
          severity: 'error',
          range: { start: i, end: i + 2 },
          sourceText: '$$',
        });
        i += 2;
        continue;
      }

      const end = closeIndex + 2;
      const raw = source.slice(i, end);
      const tex = source.slice(i + 2, closeIndex).trim();

      if (field === 'title') {
        errors.push({
          code: 'BLOCK_MATH_IN_TITLE',
          message: '标题不支持块级公式，请改用单美元符 $...$',
          severity: 'error',
          range: { start: i, end },
          sourceText: raw,
        });
        i = end;
        continue;
      }

      if (tex.length === 0) {
        errors.push({
          code: 'EMPTY_MATH',
          message: '公式内容为空',
          severity: 'warning',
          range: { start: i, end },
          sourceText: raw,
        });
        i = end;
        continue;
      }

      appendText(nodes, source.slice(textStart, i));
      nodes.push(createMathNode(tex, true, raw));
      i = end;
      textStart = end;
      continue;
    }

    const closeIndex = findClosingSingleDollar(source, i + 1);
    if (closeIndex === -1) {
      errors.push({
        code: 'UNCLOSED_DELIMITER',
        message: '未闭合的行内公式分隔符 $',
        severity: 'error',
        range: { start: i, end: i + 1 },
        sourceText: '$',
      });
      i += 1;
      continue;
    }

    const end = closeIndex + 1;
    const raw = source.slice(i, end);
    const tex = source.slice(i + 1, closeIndex).trim();

    if (tex.length === 0) {
      errors.push({
        code: 'EMPTY_MATH',
        message: '公式内容为空',
        severity: 'warning',
        range: { start: i, end },
        sourceText: raw,
      });
      i = end;
      continue;
    }

    appendText(nodes, source.slice(textStart, i));
    nodes.push(createMathNode(tex, false, raw));
    i = end;
    textStart = end;
  }

  appendText(nodes, source.slice(textStart));
  return { nodes, errors, source };
}

/**
 * 将有序的 text 与 math 节点序列还原为保留原始分隔符的 Markdown 源码。
 */
export function serialize(nodes: readonly InlineNode[]): string {
  let result = '';
  for (const node of nodes) {
    if (node.kind === 'text') {
      result += node.text;
      continue;
    }
    const delimiter = node.display ? '$$' : '$';
    if (
      node.raw !== undefined &&
      node.raw.startsWith(delimiter) &&
      node.raw.endsWith(delimiter) &&
      node.raw.slice(delimiter.length, node.raw.length - delimiter.length).trim() === node.tex
    ) {
      result += node.raw;
    } else {
      result += `${delimiter}${node.tex}${delimiter}`;
    }
  }
  return result;
}
