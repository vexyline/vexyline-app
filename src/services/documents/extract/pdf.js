/**
 * PDF → text, in pure JS (runs on Hermes, no native module, no worker).
 *
 * WHAT IT CLAIMS. PDFs that carry a TEXT LAYER: exported from a word
 * processor, a browser, LaTeX, most report generators. It does NOT claim:
 *   - scanned pages (images of text) → reported as `no_text`: the import
 *     warns that the file needs OCR instead of silently indexing nothing;
 *   - encrypted files → refused with `encrypted`;
 *   - exotic encodings without a ToUnicode map (some CID fonts) → the text
 *     that can be decoded is kept, and a warning says some couldn't.
 *
 * HOW
 *   1. Every "n g obj" in the file is indexed by scanning (not by trusting
 *      the xref table — broken xrefs are common and incremental updates
 *      append; the last definition of a number wins). Compressed object
 *      streams (/Type /ObjStm, PDF 1.5+) are unpacked for objects not
 *      defined directly.
 *   2. Pages are walked from the catalog in reading order, inheriting
 *      /Resources from parent nodes.
 *   3. Each page's content stream is interpreted just enough for text:
 *      BT/ET, Tf, Td/TD/Tm/T*, Tj/TJ/'/", Form XObjects (Do) recursively,
 *      and inline images skipped.
 *   4. Bytes are decoded per font: the ToUnicode CMap when present (bfchar,
 *      bfrange, 1- or 2-byte codes), else the simple-font encoding
 *      (WinAnsi/Standard + /Differences glyph names, which covers LaTeX's
 *      Type 3 fonts).
 *
 * Streams: FlateDecode (with PNG predictors), ASCIIHexDecode, ASCII85Decode.
 * Anything else is skipped — none of the others carry text in practice.
 */
import { unzlibSync, inflateSync } from 'fflate';
import { latin1 } from './text';

// ── Low-level parsing ───────────────────────────────────────────────────────

const WS = new Set([0x00, 0x09, 0x0A, 0x0C, 0x0D, 0x20]);
const DELIM = new Set('()<>[]{}/%'.split('').map(c => c.charCodeAt(0)));
const isWs = (c) => WS.has(c);

class Ref { constructor(num) { this.num = num; } }
class Name { constructor(v) { this.v = v; } }
class Op { constructor(v) { this.v = v; } }

/** A cursor over a latin-1 string. Parses one PDF value at a time. */
class Lexer {
  constructor(str, pos = 0) { this.s = str; this.p = pos; }

  skip() {
    const s = this.s;
    for (;;) {
      const c = s.charCodeAt(this.p);
      if (isWs(c)) { this.p += 1; continue; }
      if (c === 0x25) {   // % comment
        while (this.p < s.length && s[this.p] !== '\n' && s[this.p] !== '\r') this.p += 1;
        continue;
      }
      return;
    }
  }

  literalString() {
    const s = this.s;
    let depth = 1;
    let out = '';
    this.p += 1;
    while (this.p < s.length) {
      const ch = s[this.p++];
      if (ch === '\\') {
        const n = s[this.p++];
        switch (n) {
          case 'n': out += '\n'; break;
          case 'r': out += '\r'; break;
          case 't': out += '\t'; break;
          case 'b': out += '\b'; break;
          case 'f': out += '\f'; break;
          case '(': case ')': case '\\': out += n; break;
          case '\r': if (s[this.p] === '\n') this.p += 1; break;   // line continuation
          case '\n': break;
          default:
            if (n >= '0' && n <= '7') {
              let oct = n;
              while (oct.length < 3 && s[this.p] >= '0' && s[this.p] <= '7') oct += s[this.p++];
              out += String.fromCharCode(parseInt(oct, 8) & 0xFF);
            } else out += n;
        }
      } else if (ch === '(') { depth += 1; out += ch; }
      else if (ch === ')') { depth -= 1; if (!depth) break; out += ch; }
      else out += ch;
    }
    return out;
  }

