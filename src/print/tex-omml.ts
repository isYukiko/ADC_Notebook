// Offline TeX -> OOXML Math (OMML) converter for native editable Word equations.

function xmlEsc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const MATH_RPR = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:eastAsia="宋体" w:hAnsi="Cambria Math" w:cs="Times New Roman"/></w:rPr>';
const TEXT_RPR = '<w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman" w:cs="Times New Roman"/></w:rPr>';

function mRun(text: string, options?: { normal?: boolean; bold?: boolean; italic?: boolean; align?: boolean }): string {
  if (!text) return '';
  const mPr: string[] = [];
  if (options?.align) mPr.push('<m:aln/>');
  if (options?.normal) mPr.push('<m:nor/>');
  if (options?.bold && options?.italic) mPr.push('<m:sty m:val="bi"/>');
  else if (options?.bold) mPr.push('<m:sty m:val="b"/>');
  else if (options?.normal) mPr.push('<m:sty m:val="p"/>');
  const mRPr = mPr.length ? `<m:rPr>${mPr.join('')}</m:rPr>` : '';
  const wRPr = options?.normal ? TEXT_RPR : MATH_RPR;
  const preserve = /^\s|\s$|\s{2}/.test(text) ? ' xml:space="preserve"' : '';
  return `<m:r>${mRPr}${wRPr}<m:t${preserve}>${xmlEsc(text)}</m:t></m:r>`;
}

const SYMBOLS: Record<string, string> = {
  // Greek lowercase
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', varpi: 'ϖ', rho: 'ρ',
  varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ',
  varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  // Greek uppercase
  Alpha: 'Α', Beta: 'Β', Gamma: 'Γ', Delta: 'Δ', Epsilon: 'Ε', Zeta: 'Ζ',
  Eta: 'Η', Theta: 'Θ', Iota: 'Ι', Kappa: 'Κ', Lambda: 'Λ', Mu: 'Μ',
  Nu: 'Ν', Xi: 'Ξ', Omicron: 'Ο', Pi: 'Π', Rho: 'Ρ', Sigma: 'Σ',
  Tau: 'Τ', Upsilon: 'Υ', Phi: 'Φ', Chi: 'Χ', Psi: 'Ψ', Omega: 'Ω',
  // Operators & relations
  cdot: '⋅', cdotp: '⋅', times: '×', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆',
  circ: '∘', bullet: '∙', oplus: '⊕', otimes: '⊗', odot: '⊙',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈',
  equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫',
  in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇',
  cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅',
  infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', neg: '¬', lnot: '¬',
  land: '∧', wedge: '∧', lor: '∨', vee: '∨',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔',
  Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⇔', implies: '⇒', mapsto: '↦',
  perp: '⊥', parallel: '∥', angle: '∠', triangle: '△', degree: '°', prime: '′',
  ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', ddots: '⋱',
  hbar: 'ℏ', ell: 'ℓ', wp: '℘', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ',
  // Escaped punctuation / spacing
  '{': '{', '}': '}', '%': '%', '#': '#', '&': '&', '_': '_', '$': '$',
  '|': '‖', lVert: '‖', rVert: '‖', langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋',
  quad: '  ', qquad: '    ', ',': ' ', ';': ' ', ':': ' ', ' ': ' ', '!': '',
};

const FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'coth', 'ln', 'log', 'exp', 'lim', 'limsup', 'liminf',
  'max', 'min', 'sup', 'inf', 'det', 'arg', 'deg', 'gcd', 'ker', 'dim', 'hom', 'Pr', 'mod',
]);

