/**
 * LaTeX → readable math, for $…$ and $$…$$ in messages and entries.
 *
 * NOT a typesetter (that needs a WebView + KaTeX per formula): it turns the vocabulary into text —
 * Greek letters, operators, arrows, accents, function names, \frac, \sqrt, \mathbb, \mathcal, \text.
 *
 *   latexToRuns(src)    → [{ text, kind: 'norm' | 'sup' | 'sub' }]   for display math: a sub- or
 *                         superscript that has no Unicode letters (W_L, x^{(l)}) is drawn SMALL by
 *                         the renderer instead of being written as "_(…)" (round 88)
 *   latexToUnicode(src) → one string (inline math, plain places); scripts without Unicode letters
 *                         become _x / ^(…)
 */
const SYMBOLS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ',
  upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', ll: '≪', gg: '≫',
  approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', infty: '∞', partial: '∂', nabla: '∇', sum: '∑', prod: '∏', coprod: '∐',
  int: '∫', iint: '∬', oint: '∮', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩',
  bigcup: '⋃', bigcap: '⋂', setminus: '∖', forall: '∀', exists: '∃', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨',
  to: '→', rightarrow: '→', leftarrow: '←', gets: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔', implies: '⟹', iff: '⟺',
  mapsto: '↦', uparrow: '↑', downarrow: '↓', longrightarrow: '⟶', emptyset: '∅', varnothing: '∅',
  degree: '°', circ: '∘', ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', dots: '…', angle: '∠', perp: '⊥', parallel: '∥', hbar: 'ℏ', ell: 'ℓ',
  top: '⊤', bot: '⊥', odot: '⊙', otimes: '⊗', oplus: '⊕', ominus: '⊖', ast: '∗', star: '⋆', bullet: '•', dagger: '†',
  mid: ' ∣ ', vert: '|', Vert: '‖', '|': '‖', langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  prime: '′', triangleq: '≜', coloneqq: '≔', models: '⊨', vdash: '⊢', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ', wp: '℘', sqcup: '⊔',
  lbrace: '{', rbrace: '}', backslash: '∖',
};
// Spaces: \quad, \, … — and \! (a negative space) is nothing.
const SPACES = { quad: '\u2003', qquad: '\u2003\u2003', ',': ' ', ':': ' ', ';': ' ', ' ': ' ', '!': '', enspace: ' ', thinspace: ' ' };
// Function names written upright, with a space after.
const FUNCS = new Set(['log', 'ln', 'exp', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'min', 'max', 'argmin', 'argmax', 'arg', 'det', 'dim', 'ker', 'lim', 'liminf', 'limsup', 'sup', 'inf', 'Pr', 'gcd', 'deg', 'hom', 'mod', 'tr', 'rank', 'diag', 'softmax', 'sign', 'erf', 'Var', 'Cov', 'KL']);
const BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', E: '𝔼', 1: '𝟙' };
const CAL = { A: '𝒜', B: 'ℬ', C: '𝒞', D: '𝒟', E: 'ℰ', F: 'ℱ', G: '𝒢', H: 'ℋ', I: 'ℐ', J: '𝒥', K: '𝒦', L: 'ℒ', M: 'ℳ', N: '𝒩', O: '𝒪', P: '𝒫', Q: '𝒬', R: 'ℛ', S: '𝒮', T: '𝒯', U: '𝒰', V: '𝒱', W: '𝒲', X: '𝒳', Y: '𝒴', Z: '𝒵' };
const ACCENT = { hat: '̂', widehat: '̂', bar: '̄', overline: '̅', tilde: '̃', widetilde: '̃', vec: '⃗', dot: '̇', ddot: '̈', check: '̌', breve: '̆' };
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
  A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ', J: 'ᴶ', K: 'ᴷ', L: 'ᴸ', M: 'ᴹ', N: 'ᴺ', O: 'ᴼ', P: 'ᴾ', R: 'ᴿ', T: 'ᵀ', U: 'ᵁ', V: 'ⱽ', W: 'ᵂ',
  '⊤': 'ᵀ', '∗': '*', '*': '*', '′': '′', 'β': 'ᵝ', 'γ': 'ᵞ', 'δ': 'ᵟ', 'θ': 'ᶿ', 'ϕ': 'ᵠ', 'φ': 'ᵠ', 'χ': 'ᵡ', ' ': '' };
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
  'β': 'ᵦ', 'γ': 'ᵧ', 'ρ': 'ᵨ', 'ϕ': 'ᵩ', 'φ': 'ᵩ', 'χ': 'ᵪ', ' ': '' };

/** Read one {group} or single token starting at i → [content, nextIndex]. */
function group(src, i) {
  while (src[i] === ' ') i += 1;
  if (src[i] === '{') {
    let depth = 1; let j = i + 1;
    while (j < src.length && depth) { if (src[j] === '{') depth += 1; else if (src[j] === '}') depth -= 1; j += 1; }
    return [src.slice(i + 1, j - 1), j];
  }
  if (src[i] === '\\') { const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i)); if (m) return [m[0], i + m[0].length]; }
  return [src[i] || '', i + 1];
}