  hexString() {
    const s = this.s;
    this.p += 1;
    let hex = '';
    while (this.p < s.length && s[this.p] !== '>') {
      const c = s[this.p++];
      if (/[0-9a-fA-F]/.test(c)) hex += c;
    }
    this.p += 1;
    if (hex.length % 2) hex += '0';
    let out = '';
    for (let i = 0; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
    return out;
  }

  name() {
    const s = this.s;
    this.p += 1;
    let out = '';
    while (this.p < s.length) {
      const c = s.charCodeAt(this.p);
      if (isWs(c) || DELIM.has(c)) break;
      if (c === 0x23 && /[0-9a-fA-F]{2}/.test(s.substr(this.p + 1, 2))) {
        out += String.fromCharCode(parseInt(s.substr(this.p + 1, 2), 16));
        this.p += 3;
      } else { out += s[this.p]; this.p += 1; }
    }
    return new Name(out);
  }

  token() {
    const s = this.s;
    const start = this.p;
    while (this.p < s.length) {
      const c = s.charCodeAt(this.p);
      if (isWs(c) || DELIM.has(c)) break;
      this.p += 1;
    }
    if (this.p === start) this.p += 1;   // a stray delimiter: consume it
    return s.slice(start, this.p);
  }

  /** One value. Operators come back as Op (content streams, 'obj', 'R'...). */
  value() {
    this.skip();
    const s = this.s;
    if (this.p >= s.length) return undefined;
    const c = s[this.p];
    if (c === '/') return this.name();
    if (c === '(') return this.literalString();
    if (c === '<') {
      if (s[this.p + 1] === '<') { this.p += 2; return this.dict(); }
      return this.hexString();
    }
    if (c === '[') { this.p += 1; return this.array(); }
    if (c === ']' || c === '>' ) { this.p += (c === '>' && s[this.p + 1] === '>') ? 2 : 1; return new Op(c === ']' ? ']' : '>>'); }
    const t = this.token();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) {
      // "n g R" is a reference: look ahead without committing.
      if (/^\d+$/.test(t)) {
        const save = this.p;
        this.skip();
        const t2 = this.token();
        if (/^\d+$/.test(t2)) {
          this.skip();
          if (s[this.p] === 'R' && (this.p + 1 >= s.length || isWs(s.charCodeAt(this.p + 1)) || DELIM.has(s.charCodeAt(this.p + 1)))) {
            this.p += 1;
            return new Ref(parseInt(t, 10));
          }
        }
        this.p = save;
      }
      return parseFloat(t);
    }
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (t === 'null') return null;
    return new Op(t);
  }

  array() {
    const out = [];
    for (let guard = 0; guard < 1e6; guard++) {
      this.skip();
      if (this.p >= this.s.length) break;
      if (this.s[this.p] === ']') { this.p += 1; break; }
      const v = this.value();
      if (v instanceof Op && v.v === ']') break;
      out.push(v);
    }
    return out;
  }

  dict() {
    const out = {};
    for (let guard = 0; guard < 1e5; guard++) {
      this.skip();
      if (this.p >= this.s.length) break;
      if (this.s.startsWith('>>', this.p)) { this.p += 2; break; }
      const k = this.value();
      if (!(k instanceof Name)) { if (k instanceof Op && k.v === '>>') break; continue; }
      out[k.v] = this.value();
    }
    return out;
  }
}

// ── Streams ─────────────────────────────────────────────────────────────────

function toBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xFF;
  return out;
}

function inflate(bytes) {
  try { return unzlibSync(bytes); } catch { /* bad checksum or raw deflate */ }
  try { return inflateSync(bytes.subarray(2)); } catch { /* raw without header */ }
  return inflateSync(bytes);
}

