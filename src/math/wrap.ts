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

  function scanTopLevelBreaks(tex: string): { hasMultiline: boolean; breaks: BreakPoint[] } {
    let brace = 0;
    let paren = 0;
    let bracket = 0;
    let lr = 0;
    let env = 0;
    const breaks: BreakPoint[] = [];

    for (let i = 0; i < tex.length; i++) {
      const ch = tex[i]!;
      if (ch === '\\') {
        if (tex.startsWith('\\begin{', i)) {
          const end = tex.indexOf('}', i + 7);
          const name = end > i ? tex.slice(i + 7, end).trim() : '';
          if (/^(?:aligned|align\*?|gathered|gather\*?|multline\*?|split)$/.test(name)) {
            return { hasMultiline: true, breaks: [] };
          }
          env++;
          i = end > i ? end : i + 6;
          continue;
        }
        if (tex.startsWith('\\end{', i)) {
          const end = tex.indexOf('}', i + 5);
          env = Math.max(0, env - 1);
          i = end > i ? end : i + 4;
          continue;
        }
        if (tex.startsWith('\\left', i) && !/[A-Za-z]/.test(tex[i + 5] ?? '')) {
          lr++;
          i += 4;
          continue;
        }
        if (tex.startsWith('\\right', i) && !/[A-Za-z]/.test(tex[i + 6] ?? '')) {
          lr = Math.max(0, lr - 1);
          i += 5;
          continue;
        }
        if (tex[i + 1] === '\\') {
          if (brace === 0 && env === 0) return { hasMultiline: true, breaks: [] };
          i++;
          continue;
        }
        // Check top-level relation commands like \approx, \equiv, \simeq, \cong
        const cmdMatch = /^\\([A-Za-z]+)/.exec(tex.slice(i));
        if (cmdMatch) {
          const cmd = cmdMatch[1]!;
          if (brace === 0 && paren === 0 && bracket === 0 && lr === 0 && env === 0) {
            if (cmd === 'approx' || cmd === 'equiv' || cmd === 'simeq' || cmd === 'cong') {
              breaks.push({ index: i, kind: 'eq' });
            }
          }
          i += cmd.length;
          continue;
        }
        i++;
        continue;
      }

      if (ch === '{') { brace++; continue; }
      if (ch === '}') { brace = Math.max(0, brace - 1); continue; }
      if (ch === '(') { paren++; continue; }
      if (ch === ')') { paren = Math.max(0, paren - 1); continue; }
      if (ch === '[') { bracket++; continue; }
      if (ch === ']') { bracket = Math.max(0, bracket - 1); continue; }

      if (brace === 0 && paren === 0 && bracket === 0 && lr === 0 && env === 0) {
        if (ch === '=' || ch === '≈' || ch === '≡') {
          breaks.push({ index: i, kind: 'eq' });
        } else if (ch === '+' || ch === '-' || ch === '−') {
          // Ignore unary leading +/- right after start or another operator.
          const before = tex.slice(0, i).trimEnd();
          if (before.length > 0 && !/[=≈≡+\-−(,\[{<≤>≥]$/.test(before)) {
            breaks.push({ index: i, kind: 'add' });
          }
        }
      }
    }

    return { hasMultiline: false, breaks };
  }

  function wrapAddSegments(expr: string, maxVisual = 46): string[] {
    const { hasMultiline, breaks } = scanTopLevelBreaks(expr);
    if (hasMultiline) return [expr.trim()];
    const adds = breaks.filter((b) => b.kind === 'add').map((b) => b.index);
    if (!adds.length) return [expr.trim()];

    const parts: string[] = [];
    let prev = 0;
    for (const idx of adds) {
      parts.push(expr.slice(prev, idx).trim());
      prev = idx;
    }
    parts.push(expr.slice(prev).trim());

    const lines: string[] = [];
    let current = parts[0]!;
    for (let i = 1; i < parts.length; i++) {
      const next = parts[i]!;
      if (visualLength(current) + visualLength(next) > maxVisual && visualLength(current) > 8) {
        lines.push(current);
        current = next;
      } else {
        current = current + ' ' + next;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  /**
   * Automatically wraps a long single-line display equation into an aligned multi-line
   * equation, breaking primarily at top-level equals signs (`=`, `\approx`, `\equiv`)
   * and falling back to top-level `+`/`-` terms when needed. Short equations that fit
   * within `maxVisual` remain on a single line.
   */
  export function wrap(tex: string, maxVisual = 46): string {
    const trimmed = tex.trim();
    if (!trimmed) return tex;
    const { hasMultiline, breaks } = scanTopLevelBreaks(trimmed);
    if (hasMultiline) return trimmed;
    if (visualLength(trimmed) <= maxVisual) return trimmed;

    const eqs = breaks.filter((b) => b.kind === 'eq').map((b) => b.index);

    // Case 1: Multiple top-level equals signs (e.g. A = B = C) -> align at every `=`
    if (eqs.length >= 2) {
      const lhs = trimmed.slice(0, eqs[0]!).trim();
      const rhsTerms: string[] = [];
      for (let i = 0; i < eqs.length; i++) {
        const start = eqs[i]!;
        const end = i + 1 < eqs.length ? eqs[i + 1]! : trimmed.length;
        rhsTerms.push(trimmed.slice(start, end).trim());
      }
      const lines: string[] = [];
      rhsTerms.forEach((term, idx) => {
        // Also wrap an excessively long individual RHS term at top-level +/- if needed.
        const eqOpLen = term.startsWith('\\') ? (/^\\[A-Za-z]+/.exec(term)?.[0].length ?? 1) : 1;
        const eqOp = term.slice(0, eqOpLen);
        const body = term.slice(eqOpLen).trim();
        const subLines = visualLength(body) > maxVisual ? wrapAddSegments(body, maxVisual) : [body];
        if (idx === 0) {
          lines.push(`${lhs} &${eqOp} ${subLines[0]}`);
        } else {
          lines.push(`&${eqOp} ${subLines[0]}`);
        }
        for (let k = 1; k < subLines.length; k++) {
          lines.push(`&\\quad ${subLines[k]}`);
        }
      });
      return `\\begin{aligned}${lines.join(' \\\\ ')}\\end{aligned}`;
    }

    // Case 2: Single top-level equals sign (e.g. LHS = a + b + c)
    if (eqs.length === 1) {
      const idx = eqs[0]!;
      const lhs = trimmed.slice(0, idx).trim();
      const rest = trimmed.slice(idx).trim();
      const eqOpLen = rest.startsWith('\\') ? (/^\\[A-Za-z]+/.exec(rest)?.[0].length ?? 1) : 1;
      const eqOp = rest.slice(0, eqOpLen);
      const rhs = rest.slice(eqOpLen).trim();
      const rhsLines = wrapAddSegments(rhs, maxVisual);
      if (rhsLines.length > 1) {
        const lines = [`${lhs} &${eqOp} ${rhsLines[0]}`];
        for (let k = 1; k < rhsLines.length; k++) {
          lines.push(`&\\quad ${rhsLines[k]}`);
        }
        return `\\begin{aligned}${lines.join(' \\\\ ')}\\end{aligned}`;
      }
      // Single equals sign with no top-level +/- break: break right at `=`
      if (lhs && rhs) {
        return `\\begin{aligned}&${lhs} \\\\ &${eqOp} ${rhs}\\end{aligned}`;
      }
      return trimmed;
    }

    // Case 3: No top-level equals sign -> wrap at top-level +/-
    const addLines = wrapAddSegments(trimmed, maxVisual);
    if (addLines.length > 1) {
      return `\\begin{aligned}${addLines.map((line) => '&' + line).join(' \\\\ ')}\\end{aligned}`;
    }
    return trimmed;
  }
}
if (typeof module !== 'undefined') module.exports = MathWrap;