const NARY_OPS: Record<string, { chr: string; limLoc: 'undOvr' | 'subSup' }> = {
  sum: { chr: '∑', limLoc: 'undOvr' },
  prod: { chr: '∏', limLoc: 'undOvr' },
  coprod: { chr: '∐', limLoc: 'undOvr' },
  bigcap: { chr: '⋂', limLoc: 'undOvr' },
  bigcup: { chr: '⋃', limLoc: 'undOvr' },
  bigvee: { chr: '⋁', limLoc: 'undOvr' },
  bigwedge: { chr: '⋀', limLoc: 'undOvr' },
  bigoplus: { chr: '⨁', limLoc: 'undOvr' },
  bigotimes: { chr: '⨂', limLoc: 'undOvr' },
  bigodot: { chr: '⨀', limLoc: 'undOvr' },
  int: { chr: '∫', limLoc: 'subSup' },
  iint: { chr: '∬', limLoc: 'subSup' },
  iiint: { chr: '∭', limLoc: 'subSup' },
  oint: { chr: '∮', limLoc: 'subSup' },
  oiint: { chr: '∯', limLoc: 'subSup' },
  oiiint: { chr: '∰', limLoc: 'subSup' },
};

const ACCENTS: Record<string, string> = {
  hat: '\u0302', widehat: '\u0302', tilde: '\u0303', widetilde: '\u0303',
  bar: '\u0304', vec: '\u20D7', dot: '\u0307', ddot: '\u0308', check: '\u030C', acute: '\u0301', grave: '\u0300',
};

const IGNORED_CMDS = new Set([
  'displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle',
  'limits', 'nolimits', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr',
  'biggl', 'biggr', 'Biggl', 'Biggr', 'middle', 'relax',
]);

class TexParser {
  private pos = 0;
  constructor(private readonly src: string) {}

  private eof(): boolean {
    return this.pos >= this.src.length;
  }

  private peek(): string {
    return this.src[this.pos] ?? '';
  }

  private skipSpaces(): void {
    while (!this.eof() && /\s/.test(this.peek())) this.pos++;
  }

  private readCommand(): string {
    // Assumes current char is '\'
    this.pos++;
    if (this.eof()) return '';
    const ch = this.peek();
    if (!/[A-Za-z]/.test(ch)) {
      this.pos++;
      return ch;
    }
    const start = this.pos;
    while (!this.eof() && /[A-Za-z]/.test(this.peek())) this.pos++;
    return this.src.slice(start, this.pos);
  }

  private readRawBraced(): string {
    this.skipSpaces();
    if (this.peek() !== '{') {
      if (this.eof()) return '';
      if (this.peek() === '\\') return '\\' + this.readCommand();
      return this.src[this.pos++]!;
    }
    this.pos++;
    let depth = 1;
    const start = this.pos;
    while (!this.eof() && depth > 0) {
      const ch = this.src[this.pos++];
      if (ch === '\\' && !this.eof()) {
        this.pos++;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
      }
    }
    return this.src.slice(start, depth === 0 ? this.pos - 1 : this.pos);
  }

  private readDelimChar(): string {
    this.skipSpaces();
    if (this.eof()) return '';
    const ch = this.peek();
    if (ch === '.') {
      this.pos++;
      return '';
    }
    if (ch === '\\') {
      const cmd = this.readCommand();
      if (cmd === '{') return '{';
      if (cmd === '}') return '}';
      if (cmd === '|' || cmd === 'lVert' || cmd === 'rVert') return '‖';
      if (cmd === 'langle') return '⟨';
      if (cmd === 'rangle') return '⟩';
      if (cmd === 'lceil') return '⌈';
      if (cmd === 'rceil') return '⌉';
      if (cmd === 'lfloor') return '⌊';
      if (cmd === 'rfloor') return '⌋';
      return SYMBOLS[cmd] ?? cmd;
    }
    this.pos++;
    return ch;
  }

  private readGroupOmml(): string {
    this.skipSpaces();
    if (this.eof()) return '';
    if (this.peek() === '{') {
      this.pos++;
      const inner = this.parseSequence(['}']);
      if (this.peek() === '}') this.pos++;
      return inner;
    }
    return this.parseAtom(false);
  }

  private readOptionalBracket(): string | null {
    this.skipSpaces();
    if (this.peek() !== '[') return null;
    this.pos++;
    const inner = this.parseSequence([']']);
    if (this.peek() === ']') this.pos++;
    return inner;
  }

