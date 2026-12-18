/** Rust — port of rust/vexyline-core/src/rs.rs (impl/trait methods, use trees, macros). */
import { NONE, SIG_CHARS, text, collapseCap, brackets, docBefore, idStart, isDigit } from './model';

const SKIP_CALL = new Set(['if', 'while', 'match', 'for', 'loop', 'return', 'fn', 'Some', 'Ok', 'Err', 'move', 'in', 'as', 'unsafe', 'where', 'impl', 'dyn']);
const STD_MACROS = new Set(['println', 'print', 'eprintln', 'eprint', 'format', 'vec', 'assert', 'assert_eq', 'assert_ne', 'debug_assert', 'debug_assert_eq', 'debug_assert_ne', 'panic', 'write', 'writeln', 'todo', 'unimplemented', 'unreachable', 'matches', 'include_str', 'include_bytes', 'concat', 'stringify', 'env', 'cfg', 'dbg', 'format_args', 'line', 'file', 'column', 'module_path', 'macro_rules']);
const ITEM_MODS = new Set(['pub', 'const', 'async', 'unsafe', 'extern', 'default']);
const P3 = ['..=', '...'];
const P2 = ['::', '->', '=>', '==', '!=', '<=', '>=', '&&', '||', '..', '+=', '-=', '*=', '/=', '%=', '^=', '&=', '|='];

const idChar = (c) => idStart(c) || isDigit(c);
const utf8Len = (c) => (c < 0x80 ? 1 : c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : 2);
const ch = (s) => s.charCodeAt(0);
const at = (b, i) => (i < b.length ? b[i] : 0);

function scanQuoted(b, k0, st) {
  const n = b.length;
  let k = k0 + 1;
  while (k < n) {
    const c = b[k];
    if (c === 92) { if (k + 1 < n && b[k + 1] === 10) st.line++; k += 2; continue; }
    if (c === 10) st.line++;
    if (c === 34) return k + 1;
    k++;
  }
  return n;
}

