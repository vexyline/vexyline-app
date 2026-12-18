/** Python — port of rust/vexyline-core/src/py.rs (indentation decides ranges). */
import { NONE, SIG_CHARS, DOC_CHARS, text, collapseCap, unquote, brackets, idStart, isDigit } from './model';

const SKIP_CALL = new Set(['if', 'elif', 'while', 'for', 'return', 'not', 'and', 'or', 'in', 'is', 'lambda', 'yield', 'await', 'assert', 'del', 'with', 'except', 'raise', 'print', 'len', 'str', 'int', 'float', 'bool', 'list', 'dict', 'set', 'tuple', 'range', 'enumerate', 'zip', 'isinstance', 'issubclass', 'hasattr', 'getattr', 'setattr', 'super', 'type', 'min', 'max', 'sum', 'sorted', 'reversed', 'map', 'filter', 'any', 'all', 'abs', 'round', 'repr', 'id', 'iter', 'next', 'format', 'vars', 'dir', 'callable', 'hash', 'ord', 'chr', 'bytes', 'bytearray', 'object', 'open']);
const P3 = ['**=', '//=', '>>=', '<<=', '...'];
const P2 = ['->', '==', '!=', '<=', '>=', ':=', '**', '//', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '@='];
const PREFIX = new Set([114, 82, 98, 66, 117, 85, 102, 70]);

const idChar = (c) => idStart(c) || isDigit(c);
const ch = (s) => s.charCodeAt(0);
const at = (b, i) => (i < b.length ? b[i] : 0);

function stringStart(b, i) {
  let j = i;
  while (j < b.length && j < i + 2 && PREFIX.has(b[j])) j++;
  return j < b.length && (b[j] === 34 || b[j] === 39) ? j : -1;
}

function scanString(b, j, st) {
  const n = b.length;
  const q = b[j];
  const triple = j + 2 < n && b[j + 1] === q && b[j + 2] === q;
  let k = triple ? j + 3 : j + 1;
  while (k < n) {
    const c = b[k];
    if (c === 92) { if (k + 1 < n && b[k + 1] === 10) st.line++; k += 2; continue; }
    if (triple) {
      if (c === q && k + 2 < n && b[k + 1] === q && b[k + 2] === q) return k + 3;
      if (c === 10) st.line++;
    } else {
      if (c === q) return k + 1;
      if (c === 10) return k;
    }
    k++;
  }
  return n;
}

function punctLen(b, i) {
  for (const p of P3) if (at(b, i) === ch(p[0]) && at(b, i + 1) === ch(p[1]) && at(b, i + 2) === ch(p[2])) return 3;
  for (const p of P2) if (at(b, i) === ch(p[0]) && at(b, i + 1) === ch(p[1])) return 2;
  return 1;
}

export function lex(b) {
  const n = b.length;
  const toks = [];
  let i = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0;
  const st = { line: 1 };
  let depth = 0;
  let atStart = true;
  let pending = null;
  let curIndent = 0;
  while (i < n) {
    if (atStart) {
      atStart = false;
      let col = 0;
      while (i < n && (b[i] === 32 || b[i] === 9 || b[i] === 12)) { col = b[i] === 9 ? col + 8 - (col % 8) : col + 1; i++; }
      if (i < n && b[i] !== 10 && b[i] !== 13 && b[i] !== 35) pending = col;
      continue;
    }
    const c = b[i];
    if (c === 10) { st.line++; i++; if (depth === 0) atStart = true; continue; }
    if (c === 92 && i + 1 < n && (b[i + 1] === 10 || b[i + 1] === 13)) {
      i++;
      if (b[i] === 13) i++;
      if (i < n && b[i] === 10) i++;
      st.line++;
      continue;
    }
    if (c === 32 || c === 9 || c === 13 || c === 12) { i++; continue; }
    if (c === 35) { while (i < n && b[i] !== 10) i++; continue; }
    const s = i;
    let k; let e;
    const strAt = idStart(c) ? stringStart(b, i) : (c === 34 || c === 39 ? i : -1);
    if (strAt >= 0) { k = 'str'; e = scanString(b, strAt, st); }
    else if (idStart(c)) { let j = i + 1; while (j < n && idChar(b[j])) j++; k = 'id'; e = j; }
    else if (isDigit(c) || (c === 46 && i + 1 < n && isDigit(b[i + 1]))) { let j = i + 1; while (j < n && (idChar(b[j]) || b[j] === 46)) j++; k = 'num'; e = j; }
    else {
      const l = punctLen(b, i);
      if (c === 40 || c === 91 || c === 123) depth++;
      else if (c === 41 || c === 93 || c === 125) depth = Math.max(0, depth - 1);
      k = 'p'; e = i + l;
    }
    const first = pending != null;
    if (pending != null) { curIndent = pending; pending = null; }
    let startLine = st.line;
    if (k === 'str') for (let q = s; q < e; q++) if (b[q] === 10) startLine--;
    toks.push({ k, s, e, line: startLine, first, indent: curIndent, v: k === 'id' || k === 'p' ? text(b, s, e) : null });
    i = e;
  }
  return toks;
}

