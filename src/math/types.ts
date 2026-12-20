/**
 * 数学排版模块公共类型定义（对应 ADC-003 与 docs/CONTRACTS.md）。
 */

/** 支持的宿主字段上下文。 */
export type MathFieldContext =
  | 'title'
  | 'body'
  | 'conclusion'
  | 'note'
  | 'caption'
  | 'comment'
  | 'script'
  | 'code'
  | 'path'
  | 'filename'
  | 'dataCell';

/** tokenize 上下文参数，支持简写字段名或结构化上下文对象。 */
export type TokenizeContext =
  | MathFieldContext
  | {
      /** 宿主字段类型。 */
      field: MathFieldContext;
      /** 可选宿主对象 ID，用于诊断定位。 */
      hostId?: string;
    };

/** UTF-16 编码单元区间 [start, end)。 */
export interface SourceRange {
  start: number;
  end: number;
}

/** 普通文本节点。 */
export interface TextNode {
  kind: 'text';
  text: string;
}

/** 数学公式节点（tex 不包含分隔符 $ 或 $$）。 */
export interface MathNode {
  kind: 'math';
  tex: string;
  display: boolean;
  /** 可选原始源码（含分隔符），用于无损还原空白字符。 */
  raw?: string;
}

/** 行内字段节点联合类型。 */
export type InlineNode = TextNode | MathNode;

/** 数学分词与渲染错误码。 */
export type MathErrorCode =
  | 'UNCLOSED_DELIMITER'
  | 'EMPTY_MATH'
  | 'BLOCK_MATH_IN_TITLE'
  | 'EMPTY_TEX'
  | 'KATEX_PARSE_ERROR';

/** 携带源码区间与原始文本的定位错误/告警。 */
export interface MathDiagnostic {
  code: MathErrorCode;
  message: string;
  severity: 'error' | 'warning';
  range: SourceRange;
  sourceText: string;
}

/** tokenize 返回结果。 */
export interface TokenizeResult {
  nodes: InlineNode[];
  errors: MathDiagnostic[];
  source: string;
}

/** KaTeX 离线渲染安全选项（对应 PRD §5.2 与原型配置）。 */
export interface KatexRenderOptions {
  displayMode: boolean;
  throwOnError: boolean;
  strict: 'ignore' | 'warn' | 'error';
  trust: boolean;
  maxExpand: number;
  maxSize: number;
}

/** 可注入的 KaTeX 实例接口，默认使用离线 katex 包。 */
export interface KatexLike {
  renderToString(tex: string, options: KatexRenderOptions): string;
}

/** render 函数可选配置。 */
export interface RenderOptions {
  /** 自定义 KaTeX 实例（默认使用内置离线 katex）。 */
  katex?: KatexLike;
  /** 最大宏展开次数，默认 500。 */
  maxExpand?: number;
  /** 最大字体尺寸（em），默认 25。 */
  maxSize?: number;
}

/** 渲染成功结果。 */
export interface RenderSuccess {
  ok: true;
  html: string;
  tex: string;
  display: boolean;
}

/** 渲染失败结果（html 为已转义的安全回退文本，绝不信任外部 HTML）。 */
export interface RenderFailure {
  ok: false;
  html: string;
  tex: string;
  display: boolean;
  error: MathDiagnostic;
}

/** render 返回结果。 */
export type RenderResult = RenderSuccess | RenderFailure;
