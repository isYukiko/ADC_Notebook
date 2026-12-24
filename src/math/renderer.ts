import { mathInput, serialize } from './tokenizer';
import type {
  InlineNode,
  KatexLike,
  KatexRenderOptions,
  MathDiagnostic,
  RenderOptions,
  RenderResult,
} from './types';

const DEFAULT_MAX_EXPAND = 500;
const DEFAULT_MAX_SIZE = 25;

/** 对普通文本进行 HTML 转义，防止注入不可信 HTML。 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildFallbackHtml(tex: string, code: string, message: string): string {
  return `<span class="math-error" data-error-code="${escapeHtml(code)}" title="${escapeHtml(message)}">${escapeHtml(tex)}</span>`;
}

function extractErrorRange(err: unknown, texLength: number): { start: number; end: number } {
  if (
    typeof err === 'object' &&
    err !== null &&
    'position' in err &&
    typeof (err as { position: unknown }).position === 'number' &&
    Number.isFinite((err as { position: number }).position)
  ) {
    const pos = Math.max(0, Math.min(texLength, Math.floor((err as { position: number }).position)));
    const end = pos < texLength ? pos + 1 : texLength;
    return { start: pos, end };
  }
  return { start: 0, end: texLength };
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return String(err || 'KaTeX 解析失败');
}

/**
 * 使用离线 KaTeX 安全渲染 TeX 源码。
 * 强制启用 `trust: false` 与 `throwOnError: true`，禁用受信任命令及外部资源加载。
 */
export function render(
  tex: string,
  display = false,
  options?: RenderOptions,
): RenderResult {
  tex = mathInput.tex(tex);
  if (tex.trim().length === 0) {
    const message = '公式内容为空';
    return {
      ok: false,
      html: buildFallbackHtml(tex, 'EMPTY_TEX', message),
      tex,
      display,
      error: {
        code: 'EMPTY_TEX',
        message,
        severity: 'error',
        range: { start: 0, end: tex.length },
        sourceText: tex,
      },
    };
  }

  const katexInstance: KatexLike = options?.katex ?? require('katex');
  const katexOptions: KatexRenderOptions = {
    displayMode: display,
    throwOnError: true,
    strict: 'ignore',
    trust: false,
    maxExpand: options?.maxExpand ?? DEFAULT_MAX_EXPAND,
    maxSize: options?.maxSize ?? DEFAULT_MAX_SIZE,
  };

  try {
    const html = katexInstance.renderToString(mathInput.forRender(tex), katexOptions);
    return { ok: true, html, tex, display };
  } catch (err) {
    const message = extractErrorMessage(err);
    return {
      ok: false,
      html: buildFallbackHtml(tex, 'KATEX_PARSE_ERROR', message),
      tex,
      display,
      error: {
        code: 'KATEX_PARSE_ERROR',
        message,
        severity: 'error',
        range: extractErrorRange(err, tex.length),
        sourceText: tex,
      },
    };
  }
}

/**
 * 将分词后的节点序列渲染为安全 HTML（供编辑器预览与 PDF 导出复用）。
 * 渲染失败的公式保留转义后的原文并收集诊断信息，不抛异常。
 */
export function renderNodes(
  nodes: readonly InlineNode[],
  options?: RenderOptions,
  bodyStyle = false,
): { html: string; errors: MathDiagnostic[] } {
  const parts: string[] = [];
  const errors: MathDiagnostic[] = [];

  for (const node of nodes) {
    if (node.kind === 'text') {
      parts.push(escapeHtml(node.text));
      continue;
    }

    const res = render(node.tex, node.display || bodyStyle, options);
    // Keep original display TeX available when the view changes its layout.
    // KaTeX annotations may contain presentation-only punctuation or alignment.
    if(res.ok&&node.display){
      parts.push('<span data-display-tex="'+escapeHtml(node.tex)+'">'+res.html+'</span>');
    }else if(res.ok&&bodyStyle){
      // Keep the very same KaTeX layout and source annotation, without the block wrapper.
      parts.push(res.html.replace(/^<span class="katex-display">([\s\S]*)<\/span>$/, '$1'));
    }else parts.push(res.ok ? res.html : escapeHtml(serialize([node])));
    if (!res.ok) {
      errors.push(res.error);
    }
  }

  return { html: parts.join(''), errors };
}
