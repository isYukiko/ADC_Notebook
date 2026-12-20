import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, render, renderNodes, tokenize } from '../../src/math';
import type { KatexLike, KatexRenderOptions } from '../../src/math';

describe('math offline KaTeX renderer', () => {
  it('正常渲染 PRD 第 5.2 节合成验收公式', () => {
    const inlineRes = render('x_i^2', false);
    assert.equal(inlineRes.ok, true);
    assert.ok(inlineRes.html.includes('katex'));

    const displayCases = [
      '\\sqrt{\\frac{kT}{C}}',
      'H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}',
      '\\sum_{i=1}^{N}x_i^2',
    ];
    for (const tex of displayCases) {
      const res = render(tex, true);
      assert.equal(res.ok, true);
      assert.equal(res.display, true);
      assert.ok(res.html.includes('katex-display'));
    }
  });

  it('空串或纯空白公式返回 EMPTY_TEX 错误并保留转义文本', () => {
    const res = render('   ', false);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.code, 'EMPTY_TEX');
      assert.deepStrictEqual(res.error.range, { start: 0, end: 3 });
      assert.equal(res.error.sourceText, '   ');
    }
  });

  it('非法命令与未闭合括号返回可定位错误且不抛出异常', () => {
    const badCmd = render('\\unknownAdcCommand{x}', false);
    assert.equal(badCmd.ok, false);
    if (!badCmd.ok) {
      assert.equal(badCmd.error.code, 'KATEX_PARSE_ERROR');
      assert.equal(badCmd.error.sourceText, '\\unknownAdcCommand{x}');
      assert.ok(badCmd.error.range.start >= 0);
      assert.ok(badCmd.error.range.end >= badCmd.error.range.start);
    }

    const unclosed = render('\\frac{1}{2', true);
    assert.equal(unclosed.ok, false);
    if (!unclosed.ok) {
      assert.equal(unclosed.error.code, 'KATEX_PARSE_ERROR');
      assert.equal(unclosed.error.sourceText, '\\frac{1}{2');
    }
  });

  it('强制关闭 trust 选项并转义不可信回退 HTML', () => {
    let capturedOpts: KatexRenderOptions | undefined;
    const mockKatex: KatexLike = {
      renderToString(tex, opts) {
        capturedOpts = opts;
        return `<span>${escapeHtml(tex)}</span>`;
      },
    };

    const okRes = render('A_0', false, { katex: mockKatex });
    assert.equal(okRes.ok, true);
    assert.equal(capturedOpts?.trust, false);
    assert.equal(capturedOpts?.throwOnError, true);

    const xssRes = render('<script>alert(1)</script>', false);
    assert.equal(xssRes.html.includes('<script>'), false);
    assert.ok(xssRes.html.includes('&lt;'));
  });

  it('renderNodes 复用分词节点渲染并汇总错误', () => {
    const { nodes } = tokenize('增益 $A_0$ 与非法式 $\\badcmd$ 结论', 'body');
    const out = renderNodes(nodes);
    assert.ok(out.html.includes('增益 '));
    assert.ok(out.html.includes(' 结论'));
    assert.equal(out.errors.length, 1);
    assert.equal(out.errors[0]!.code, 'KATEX_PARSE_ERROR');
    assert.equal(out.errors[0]!.sourceText, '\\badcmd');
  });
});
