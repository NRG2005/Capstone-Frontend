/** Turns the simple LaTeX in generated assignments ($K=5$, $D_{\text{forget}}$) into readable Unicode text.
 *  Mirrors backend/assignments/services/mathtext.py, which does the same for PDF downloads. */

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', theta: 'θ',
  lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', tau: 'τ', phi: 'φ', Delta: 'Δ', Theta: 'Θ', Sigma: 'Σ',
  cdot: '·', times: '×', neq: '≠', leq: '≤', le: '≤', geq: '≥', ge: '≥', approx: '≈', sim: '∼', pm: '±',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', setminus: '∖', mid: '|',
  to: '→', rightarrow: '→', leftarrow: '←', infty: '∞', sum: 'Σ', prod: 'Π', nabla: '∇', partial: '∂',
  forall: '∀', ll: '≪', gg: '≫', dots: '…', ldots: '…', cdots: '⋯', left: '', right: '', quad: ' ',
};
const SUPER: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', n: 'ⁿ', T: 'ᵀ',
};
const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', n: 'ₙ', t: 'ₜ',
};

const group = (s: string) => (/^[\w.]+$|^.$/u.test(s) ? s : `(${s})`);

function script(body: string, table: Record<string, string>, marker: string): string {
  const chars = [...body];
  return chars.every((c) => table[c]) ? chars.map((c) => table[c]).join('') : marker + group(body);
}

function convert(tex: string): string {
  let s = tex.replace(/\\([{}])/g, (_, b: string) => (b === '{' ? '\u0001' : '\u0002'));
  let previous = '';
  while (s !== previous) {
    previous = s;
    s = s
      .replace(/\\(?:text|textbf|textit|mathrm|mathbf|mathit|mathcal|operatorname)\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\mathbb\s*\{R\}/g, 'ℝ')
      .replace(/\\hat\s*\{([^{}]*)\}/g, '$1̂')
      .replace(/\\bar\s*\{([^{}]*)\}/g, '$1̄')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a: string) => `√${group(a)}`)
      .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) => `${group(a)}/${group(b)}`)
      .replace(/\^\{([^{}]*)\}/g, (_, a: string) => script(a, SUPER, '^'))
      .replace(/_\{([^{}]*)\}/g, (_, a: string) => script(a, SUB, '_'));
  }
  return s
    .replace(/\\([a-zA-Z]+)/g, (_, name: string) => SYMBOLS[name] ?? name)
    .replace(/\^([0-9nT])/g, (_, c: string) => SUPER[c])
    .replace(/_([0-9ijknt])(?![a-zA-Z])/g, (_, c: string) => SUB[c])
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\\([%$#&_])/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/\u0001/g, '{')
    .replace(/\u0002/g, '}')
    .replace(/\*/g, '∗')
    .trim();
}

export function plainMath(markdown: string): string {
  // Odd-numbered pieces are code blocks or inline code: leave their dollar signs alone.
  return markdown
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, i) => (i % 2 ? part : part
      .replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_, a?: string, b?: string) => `\n\n${convert(a ?? b ?? '')}\n\n`)
      .replace(/\\\(([\s\S]+?)\\\)/g, (_, a: string) => convert(a))
      // Same rule as pandoc, so prices such as "$5 and $10" are not treated as maths.
      .replace(/\$(?!\s)([^$\n]*?[^$\s\\])\$(?!\d)/g, (_, a: string) => convert(a))))
    .join('');
}
