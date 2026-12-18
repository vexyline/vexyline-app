/**
 * The code index contract and the steps every language shares — a
 * line-for-line port of rust/vexyline-core/src/model.rs. The two are
 * checked against the same fixtures (tests/fixtures/code-index); change
 * them together. Everything works on UTF-8 BYTES so offsets match the
 * native core exactly.
 */
export const CONTRACT = 2;
export const MAX_SYMBOLS = 5000;
export const MAX_CALLS = 20000;
export const MAX_IMPORTS = 2000;
export const MAX_EXPORTS = 2000;
export const SIG_CHARS = 160;
export const DOC_CHARS = 200;
export const NONE = -1;

/** String → UTF-8 bytes (lone surrogates become U+FFFD, as on the native side). */
export function utf8(str) {
  const s = String(str ?? '');
  const out = new Uint8Array(s.length * 3);
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x80) out[n++] = c;
    else if (c < 0x800) { out[n++] = 0xc0 | (c >> 6); out[n++] = 0x80 | (c & 63); }
    else if (c < 0x10000) { out[n++] = 0xe0 | (c >> 12); out[n++] = 0x80 | ((c >> 6) & 63); out[n++] = 0x80 | (c & 63); }
    else { out[n++] = 0xf0 | (c >> 18); out[n++] = 0x80 | ((c >> 12) & 63); out[n++] = 0x80 | ((c >> 6) & 63); out[n++] = 0x80 | (c & 63); }
  }
  return out.subarray(0, n);
}

/** UTF-8 bytes [s, e) → string. */
export function text(b, s, e) {
  const end = Math.min(e, b.length);
  let out = '';
  let i = Math.min(s, end);
  while (i < end) {
    const c = b[i];
    if (c < 0x80) {
      let j = i;
      while (j < end && b[j] < 0x80 && j - i < 4096) j++;
      out += String.fromCharCode.apply(null, b.subarray(i, j));
      i = j;
      continue;
    }
    let cp; let len;
    if (c >= 0xf0) { cp = c & 7; len = 4; } else if (c >= 0xe0) { cp = c & 15; len = 3; } else if (c >= 0xc0) { cp = c & 31; len = 2; } else { cp = 0xfffd; len = 1; }
    if (len > 1) {
      if (i + len > end) { cp = 0xfffd; len = 1; } else for (let k = 1; k < len; k++) cp = (cp << 6) | (b[i + k] & 63);
    }
    out += String.fromCodePoint(cp);
    i += len;
  }
  return out;
}

const WS = new Set([' ', '\t', '\r', '\n', '\u000b', '\u000c']);
export const isWs = (c) => WS.has(c);

/** Whitespace runs → one space, trimmed, at most `cap` characters ('…' marks a cut). */
export function collapseCap(s, cap) {
  let out = '';
  let pending = false;
  for (const c of String(s)) {
    if (WS.has(c)) pending = out.length > 0;
    else { if (pending) { out += ' '; pending = false; } out += c; }
  }
  const chars = Array.from(out);
  return chars.length > cap ? `${chars.slice(0, cap - 1).join('')}…` : out;
}

const trimStartWs = (l) => { let i = 0; while (i < l.length && WS.has(l[i])) i++; return l.slice(i); };

export function cleanComment(raw) {
  let s = raw;
  if (s.startsWith('/**')) s = s.slice(3); else if (s.startsWith('/*')) s = s.slice(2);
  if (s.endsWith('*/')) s = s.slice(0, -2);
  const parts = s.split('\n').map((line) => {
    const l = trimStartWs(line);
    if (l.startsWith('///')) return l.slice(3);
    if (l.startsWith('//!')) return l.slice(3);
    if (l.startsWith('//')) return l.slice(2);
    if (l.startsWith('*')) return l.slice(1);
    return l;
  });
  return collapseCap(parts.join(' '), DOC_CHARS);
}

export function unquote(raw) {
  const s = String(raw).replace(/^[A-Za-z]+/, '');
  for (const q of ['"""', "'''"]) {
    if (s.length >= 6 && s.startsWith(q) && s.endsWith(q)) return s.slice(3, -3);
  }
  const f = s[0];
  if (s.length >= 2 && (f === '"' || f === "'" || f === '`') && s[s.length - 1] === f) return s.slice(1, -1);
  if (s.length && (f === '"' || f === "'" || f === '`')) return s.slice(1);
  return s;
}

export function firstLine(b, s, e) {
  const end = Math.min(e, b.length);
  let k = s;
  while (k < end && b[k] !== 10) k++;
  return collapseCap(text(b, s, k), SIG_CHARS);
}

/** Bracket partners and the innermost open bracket around each token. */
export function brackets(isOpen, isClose, n) {
  const mates = new Int32Array(n).fill(NONE);
  const encl = new Int32Array(n).fill(NONE);
  const stack = [];
  for (let i = 0; i < n; i++) {
    if (isClose(i)) {
      if (stack.length) { const o = stack.pop(); mates[o] = i; mates[i] = o; }
      encl[i] = stack.length ? stack[stack.length - 1] : NONE;
    } else {
      encl[i] = stack.length ? stack[stack.length - 1] : NONE;
      if (isOpen(i)) stack.push(i);
    }
  }
  return { mates, encl };
}

