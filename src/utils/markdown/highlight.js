/**
 * Small syntax highlighter: code → [{ text, kind }] with kinds comment,
 * string, number, keyword, func, plain. JS/TS, Python, Rust, JSON, shell; any
 * other language gets comments/strings/numbers. Past MAX chars it returns one
 * plain token (a huge block stays fast).
 */
const MAX = 20000;
const KW = {
  js: 'const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this super null undefined true false void delete yield static get set',
  py: 'def return if elif else for while in not and or is None True False class import from as with try except finally raise lambda pass break continue yield async await global nonlocal assert del',
  rs: 'fn let mut pub impl struct enum trait use mod match if else loop while for in return self Self super crate as where move ref dyn async await const static type true false unsafe extern Some None Ok Err',
  sh: 'if then else elif fi for while do done case esac function in echo export local return exit cd sudo',
  json: 'true false null',
};
const ALIAS = { javascript: 'js', jsx: 'js', ts: 'js', tsx: 'js', typescript: 'js', python: 'py', rust: 'rs', bash: 'sh', shell: 'sh', zsh: 'sh', sh: 'sh', json: 'json', js: 'js', py: 'py', rs: 'rs' };

export function tokenize(code, lang = '') {
  const src = String(code || '');
  if (src.length > MAX) return [{ text: src, kind: 'plain' }];
  const L = ALIAS[String(lang).toLowerCase()] || null;
  const kw = new Set((KW[L] || '').split(' ').filter(Boolean));
  const lineComment = L === 'py' || L === 'sh' ? '#' : L ? '//' : null;
  const out = [];
  const push = (text, kind) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text; else out.push({ text, kind });
  };
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    let m;
    if (lineComment && rest.startsWith(lineComment)) { const e = src.indexOf('\n', i); const end = e < 0 ? src.length : e; push(src.slice(i, end), 'comment'); i = end; continue; }
    if (L && L !== 'py' && L !== 'sh' && rest.startsWith('/*')) { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; push(src.slice(i, end), 'comment'); i = end; continue; }
    if ((m = /^("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)/.exec(rest))) { push(m[0], 'string'); i += m[0].length; continue; }
    if ((m = /^\d[\d_.]*(?:e[+-]?\d+)?[a-z]*/i.exec(rest)) && !/[\w$]/.test(src[i - 1] || '')) { push(m[0], 'number'); i += m[0].length; continue; }
    if ((m = /^[A-Za-z_$][\w$]*/.exec(rest))) {
      const w = m[0];
      const next = src.slice(i + w.length).match(/^\s*\(/);
      push(w, kw.has(w) ? 'keyword' : next ? 'func' : 'plain');
      i += w.length; continue;
    }
    push(src[i], 'plain'); i += 1;
  }
  return out;
}
