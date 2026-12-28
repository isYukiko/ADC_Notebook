import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mathInput as punctuation, mathWrap, render, isMathDisabledContext, serialize, tokenize } from '../../src/math';

describe('math tokenizer & serializer', () => {
  it('应按契约拆分标题、正文、结论中的行内单美元符公式', () => {
    const input = 'INT1 增益 $A_0$ 与带宽 $f_u$';
    for (const field of ['title', 'body', 'conclusion', 'note'] as const) {
      const res = tokenize(input, { field, hostId: 'sec-01' });
      assert.equal(res.errors.length, 0);
      assert.deepStrictEqual(res.nodes, [
        { kind: 'text', text: 'INT1 增益 ' },
        { kind: 'math', tex: 'A_0', display: false },
        { kind: 'text', text: ' 与带宽 ' },
        { kind: 'math', tex: 'f_u', display: false },
      ]);
      assert.equal(serialize(res.nodes), input);
    }
  });

  it('单美元符不独行且不允许跨行吞并后续段落', () => {
    const crossLine = '第一段 $a + b\n第二段 c + d$';
    const res = tokenize(crossLine, 'body');
    assert.equal(res.errors.length, 2);
    assert.equal(res.errors[0]!.code, 'UNCLOSED_DELIMITER');
    assert.deepStrictEqual(res.nodes, [{ kind: 'text', text: crossLine }]);
    assert.equal(serialize(res.nodes), crossLine);
  });

  it('双美元符优先匹配并支持多行块级公式', () => {
    const samples = [
      '$$\\sqrt{\\frac{kT}{C}}$$',
      '$$H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}$$',
      '$$\\sum_{i=1}^{N}x_i^2$$',
      '$$\n\\frac{a+b}{c+d}\n$$',
    ];
    for (const input of samples) {
      const res = tokenize(input, 'body');
      assert.equal(res.errors.length, 0);
      assert.equal(res.nodes.length, 1);
      const firstNode = res.nodes[0]!;
      assert.equal(firstNode.kind, 'math');
      if (firstNode.kind === 'math') {
        assert.equal(firstNode.display, true);
      }
      assert.equal(serialize(res.nodes), input);
    }
  });

  it('支持同一行两式与紧邻行内公式', () => {
    const input = '$a+b$$c+d$';
    const res = tokenize(input, 'body');
    assert.equal(res.errors.length, 0);
    assert.deepStrictEqual(res.nodes, [
      { kind: 'math', tex: 'a+b', display: false },
      { kind: 'math', tex: 'c+d', display: false },
    ]);
    assert.equal(serialize(res.nodes), input);
  });

  it('正确处理转义美元符与双反斜杠后的美元符', () => {
    const escaped = '成本 \\$100 与增益 $A_0$';
    const res1 = tokenize(escaped, 'body');
    assert.equal(res1.errors.length, 0);
    assert.deepStrictEqual(res1.nodes, [
      { kind: 'text', text: '成本 \\$100 与增益 ' },
      { kind: 'math', tex: 'A_0', display: false },
    ]);
    assert.equal(serialize(res1.nodes), escaped);

    const doubleSlash = '\\\\$A_0$';
    const res2 = tokenize(doubleSlash, 'body');
    assert.equal(res2.errors.length, 0);
    assert.deepStrictEqual(res2.nodes, [
      { kind: 'text', text: '\\\\' },
      { kind: 'math', tex: 'A_0', display: false },
    ]);
    assert.equal(serialize(res2.nodes), doubleSlash);

    const innerEscaped = '$a + \\$5$';
    const res3 = tokenize(innerEscaped, 'body');
    assert.equal(res3.errors.length, 0);
    assert.deepStrictEqual(res3.nodes, [{ kind: 'math', tex: 'a + \\$5', display: false }]);
    assert.equal(serialize(res3.nodes), innerEscaped);
  });

  it('未闭合分隔符、空串与空公式保留原文并报告区间', () => {
    const emptyRes = tokenize('', 'body');
    assert.deepStrictEqual(emptyRes.nodes, []);
    assert.deepStrictEqual(emptyRes.errors, []);
    assert.equal(serialize(emptyRes.nodes), '');

    const emptyInline = '前后 $  $ 文本';
    const emptyInlineRes = tokenize(emptyInline, 'body');
    assert.equal(emptyInlineRes.errors.length, 1);
    assert.equal(emptyInlineRes.errors[0]!.code, 'EMPTY_MATH');
    assert.deepStrictEqual(emptyInlineRes.errors[0]!.range, { start: 3, end: 7 });
    assert.deepStrictEqual(emptyInlineRes.nodes, [{ kind: 'text', text: emptyInline }]);

    const emptyBlock = '$$$$';
    const emptyBlockRes = tokenize(emptyBlock, 'body');
    assert.equal(emptyBlockRes.errors.length, 1);
    assert.equal(emptyBlockRes.errors[0]!.code, 'EMPTY_MATH');
    assert.deepStrictEqual(emptyBlockRes.nodes, [{ kind: 'text', text: '$$$$' }]);

    const unclosedBlock = '推导 $$x_i^2';
    const unclosedRes = tokenize(unclosedBlock, 'body');
    assert.equal(unclosedRes.errors.length, 1);
    assert.equal(unclosedRes.errors[0]!.code, 'UNCLOSED_DELIMITER');
    assert.deepStrictEqual(unclosedRes.errors[0]!.range, { start: 3, end: 5 });
    assert.equal(unclosedRes.errors[0]!.sourceText, '$$');
    assert.deepStrictEqual(unclosedRes.nodes, [{ kind: 'text', text: unclosedBlock }]);
  });

  it('无空格中文边界与 UTF-16 代理对偏移正确', () => {
    const zh = '建立时间$t_s$与误差$\\varepsilon$的关系';
    const resZh = tokenize(zh, 'conclusion');
    assert.equal(resZh.errors.length, 0);
    assert.deepStrictEqual(resZh.nodes, [
      { kind: 'text', text: '建立时间' },
      { kind: 'math', tex: 't_s', display: false },
      { kind: 'text', text: '与误差' },
      { kind: 'math', tex: '\\varepsilon', display: false },
      { kind: 'text', text: '的关系' },
    ]);
    assert.equal(serialize(resZh.nodes), zh);

    const emojiUnclosed = '波形😀$x_i^2';
    const resEmoji = tokenize(emojiUnclosed, 'body');
    assert.equal(resEmoji.errors.length, 1);
    // '波形' (2) + '😀' (2 UTF-16 code units) => '$' at index 4
    assert.deepStrictEqual(resEmoji.errors[0]!.range, { start: 4, end: 5 });
  });

  it('标题禁止块级公式并保留原文给出提示', () => {
    const titleWithBlock = '1.1 $$\\frac{kT}{C}$$ 噪声';
    const res = tokenize(titleWithBlock, 'title');
    assert.equal(res.errors.length, 1);
    assert.equal(res.errors[0]!.code, 'BLOCK_MATH_IN_TITLE');
    assert.equal(res.errors[0]!.sourceText, '$$\\frac{kT}{C}$$');
    assert.deepStrictEqual(res.nodes, [{ kind: 'text', text: titleWithBlock }]);
    assert.equal(serialize(res.nodes), titleWithBlock);
  });

  it('代码、脚本、路径、文件名与纯数据单元格不解析公式', () => {
    const cases: Array<{ ctx: 'code' | 'script' | 'path' | 'filename' | 'dataCell'; text: string }> = [
      { ctx: 'path', text: 'D:\\synth\\ADC_A\\$RUN_ID\\out.csv' },
      { ctx: 'path', text: '/sim/adc_a/$TEST/psf' },
      { ctx: 'filename', text: 'adc_$v1$.raw' },
      { ctx: 'code', text: 'const gain = "$A_0$";' },
      { ctx: 'script', text: 'echo $HOME && echo $$' },
      { ctx: 'dataCell', text: '$100' },
    ];
    for (const item of cases) {
      assert.equal(isMathDisabledContext(item.ctx), true);
      const res = tokenize(item.text, item.ctx);
      assert.equal(res.errors.length, 0);
      assert.deepStrictEqual(res.nodes, [{ kind: 'text', text: item.text }]);
      assert.equal(serialize(res.nodes), item.text);
    }
  });

  it('回改 math 节点的 tex 后 serialize 输出新源码', () => {
    const res = tokenize('噪声 $x_i^2$ 测试', 'body');
    const mathNode = res.nodes[1]!;
    assert.equal(mathNode.kind, 'math');
    if (mathNode.kind === 'math') {
      mathNode.tex = 'x_i^3';
    }
    assert.equal(serialize(res.nodes), '噪声 $x_i^3$ 测试');
  });
});

