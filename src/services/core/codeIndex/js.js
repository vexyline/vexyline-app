/**
 * JavaScript / TypeScript / JSX — port of rust/vexyline-core/src/js.rs.
 * Templates, regex literals and JSX text are lexed so only CODE braces
 * become tokens; ranges then come from real bracket matching.
 */
import {
  NONE, SIG_CHARS, text, collapseCap, unquote, firstLine, brackets, docBefore, idStart, isDigit,
} from './model';

const BEFORE_EXPR = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const SKIP_CALL = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'super', 'import', 'require', 'with', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'await', 'async', 'case', 'yield']);
const MODIFIERS = new Set(['export', 'default', 'async', 'declare', 'abstract']);
const MEMBER_MODS = new Set(['static', 'async', 'get', 'set', 'public', 'private', 'protected', 'readonly', 'override', 'abstract', 'declare']);
const WRAPPERS = new Set(['memo', 'forwardRef', 'useCallback', 'useMemo', 'observer']);
const STMT_KW = new Set(['const', 'let', 'var', 'function', 'class', 'export', 'import', 'return', 'if', 'for', 'while', 'switch', 'throw', 'try']);
const BINARY_KW = new Set(['in', 'instanceof', 'of', 'as', 'satisfies']);
const P3 = ['===', '!==', '...', '&&=', '||=', '??=', '**='];
const P2 = ['=>', '==', '!=', '<=', '>=', '&&', '||', '??', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**'];

const idChar = (c) => idStart(c) || isDigit(c);
const ch = (s) => s.charCodeAt(0);

function skipString(b, i0, q, st) {
  const n = b.length;
  let i = i0 + 1;
  while (i < n) {
    const c = b[i];
    if (c === 92) { if (i + 1 < n && b[i + 1] === 10) st.line++; i += 2; continue; }
    if (c === q) return i + 1;
    if (c === 10) return i;
    i++;
  }
  return n;
}

function scanRegex(b, i) {
  const n = b.length;
  let j = i + 1;
  let cls = false;
  while (j < n) {
    const c = b[j];
    if (c === 10) return -1;
    if (c === 92) { j += 2; continue; }
    if (cls) { if (c === 93) cls = false; } else if (c === 91) cls = true;
    else if (c === 47) { j++; while (j < n && idChar(b[j])) j++; return j; }
    j++;
  }
  return -1;
}

const at = (b, i) => (i < b.length ? b[i] : 0);
function punctLen(b, i) {
  for (const p of P3) if (at(b, i) === ch(p[0]) && at(b, i + 1) === ch(p[1]) && at(b, i + 2) === ch(p[2])) return 3;
  if (at(b, i) === 63 && at(b, i + 1) === 46) return isDigit(at(b, i + 2)) ? 1 : 2;
  for (const p of P2) if (at(b, i) === ch(p[0]) && at(b, i + 1) === ch(p[1])) return 2;
  return 1;
}

export function lex(b, jsx) {
  const n = b.length;
  const toks = [];
  const comments = [];
  // modes: { m: 'code', braces, kind } | { m: 'tpl' } | { m: 'tag' } | { m: 'kids' }
  const modes = [{ m: 'code', braces: 0, kind: 0 }];
  let i = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0;
  const st = { line: 1 };
  let nl = false;
  const push = (k, s, e) => { toks.push({ k, s, e, line: st.line, nl, v: k === 'id' || k === 'p' || k === 'jsx' ? text(b, s, e) : null }); nl = false; };
  const jsxDone = () => { if (modes[modes.length - 1]?.m === 'code') toks.push({ k: 'jsxend', s: i, e: i, line: st.line, nl: false, v: null }); };
  const jsxOpen = (i0) => {
    let j = i0 + 1;
    const s = j;
    while (j < n && (idChar(b[j]) || b[j] === 46 || b[j] === 45 || b[j] === 58)) j++;
    toks.push({ k: 'jsx', s, e: j, line: st.line, nl: false, v: text(b, s, j) });
    return j;
  };
  const regexOk = () => {
    const t = toks[toks.length - 1];
    if (!t) return true;
    if (t.k === 'p') return t.v !== ')' && t.v !== ']' && t.v !== '}';
    if (t.k === 'id') return BEFORE_EXPR.has(t.v);
    return false;
  };
  while (i < n) {
    const mode = modes[modes.length - 1] || { m: 'code', braces: 0, kind: 0 };
    const c = b[i];
    if (mode.m === 'tpl') {
      if (c === 96) { push('str', i, i + 1); i++; modes.pop(); }
      else if (c === 92) { if (i + 1 < n && b[i + 1] === 10) st.line++; i += 2; }
      else if (c === 36 && i + 1 < n && b[i + 1] === 123) { modes.push({ m: 'code', braces: 0, kind: 1 }); i += 2; }
      else { if (c === 10) st.line++; i++; }
      continue;
    }
    if (mode.m === 'tag') {
      if (c === 10) { st.line++; i++; }
      else if (c === 47 && i + 1 < n && b[i + 1] === 62) { i += 2; modes.pop(); jsxDone(); }
      else if (c === 62) { i++; modes[modes.length - 1] = { m: 'kids' }; }
      else if (c === 123) { i++; modes.push({ m: 'code', braces: 0, kind: 2 }); }
      else if (c === 34 || c === 39) i = skipString(b, i, c, st);
      else i++;
      continue;
    }
    if (mode.m === 'kids') {
      if (c === 10) { st.line++; i++; }
      else if (c === 123) { i++; modes.push({ m: 'code', braces: 0, kind: 2 }); }
      else if (c === 60 && i + 1 < n && b[i + 1] === 47) {
        i += 2;
        while (i < n && b[i] !== 62) { if (b[i] === 10) st.line++; i++; }
        i = Math.min(i + 1, n);
        modes.pop();
        jsxDone();
      } else if (c === 60 && i + 1 < n && (idStart(b[i + 1]) || b[i + 1] === 62)) {
        i = jsxOpen(i);
        modes.push({ m: 'tag' });
      } else i++;
      continue;
    }
    // code
    if (c === 10) { st.line++; nl = true; i++; continue; }
    if (c === 32 || c === 9 || c === 13 || c === 11 || c === 12) { i++; continue; }
    if (c === 47 && i + 1 < n && b[i + 1] === 47) {
      const s = i;
      while (i < n && b[i] !== 10) i++;
      comments.push({ s, e: i, line: st.line, endLine: st.line, block: false });
      continue;
    }
    if (c === 47 && i + 1 < n && b[i + 1] === 42) {
      const s = i; const sl = st.line;
      i += 2;
      while (i < n && !(b[i] === 42 && i + 1 < n && b[i + 1] === 47)) { if (b[i] === 10) { st.line++; nl = true; } i++; }
      i = Math.min(i + 2, n);
      comments.push({ s, e: i, line: sl, endLine: st.line, block: true });
      continue;
    }
    const okExpr = regexOk();
    if (c === 47) {
      if (okExpr) { const e = scanRegex(b, i); if (e >= 0) { push('re', i, e); i = e; continue; } }
      const l = punctLen(b, i); push('p', i, i + l); i += l; continue;
    }
    if (c === 34 || c === 39) { const s = i; i = skipString(b, i, c, st); push('str', s, i); continue; }
    if (c === 96) { push('str', i, i + 1); i++; modes.push({ m: 'tpl' }); continue; }
    if (isDigit(c) || (c === 46 && i + 1 < n && isDigit(b[i + 1]))) {
      const s = i; i++;
      while (i < n && (idChar(b[i]) || b[i] === 46)) i++;
      push('num', s, i); continue;
    }
    if (idStart(c) || (c === 35 && i + 1 < n && idStart(b[i + 1]))) {
      const s = i; i++;
      while (i < n && idChar(b[i])) i++;
      push('id', s, i); continue;
    }
    if (c === 123) { modes[modes.length - 1] = { ...mode, braces: mode.braces + 1 }; push('p', i, i + 1); i++; continue; }
    if (c === 125) {
      if (mode.braces === 0 && mode.kind !== 0) { modes.pop(); i++; continue; }
      modes[modes.length - 1] = { ...mode, braces: Math.max(0, mode.braces - 1) };
      push('p', i, i + 1); i++; continue;
    }
    if (c === 60 && jsx && okExpr && i + 1 < n && (idStart(b[i + 1]) || b[i + 1] === 62)) {
      i = jsxOpen(i);
      nl = false;
      modes.push({ m: 'tag' });
      continue;
    }
    const l = punctLen(b, i); push('p', i, i + l); i += l;
  }
  return { toks, comments };
}

export function analyze(b, ts, jsx) {
  const { toks: t, comments } = lex(b, jsx);
  const n = t.length;
  const { mates, encl } = brackets(
    i => t[i].k === 'p' && (t[i].v === '(' || t[i].v === '[' || t[i].v === '{'),
    i => t[i].k === 'p' && (t[i].v === ')' || t[i].v === ']' || t[i].v === '}'), n);
  const s = (i) => text(b, t[i].s, t[i].e);
  const p = (i, v) => i >= 0 && i < n && t[i].k === 'p' && t[i].v === v;
  const id = (i) => i >= 0 && i < n && t[i].k === 'id';
  const kw = (i, v) => id(i) && t[i].v === v;
  const kwIn = (i, set) => id(i) && set.has(t[i].v);
  const isStr = (i) => i >= 0 && i < n && t[i].k === 'str';
  const opener = (i) => p(i, '(') || p(i, '[') || p(i, '{');
  const mate = (i) => (i >= 0 && i < n && mates[i] !== NONE ? mates[i] : null);

  const findBody = (k0) => {
    let k = k0; const limit = k0 + 64;
    while (k < n && k < limit) {
      if (p(k, '{')) return k;
      if (p(k, ';') || p(k, '=>') || p(k, '}')) return null;
      if (p(k, '(') || p(k, '[')) { const m = mate(k); if (m == null) return null; k = m + 1; continue; }
      k++;
    }
    return null;
  };
  const findBrace = (k0, limit) => {
    let k = k0; const end = k0 + limit;
    while (k < n && k < end) {
      if (p(k, '{')) return k;
      if (p(k, ';')) return null;
      if (p(k, '(') || p(k, '[')) { const m = mate(k); if (m == null) return null; k = m + 1; continue; }
      k++;
    }
    return null;
  };
  const exprEndTok = (i) => {
    const k = t[i].k;
    if (k === 'id' || k === 'num' || k === 'str' || k === 're' || k === 'jsxend') return true;
    if (k === 'p') return p(i, ')') || p(i, ']') || p(i, '}');
    return false;
  };
  const stmtEnd = (from) => {
    let k = from;
    while (k < n) {
      if (opener(k)) { const m = mate(k); if (m == null) return n - 1; k = m + 1; continue; }
      if (p(k, ';')) return k;
      if (p(k, ')') || p(k, ']') || p(k, '}') || p(k, ',')) return Math.max(k > 0 ? k - 1 : 0, Math.min(from, k));
      if (k > from && t[k].nl && exprEndTok(k - 1)) {
        const kk = t[k].k;
        const starts = kk === 'id' ? !BINARY_KW.has(t[k].v) : (kk === 'str' || kk === 'num' || kk === 're' || kk === 'jsx');
        if (starts || kwIn(k, STMT_KW)) return k - 1;
      }
      k++;
    }
    return Math.max(0, n - 1);
  };
  const declStart = (i) => { let j = i; while (j > 0 && kwIn(j - 1, MODIFIERS)) j--; return j; };
  const skipAngle = (j) => {
    let depth = 0;
    for (let k = j; k < n && k < j + 40; k++) {
      if (p(k, '<')) depth++;
      else if (p(k, '>')) { depth--; if (depth <= 0) return k + 1; }
      else if (p(k, '>=') || p(k, ';') || p(k, '{')) return j;
    }
    return j;
  };
  const arrowAt = (v) => {
    let a = v;
    if (kw(a, 'async') && (p(a + 1, '(') || (id(a + 1) && p(a + 2, '=>')))) a++;
    if (p(a, '<')) { const after = skipAngle(a); if (after === a) return null; a = after; }
    if (p(a, '(')) {
      const m = mate(a); if (m == null) return null;
      let after = m + 1;
      if (p(after, ':')) {
        let k = after + 1;
        while (k < n && k < after + 30 && !p(k, '=>')) {
          if (p(k, '{') || p(k, ';')) return null;
          if (opener(k)) { const mm = mate(k); if (mm == null) return null; k = mm + 1; continue; }
          k++;
        }
        after = k;
      }
      return p(after, '=>') ? after : null;
    }
    if (id(a) && p(a + 1, '=>')) return a + 1;
    return null;
  };
  const lineOfLast = (k) => { let line = t[k].line; for (let q = t[k].s; q < t[k].e; q++) if (b[q] === 10) line++; return line; };
  const stmtStart = (i) => i === 0 || t[i].nl || p(i - 1, ';') || p(i - 1, '{') || p(i - 1, '}') || kwIn(i - 1, new Set(['export', 'declare']));

  const symbols = [];
  const imports = [];
  const exports = [];
  const declNames = new Set();
  const classBodies = new Set();
  const skips = [];

  const docOf = (start) => docBefore(b, comments, start > 0 ? t[start - 1].e : 0, t[start].s, t[start].line, false);
  const add = (name, kind, start, end, signature, exported, isDefault) => {
    if (exported) exports.push({ name: isDefault ? 'default' : name, local: name, line: t[start].line, source: null });
    symbols.push({ name, kind, s: t[start].s, e: t[end].e, line: t[start].line, endLine: lineOfLast(end), signature, doc: docOf(start), exported, implType: null });
  };
  const mods = (start, i) => {
    let exported = false; let isDefault = false;
    for (let k = start; k < i; k++) { if (kw(k, 'export')) exported = true; if (kw(k, 'default')) isDefault = true; }
    return [exported, isDefault];
  };
  const sig = (from, to) => collapseCap(text(b, from, to), SIG_CHARS);

  for (let i = 0; i < n; i++) {
    if (t[i].k !== 'id') continue;
    const prevDot = i > 0 && (p(i - 1, '.') || p(i - 1, '?.'));
    const word = t[i].v;

    const inClass = encl[i] !== NONE && classBodies.has(encl[i]);
    if (inClass && !prevDot && (p(i - 1, '{') || p(i - 1, ';') || p(i - 1, '}') || t[i].nl)) {
      let j = i;
      while (kwIn(j, MEMBER_MODS) && !(p(j + 1, '(') || p(j + 1, '=') || p(j + 1, ';') || p(j + 1, ':'))) j++;
      if (p(j, '*')) j++;
      if (id(j) || isStr(j)) {
        const name = isStr(j) ? unquote(s(j)) : s(j);
        let k = j + 1;
        if (p(k, '<')) k = skipAngle(k);
        if (p(k, '(')) {
          const close = mate(k);
          const body = close != null ? findBody(close + 1) : null;
          const end = body != null ? mate(body) : null;
          if (end != null) { declNames.add(j); add(name, 'method', i, end, sig(t[i].s, t[body].s), false, false); }
        } else if (p(k, '=') || p(k, ':')) {
          let v = k;
          if (p(v, ':')) while (v < n && v < k + 30 && !p(v, '=') && !p(v, ';')) v++;
          if (p(v, '=')) {
            const arrow = arrowAt(v + 1);
            if (arrow != null) {
              const end = p(arrow + 1, '{') ? mate(arrow + 1) : stmtEnd(arrow + 1);
              if (end != null) { declNames.add(j); add(name, 'method', i, end, sig(t[i].s, t[arrow].e), false, false); }
            }
          }
        }
      }
    }

    if (word === 'function' && !prevDot && !(i > 0 && p(i - 1, '='))) {
      let j = i + 1;
      if (p(j, '*')) j++;
      let nameTok = null;
      if (id(j)) { nameTok = j; j++; }
      if (p(j, '(')) {
        const close = mate(j);
        const body = close != null ? findBody(close + 1) : null;
        if (body != null) {
          const start = declStart(i);
          const [exported, isDefault] = mods(start, i);
          const name = nameTok != null ? s(nameTok) : (isDefault ? 'default' : null);
          const end = mate(body);
          if (name != null && end != null) {
            if (nameTok != null) declNames.add(nameTok);
            add(name, 'function', start, end, sig(t[start].s, t[body].s), exported, isDefault);
          }
        }
      }
    } else if (word === 'class' && !prevDot && !(i > 0 && p(i - 1, '='))) {
      let j = i + 1;
      let nameTok = null;
      if (id(j) && !kw(j, 'extends') && !kw(j, 'implements')) { nameTok = j; j++; }
      const body = findBrace(j, 200);
      if (body != null) {
        const start = declStart(i);
        const [exported, isDefault] = mods(start, i);
        const name = nameTok != null ? s(nameTok) : (isDefault ? 'default' : null);
        const end = mate(body);
        if (name != null && end != null) {
          if (nameTok != null) declNames.add(nameTok);
          classBodies.add(body);
          add(name, 'class', start, end, sig(t[start].s, t[body].s), exported, isDefault);
        }
      }
    } else if ((word === 'const' || word === 'let' || word === 'var') && !prevDot && id(i + 1)) {
      const nameT = i + 1;
      let k = i + 2;
      if (p(k, ':')) {
        while (k < n && k < i + 40 && !p(k, '=') && !p(k, ';')) {
          if (opener(k)) { const m = mate(k); if (m == null) break; k = m + 1; continue; }
          k++;
        }
      }
      if (p(k, '=')) {
        declNames.add(nameT);
        const v = k + 1;
        const start = declStart(i);
        const [exported] = mods(start, i);
        const name = s(nameT);
        const top = encl[i] === NONE;
        let done = false;
        const arrow = arrowAt(v);
        if (arrow != null) {
          const end = p(arrow + 1, '{') ? mate(arrow + 1) : stmtEnd(arrow + 1);
          if (end != null) add(name, 'function', start, end, sig(t[start].s, t[arrow].e), exported, false);
          done = true;
        }
        if (!done) {
          let a = v;
          if (kw(a, 'async')) a++;
          if (kw(a, 'function')) {
            let j = a + 1;
            if (p(j, '*')) j++;
            if (id(j)) { declNames.add(j); j++; }
            if (p(j, '(')) {
              const close = mate(j);
              const body = close != null ? findBody(close + 1) : null;
              const end = body != null ? mate(body) : null;
              if (end != null) add(name, 'function', start, end, sig(t[start].s, t[body].s), exported, false);
            }
            done = true;
          }
        }
        if (!done && kw(v, 'class')) {
          const body = findBrace(v + 1, 200);
          const end = body != null ? mate(body) : null;
          if (end != null) { classBodies.add(body); add(name, 'class', start, end, sig(t[start].s, t[body].s), exported, false); }
          done = true;
        }
        if (!done) {
          let a = v;
          while (id(a) && p(a + 1, '.') && id(a + 2)) a += 2;
          if (kwIn(a, WRAPPERS) && p(a + 1, '(')) {
            const end = mate(a + 1);
            if (end != null) add(name, 'function', start, end, firstLine(b, t[start].s, t[end].e), exported, false);
            done = true;
          }
        }
        if (!done && top && !(kw(v, 'require') && p(v + 1, '('))) {
          const end = stmtEnd(v);
          add(name, 'variable', start, end, firstLine(b, t[start].s, t[end].e), exported, false);
        }
      }
    } else if ((word === 'interface' || word === 'enum') && ts && id(i + 1) && stmtStart(i)) {
      const body = findBrace(i + 2, 100);
      const end = body != null ? mate(body) : null;
      if (end != null) {
        const start = declStart(i);
        const [exported] = mods(start, i);
        declNames.add(i + 1);
        add(s(i + 1), 'type', start, end, sig(t[start].s, t[body].s), exported, false);
      }
    } else if (word === 'type' && ts && id(i + 1) && (p(i + 2, '=') || p(i + 2, '<')) && stmtStart(i)) {
      const start = declStart(i);
      const [exported] = mods(start, i);
      const end = stmtEnd(i + 2);
      declNames.add(i + 1);
      add(s(i + 1), 'type', start, end, firstLine(b, t[start].s, t[end].e), exported, false);
    } else if (word === 'import' && !prevDot) {
      if (p(i + 1, '(')) {
        if (isStr(i + 2) && p(i + 3, ')')) imports.push({ source: unquote(s(i + 2)), kind: 'dynamic', line: t[i].line, names: [] });
      } else if (!p(i + 1, '.')) {
        let j = i + 1;
        const names = [];
        if (kw(j, 'type') && (p(j + 1, '{') || (id(j + 1) && !kw(j + 1, 'from')) || p(j + 1, '*'))) j++;
        let source = null;
        while (j < n && j < i + 400) {
          if (isStr(j)) { source = j; break; }
          if (p(j, '{')) {
            const m = mate(j);
            if (m == null) break;
            let k = j + 1;
            while (k < m) {
              if (kw(k, 'type') && (id(k + 1) || isStr(k + 1))) k++;
              if (!(id(k) || isStr(k))) { k++; continue; }
              const imported = isStr(k) ? unquote(s(k)) : s(k);
              let local;
              if (kw(k + 1, 'as') && k + 2 < m) { local = s(k + 2); k += 3; } else { local = imported; k++; }
              names.push([imported, local]);
              if (p(k, ',')) k++;
            }
            j = m + 1;
            continue;
          }
          if (p(j, '*') && kw(j + 1, 'as') && id(j + 2)) { names.push(['*', s(j + 2)]); j += 3; continue; }
          if (kw(j, 'from')) { j++; continue; }
          if (id(j)) { names.push(['default', s(j)]); j++; continue; }
          if (p(j, ',')) { j++; continue; }
          break;
        }
        if (source != null) {
          imports.push({ source: unquote(s(source)), kind: 'static', line: t[i].line, names });
          skips.push([i, source]);
        }
      }
    } else if (word === 'export' && !prevDot) {
      const { line } = t[i];
      if (p(i + 1, '{')) {
        const m = mate(i + 1);
        if (m != null) {
          const pairs = [];
          let k = i + 2;
          while (k < m) {
            if (!(id(k) || isStr(k))) { k++; continue; }
            const local = isStr(k) ? unquote(s(k)) : s(k);
            let name;
            if (kw(k + 1, 'as') && k + 2 < m) { name = isStr(k + 2) ? unquote(s(k + 2)) : s(k + 2); k += 3; } else { name = local; k++; }
            pairs.push([local, name]);
            if (p(k, ',')) k++;
          }
          if (kw(m + 1, 'from') && isStr(m + 2)) {
            const source = unquote(s(m + 2));
            for (const [l, nm] of pairs) exports.push({ name: nm, local: l, line, source });
            imports.push({ source, kind: 'reexport', line, names: pairs });
            skips.push([i, m + 2]);
          } else {
            for (const [l, nm] of pairs) exports.push({ name: nm, local: l, line, source: null });
            skips.push([i, m]);
          }
        }
      } else if (p(i + 1, '*')) {
        let ns = null; let f = i + 2;
        if (kw(i + 2, 'as')) { ns = isStr(i + 3) ? unquote(s(i + 3)) : s(i + 3); f = i + 4; }
        if (kw(f, 'from') && isStr(f + 1)) {
          const source = unquote(s(f + 1));
          const nsName = ns ?? '*';
          exports.push({ name: nsName, local: '*', line, source });
          imports.push({ source, kind: 'reexport', line, names: [['*', nsName]] });
          skips.push([i, f + 1]);
        }
      } else if (kw(i + 1, 'default')) {
        const k = i + 2;
        if (kwIn(k, new Set(['function', 'class', 'async']))) { /* a declaration */ }
        else if (id(k) && (k + 1 >= n || p(k + 1, ';') || t[k + 1].nl || p(k + 1, '}'))) exports.push({ name: 'default', local: s(k), line, source: null });
        else exports.push({ name: 'default', local: '', line, source: null });
      }
    } else if (word === 'require' && !prevDot && p(i + 1, '(') && isStr(i + 2) && p(i + 3, ')')) {
      const names = [];
      if (i >= 3 && p(i - 1, '=') && id(i - 2) && kwIn(i - 3, new Set(['const', 'let', 'var']))) names.push(['*', s(i - 2)]);
      else if (i >= 2 && p(i - 1, '=') && p(i - 2, '}')) {
        const open = mate(i - 2);
        if (open != null) {
          let k = open + 1;
          while (k < i - 2) {
            if (id(k)) {
              if (p(k + 1, ':') && id(k + 2)) { names.push([s(k), s(k + 2)]); declNames.add(k + 2); k += 3; }
              else { names.push([s(k), s(k)]); declNames.add(k); k++; }
            } else k++;
          }
        }
      }
      imports.push({ source: unquote(s(i + 2)), kind: 'require', line: t[i].line, names });
    } else if ((word === 'module' || word === 'exports') && !prevDot) {
      const { line } = t[i];
      const base = word === 'module' ? (p(i + 1, '.') && kw(i + 2, 'exports') ? i + 3 : null) : i + 1;
      if (base != null) {
        const k = base;
        const shortIdent = (v) => id(v) && (v + 1 >= n || p(v + 1, ';') || t[v + 1].nl);
        if (word === 'module' && p(k, '=')) {
          const v = k + 1;
          if (shortIdent(v)) exports.push({ name: 'default', local: s(v), line, source: null });
          else if (p(v, '{')) {
            const m = mate(v);
            if (m != null) {
              let q = v + 1;
              while (q < m) {
                if (id(q) && (p(q + 1, ',') || q + 1 === m)) { exports.push({ name: s(q), local: s(q), line, source: null }); q += 2; continue; }
                if (id(q) && p(q + 1, ':')) {
                  const local = id(q + 2) && (p(q + 3, ',') || q + 3 === m) ? s(q + 2) : '';
                  exports.push({ name: s(q), local, line, source: null });
                  let r = q + 2;
                  while (r < m && !p(r, ',')) { if (opener(r)) r = mate(r) ?? m; r++; }
                  q = r + 1;
                  continue;
                }
                q++;
              }
            }
          } else exports.push({ name: 'default', local: '', line, source: null });
        } else if (p(k, '.') && id(k + 1) && p(k + 2, '=')) {
          exports.push({ name: s(k + 1), local: shortIdent(k + 3) ? s(k + 3) : '', line, source: null });
        }
      }
    }
  }

  const known = new Set();
  for (const im of imports) for (const [, l] of im.names) if (l !== '*' && l) known.add(l);
  for (const sy of symbols) if (sy.kind !== 'method') known.add(sy.name);

  skips.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const calls = [];
  let sk = 0;
  for (let i = 0; i < n; i++) {
    while (sk < skips.length && skips[sk][1] < i) sk++;
    if (sk < skips.length && skips[sk][0] <= i && i <= skips[sk][1]) continue;
    const tk = t[i];
    if (tk.k === 'jsx') {
      const full = tk.v;
      if (!full) continue;
      const d = full.lastIndexOf('.');
      const receiver = d >= 0 ? full.slice(0, d) : '';
      const name = d >= 0 ? full.slice(d + 1) : full;
      if (!receiver && !(full.charCodeAt(0) >= 65 && full.charCodeAt(0) <= 90)) continue;
      calls.push({ name, receiver, kind: 'jsx', pos: tk.s, line: tk.line });
      continue;
    }
    if (tk.k !== 'id' || declNames.has(i)) continue;
    const name = tk.v;
    if (i > 0 && (p(i - 1, '.') || p(i - 1, '?.'))) {
      const recv = i >= 2 && id(i - 2) ? s(i - 2) : '';
      if (p(i + 1, '(')) calls.push({ name, receiver: recv, kind: 'call', pos: tk.s, line: tk.line });
      else if (recv && known.has(recv)) calls.push({ name, receiver: recv, kind: 'ref', pos: tk.s, line: tk.line });
      continue;
    }
    const afterNew = i > 0 && kw(i - 1, 'new');
    if (i > 0 && (kw(i - 1, 'extends') || kw(i - 1, 'implements'))) {
      calls.push({ name, receiver: '', kind: 'ref', pos: tk.s, line: tk.line });
      continue;
    }
    if (p(i + 1, '(')) {
      if (SKIP_CALL.has(name)) continue;
      if (i > 0 && (p(i - 1, '{') || p(i - 1, ','))) { const m = mate(i + 1); if (m != null && p(m + 1, '{')) continue; }
      calls.push({ name, receiver: '', kind: afterNew ? 'new' : 'call', pos: tk.s, line: tk.line });
    } else if (known.has(name)) {
      if (p(i + 1, ':') && i > 0 && (p(i - 1, '{') || p(i - 1, ','))) continue;
      calls.push({ name, receiver: '', kind: afterNew ? 'new' : 'ref', pos: tk.s, line: tk.line });
    }
  }
  return { symbols, imports, exports, calls };
}