  // Bind one complete atom (including scripts) to the operator. Word
  // renders an empty n-ary operand as a dotted input box.
  private readOperand(): string {
    const start = this.pos;
    let spacing = '';
    while (!this.eof()) {
      this.skipSpaces();
      const tail = this.src.slice(this.pos);
      if (!tail || /^[}\])=,;:+<>]/.test(tail) || /^\\(?:right\b|end\b|\\)/.test(tail)) break;
      const piece = this.parseAtom(true);
      if (!piece) continue;
      if (/^\\(?:[,;: ]|q?quad\b)/.test(tail)) {
        spacing += piece;
        continue;
      }
      return spacing + piece;
    }
    this.pos = start;
    return '';
  }

  private parseScripts(): { sub?: string; sup?: string } {
    let sub: string | undefined;
    let sup: string | undefined;
    for (let i = 0; i < 2; i++) {
      this.skipSpaces();
      const ch = this.peek();
      if (ch === '_' && sub === undefined) {
        this.pos++;
        sub = this.readGroupOmml();
      } else if (ch === '^' && sup === undefined) {
        this.pos++;
        sup = this.readGroupOmml();
      } else {
        break;
      }
    }
    return { sub, sup };
  }

  private wrapScript(base: string, sub?: string, sup?: string): string {
    if (sub !== undefined && sup !== undefined) {
      return `<m:sSubSup><m:e>${base}</m:e><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup></m:sSubSup>`;
    }
    if (sub !== undefined) {
      return `<m:sSub><m:e>${base}</m:e><m:sub>${sub}</m:sub></m:sSub>`;
    }
    if (sup !== undefined) {
      return `<m:sSup><m:e>${base}</m:e><m:sup>${sup}</m:sup></m:sSup>`;
    }
    return base;
  }

  private parseEnvironment(envName: string): string {
    const endMarker = `\\end{${envName}}`;
    // For array, consume column spec like {lll}
    if (envName === 'array') {
      this.readRawBraced();
    }
    const endIdx = this.src.indexOf(endMarker, this.pos);
    const body = endIdx >= 0 ? this.src.slice(this.pos, endIdx) : this.src.slice(this.pos);
    this.pos = endIdx >= 0 ? endIdx + endMarker.length : this.src.length;

    const rawRows = splitTeX(body, '\\\\');
    const nonEmptyRows = rawRows.filter((r, idx) => r.trim().length > 0 || idx < rawRows.length - 1);

    if (envName === 'cases' || envName === 'rcases') {
      const eqRows = nonEmptyRows.map((row) => {
        const cols = splitTeX(row, '&');
        const rendered = cols.map((c, ci) => {
          const omml = new TexParser(c.trim()).parseAll();
          if (ci === 0) return mRun('&') + omml;
          return mRun('&') + omml;
        }).join('');
        return `<m:e>${rendered}</m:e>`;
      }).join('');
      const beg = envName === 'cases' ? '{' : '';
      const end = envName === 'rcases' ? '}' : '';
      return `<m:d><m:dPr><m:begChr m:val="${xmlEsc(beg)}"/><m:endChr m:val="${xmlEsc(end)}"/></m:dPr><m:e><m:eqArr>${eqRows}</m:eqArr></m:e></m:d>`;
    }

    if (envName === 'aligned' || envName === 'align' || envName === 'align*' || envName === 'gathered' || envName === 'gather') {
      const eqRows = nonEmptyRows.map((row) => {
        const cols = splitTeX(row, '&');
        const rendered = cols.map((c, ci) => (ci > 0 ? mRun('&') : '') + new TexParser(c.trim()).parseAll()).join('');
        return `<m:e>${rendered}</m:e>`;
      }).join('');
      return `<m:eqArr>${eqRows}</m:eqArr>`;
    }

    // Matrix & array environments
    const rowsXml = nonEmptyRows.map((row) => {
      const cols = splitTeX(row, '&');
      return `<m:mr>${cols.map((c) => `<m:e>${new TexParser(c.trim()).parseAll()}</m:e>`).join('')}</m:mr>`;
    }).join('');
    const matrixXml = `<m:m>${rowsXml}</m:m>`;
    const brackets: Record<string, [string, string]> = {
      pmatrix: ['(', ')'],
      bmatrix: ['[', ']'],
      Bmatrix: ['{', '}'],
      vmatrix: ['|', '|'],
      Vmatrix: ['‖', '‖'],
    };
    const pair = brackets[envName];
    if (pair) {
      return `<m:d><m:dPr><m:begChr m:val="${xmlEsc(pair[0])}"/><m:endChr m:val="${xmlEsc(pair[1])}"/></m:dPr><m:e>${matrixXml}</m:e></m:d>`;
    }
    return matrixXml;
  }

  private parseAtom(allowScripts = true): string {
    this.skipSpaces();
    if (this.eof()) return '';
    const ch = this.peek();
    let atom = '';

    if (ch === '{') {
      this.pos++;
      atom = this.parseSequence(['}']);
      if (this.peek() === '}') this.pos++;
    } else if (ch === '\\') {
      const cmd = this.readCommand();
      if (IGNORED_CMDS.has(cmd)) {
        return '';
      }
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const num = this.readGroupOmml();
        const den = this.readGroupOmml();
        atom = `<m:f><m:num>${num}</m:num><m:den>${den}</m:den></m:f>`;
      } else if (cmd === 'sqrt') {
        const deg = this.readOptionalBracket();
        const expr = this.readGroupOmml();
        if (deg !== null) {
          atom = `<m:rad><m:deg>${deg}</m:deg><m:e>${expr}</m:e></m:rad>`;
        } else {
          atom = `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${expr}</m:e></m:rad>`;
        }
      } else if (cmd === 'left') {
        const beg = this.readDelimChar();
        const inner = this.parseSequence(['\\right']);
        let end = '';
        if (this.src.startsWith('\\right', this.pos)) {
          this.pos += 6;
          end = this.readDelimChar();
        }
        atom = `<m:d><m:dPr><m:begChr m:val="${xmlEsc(beg)}"/><m:endChr m:val="${xmlEsc(end)}"/></m:dPr><m:e>${inner}</m:e></m:d>`;
      } else if (cmd === 'begin') {
        const envName = this.readRawBraced().trim();
        atom = this.parseEnvironment(envName);
      } else if (cmd === 'overline') {
        const expr = this.readGroupOmml();
        atom = `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e>${expr}</m:e></m:bar>`;
      } else if (cmd === 'underline') {
        const expr = this.readGroupOmml();
        atom = `<m:bar><m:barPr><m:pos m:val="bot"/></m:barPr><m:e>${expr}</m:e></m:bar>`;
      } else if (Object.hasOwn(ACCENTS, cmd)) {
        const expr = this.readGroupOmml();
        atom = `<m:acc><m:accPr><m:chr m:val="${xmlEsc(ACCENTS[cmd]!)}"/></m:accPr><m:e>${expr}</m:e></m:acc>`;
      } else if (cmd === 'text' || cmd === 'textrm' || cmd === 'mathrm' || cmd === 'operatorname' || cmd === 'mbox') {
        const raw = this.readRawBraced();
        atom = mRun(raw, { normal: true });
      } else if (cmd === 'mathbf' || cmd === 'textbf' || cmd === 'boldsymbol' || cmd === 'bm') {
        const raw = this.readRawBraced();
        atom = mRun(raw, { bold: true, normal: cmd === 'mathbf' || cmd === 'textbf' });
      } else if (cmd === 'mathit' || cmd === 'textit') {
        const raw = this.readRawBraced();
        atom = mRun(raw, { italic: true });
      } else if (cmd === 'tag' || cmd === 'label') {
        // Equation numbers are handled at paragraph level.
        this.readRawBraced();
        return '';
      } else if (Object.hasOwn(NARY_OPS, cmd)) {
        const info = NARY_OPS[cmd]!;
        this.skipSpaces();
        const limits = /^\\(limits|nolimits)\b/.exec(this.src.slice(this.pos));
        if (limits) this.pos += limits[0].length;
        const limLoc = limits ? (limits[1] === 'limits' ? 'undOvr' : 'subSup') : info.limLoc;
        const { sub, sup } = this.parseScripts();
        const operand = this.readOperand();
        if (!operand) return this.wrapScript(mRun(info.chr), sub || undefined, sup || undefined);
        const props = [
          `<m:chr m:val="${xmlEsc(info.chr)}"/>`,
          `<m:limLoc m:val="${limLoc}"/>`,
          !sub ? '<m:subHide m:val="1"/>' : '',
          !sup ? '<m:supHide m:val="1"/>' : '',
        ].join('');
        return `<m:nary><m:naryPr>${props}</m:naryPr><m:sub>${sub ?? ''}</m:sub><m:sup>${sup ?? ''}</m:sup><m:e>${operand}</m:e></m:nary>`;
      } else if (FUNCTIONS.has(cmd)) {
        if (cmd === 'lim' || cmd === 'limsup' || cmd === 'liminf' || cmd === 'max' || cmd === 'min' || cmd === 'sup' || cmd === 'inf') {
          const { sub, sup } = this.parseScripts();
          const base = mRun(cmd, { normal: true });
          if (sub !== undefined && sup === undefined) {
            return `<m:limLow><m:e>${base}</m:e><m:lim>${sub}</m:lim></m:limLow>`;
          }
          return this.wrapScript(base, sub, sup);
        }
        atom = mRun(cmd, { normal: true });
      } else if (Object.hasOwn(SYMBOLS, cmd)) {
        const sym = SYMBOLS[cmd]!;
        atom = sym ? mRun(sym) : '';
      } else if (cmd === '\\') {
        return '';
      } else {
        atom = mRun(cmd, { normal: true });
      }
    } else if (ch === '^' || ch === '_') {
      // Bare script with empty base
      const { sub, sup } = this.parseScripts();
      return this.wrapScript('', sub, sup);
    } else {
      // Consume a single character so scripts attach tightly to single letters (e.g. V_{nominal}).
      this.pos++;
      const mapped = ch === '-' ? '−' : ch;
      atom = mRun(mapped);
    }

    if (!allowScripts) return atom;
    const { sub, sup } = this.parseScripts();
    return this.wrapScript(atom, sub, sup);
  }

  private parseSequence(stopTokens: string[]): string {
    const out: string[] = [];
    while (!this.eof()) {
      this.skipSpaces();
      if (this.eof()) break;
      if (stopTokens.some((tok) => this.src.startsWith(tok, this.pos))) break;
      const before = this.pos;
      const piece = this.parseAtom(true);
      if (piece) out.push(piece);
      if (this.pos === before) {
        // Safety against infinite loops on stray closing tokens.
        this.pos++;
      }
    }
    return out.join('');
  }

  public parseAll(): string {
    return this.parseSequence([]);
  }
}

function splitTeX(input: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let envDepth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '\\') {
      if (input.startsWith('\\begin{', i)) {
        envDepth++;
        i += 6;
        continue;
      }
      if (input.startsWith('\\end{', i)) {
        envDepth = Math.max(0, envDepth - 1);
        i += 4;
        continue;
      }
      if (depth === 0 && envDepth === 0 && separator === '\\\\' && input.startsWith('\\\\', i)) {
        parts.push(input.slice(start, i));
        i += 1;
        start = i + 1;
        continue;
      }
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && envDepth === 0 && separator === '&' && ch === '&') {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(input.slice(start));
  return parts;
}

/**
 * Converts a TeX equation into OOXML Math (`<m:oMath>` or `<m:oMathPara>`).
 */
export function texToOmml(tex: string, display = false): string {
  const inner = new TexParser(tex.trim()).parseAll() || mRun(tex.trim(), { normal: true });
  const oMath = `<m:oMath>${inner}</m:oMath>`;
  return display ? `<m:oMathPara>${oMath}</m:oMathPara>` : oMath;
}