it('Chinese punctuation is normalized only inside equations',()=>{
  const input='正文（中文），$f（x，y）＝【a；b】$。$$［Z］＋１：２$$';
  const expected='正文（中文），$f(x,y)=[a;b]$。$$[Z]+１:２$$';
  assert.equal(punctuation.inline(input),expected);
  assert.equal(serialize(tokenize(input).nodes),expected);
  assert.equal(punctuation.tex('增益：｛R１，R２｝。'),'增益:{R１,R２}.');
  assert.equal(punctuation.inline('普通（说明），$（未完成）'),'普通（说明），$（未完成）');
  assert.equal(punctuation.inline('\\$（说明），$（x）$'),'\\$（说明），$(x)$');
  // Live typing inside an unclosed inline or display equation normalizes up to caret only.
  assert.equal(punctuation.inline('正文（中文），$f（x，y）',15),'正文（中文），$f(x,y)');
  assert.equal(punctuation.inline('正文（中文），$正文（后续）',8),'正文（中文），$正文（后续）');
  assert.equal(punctuation.inline('正文（中文），$$f（x）\n＋g（y）',20),'正文（中文），$$f(x)\n+g(y)');
  // Unclosed single $ on line 1 must not cross newlines or corrupt prose before line 2 math.
  assert.equal(
    punctuation.inline('第一行 $a\n第二行（中文），$b（c，d）·e〖f〗$'),
    '第一行 $a\n第二行（中文），$b(c,d).e[f]$',
  );
  assert.equal(punctuation.tex('a·b–c―d〖e〗﹐f﹔g﹕h﹛i﹜'),'a.b-c-d[e],f;g:h{i}');
});