export function analyze(b) {
  const t = lex(b);
  const n = t.length;
  const s = (i) => text(b, t[i].s, t[i].e);
  const p = (i, v) => i >= 0 && i < n && t[i].k === 'p' && t[i].v === v;
  const id = (i) => i >= 0 && i < n && t[i].k === 'id';
  const kw = (i, v) => id(i) && t[i].v === v;
  const isOpen = (i) => t[i].k === 'p' && (t[i].v === '(' || t[i].v === '[' || t[i].v === '{');
  const isClose = (i) => t[i].k === 'p' && (t[i].v === ')' || t[i].v === ']' || t[i].v === '}');
  const { mates } = brackets(isOpen, isClose, n);
  const mate = (i) => (i >= 0 && i < n && mates[i] !== NONE ? mates[i] : null);
  const le = new Array(n).fill(0);
  let start = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || t[i].first) { for (let k = start; k < i; k++) le[k] = i - 1; start = i; }
  }
  const endLine = (k) => { let l = t[k].line; for (let q = t[k].s; q < t[k].e; q++) if (b[q] === 10) l++; return l; };

  const symbols = [];
  const tops = [];
  const imports = [];
  const declNames = new Set();
  const skips = [];
  const allNames = [];
  let hasAll = false;
  let deco = null;

  for (let i = 0; i < n; i++) {
    if (!t[i].first) continue;
    if (p(i, '@')) { if (deco == null) deco = i; i = le[i]; continue; }
    const d = deco; deco = null;
    const [kwI, head] = kw(i, 'async') && kw(i + 1, 'def') ? [i + 1, i] : [i, i];
    if ((kw(kwI, 'def') || kw(kwI, 'class')) && id(kwI + 1)) {
      const isDef = kw(kwI, 'def');
      let j = kwI + 2;
      let ok = true;
      if (p(j, '[')) { const m = mate(j); if (m != null) j = m + 1; }
      if (p(j, '(')) { const m = mate(j); if (m != null) j = m + 1; else ok = false; } else if (isDef) ok = false;
      const lend = le[kwI];
      let colon = null;
      if (ok) {
        let k = j;
        while (k <= lend) {
          if (p(k, ':')) { colon = k; break; }
          if (isOpen(k)) { const m = mate(k); if (m == null) break; k = m + 1; continue; }
          k++;
        }
      }
      if (colon != null) {
        const c = colon;
        const { indent } = t[i];
        let end = lend;
        if (c === lend) {
          let m = lend + 1;
          while (m < n && t[m].indent > indent) { end = le[m]; m = le[m] + 1; }
        }
        const from = d ?? head;
        const doc = c + 1 < n && t[c + 1].k === 'str' && (c + 1 <= lend || t[c + 1].first) && le[c + 1] === c + 1
          ? collapseCap(unquote(s(c + 1)), DOC_CHARS) : '';
        declNames.add(kwI + 1);
        symbols.push({
          name: s(kwI + 1), kind: isDef ? 'function' : 'class', s: t[from].s, e: t[end].e, line: t[from].line, endLine: endLine(end),
          signature: collapseCap(text(b, t[head].s, t[c].s), SIG_CHARS), doc, exported: false, implType: null,
        });
        tops.push(indent === 0);
      }
    } else if (kw(i, 'import')) {
      let k = i + 1;
      const lend = le[i];
      while (k <= lend && id(k)) {
        let src = s(k);
        const firstSeg = src;
        k++;
        while (p(k, '.') && id(k + 1)) { src += `.${s(k + 1)}`; k += 2; }
        let local = firstSeg;
        if (kw(k, 'as') && id(k + 1)) { local = s(k + 1); k += 2; }
        imports.push({ source: src, kind: 'static', line: t[i].line, names: [['*', local]] });
        if (p(k, ',')) k++; else break;
      }
      skips.push([i, lend]);
    } else if (kw(i, 'from')) {
      const lend = le[i];
      let k = i + 1;
      let src = '';
      while (p(k, '.') || p(k, '...')) { src += s(k); k++; }
      if (id(k) && !kw(k, 'import')) {
        src += s(k); k++;
        while (p(k, '.') && id(k + 1)) { src += `.${s(k + 1)}`; k += 2; }
      }
      if (kw(k, 'import')) {
        k++;
        const names = [];
        if (p(k, '*')) names.push(['*', '*']);
        else {
          if (p(k, '(')) k++;
          while (k <= lend && id(k)) {
            const name = s(k);
            k++;
            let local = name;
            if (kw(k, 'as') && id(k + 1)) { local = s(k + 1); k += 2; }
            names.push([name, local]);
            if (p(k, ',')) k++; else break;
          }
        }
        imports.push({ source: src, kind: 'static', line: t[i].line, names });
      }
      skips.push([i, lend]);
    } else if (t[i].indent === 0 && id(i) && (p(i + 1, '=') || p(i + 1, '+=') || p(i + 1, ':'))) {
      const lend = le[i];
      if (kw(i, '__all__')) {
        hasAll = true;
        for (let k = i + 1; k <= lend; k++) if (t[k].k === 'str') allNames.push(unquote(s(k)));
      } else {
        let hasEq = p(i + 1, '=');
        if (!hasEq && p(i + 1, ':')) for (let k = i + 2; k <= lend; k++) if (p(k, '=')) { hasEq = true; break; }
        if (hasEq) {
          declNames.add(i);
          symbols.push({
            name: s(i), kind: 'variable', s: t[i].s, e: t[lend].e, line: t[i].line, endLine: endLine(lend),
            signature: collapseCap(text(b, t[i].s, t[lend].e), SIG_CHARS), doc: '', exported: false, implType: null,
          });
          tops.push(true);
        }
      }
    }
  }

  const exports = [];
  if (hasAll) {
    for (const nm of allNames) exports.push({ name: nm, local: nm, line: 0, source: null });
    for (const e of exports) { const sym = symbols.find(x => x.name === e.local); if (sym) e.line = sym.line; }
  } else {
    symbols.forEach((sym, k) => {
      if (tops[k] && !sym.name.startsWith('_')) { sym.exported = true; exports.push({ name: sym.name, local: sym.name, line: sym.line, source: null }); }
    });
  }

  const known = new Set();
  for (const im of imports) for (const [, l] of im.names) if (l !== '*') known.add(l);
  for (const sy of symbols) known.add(sy.name);

  const calls = [];
  let sk = 0;
  for (let i = 0; i < n; i++) {
    while (sk < skips.length && skips[sk][1] < i) sk++;
    if (sk < skips.length && skips[sk][0] <= i && i <= skips[sk][1]) continue;
    if (t[i].k !== 'id' || declNames.has(i)) continue;
    const name = t[i].v;
    const pos = t[i].s; const { line } = t[i];
    if (i > 0 && p(i - 1, '.')) {
      const recv = i >= 2 && id(i - 2) ? s(i - 2) : '';
      if (p(i + 1, '(')) calls.push({ name, receiver: recv, kind: 'call', pos, line });
      else if (recv && known.has(recv)) calls.push({ name, receiver: recv, kind: 'ref', pos, line });
      continue;
    }
    if (i > 0 && p(i - 1, '@')) { calls.push({ name, receiver: '', kind: 'call', pos, line }); continue; }
    if (p(i + 1, '(')) {
      if (SKIP_CALL.has(name)) continue;
      calls.push({ name, receiver: '', kind: 'call', pos, line });
    } else if (known.has(name)) {
      if (p(i + 1, '=') && i > 0 && (p(i - 1, '(') || p(i - 1, ','))) continue;
      calls.push({ name, receiver: '', kind: 'ref', pos, line });
    }
  }
  return { symbols, imports, exports, calls };
}