const partition = (arr, pred) => { let lo = 0; let hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (pred(arr[m])) lo = m + 1; else hi = m; } return lo; };

/** The doc comment directly above a declaration (see model.rs doc_before). */
export function docBefore(b, comments, prevEnd, start, line, rust) {
  const from = partition(comments, c => c.s < prevEnd);
  const to = partition(comments, c => c.s < start);
  if (from >= to) return '';
  const last = comments[to - 1];
  if (last.block) {
    const t = text(b, last.s, last.e);
    return t.startsWith('/**') && t !== '/**/' && last.endLine + 1 >= line ? cleanComment(t) : '';
  }
  const isDocLine = (c) => {
    if (c.block) return false;
    if (!rust) return true;
    return b[c.s] === 47 && b[c.s + 1] === 47 && b[c.s + 2] === 47 && b[c.s + 3] !== 47;
  };
  if (!isDocLine(last) || last.line + 1 < line) return '';
  let k = to - 1;
  while (k > from && isDocLine(comments[k - 1]) && comments[k - 1].line + 1 === comments[k].line) k--;
  const raw = [];
  for (let i = k; i < to; i++) raw.push(text(b, comments[i].s, comments[i].e));
  return cleanComment(raw.join('\n'));
}

/** Ordering, parents, qualified names, enclosing symbols, de-duplication, caps. */
export function finalize(path, language, rustPaths, a) {
  let truncated = false;
  let symbols = a.symbols.slice().sort((x, y) => x.s - y.s);
  let { imports, exports } = a;
  if (symbols.length > MAX_SYMBOLS) { symbols = symbols.slice(0, MAX_SYMBOLS); truncated = true; }
  if (imports.length > MAX_IMPORTS) { imports = imports.slice(0, MAX_IMPORTS); truncated = true; }
  if (exports.length > MAX_EXPORTS) { exports = exports.slice(0, MAX_EXPORTS); truncated = true; }

  for (const ex of exports) {
    if (ex.source != null || !ex.local) continue;
    for (const s of symbols) if (s.name === ex.local && s.kind !== 'method') s.exported = true;
  }

  const n = symbols.length;
  const parents = new Array(n).fill(-1);
  const stack = [];
  for (let i = 0; i < n; i++) {
    const { s, e } = symbols[i];
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (symbols[top].s <= s && e <= symbols[top].e) break;
      stack.pop();
    }
    parents[i] = stack.length ? stack[stack.length - 1] : -1;
    stack.push(i);
  }
  if (rustPaths) {
    for (let i = 0; i < n; i++) {
      const t = symbols[i].implType;
      if (t == null) continue;
      const j = symbols.findIndex(x => x.name === t && x.kind === 'class');
      if (j >= 0) parents[i] = j;
    }
  }
  for (let i = 0; i < n; i++) {
    if (parents[i] >= 0 && symbols[i].kind === 'function' && symbols[parents[i]].kind === 'class') symbols[i].kind = 'method';
  }
  const qualified = [];
  for (let i = 0; i < n; i++) {
    const { name } = symbols[i];
    let q;
    if (rustPaths) {
      if (symbols[i].implType != null) q = `${symbols[i].implType}::${name}`;
      else if (parents[i] >= 0 && parents[i] < i) q = `${qualified[parents[i]]}::${name}`;
      else q = name;
    } else if (parents[i] >= 0 && parents[i] < i) q = `${qualified[parents[i]]}.${name}`;
    else q = name;
    qualified.push(q);
  }

  const calls = [];
  const seen = new Set();
  const open = [];
  let next = 0;
  for (const c of a.calls) {
    while (next < n && symbols[next].s <= c.pos) { open.push(next); next++; }
    while (open.length && !(c.pos < symbols[open[open.length - 1]].e)) open.pop();
    let sym = -1;
    for (let k = open.length - 1; k >= 0; k--) {
      const x = symbols[open[k]];
      if (x.s <= c.pos && c.pos < x.e) { sym = open[k]; break; }
    }
    const key = `${sym}\u0000${c.kind}\u0000${c.receiver}\u0000${c.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (calls.length >= MAX_CALLS) { truncated = true; break; }
    calls.push({ name: c.name, receiver: c.receiver, kind: c.kind, line: c.line, symbol: sym });
  }

  return {
    contract: CONTRACT, path, language,
    symbols: symbols.map((s, i) => ({
      name: s.name, qualified: qualified[i], kind: s.kind, parent: parents[i], line: s.line, endLine: s.endLine,
      fromByte: s.s, toByte: s.e, signature: s.signature, exported: s.exported, doc: s.doc,
    })),
    imports: imports.map(im => ({ source: im.source, kind: im.kind, line: im.line, names: im.names.map(([imported, local]) => ({ imported, local })) })),
    exports: exports.map(ex => ({ name: ex.name, local: ex.local, line: ex.line, source: ex.source ?? null })),
    calls,
    truncated,
  };
}

/** Lexer helpers shared by the analyzers. */
export const idStart = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c >= 0x80;
export const isDigit = (c) => c >= 48 && c <= 57;