it('mathWrap breaks long equations cleanly at top-level equals signs without disturbing inner scripts',()=>{
  const chain='{\\omega}_{p1} = \\frac{1}{{\\alpha}_{1}} = \\frac{1}{{R}_{o1}{C}_{1}+{R}_{o2}{C}_{Ltot}+{R}_{z}{C}_{c}+{C}_{c}\\left({R}_{o1}+{R}_{o2}+{g}_{m2}{R}_{o1}{R}_{o2}\\right)} \\approx \\frac{1}{{g}_{m2}{R}_{o2}\\cdot {R}_{o1}{C}_{c}}';
  const wrapped=mathWrap.wrap(chain);
  assert.match(wrapped,/^\\begin\{aligned\}/);
  assert.equal(wrapped.split('\\\\').length,3);
  assert.ok(render(wrapped,true).ok);

  const sumChain='I_s = \\sum_{i=1}^{N} a_i + \\sum_{j=1}^{M} b_j = \\frac{A_E B C k T^{4-n}}{W_B N_A} + \\frac{D_n q n_i^2}{L_n N_D} = D T^{\\eta} \\exp\\left(-\\frac{V_g}{V_T}\\right)';
  const wrappedSum=mathWrap.wrap(sumChain);
  assert.match(wrappedSum,/^\\begin\{aligned\}/);
  assert.ok(wrappedSum.includes('\\sum_{i=1}^{N}'),'inner = inside subscript must not split');
  assert.ok(render(wrappedSum,true).ok);

  const shortEq='V_{out} = \\frac{R_2}{R_1} V_1';
  assert.equal(mathWrap.wrap(shortEq),shortEq,'short equation stays on a single line');

  const already='\\begin{aligned}a &= b \\\\ &= c\\end{aligned}';
  assert.equal(mathWrap.wrap(already),already);
});

