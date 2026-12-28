// Shared by the sandboxed renderer (classic script) and Node math/export code.
namespace MathWrap {
  // Browser KaTeX throws, the offline renderer returns a result. Both retry
  // the unchanged source exactly once when a generated layout is invalid.
  export function layout<T>(source:string,enabled:boolean,draw:(tex:string)=>T,
    valid:(value:T)=>boolean=()=>true):T{
    const candidate=enabled?wrap(source):source;
    if(candidate!==source){
      try{
        const result=draw(candidate);
        if(valid(result))return result;
      }catch{ /* original source still has its normal error handling */ }
    }
    return draw(source);
  }

  function readBalancedGroup(s: string, start: number): { content: string; end: number } | null {
    let i = start;
    while (i < s.length && /\s/.test(s[i]!)) i++;
    if (i >= s.length) return null;
    if (s[i] === '{') {
      let depth = 0;
      const bodyStart = i + 1;
      for (; i < s.length; i++) {
        if (s[i] === '\\') { i++; continue; }
        if (s[i] === '{') depth++;
        else if (s[i] === '}') {
          depth--;
          if (depth === 0) return { content: s.slice(bodyStart, i), end: i + 1 };
        }
      }
      return { content: s.slice(bodyStart), end: s.length };
    }
    if (s[i] === '\\') {
      const m = /^\\[A-Za-z]+/.exec(s.slice(i));
      if (m) return { content: m[0], end: i + m[0].length };
      return { content: s.slice(i, i + 2), end: Math.min(s.length, i + 2) };
    }
    return { content: s[i]!, end: i + 1 };
  }

