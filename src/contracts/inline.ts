/**
 * Inline rich-text and math node contracts, UTF-16 selection/bookmarks,
 * and shared math service interfaces (aligned with ADC-003 and ADC-007).
 */

import type { BlockId, DocumentId, IsoTimestamp, Revision, SectionId } from './ids.js';

export type InlineTextMark = 'bold' | `font-size:${number}px` | 'underline' | `color:${string}` | `background:${string}` | 'italic' | 'strike' | 'superscript' | 'subscript' | 'code';

export type MathContext =
  | 'title'
  | 'body'
  | 'conclusion'
  | 'caption'
  | 'note'
  | 'code'
  | 'path';

export type MathErrorCode =
  | 'UNCLOSED_MATH'
  | 'EMPTY_MATH'
  | 'BLOCK_MATH_IN_TITLE'
  | 'INVALID_TEX'
  | 'FORBIDDEN_COMMAND';

export interface MathSyntaxError {
  readonly code: MathErrorCode;
  readonly message: string;
  readonly startUtf16: number;
  readonly endUtf16: number;
  readonly sourceText: string;
}

export interface InlineTextNode {
  readonly kind: 'text';
  readonly text: string;
  readonly marks?: readonly InlineTextMark[];
}

export interface InlineMathNode {
  readonly kind: 'math';
  readonly tex: string;
  // Headings still reject display math. Body fields preserve the author's delimiters.
  readonly display: boolean;
  readonly raw?: string;
  readonly error?: MathSyntaxError;
}

export type InlineNode = InlineTextNode | InlineMathNode;

export type RichTextFieldKind =
  | 'title'
  | 'body'
  | 'conclusion'
  | 'caption'
  | 'note'
  | 'description';

export interface RichTextField {
  readonly hostId: SectionId | BlockId;
  readonly field: RichTextFieldKind;
  readonly nodes: readonly InlineNode[];
}

/**
 * Insertion point within a rich-text field.
 * `utf16Offset` is measured in UTF-16 code units within `nodes[nodeIndex].text`
 * (or 0..1 for an atomic inline math node) and must never split a surrogate pair.
 */
export interface InlinePoint {
  readonly hostId: SectionId | BlockId;
  readonly field: RichTextFieldKind;
  readonly nodeIndex: number;
  readonly utf16Offset: number;
}

export interface InlineSelection {
  readonly kind: 'inline';
  readonly anchor: InlinePoint;
  readonly focus: InlinePoint;
}

export interface BlockDropPoint {
  readonly kind: 'block';
  readonly documentId: DocumentId;
  readonly parentSectionId: SectionId | null;
  readonly index: number;
}

export interface ObjectSelection {
  readonly kind: 'object';
  readonly targetKind: 'project' | 'document' | 'section' | 'block';
  readonly targetId: string;
}

export type Selection = InlineSelection | ObjectSelection;

export interface EditorBookmark {
  readonly id: string;
  readonly hostId: SectionId | BlockId;
  readonly field: RichTextFieldKind;
  readonly selection: InlineSelection;
  readonly savedRevision: Revision;
  readonly createdAt: IsoTimestamp;
}

// Parsed expressions may be block-level. Persisted inline fields remain display:false.
export type MathRenderResult = import('../math/types.js').RenderResult;
export type MathTokenizeResult = import('../math/types.js').TokenizeResult;

export interface MathService {
  tokenize(source: string, context: MathContext): MathTokenizeResult;
  render(tex: string, display: boolean): MathRenderResult;
  serialize(nodes: readonly import('../math/types.js').InlineNode[]): string;
}

/**
 * Checks that `utf16Offset` is within `[0, text.length]` and does not
 * land between a UTF-16 high surrogate (0xD800..0xDBFF) and low surrogate (0xDC00..0xDFFF).
 */
export function isSurrogateBoundarySafe(text: string, utf16Offset: number): boolean {
  if (!Number.isInteger(utf16Offset) || utf16Offset < 0 || utf16Offset > text.length) {
    return false;
  }
  if (utf16Offset === 0 || utf16Offset === text.length) {
    return true;
  }
  const prev = text.charCodeAt(utf16Offset - 1);
  const next = text.charCodeAt(utf16Offset);
  const isHighSurrogate = prev >= 0xd800 && prev <= 0xdbff;
  const isLowSurrogate = next >= 0xdc00 && next <= 0xdfff;
  return !(isHighSurrogate && isLowSurrogate);
}