function unpredict(data, parms) {
  const predictor = parms?.Predictor || 1;
  if (predictor < 10) return data;
  const colors = parms.Colors || 1;
  const bpc = parms.BitsPerComponent || 8;
  const columns = parms.Columns || 1;
  const bpp = Math.max(1, Math.ceil((colors * bpc) / 8));
  const rowLen = Math.ceil((colors * bpc * columns) / 8);
  const rows = Math.floor(data.length / (rowLen + 1));
  const out = new Uint8Array(rows * rowLen);
  let prev = new Uint8Array(rowLen);
  for (let r = 0; r < rows; r++) {
    const type = data[r * (rowLen + 1)];
    const line = data.subarray(r * (rowLen + 1) + 1, (r + 1) * (rowLen + 1));
    const cur = out.subarray(r * rowLen, (r + 1) * rowLen);
    for (let i = 0; i < rowLen; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (type === 1) v += a;
      else if (type === 2) v += b;
      else if (type === 3) v += (a + b) >> 1;
      else if (type === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      cur[i] = v & 0xFF;
    }
    prev = cur;
  }
  return out;
}

function asciiHex(bytes) {
  const s = latin1(bytes).replace(/[^0-9a-fA-F>]/g, '');
  const end = s.indexOf('>');
  const hex = (end >= 0 ? s.slice(0, end) : s);
  const out = new Uint8Array(Math.ceil(hex.length / 2));
  for (let i = 0; i < hex.length; i += 2) out[i / 2] = parseInt((hex.substr(i, 2) + '0').slice(0, 2), 16);
  return out;
}

function ascii85(bytes) {
  const s = latin1(bytes).replace(/\s/g, '').replace(/^<~/, '').replace(/~>.*$/, '');
  const out = [];
  let group = [];
  for (const ch of s) {
    if (ch === 'z' && !group.length) { out.push(0, 0, 0, 0); continue; }
    group.push(ch.charCodeAt(0) - 33);
    if (group.length === 5) {
      let n = 0;
      group.forEach((d) => { n = n * 85 + d; });
      out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      group = [];
    }
  }
  if (group.length) {
    const len = group.length;
    while (group.length < 5) group.push(84);
    let n = 0;
    group.forEach((d) => { n = n * 85 + d; });
    const b = [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    out.push(...b.slice(0, len - 1));
  }
  return Uint8Array.from(out);
}

// ── Fonts ───────────────────────────────────────────────────────────────────

const WIN_ANSI_HIGH = {
  0x80: 0x20AC, 0x82: 0x201A, 0x83: 0x0192, 0x84: 0x201E, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021,
  0x88: 0x02C6, 0x89: 0x2030, 0x8A: 0x0160, 0x8B: 0x2039, 0x8C: 0x0152, 0x8E: 0x017D, 0x91: 0x2018,
  0x92: 0x2019, 0x93: 0x201C, 0x94: 0x201D, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02DC,
  0x99: 0x2122, 0x9A: 0x0161, 0x9B: 0x203A, 0x9C: 0x0153, 0x9E: 0x017E, 0x9F: 0x0178,
};
const winAnsi = (code) => String.fromCharCode(WIN_ANSI_HIGH[code] || code);

/**
 * TeX's OT1 layout, for Type 3 fonts whose glyphs are named by code ("/a97"):
 * pdfTeX's bitmap fonts. Mostly ASCII; ligatures and quotes live in odd slots.
 */
const OT1 = {
  11: 'ff', 12: 'fi', 13: 'fl', 14: 'ffi', 15: 'ffl', 16: '\u0131', 25: '\u00DF', 26: '\u00E6',
  27: '\u0153', 28: '\u00F8', 29: '\u00C6', 30: '\u0152', 31: '\u00D8', 34: '\u201D',
  60: '\u00A1', 62: '\u00BF', 92: '\u201C', 123: '\u2013', 124: '\u2014', 125: '\u02DD', 126: '~',
};
const ot1 = (code) => (OT1[code] !== undefined ? OT1[code] : code >= 32 && code < 127 ? String.fromCharCode(code) : '');

// A compact slice of the Adobe Glyph List: enough for Latin text.
const GLYPHS = {
  space: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&',
  quotesingle: "'", quoteright: '\u2019', quoteleft: '\u2018', parenleft: '(', parenright: ')',
  asterisk: '*', plus: '+', comma: ',', hyphen: '-', minus: '\u2212', period: '.', slash: '/',
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?', at: '@',
  bracketleft: '[', backslash: '\\', bracketright: ']', asciicircum: '^', underscore: '_', grave: '`',
  braceleft: '{', bar: '|', braceright: '}', asciitilde: '~', endash: '\u2013', emdash: '\u2014',
  quotedblleft: '\u201C', quotedblright: '\u201D', quotesinglbase: '\u201A', quotedblbase: '\u201E',
  bullet: '\u2022', ellipsis: '\u2026', dagger: '\u2020', daggerdbl: '\u2021', section: '\u00A7',
  paragraph: '\u00B6', copyright: '\u00A9', registered: '\u00AE', trademark: '\u2122', degree: '\u00B0',
  fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', dotlessi: '\u0131', germandbls: '\u00DF',
  ae: '\u00E6', AE: '\u00C6', oe: '\u0153', OE: '\u0152', oslash: '\u00F8', Oslash: '\u00D8',
  lslash: '\u0142', Lslash: '\u0141', exclamdown: '\u00A1', questiondown: '\u00BF',
  guillemotleft: '\u00AB', guillemotright: '\u00BB', multiply: '\u00D7', divide: '\u00F7',
  Euro: '\u20AC', sterling: '\u00A3', yen: '\u00A5', cent: '\u00A2', nbspace: ' ', periodcentered: '\u00B7',
};
const MARKS = {
  acute: '\u0301', grave: '\u0300', circumflex: '\u0302', dieresis: '\u0308', tilde: '\u0303',
  cedilla: '\u0327', ring: '\u030A', caron: '\u030C', macron: '\u0304', ogonek: '\u0328',
  dotaccent: '\u0307', breve: '\u0306', hungarumlaut: '\u030B',
};

export function glyphToUnicode(name) {
  if (!name) return '';
  if (GLYPHS[name] !== undefined) return GLYPHS[name];
  if (/^[A-Za-z]$/.test(name)) return name;
  let m = /^uni([0-9A-Fa-f]{4})+$/.exec(name);
  if (m) {
    let out = '';
    for (let i = 3; i < name.length; i += 4) out += String.fromCharCode(parseInt(name.substr(i, 4), 16));
    return out;
  }
  m = /^u([0-9A-Fa-f]{4,6})$/.exec(name);
  if (m) return String.fromCodePoint(parseInt(m[1], 16));
  m = /^([A-Za-z])(acute|grave|circumflex|dieresis|tilde|cedilla|ring|caron|macron|ogonek|dotaccent|breve|hungarumlaut)$/.exec(name);
  if (m) {
    const composed = m[1] + MARKS[m[2]];
    try { return composed.normalize('NFC'); } catch { return composed; }
  }
  const base = name.split('.')[0];   // "a.sc", "one.oldstyle"
  if (base !== name) return glyphToUnicode(base);
  return '';
}

function utf16be(str) {
  let out = '';
  for (let i = 0; i + 1 < str.length; i += 2) out += String.fromCharCode((str.charCodeAt(i) << 8) | str.charCodeAt(i + 1));
  if (str.length % 2) out += String.fromCharCode(str.charCodeAt(str.length - 1));
  return out;
}

/** ToUnicode CMap → { map: Map<code,string>, bytes: 1 | 2 } */
export function parseCMap(text) {
  const map = new Map();
  let bytes = 0;
  const hexes = (s) => (s.match(/<([0-9a-fA-F\s]*)>/g) || []).map(h => h.slice(1, -1).replace(/\s/g, ''));
  const code = (h) => parseInt(h || '0', 16);
  const dst = (h) => {
    let s = '';
    for (let i = 0; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16));
    return utf16be(s);
  };

  for (const block of text.match(/begincodespacerange([\s\S]*?)endcodespacerange/g) || []) {
    const h = hexes(block);
    if (h.length) bytes = Math.max(bytes, h[0].length / 2);
  }
  for (const block of text.match(/beginbfchar([\s\S]*?)endbfchar/g) || []) {
    const h = hexes(block);
    for (let i = 0; i + 1 < h.length; i += 2) {
      map.set(code(h[i]), dst(h[i + 1]));
      bytes = Math.max(bytes, h[i].length / 2);
    }
  }
  for (const block of text.match(/beginbfrange([\s\S]*?)endbfrange/g) || []) {
    const body = block.replace(/beginbfrange|endbfrange/g, '');
    const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]+>|\[[^\]]*\])/g;
    let m;
    while ((m = re.exec(body))) {
      const lo = code(m[1]); const hi = code(m[2]);
      bytes = Math.max(bytes, m[1].length / 2);
      if (hi - lo > 65535) continue;
      if (m[3][0] === '[') {
        const list = hexes(m[3]);
        for (let c = lo; c <= hi && c - lo < list.length; c++) map.set(c, dst(list[c - lo]));
      } else {
        const start = m[3].slice(1, -1);
        const base = dst(start);
        const lastCode = base.charCodeAt(base.length - 1);
        for (let c = lo; c <= hi; c++) {
          map.set(c, base.slice(0, -1) + String.fromCharCode(lastCode + (c - lo)));
        }
      }
    }
  }
  return { map, bytes: bytes || 1 };
}