describe('width-aware math layout', () => {
  const adc = '\\frac{D_{out}[11:0] + ADC_{OFS}}{4096}\\cdot V_{ref} =\\frac{1}{10}V_{dac}+\\frac{1}{2}V_{ref}=\\frac{D_{dac}[11:0]}{4096}\\cdot 2.5V-1.25V+\\frac{1}{2}V_{ref}=\\frac{D_{dac}[11:0]}{4096}\\cdot 2.5V';
  const offsets = [230, 335, 425, 641, 709, 785];

  it('fits the ADC derivation to its actual width, keeping the wide fraction and adjacent equalities together', () => {
    const points = mathWrap.breaks(adc);
    assert.deepEqual(points.map(p => adc[p.index]), ['=', '+', '=', '-', '+', '=']);
    assert.equal(mathWrap.plan(adc, 1000, 1000, 20, offsets), adc);

    const twoRows = mathWrap.plan(adc, 600, 1000, 20, offsets);
    assert.equal(twoRows, '\\begin{aligned}&' + adc.slice(0, points[2]!.index)
      + ' \\\\ &' + adc.slice(points[2]!.index) + '\\end{aligned}');
    assert.ok(render(twoRows, true).ok);
    assert.equal(mathWrap.plan(adc, 600, 1000, 20), twoRows);
    assert.equal(mathWrap.wrap(adc, 60), twoRows);

    const aligned = mathWrap.plan(adc, 840, 1000, 20, offsets);
    assert.equal(aligned.split('\\\\').length, 2);
    assert.ok(aligned.startsWith('\\begin{aligned}' + adc.slice(0, points[0]!.index) + '&='));
    assert.ok(render(aligned, true).ok);
    assert.equal(mathWrap.plan(adc, 450, 1000, 20, offsets).split('\\\\').length, 3);
  });

  it('balances the fewest rows and prefers relations, with indented binary signs as a fallback', () => {
    assert.equal(mathWrap.plan('a=b=c=d=e=f', 90, 120, 10, [10, 32, 54, 76, 98]),
      '\\begin{aligned}a&=b=c \\\\ &=d=e=f\\end{aligned}');
    const source = 'a=b+c=d';
    assert.equal(mathWrap.plan(source, 70, 100, 10, [8, 50, 64]),
      '\\begin{aligned}a&=b+c \\\\ &=d\\end{aligned}');
    const sum = mathWrap.plan(source, 60, 100, 10, [8, 50, 64]);
    assert.equal(sum, '\\begin{aligned}&a=b \\\\ &\\quad +c=d\\end{aligned}');
    assert.ok(render(sum, true).ok);
    assert.equal(mathWrap.plan('a=b', 50, 95, 10, [46]),
      '\\begin{aligned}&a \\\\ &=b\\end{aligned}');
    assert.equal(mathWrap.plan('a=b', 50, 95, 10, [20]), 'a=b');
    assert.equal(mathWrap.plan('a+b', 55, 100, 10, [45]), 'a+b', 'indent must also fit');
  });

  it('excludes nested operators, script limits, and unary signs from the measured positions', () => {
    const lhs = '  -x_{i=1}^{n-1}';
    const rhs = '\\frac{1+a-b}{c=d}\\left\\langle x-y\\right\\rangle\\bigl(u=v+w\\bigr)'
      + '[k+1]\\{a+b\\}\\lvert q-z\\rvert|a=b|\\sum\\limits_{j=0}^{n-1}-x_j';
    const source = lhs + '=' + rhs + '\\approx -a\\cdot -b + c\\equiv +d';
    assert.deepEqual(mathWrap.breaks(source), [
      { index: lhs.length, kind: 'eq' },
      { index: source.indexOf('\\approx'), kind: 'eq' },
      { index: source.indexOf('+ c'), kind: 'add' },
      { index: source.indexOf('\\equiv'), kind: 'eq' },
    ]);
    assert.deepEqual(mathWrap.breaks('x≈-y≡+z−w'), [
      { index: 1, kind: 'eq' }, { index: 4, kind: 'eq' }, { index: 7, kind: 'add' },
    ]);
  });

  it('leaves manual rows, unsplittable terms and incomplete expressions byte-for-byte intact', () => {
    for (const tex of [
      '  \\begin{aligned}a&=b\\\\&=c\\end{aligned}  ',
      'z=\\begin{matrix}a+b\\end{matrix}=c', 'x=y\\\\z=w', 'a=b\\newline c=d',
      '\\frac{a+b}{c=d}', '\\left(a+b\\right.', '  a=b+(c-d', 'x=', 'a=b% comment',
      'x\\not= -y', 'z\\Rightarrow -x', '\\color{blue}x=y+z',
    ]) {
      assert.deepEqual(mathWrap.breaks(tex), []);
      assert.equal(mathWrap.plan(tex, 240, 300, 10), tex);
      assert.equal(mathWrap.wrap(tex, 1), tex);
    }
    assert.equal(mathWrap.wrap('  a=b  '), '  a=b  ');
    assert.equal(mathWrap.plan(adc, 600, 1000, 20, [NaN]), mathWrap.plan(adc, 600, 1000, 20));
  });

  it('bounds work on long pasted formulas and avoids recursive estimation of extreme nesting', () => {
    const chain = 'a' + '=b'.repeat(100);
    const positions = Array.from({ length: 100 }, (_, i) => 10 + 20 * i);
    const result = mathWrap.plan(chain, 230, 2010, 10, positions);
    assert.equal(result.split('\\\\').length, 10);
    assert.ok(render(result, true).ok);
    const huge = 'a' + '+x'.repeat(12000);
    assert.equal(mathWrap.plan(huge, 90000, 100000, 10), huge);
    const deep = 'x=' + '\\frac{1}{'.repeat(3000) + 'a+b' + '}'.repeat(3000);
    assert.equal(mathWrap.wrap(deep), deep);
  });
});

it('display shortcut matches edited dollar pairs, including paste and closing the opener last',()=>{
  const match=punctuation.completedDisplay;
  assert.deepEqual(match('a $$x$$ b',0,9),{start:2,end:7,tex:'x'});
  assert.deepEqual(match('$$x$$',1,2),{start:0,end:5,tex:'x'});
  assert.deepEqual(match('$a$$$x$$',7,8),{start:3,end:8,tex:'x'});
  assert.deepEqual(match('$$\nx\n$$',6,7),{start:0,end:7,tex:'x'});
  assert.deepEqual(match('$$$$',3,4),{start:0,end:4,tex:''});
  for(const text of ['$a$$b$','$a$ and $b$','\\$$x$$','$$x$','$$old$$ $','\x60\x60\x60\n$$x$$'])
    assert.equal(match(text,text.length-1,text.length),undefined,text);
});
