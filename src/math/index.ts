export { mathInput, isMathDisabledContext, serialize, tokenize } from './tokenizer';
export { escapeHtml, render, renderNodes } from './renderer';
export const mathWrap: typeof MathWrap = require('./wrap');
export type {
  InlineNode,
  KatexLike,
  KatexRenderOptions,
  MathDiagnostic,
  MathErrorCode,
  MathFieldContext,
  MathNode,
  RenderFailure,
  RenderOptions,
  RenderResult,
  RenderSuccess,
  SourceRange,
  TextNode,
  TokenizeContext,
  TokenizeResult,
} from './types';

import type { MathService } from '../contracts/inline.js';
import { serialize, tokenize } from './tokenizer';
import { render } from './renderer';

export const mathService: MathService = { tokenize, render, serialize };