// ── Document ────────────────────────────────────────────────────────────────

const MAX_BYTES = 60 * 1024 * 1024;

export class PdfError extends Error {
  constructor(code, userMessage) { super(code); this.code = code; this.userMessage = userMessage; }
}

/**
 * Async so it can yield to the UI between pages: `pause` (e.g. a 0ms timeout)
 * is awaited after each page. The work per page is synchronous.
 */
export async function extractPdf(bytes, { onPage, onPrepare, pause } = {}) {
  if (bytes.length > MAX_BYTES) throw new PdfError('too_large', 'This PDF is larger than 60 MB.');
  // TIME-SLICED. The work before the first page (reading the file as text,
  // finding every object, unpacking object streams) used to run in one go:
  // a large book froze the whole app for minutes before "Page 1 of …"
  // (no dock, no sheets, no back). Now it gives the screen a turn every
  // ~12 ms of work.
  let sliceAt = Date.now();
  const slice = async () => {
    if (!pause || Date.now() - sliceAt < 12) return;
    await pause();
    sliceAt = Date.now();
  };
  let src = '';
  {
    const CH = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += CH) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length))));
      if ((i / CH) % 16 === 0) { onPrepare?.(0.3 * (i / bytes.length)); await slice(); }
    }
    src = parts.join('');
  }
  const head = src.indexOf('%PDF');
  if (head < 0 || head > 1024) throw new PdfError('not_a_pdf', 'This file is not a PDF.');

  // 1. Index objects by scanning.
  const objs = new Map();   // num -> { pos, streamStart, streamEnd, value? }
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  let found = 0;
  while ((m = re.exec(src))) {
    objs.set(parseInt(m[1], 10), { pos: m.index + m[0].length });
    if (++found % 500 === 0) { onPrepare?.(0.3 + 0.4 * (m.index / src.length)); await slice(); }
  }

  const cache = new Map();
  const load = (num, stack = new Set()) => {
    if (cache.has(num)) return cache.get(num);
    const o = objs.get(num);
    if (!o) return null;
    if (o.inline !== undefined) { cache.set(num, o.inline); return o.inline; }
    const lx = new Lexer(src, o.pos);
    const value = lx.value();
    let result = value;
    lx.skip();
    if (src.startsWith('stream', lx.p) && value && typeof value === 'object' && !Array.isArray(value)) {
      let start = lx.p + 6;
      if (src[start] === '\r') start += 1;
      if (src[start] === '\n') start += 1;
      let len = value.Length;
      if (len instanceof Ref && !stack.has(len.num)) {
        stack.add(len.num);
        len = load(len.num, stack);
      }
      let end = typeof len === 'number' ? start + len : -1;
      if (end < 0 || !/^\s*endstream/.test(src.slice(end, end + 20))) {
        end = src.indexOf('endstream', start);
        if (end < 0) end = src.length;
        while (end > start && (src[end - 1] === '\n' || src[end - 1] === '\r')) end -= 1;
      }
      result = { dict: value, start, end };
    }
    cache.set(num, result);
    return result;
  };

  const resolve = (v, depth = 0) => (v instanceof Ref && depth < 16 ? resolve(load(v.num), depth + 1) : v);
  const dictOf = (v) => { const r = resolve(v); return r && r.dict ? r.dict : r; };

  const decode = (stream) => {
    if (!stream?.dict) return null;
    let data = toBytes(src.slice(stream.start, stream.end));
    let filters = resolve(stream.dict.Filter);
    let parms = resolve(stream.dict.DecodeParms);
    filters = Array.isArray(filters) ? filters : filters ? [filters] : [];
    parms = Array.isArray(parms) ? parms : [parms];
    for (let i = 0; i < filters.length; i++) {
      const f = resolve(filters[i])?.v;
      const p = dictOf(parms[i]);
      if (f === 'FlateDecode' || f === 'Fl') data = unpredict(inflate(data), p);
      else if (f === 'ASCIIHexDecode' || f === 'AHx') data = asciiHex(data);
      else if (f === 'ASCII85Decode' || f === 'A85') data = ascii85(data);
      else return null;   // images and exotic filters: no text inside
    }
    return data;
  };

  // Encryption: refuse, don't produce garbage.
  // The trailer (where /Encrypt and /Root live) is at the END: look there
  // first — a regex over a whole 50 MB book is seconds on a phone.
  const tail = src.length > 2e6 ? src.slice(-2e6) : src;
  if (/\/Encrypt\s+(\d+\s+\d+\s+R|<<)/.test(tail) || (tail !== src && src.indexOf('/Encrypt') >= 0 && /\/Encrypt\s+(\d+\s+\d+\s+R|<<)/.test(src))) {
    throw new PdfError('encrypted', 'This PDF is password-protected or encrypted. Open it, save an unprotected copy, and import that.');
  }

  // 2. Object streams: fill numbers not defined directly.
  const all = [...objs];
  for (let k = 0; k < all.length; k++) {
    const [num, rec] = all[k];
    if (k % 200 === 0) { onPrepare?.(0.7 + 0.3 * (k / all.length)); await slice(); }
    // Only an object whose dictionary says ObjStm is one: a cheap look at its
    // first bytes instead of parsing every object in the file.
    if (rec.inline !== undefined || src.slice(rec.pos, rec.pos + 1200).indexOf('ObjStm') < 0) continue;
    const o = load(num);
    if (!o?.dict || resolve(o.dict.Type)?.v !== 'ObjStm') continue;
    let data;
    try { data = decode(o); } catch { continue; }
    if (!data) continue;
    const text = latin1(data);
    const n = resolve(o.dict.N) || 0;
    const first = resolve(o.dict.First) || 0;
    const header = new Lexer(text, 0);
    for (let i = 0; i < n; i++) {
      const objNum = header.value();
      const off = header.value();
      if (typeof objNum !== 'number' || typeof off !== 'number') break;
      if (objs.has(objNum) && !objs.get(objNum).inline) continue;
      const lx = new Lexer(text, first + off);
      objs.set(objNum, { inline: lx.value() });
    }
  }

  // 3. Pages in reading order.
  const pages = [];
  let rootRefs = [...tail.matchAll(/\/Root\s+(\d+)\s+\d+\s+R/g)];
  if (!rootRefs.length && tail !== src) rootRefs = [...src.matchAll(/\/Root\s+(\d+)\s+\d+\s+R/g)];
  const catalog = rootRefs.length ? dictOf(new Ref(parseInt(rootRefs[rootRefs.length - 1][1], 10))) : null;
  const walk = (node, inherited, seen) => {
    const d = dictOf(node);
    if (!d || seen.has(d)) return;
    seen.add(d);
    const res = d.Resources !== undefined ? d.Resources : inherited;
    const type = resolve(d.Type)?.v;
    if (type === 'Pages' || Array.isArray(resolve(d.Kids))) {
      (resolve(d.Kids) || []).forEach(k => walk(k, res, seen));
    } else {
      pages.push({ dict: d, resources: res });
    }
  };
  if (catalog?.Pages) walk(catalog.Pages, null, new Set());
  if (!pages.length) {
    [...objs.keys()].sort((a, b) => a - b).forEach((num) => {
      const d = dictOf(new Ref(num));
      if (d && resolve(d.Type)?.v === 'Page') pages.push({ dict: d, resources: d.Resources });
    });
  }

  // 4. Fonts.
  const fontCache = new Map();
  let undecodable = 0;
  const fontFor = (fontRef) => {
    const key = fontRef instanceof Ref ? fontRef.num : fontRef;
    if (fontCache.has(key)) return fontCache.get(key);
    const f = dictOf(fontRef) || {};
    const subtype = resolve(f.Subtype)?.v;
    let cmap = null;
    const tu = resolve(f.ToUnicode);
    if (tu?.dict) {
      try { const data = decode(tu); if (data) cmap = parseCMap(latin1(data)); } catch { /* ignore */ }
    }
    let diffs = null;
    let base = 'WinAnsiEncoding';
    const enc = resolve(f.Encoding);
    if (enc instanceof Name) base = enc.v;
    else if (enc && typeof enc === 'object') {
      if (enc.BaseEncoding) base = resolve(enc.BaseEncoding)?.v || base;
      const d = resolve(enc.Differences);
      if (Array.isArray(d)) {
        diffs = new Map();
        let code = 0;
        d.forEach((x) => {
          const v = resolve(x);
          if (typeof v === 'number') code = v;
          else if (v instanceof Name) {
            // "/a97"-style names carry no meaning, only the code: use OT1.
            const u = glyphToUnicode(v.v);
            diffs.set(code, u || (/^a\d+$/.test(v.v) ? ot1(code) : ''));
            code += 1;
          }
        });
      }
    }
    const composite = subtype === 'Type0';
    // A SIMPLE font's codes are one byte, whatever its ToUnicode code range
    // says (some writers declare <0000> <FFFF>): read in pairs, Spanish text
    // came out as CJK characters. Same rule in rust/vexyline-core/src/pdf.rs.
    const width = composite ? (cmap?.bytes || 2) : 1;
    const font = {
      decode(str) {
        let out = '';
        for (let i = 0; i < str.length; i += width) {
          let code = 0;
          for (let j = 0; j < width; j++) code = (code << 8) | (str.charCodeAt(i + j) & 0xFF);
          if (cmap?.map.has(code)) { out += cmap.map.get(code); continue; }
          if (diffs?.has(code)) { out += diffs.get(code); continue; }
          if (composite || code > 0xFF) { undecodable += 1; continue; }
          out += base === 'MacRomanEncoding' && code > 127 ? '' : winAnsi(code);
        }
        return out;
      },
    };
    fontCache.set(key, font);
    return font;
  };

  // 5. Content streams.
  const pageTexts = [];
  const runContent = (data, resources, lines, depth) => {
    const res = dictOf(resources) || {};
    const fonts = dictOf(res.Font) || {};
    const xobjects = dictOf(res.XObject) || {};
    const text = latin1(data);
    const lx = new Lexer(text, 0);
    const stack = [];
    let font = null;
    let size = 10;          // Tf size
    let scale = 1;          // from Tm: text space → user space
    let leading = 0;
    // Text-line matrix position, reset by BT (it is NOT carried across text
    // objects — LibreOffice writes every run as BT x y Td ... ET).
    let tx = 0;
    let ty = 0;
    let lastY = null;       // y of the last placed line, across text objects
    let lastX = null;
    let cur = '';
    const eff = () => Math.max(1, size * scale);
    const newline = (gap = false) => {
      lines.push(cur);
      if (gap) lines.push('');
      cur = '';
    };
    const place = (x, y) => {
      if (lastY === null) { lastY = y; lastX = x; return; }
      const dy = Math.abs(lastY - y);
      if (dy > eff() * 0.35) newline(dy > eff() * 1.9);
      else if (x > (lastX ?? x) + eff() * 0.15 && cur && !cur.endsWith(' ')) cur += ' ';
      lastY = y;
      lastX = x;
    };
    const show = (str) => { if (font) cur += font.decode(str); };

    for (let guard = 0; guard < 5e6; guard++) {
      lx.skip();
      if (lx.p >= text.length) break;
      const v = lx.value();
      if (v === undefined) break;
      if (!(v instanceof Op)) { stack.push(v); continue; }
      const op = v.v;
      const n = (i) => (typeof stack[stack.length - i] === 'number' ? stack[stack.length - i] : 0);
      switch (op) {
        case 'BT': tx = 0; ty = 0; scale = 1; break;
        case 'ET': break;
        case 'Tf': {
          size = Math.abs(n(1)) || size;
          const name = stack[stack.length - 2];
          font = name instanceof Name && fonts[name.v] ? fontFor(fonts[name.v]) : null;
          break;
        }
        case 'TL': leading = n(1); break;
        case 'Td': tx += n(2) * scale; ty += n(1) * scale; place(tx, ty); break;
        case 'TD': leading = -n(1); tx += n(2) * scale; ty += n(1) * scale; place(tx, ty); break;
        case 'Tm': {
          scale = Math.abs(n(3)) || Math.abs(n(6)) || 1;
          tx = n(2); ty = n(1);
          place(tx, ty);
          break;
        }
        case 'T*': ty -= (leading || eff() * 1.2) * (scale === 1 ? 1 : 1); place(tx, ty); break;
        case 'Tj': show(stack[stack.length - 1] ?? ''); break;
        case "'": case '"': ty -= leading || eff() * 1.2; place(tx, ty); show(stack[stack.length - 1] ?? ''); break;
        case 'TJ': {
          const arr = stack[stack.length - 1];
          if (Array.isArray(arr)) {
            arr.forEach((x) => {
              if (typeof x === 'string') show(x);
              else if (typeof x === 'number' && x < -180 && cur && !cur.endsWith(' ')) cur += ' ';
            });
          }
          break;
        }
        case 'Do': {
          const name = stack[stack.length - 1];
          const xo = name instanceof Name ? resolve(xobjects[name.v]) : null;
          if (xo?.dict && resolve(xo.dict.Subtype)?.v === 'Form' && depth < 4) {
            try {
              const d = decode(xo);
              if (d) {
                if (cur) newline();
                runContent(d, xo.dict.Resources ?? resources, lines, depth + 1);
              }
            } catch { /* unreadable form */ }
          }
          break;
        }
        case 'BI': {
          // Inline image: skip to "EI" at a token boundary.
          const end = text.indexOf('EI', text.indexOf('ID', lx.p));
          lx.p = end < 0 ? text.length : end + 2;
          break;
        }
        default: break;
      }
      stack.length = 0;
    }
    if (cur) lines.push(cur);
  };

  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    const lines = [];
    let contents = resolve(pg.dict.Contents);
    contents = Array.isArray(contents) ? contents : contents ? [pg.dict.Contents] : [];
    // Concatenate all parts of the page first: an operator may span parts.
    const parts = contents.map((c) => { try { return decode(resolve(c)); } catch { return null; } }).filter(Boolean);
    const total = parts.reduce((n, p) => n + p.length + 1, 0);
    const all = new Uint8Array(total);
    let off = 0;
    parts.forEach((p) => { all.set(p, off); off += p.length; all[off++] = 0x0A; });
    try { runContent(all, pg.resources, lines, 0); } catch (e) { /* keep what was read */ }
    const pageText = lines
      .map(l => l.replace(/[\u0000-\u0008\u000B-\u001F]/g, '').replace(/[ \t\u00A0]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    pageTexts.push(pageText);
    onPage?.(i + 1, pages.length);
    if (pause) await pause();
  }

  const letters = countLetters(pageTexts.join(''));
  return pdfResult({ pageTexts, letters, undecodable });
}

/** Letters and digits in any script (no \p{} escapes: not guaranteed on Hermes). */
export const countLetters = (s) => (s.match(/[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g) || []).length;

/** The extraction result, from the pages (the JS reader and the native core both end here). */
export function pdfResult({ pageTexts, letters, undecodable = 0 }) {
  const warnings = [];
  if (undecodable > 20) warnings.push('Some text uses a font encoding this app cannot read; parts may be missing.');
  return {
    pages: pageTexts.length,
    pageTexts,
    // A page heading per page: citations can then say where a passage is.
    text: pageTexts
      .map((t, i) => (t ? `## Page ${i + 1}\n\n${t}` : ''))
      .filter(Boolean)
      .join('\n\n'),
    letters,
    undecodable,
    warnings,
  };
}

/** The core's error codes → the same refusals the JS reader gives. */
export function pdfErrorFor(code) {
  if (code === 'too_large') return new PdfError('too_large', 'This PDF is larger than 60 MB.');
  if (code === 'not_a_pdf') return new PdfError('not_a_pdf', 'This file is not a PDF.');
  if (code === 'encrypted') return new PdfError('encrypted', 'This PDF is password-protected or encrypted. Open it, save an unprotected copy, and import that.');
  return null;
}