const wrap0 = (t) => ([...t].length > 1 ? `(${t})` : t);
// Flattened (inside a fraction, a script…): small runs keep their mark.
const flat = (runs) => runs.map(r => (r.kind === 'norm' ? r.text : `${r.kind === 'sup' ? '^' : '_'}${wrap0(r.text)}`)).join('');
const wrap = (t) => ([...t].length > 1 ? `(${t})` : t);
function push(out, text, kind = 'norm') {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.kind === kind) last.text += text; else out.push({ text, kind });
}

/** LaTeX → runs. Scripts become Unicode when every character has a form, else a small run. */
export function latexToRuns(src) {
  const s = String(src || '');
  const out = [];
  for (let i = 0; i < s.length;) {
    const ch = s[i];
    if (ch === '\\') {
      const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i));
      const name = m ? m[1] : '';
      i += 1 + name.length;
      // A space after a command word is not a space (\partial L → ∂L).
      // (only after letters: a relation or an operator keeps its spaces — a ⊙ b, x ≥ y).
      if (SYMBOLS[name] && /^[\p{L}∂∇ℏℓ]$/u.test(SYMBOLS[name])) while (s[i] === ' ') i += 1;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'cfrac') {
        const [a, j] = group(s, i); const [b, k] = group(s, j); i = k;
        push(out, `${wrap(flat(latexToRuns(a)))}⁄${wrap(flat(latexToRuns(b)))}`);
      } else if (name === 'binom') {
        const [a, j] = group(s, i); const [b, k] = group(s, j); i = k;
        push(out, `C(${flat(latexToRuns(a))}, ${flat(latexToRuns(b))})`);
      } else if (name === 'sqrt') {
        let root = '';
        if (s[i] === '[') { const e = s.indexOf(']', i); root = s.slice(i + 1, e); i = e + 1; }
        const [a, j] = group(s, i); i = j;
        const sign = !root || root === '2' ? '√' : ({ 3: '∛', 4: '∜' }[root] || `${root}√`);
        push(out, `${sign}${wrap(flat(latexToRuns(a)))}`);
      } else if (name === 'mathbb' || name === 'mathbbm') {
        const [a, j] = group(s, i); i = j; push(out, [...a].map(c => BB[c] || c).join(''));
      } else if (name === 'mathcal' || name === 'mathscr') {
        const [a, j] = group(s, i); i = j; push(out, [...a].map(c => CAL[c] || c).join(''));
      } else if (ACCENT[name]) {
        const [a, j] = group(s, i); i = j;
        const t = flat(latexToRuns(a));
        push(out, `${t}${ACCENT[name]}`);
      } else if (['text', 'textrm', 'textit', 'mathrm', 'mathbf', 'mathit', 'mathsf', 'mathtt', 'boldsymbol', 'bm', 'textbf', 'operatorname', 'mbox'].includes(name)) {
        const [a, j] = group(s, i); i = j;
        if (/^(text|mbox)/.test(name)) push(out, a); else latexToRuns(a).forEach(r => push(out, r.text, r.kind));
        if (name === 'operatorname') push(out, ' ');
      } else if (['left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'displaystyle', 'textstyle', 'limits', 'nolimits'].includes(name)) {
        // sizing only; \left. prints nothing
        if (s[i] === '.') i += 1;
      } else if (name in SPACES) {
        push(out, SPACES[name]);
      } else if (FUNCS.has(name)) {
        push(out, name);
        if (/^[A-Za-z0-9(\\{]/.test(s[i] || '') || s[i] === ' ') push(out, ' ');
      } else if (SYMBOLS[name]) {
        push(out, SYMBOLS[name]);
      } else if (['{', '}', '%', '$', '_', '&', '#'].includes(name)) {
        push(out, name);
      } else if (name === '\\') {
        push(out, '\n');
      } else if (['begin', 'end'].includes(name)) {
        const [, j] = group(s, i); i = j;   // environments: their content stays
      } else {
        push(out, name);   // unknown command: its name, better than nothing
      }
    } else if (ch === '^' || ch === '_') {
      const [a, j] = group(s, i + 1); i = j;
      const inner = flat(latexToRuns(a)).trim();
      const map = ch === '^' ? SUP : SUB;
      if ([...inner].every(c => map[c] !== undefined)) push(out, [...inner].map(c => map[c]).join(''));
      else push(out, inner, ch === '^' ? 'sup' : 'sub');
    } else if (ch === '{' || ch === '}') {
      i += 1;
    } else if (ch === '&') {
      push(out, '  '); i += 1;   // alignment column
    } else if (ch === "'") {
      push(out, '′'); i += 1;
    } else {
      push(out, ch); i += 1;
    }
  }
  // Tidy spaces (a run's own spaces kept inside scripts).
  const tidy = out.map(r => ({ ...r, text: r.kind === 'norm' ? r.text.replace(/[ \t]+/g, ' ') : r.text.trim() })).filter(r => r.text);
  if (tidy.length) { tidy[0].text = tidy[0].text.replace(/^\s+/, ''); tidy[tidy.length - 1].text = tidy[tidy.length - 1].text.replace(/\s+$/, ''); }
  return tidy.filter(r => r.text);
}

/** One string: small runs written as _x / ^(…) (inline math, plain text). */
export function latexToUnicode(src) {
  return latexToRuns(src).map(r => (r.kind === 'norm' ? r.text : `${r.kind === 'sup' ? '^' : '_'}${wrap(r.text)}`)).join('').replace(/\s+/g, ' ').trim();
}