  function visualLength(segment: string): number {
    let width = 0;
    for (let i = 0; i < segment.length; i++) {
      const ch = segment[i]!;
      if (/\s/.test(ch) || ch === '{' || ch === '}') continue;
      if (ch === '_' || ch === '^') {
        const grp = readBalancedGroup(segment, i + 1);
        if (grp) {
          width += visualLength(grp.content) * 0.7;
          i = grp.end - 1;
        }
        continue;
      }
      if (ch === '\\') {
        const m = /^\\([A-Za-z]+)/.exec(segment.slice(i));
        if (m) {
          const cmd = m[1]!;
          const after = i + m[0].length;
          if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
            const num = readBalancedGroup(segment, after);
            const den = num ? readBalancedGroup(segment, num.end) : null;
            if (num && den) {
              width += Math.max(visualLength(num.content), visualLength(den.content)) + 1.5;
              i = den.end - 1;
              continue;
            }
          }
          if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname') {
            const grp = readBalancedGroup(segment, after);
            if (grp) {
              width += grp.content.length * 0.9;
              i = grp.end - 1;
              continue;
            }
          }
          if (cmd === 'left' || cmd === 'right' || cmd === 'displaystyle' || cmd === 'textstyle' ||
              cmd === 'overline' || cmd === 'vec' || cmd === 'hat' || cmd === 'tilde' || cmd === 'dot' || cmd === 'sqrt') {
            width += cmd === 'sqrt' ? 1.4 : 0;
            i = after - 1;
            continue;
          }
          if (cmd === 'quad') { width += 2; i = after - 1; continue; }
          if (cmd === 'qquad') { width += 4; i = after - 1; continue; }
          if (cmd === 'approx' || cmd === 'equiv' || cmd === 'simeq' || cmd === 'cong' ||
              cmd === 'le' || cmd === 'ge' || cmd === 'leq' || cmd === 'geq' || cmd === 'ne' || cmd === 'neq' ||
              cmd === 'll' || cmd === 'gg' || cmd === 'cdot' || cmd === 'times' || cmd === 'pm' || cmd === 'mp' ||
              cmd === 'to' || cmd === 'Rightarrow' || cmd === 'Leftrightarrow') {
            width += 2.2;
            i = after - 1;
            continue;
          }
          if (cmd === 'sum' || cmd === 'prod' || cmd === 'int' || cmd === 'iint' || cmd === 'iiint' || cmd === 'oint') {
            width += 2.2;
            i = after - 1;
            continue;
          }
          if (cmd === 'sin' || cmd === 'cos' || cmd === 'tan' || cmd === 'log' || cmd === 'exp' || cmd === 'lim' || cmd === 'ln') {
            width += cmd.length * 0.95;
            i = after - 1;
            continue;
          }
          width += 1.2;
          i = after - 1;
          continue;
        }
        // Escaped single symbol like \, \; \{ \}
        const next = segment[i + 1] ?? '';
        width += next === ',' || next === ';' || next === '!' ? 0.3 : 1;
        i++;
        continue;
      }
      if (ch === '=' || ch === '+' || ch === '-' || ch === '−' || ch === '≈' || ch === '≡' || ch === '<' || ch === '>') {
        width += 2.2;
      } else {
        width += 1;
      }
    }
    return width;
  }

  interface BreakPoint {
    index: number;
    kind: 'eq' | 'add';
  }

  // Bound the quadratic search and recursive width estimation before either
  // the browser or the offline renderer starts measuring a huge paste.
  const MAX_BREAKS = 512;
  const MAX_GROUP_DEPTH = 64;

  // Keep explicit layout and constructs that change the meaning of a whole
  // cell intact. Indices refer to the original source, including whitespace.
  export function breaks(tex: string): readonly BreakPoint[] {
    const points: BreakPoint[] = [];
    let braces = 0, delimiters = 0;
    let canEnd = false, script = false, delimiterToken = false;
    let args = 0;
    const bars: string[] = [];
    for (const match of tex.matchAll(/\\(?:[a-zA-Z]+|.)|\S/gs)) {
      const token = match[0];
      if (/^(?:\\\\|\\(?:begin|end|newline|linebreak|cr|crcr|tag|verb|over|atop|choose|above)|[&%])$/.test(token)) return [];
      if (braces) {
        if (token === '{') braces++;
        if (token === '}') braces--;
        if (braces > MAX_GROUP_DEPTH) return [];
        continue;
      }
      if (delimiterToken) {
        delimiterToken = false;
        continue;
      }
      if (token === '}') return [];
      if (token === '{') braces++;
      // Scripts and unbraced arguments each consume a single TeX token.
      if (script) {
        script = false;
        continue;
      }
      if (args) {
        canEnd = --args === 0;
        continue;
      }
      if (token === '{') {
        canEnd = true;
        continue;
      }
      if (/^\\(?:left|[bB]igg?l)$/.test(token)) {
        delimiterToken = true;
        delimiters++;
        continue;
      }
      if (/^\\(?:right|[bB]igg?r)$/.test(token)) {
        delimiterToken = true;
        if (--delimiters < 0) return [];
        canEnd = true;
        continue;
      }
      if (/^(?:[(\[⟨⌈⌊]|\\(?:\{|lbrace|lbrack|lparen|langle|lceil|lfloor|lvert|lVert|lgroup|lmoustache))$/.test(token)) {
        delimiters++;
        continue;
      }
      if (/^(?:[)\]⟩⌉⌋]|\\(?:\}|rbrace|rbrack|rparen|rangle|rceil|rfloor|rvert|rVert|rgroup|rmoustache))$/.test(token)) {
        if (--delimiters < 0) return [];
        canEnd = true;
        continue;
      }
      if (delimiters) continue;
      if (/^(?:\||\\(?:\||vert|Vert))$/.test(token)) {
        if (bars.at(-1) === token) bars.pop();
        else bars.push(token);
        canEnd = true;
        continue;
      }
      if (bars.length) continue;
      // A declaration at top level would lose its scope across a new cell.
      if (/^\\(?:color|textstyle|scriptstyle|scriptscriptstyle|def|gdef|newcommand|renewcommand)$/.test(token)) return [];
      if (/^\\(?:[,;:! ]|quad|qquad|enspace|thinspace|limits|nolimits|displaystyle)$/.test(token)) continue;
      if (token === '^' || token === '_') {
        script = true;
        continue;
      }
      if (/^\\(?:[dt]?frac|[dt]?binom)$/.test(token)) {
        args = 2;
        continue;
      }
      const eq = /^(?:[=≈≡]|\\(?:approx|equiv|simeq|cong))$/.test(token);
      if (eq || /^[+\-−]$/.test(token)) {
        if (canEnd) points.push({ index: match.index, kind: eq ? 'eq' : 'add' });
        if (points.length > MAX_BREAKS) return [];
        canEnd = false;
        continue;
      }
      // A sign immediately after a relation, binary operator or large
      // operator (including its limits) belongs to the following operand.
      canEnd = !/^[*/×÷±∓,;:<>≤≥≠→⇒]$/.test(token)
        && !/^\\(?:not|cdot|times|div|pm|mp|leq?|geq?|neq?|to|in|implies|iff|mapsto|[rR]ightarrow|[lL]eftrightarrow)$/.test(token)
        && !/^\\(?:sum|prod|i{1,3}nt|oint|lim|sin|cos|tan|log|ln|exp|sqrt)$/.test(token);
    }
    if (braces || delimiters || bars.length || script || args || delimiterToken || !canEnd) return [];
    return points;
  }

  // Each term is estimated once. Scaling the cumulative widths also works
  // when the host can measure the entire formula but has no operator boxes.
  function estimates(tex: string, points: readonly BreakPoint[]): number[] {
    const x = [0];
    let start = 0, total = 0;
    for (const { index } of points) {
      total += visualLength(tex.slice(start, index));
      x.push(total);
      start = index;
    }
    x.push(total + visualLength(tex.slice(start)));
    return x;
  }

  interface Choice {
    rows: number;
    cost: number;
    next: number;
  }

  function better(a: Choice, b: Choice | undefined): boolean {
    return !b || a.rows < b.rows || (a.rows === b.rows && a.cost < b.cost);
  }

  // x contains both ends as well as the break positions. Work backwards so
  // each suffix has one best plan. The first row must include the alignment
  // anchor. A hanging layout leaves the left column empty on every row.
  function choose(points: readonly BreakPoint[], x: readonly number[], available: number, em: number, anchor: number) {
    const end = x.length - 1;
    const best: Choice[] = [];
    best[end] = { rows: 0, cost: 0, next: end };
    for (let i = end - 1; i >= 0; i--) {
      if (i && i <= anchor) continue;
      const add = points[i - 1]?.kind === 'add';
      const indent = i ? x[anchor]! + (add ? em : 0) : 0;
      for (let j = Math.max(i, anchor) + 1; j <= end; j++) {
        const width = x[j]! - x[i]!;
        if (width + indent > available) break;
        const rest = best[j];
        if (!rest) continue;
        // Minimize rows first, then favor balanced content and keep sums
        // together when a nearby relation gives a comparable layout.
        const cost = rest.cost + (1 - width / available) ** 2 + (add ? 0.2 : 0);
        const choice = { rows: rest.rows + 1, cost, next: j };
        if (better(choice, best[i])) best[i] = choice;
      }
    }
    return best;
  }

  function arrange(tex: string, points: readonly BreakPoint[], x: readonly number[], available: number, em: number): string {
    if (x[x.length - 1]! <= available) return tex;
    let anchor = points.findIndex(p => p.kind === 'eq') + 1;
    let best = anchor ? choose(points, x, available, em, anchor) : [];
    const hanging = choose(points, x, available, em, 0);
    if (hanging[0] && better(hanging[0], best[0])) {
      best = hanging;
      anchor = 0;
    }
    if (!best[0]) return tex;

    const rows: string[] = [];
    for (let i = 0; i <= points.length; i = best[i]!.next) {
      const next = best[i]!.next;
      const start = points[i - 1]?.index ?? 0;
      const finish = points[next - 1]?.index ?? tex.length;
      const split = !i && anchor ? points[anchor - 1]!.index : start;
      const indent = points[i - 1]?.kind === 'add' ? '\\quad ' : '';
      rows.push(tex.slice(start, split) + '&' + indent + tex.slice(split, finish));
    }
    return '\\begin{aligned}' + rows.join(' \\\\ ') + '\\end{aligned}';
  }

  /** All widths in px. Offsets are positions before the operators returned by breaks(). */
  export function plan(tex: string, available: number, natural: number, em: number, offsets?: readonly number[]): string {
    if (natural <= available || ![available, natural, em].every(v => Number.isFinite(v) && v > 0)) return tex;
    const points = breaks(tex);
    if (!points.length) return tex;
    if (offsets?.length === points.length && offsets.every((v, i) => v > (offsets[i - 1] ?? 0) && v < natural)) {
      return arrange(tex, points, [0, ...offsets, natural], available, em);
    }
    const widths = estimates(tex, points);
    const scale = natural / widths[widths.length - 1]!;
    return arrange(tex, points, widths.map(w => w * scale), available, em);
  }

  /** Offline fallback in visual units (two units per em). */
  export function wrap(tex: string, maxVisual = 46): string {
    if (!Number.isFinite(maxVisual) || maxVisual <= 0) return tex;
    const points = breaks(tex);
    if (!points.length) return tex;
    return arrange(tex, points, estimates(tex, points), maxVisual, 2);
  }
}
if (typeof module !== 'undefined') module.exports = MathWrap;