function rawString(b, i, st) {
  const n = b.length;
  let j = i;
  if (b[j] === 98) j++;
  if (j >= n || b[j] !== 114) return -1;
  j++;
  let hashes = 0;
  while (j < n && b[j] === 35) { hashes++; j++; }
  if (j >= n || b[j] !== 34) return -1;
  j++;
  while (j < n) {
    if (b[j] === 10) st.line++;
    if (b[j] === 34) {
      let ok = true;
      for (let h = 0; h < hashes; h++) if (!(j + 1 + h < n && b[j + 1 + h] === 35)) { ok = false; break; }
      if (ok) return j + 1 + hashes;
    }
    j++;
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
  const comments = [];
  let i = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0;
  const st = { line: 1 };
  const push = (k, s, e, line) => toks.push({ k, s, e, line, v: k === 'id' || k === 'p' ? text(b, s, e) : null });
  while (i < n) {
    const c = b[i];
    if (c === 10) { st.line++; i++; continue; }
    if (c === 32 || c === 9 || c === 13 || c === 11 || c === 12) { i++; continue; }
    if (c === 47 && i + 1 < n && b[i + 1] === 47) {
      const s = i;
      while (i < n && b[i] !== 10) i++;
      comments.push({ s, e: i, line: st.line, endLine: st.line, block: false });
      continue;
    }
    if (c === 47 && i + 1 < n && b[i + 1] === 42) {
      const s = i; const sl = st.line;
      let depth = 0;
      while (i < n) {
        if (b[i] === 47 && i + 1 < n && b[i + 1] === 42) { depth++; i += 2; continue; }
        if (b[i] === 42 && i + 1 < n && b[i + 1] === 47) { depth--; i += 2; if (depth === 0) break; continue; }
        if (b[i] === 10) st.line++;
        i++;
      }
      comments.push({ s, e: Math.min(i, n), line: sl, endLine: st.line, block: true });
      continue;
    }
    const s = i; const sl = st.line;
    if (c === 34) { i = scanQuoted(b, i, st); push('str', s, i, sl); continue; }
    if (c === 98 && i + 1 < n && b[i + 1] === 34) { i = scanQuoted(b, i + 1, st); push('str', s, i, sl); continue; }
    if ((c === 114 || c === 98) && i + 1 < n) {
      const e = rawString(b, i, st);
      if (e >= 0) { i = e; push('str', s, i, sl); continue; }
    }
    if (c === 39 || (c === 98 && i + 1 < n && b[i + 1] === 39)) {
      const q = c === 98 ? i + 1 : i;
      let isChar = false;
      if (q + 1 < n) {
        if (b[q + 1] === 92) isChar = true;
        else { const l = utf8Len(b[q + 1]); isChar = q + 1 + l < n && b[q + 1 + l] === 39; }
      }
      if (isChar) {
        let k = q + 1;
        while (k < n && b[k] !== 39 && b[k] !== 10) { if (b[k] === 92) k++; k++; }
        i = Math.min(k + 1, n);
        push('str', s, i, sl);
        continue;
      }
      if (c === 39) {
        let k = i + 1;
        while (k < n && idChar(b[k])) k++;
        i = Math.max(k, i + 1);
        push('life', s, i, sl);
        continue;
      }
    }
    if (c === 114 && i + 2 < n && b[i + 1] === 35 && idStart(b[i + 2])) {
      let k = i + 2;
      while (k < n && idChar(b[k])) k++;
      i = k; push('id', s, i, sl); continue;
    }
    if (idStart(c)) {
      let k = i + 1;
      while (k < n && idChar(b[k])) k++;
      i = k; push('id', s, i, sl); continue;
    }
    if (isDigit(c)) {
      let k = i + 1;
      while (k < n && (idChar(b[k]) || (b[k] === 46 && k + 1 < n && isDigit(b[k + 1])))) k++;
      i = k; push('num', s, i, sl); continue;
    }
    const l = punctLen(b, i);
    i += l;
    push('p', s, i, sl);
  }
  return { toks, comments };
}

export function analyze(b) {
  const { toks: t, comments } = lex(b);
  const n = t.length;
  const s = (i) => text(b, t[i].s, t[i].e);
  const p = (i, v) => i >= 0 && i < n && t[i].k === 'p' && t[i].v === v;
  const id = (i) => i >= 0 && i < n && t[i].k === 'id';
  const kw = (i, v) => id(i) && t[i].v === v;
  const kwIn = (i, set) => id(i) && set.has(t[i].v);
  const isOpen = (i) => t[i].k === 'p' && (t[i].v === '(' || t[i].v === '[' || t[i].v === '{');
  const isClose = (i) => t[i].k === 'p' && (t[i].v === ')' || t[i].v === ']' || t[i].v === '}');
  const { mates, encl } = brackets(isOpen, isClose, n);
  const mate = (i) => (i >= 0 && i < n && mates[i] !== NONE ? mates[i] : null);
  const endLine = (k) => { let l = t[k].line; for (let q = t[k].s; q < t[k].e; q++) if (b[q] === 10) l++; return l; };
  const skipAngle = (j) => {
    let depth = 0;
    let k = j;
    while (k < n) {
      if (p(k, '<')) depth++;
      else if (p(k, '>')) { depth--; if (depth <= 0) return k + 1; }
      else if (p(k, ';') || p(k, '{')) return k;
      else if (isOpen(k)) { const m = mate(k); if (m != null) { k = m + 1; continue; } }
      k++;
    }
    return n;
  };
  const itemStart = (i) => {
    let j = i;
    for (;;) {
      if (j > 0 && kwIn(j - 1, ITEM_MODS)) { j--; continue; }
      if (j > 1 && t[j - 1].k === 'str' && kw(j - 2, 'extern')) { j -= 2; continue; }
      if (j > 0 && p(j - 1, ')')) { const m = mate(j - 1); if (m != null && m > 0 && kw(m - 1, 'pub')) { j = m - 1; continue; } }
      break;
    }
    const ms = j;
    while (j > 0 && p(j - 1, ']')) {
      const m = mate(j - 1);
      if (m != null && m > 0 && p(m - 1, '#')) j = m - 1; else break;
    }
    return [j, ms];
  };
  const scanTo = (k0, stops) => {
    let k = k0;
    while (k < n) {
      if (stops.some(x => p(k, x))) return k;
      if (isOpen(k)) { const m = mate(k); if (m == null) return n - 1; k = m + 1; continue; }
      k++;
    }
    return Math.max(0, n - 1);
  };

  const symbols = [];
  const tops = [];
  const imports = [];
  const exports = [];
  const declNames = new Set();
  const skips = [];
  const bodies = new Map();

  const push = (name, kind, i, end, sigEnd, implType) => {
    const [a, m] = itemStart(i);
    let exported = false;
    for (let k = m; k < i; k++) if (kw(k, 'pub')) exported = true;
    const doc = docBefore(b, comments, a > 0 ? t[a - 1].e : 0, t[a].s, t[a].line, true);
    symbols.push({ name, kind, s: t[a].s, e: t[end].e, line: t[a].line, endLine: endLine(end), signature: collapseCap(text(b, t[m].s, sigEnd), SIG_CHARS), doc, exported, implType });
    tops.push(encl[i] === NONE);
  };

  const parseUse = (k0, end, prefix, out) => {
    let k = k0;
    const segs = prefix.slice();
    if (p(k, '::')) k++;
    while (k < end && id(k) && p(k + 1, '::')) { segs.push(s(k)); k += 2; }
    if (k >= end) return end;
    if (p(k, '{')) {
      const m = Math.min(mate(k) ?? end, end);
      let q = k + 1;
      while (q < m) {
        const before = q;
        q = parseUse(q, m, segs, out);
        if (q < m && p(q, ',')) q++;
        if (q === before) q++;
      }
      return m + 1;
    }
    if (p(k, '*')) { out.push([segs.join('::'), '*', '*']); return k + 1; }
    if (id(k)) {
      const name = s(k);
      k++;
      let alias = null;
      if (k < end && kw(k, 'as') && id(k + 1)) { alias = s(k + 1); k += 2; }
      if (name === 'self') out.push([segs.join('::'), '*', alias ?? (segs.length ? segs[segs.length - 1] : '')]);
      else if (!segs.length) out.push([name, '*', alias ?? name]);
      else out.push([segs.join('::'), name, alias ?? name]);
      return k;
    }
    return k + 1;
  };

  for (let i = 0; i < n; i++) {
    if (t[i].k !== 'id') continue;
    const word = t[i].v;
    const prevDot = i > 0 && p(i - 1, '.');
    if (word === 'fn' && !prevDot && id(i + 1)) {
      let j = i + 2;
      if (p(j, '<')) j = skipAngle(j);
      if (p(j, '(')) {
        const close = mate(j);
        if (close != null) {
          const k = scanTo(close + 1, ['{', ';']);
          const end = p(k, '{') ? (mate(k) ?? k) : k;
          const owner = encl[i] !== NONE ? (bodies.get(encl[i]) ?? null) : null;
          declNames.add(i + 1);
          push(s(i + 1), owner != null ? 'method' : 'function', i, end, t[k].s, owner);
        }
      }
    } else if ((word === 'struct' || word === 'enum' || word === 'union' || word === 'trait') && !prevDot && id(i + 1) && (word !== 'union' || p(i + 2, '{') || p(i + 2, '<'))) {
      let j = i + 2;
      if (p(j, '<')) j = skipAngle(j);
      const k = scanTo(j, ['{', ';', '(']);
      let end; let sigEnd;
      if (p(k, '{')) {
        if (word === 'trait') bodies.set(k, s(i + 1));
        end = mate(k) ?? k; sigEnd = t[k].s;
      } else if (p(k, '(')) {
        const m = mate(k) ?? k;
        end = p(m + 1, ';') ? m + 1 : m; sigEnd = t[end].s;
      } else { end = k; sigEnd = t[k].s; }
      declNames.add(i + 1);
      push(s(i + 1), 'class', i, end, sigEnd, null);
    } else if (word === 'impl' && !(i > 0 && (p(i - 1, ':') || p(i - 1, '->') || p(i - 1, '(') || p(i - 1, ',') || p(i - 1, '&') || p(i - 1, '<') || p(i - 1, '=')))) {
      let j = i + 1;
      if (p(j, '<')) j = skipAngle(j);
      const k = scanTo(j, ['{', ';']);
      if (p(k, '{')) {
        let from = j;
        for (let q = j; q < k; q++) if (kw(q, 'for')) { from = q + 1; break; }
        let depth = 0;
        let ty = '';
        for (let q = from; q < k; q++) {
          if (kw(q, 'where')) break;
          if (p(q, '<')) depth++; else if (p(q, '>')) depth--;
          else if (depth === 0 && id(q) && !kw(q, 'dyn') && !kw(q, 'mut')) ty = s(q);
        }
        if (ty) bodies.set(k, ty);
      }
    } else if (word === 'mod' && !prevDot && id(i + 1)) {
      if (p(i + 2, '{')) {
        declNames.add(i + 1);
        push(s(i + 1), 'module', i, mate(i + 2) ?? i + 2, t[i + 2].s, null);
      } else if (p(i + 2, ';')) {
        declNames.add(i + 1);
        push(s(i + 1), 'module', i, i + 2, t[i + 2].s, null);
        imports.push({ source: s(i + 1), kind: 'mod', line: t[i].line, names: [] });
      }
    } else if (word === 'type' && !prevDot && id(i + 1) && (p(i + 2, '=') || p(i + 2, '<'))) {
      const k = scanTo(i + 2, [';']);
      declNames.add(i + 1);
      push(s(i + 1), 'type', i, k, t[k].s, null);
    } else if ((word === 'const' || word === 'static') && !prevDot) {
      let j = i + 1;
      if (kw(j, 'mut')) j++;
      if (id(j) && p(j + 1, ':') && !kw(j, '_')) {
        const k = scanTo(j + 1, [';']);
        declNames.add(j);
        push(s(j), 'variable', i, k, t[k].s, null);
      }
    } else if (word === 'macro_rules' && p(i + 1, '!') && id(i + 2) && (p(i + 3, '{') || p(i + 3, '('))) {
      const m = mate(i + 3) ?? i + 3;
      const end = p(m + 1, ';') ? m + 1 : m;
      declNames.add(i + 2);
      push(s(i + 2), 'macro', i, end, t[i + 3].s, null);
    } else if (word === 'use' && !prevDot) {
      const semi = scanTo(i + 1, [';']);
      const leaves = [];
      parseUse(i + 1, semi, [], leaves);
      const [, m] = itemStart(i);
      let pub = false;
      for (let k = m; k < i; k++) if (kw(k, 'pub')) pub = true;
      const groups = [];
      for (const [src, imp, loc] of leaves) {
        if (pub) exports.push({ name: loc === '*' ? '*' : loc, local: imp, line: t[i].line, source: src });
        const g = groups.find(x => x[0] === src);
        if (g) g[1].push([imp, loc]); else groups.push([src, [[imp, loc]]]);
      }
      for (const [src, names] of groups) imports.push({ source: src, kind: pub ? 'reexport' : 'use', line: t[i].line, names });
      skips.push([i, semi]);
    }
  }

  symbols.forEach((sym, k) => { if (sym.exported && tops[k]) exports.push({ name: sym.name, local: sym.name, line: sym.line, source: null }); });
  const known = new Set();
  for (const im of imports) for (const [, l] of im.names) if (l !== '*') known.add(l);
  for (const sy of symbols) if (sy.kind !== 'method') known.add(sy.name);

  skips.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const calls = [];
  let sk = 0;
  for (let i = 0; i < n; i++) {
    while (sk < skips.length && skips[sk][1] < i) sk++;
    if (sk < skips.length && skips[sk][0] <= i && i <= skips[sk][1]) continue;
    if (t[i].k !== 'id' || declNames.has(i)) continue;
    const name = t[i].v;
    const pos = t[i].s; const { line } = t[i];
    if (p(i + 1, '!') && (p(i + 2, '(') || p(i + 2, '[') || p(i + 2, '{'))) {
      if (!STD_MACROS.has(name)) calls.push({ name, receiver: '', kind: 'macro', pos, line });
      continue;
    }
    const turbofish = p(i + 1, '::') && p(i + 2, '<') && p(skipAngle(i + 2), '(');
    const isCall = p(i + 1, '(') || turbofish;
    if (i > 0 && p(i - 1, '.')) {
      const recv = i >= 2 && id(i - 2) ? s(i - 2) : '';
      if (isCall) calls.push({ name, receiver: recv, kind: 'call', pos, line });
      continue;
    }
    const recv = i >= 2 && p(i - 1, '::') && id(i - 2) ? s(i - 2) : '';
    if (isCall) {
      if (SKIP_CALL.has(name)) continue;
      calls.push({ name, receiver: recv, kind: 'call', pos, line });
    } else if (known.has(name)) {
      if (p(i + 1, ':') && i > 0 && (p(i - 1, '{') || p(i - 1, ','))) continue;
      calls.push({ name, receiver: recv, kind: 'ref', pos, line });
    }
  }
  return { symbols, imports, exports, calls };
}
