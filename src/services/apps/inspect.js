/**
 * What an app project IS, for an assistant about to change it — and what is
 * wrong with it. Pure (files in, facts out); the tests run it as it is.
 *
 *   appOutline(files)   kind (module | page), entry, libraries, each module's
 *                       own imports, the files with their sizes
 *   checkApp(files)     problems a build would hit: a missing module, a
 *                       relative import (they do not work), a library not in
 *                       app.json, JSX without a compiler, a missing entry
 *   asAppPage(text)     a "document" that is really an HTML page → the page
 */
import { checkBevy } from './bevy';
import { splitProject } from './buildApp';

const IMPORT_RE = /(?:^|[;\n])\s*(?:import\s+(?:[\w*{}\s,$]+?\s+from\s+)?|export\s+[\w*{}\s,$]+?\s+from\s+)["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

export function importsOf(code) {
  const out = [];
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(String(code || '')))) out.push(m[1] || m[2]);
  return [...new Set(out)];
}

export function appOutline(files) {
  const { js, css, shell, manifest } = splitProject(files);
  const modular = files['app.json'] != null || js['src/main.js'] != null || js['main.js'] != null;
  const entry = modular ? String(manifest.entry || (js['src/main.js'] != null ? 'src/main.js' : Object.keys(js)[0] || '')) : 'index.html';
  const modules = Object.keys(js).sort().map(p => ({ path: p, imports: importsOf(js[p]), lines: js[p].split('\n').length }));
  return {
    kind: modular ? 'module' : 'page',
    entry,
    libraries: manifest.imports || {},
    modules,
    styles: css.map(([p]) => p),
    hasShell: !!shell,
    files: Object.keys(files).sort().map(p => ({ path: p, chars: String(files[p]).length })),
  };
}

/**
 * A cheap syntax check for JS: strings, template literals (with \${} inside),
 * comments and regex literals skipped; brackets must balance. Catches what a
 * CUT write leaves (an unclosed function, string or template) — the usual
 * cause of a blank app. Not a parser: it never reports valid code.
 * → null | 'what is wrong (line n)'
 */
export function syntaxProblem(code) {
  const s = String(code || '');
  const stack = [];   // { ch, line } — '{' '(' '[' or '`' (template) / '${'
  let line = 1;
  let prev = '';      // last significant char (for regex detection)
  const PAIR = { ')': '(', ']': '[', '}': '{' };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\n') { line += 1; continue; }
    const top = stack[stack.length - 1];
    if (top?.ch === '`') {           // inside a template literal
      if (ch === '\\') { i += 1; continue; }
      if (ch === '`') { stack.pop(); prev = '`'; continue; }
      if (ch === '$' && s[i + 1] === '{') { stack.push({ ch: '${', line }); i += 1; }
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') continue;
    if (ch === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i += 1; i -= 1; continue; }
    if (ch === '/' && s[i + 1] === '*') {
      const end = s.indexOf('*/', i + 2);
      if (end < 0) return `a comment opened on line ${line} never closes`;
      for (let k = i; k < end; k++) if (s[k] === '\n') line += 1;
      i = end + 1; continue;
    }
    if (ch === '"' || ch === "'") {
      const start = line;
      let j = i + 1;
      for (; j < s.length; j++) { if (s[j] === '\\') { j += 1; continue; } if (s[j] === ch) break; if (s[j] === '\n') return `a string opened on line ${start} never closes`; }
      if (j >= s.length) return `a string opened on line ${start} never closes`;
      i = j; prev = ch; continue;
    }
    if (ch === '`') { stack.push({ ch: '`', line }); continue; }
    if (ch === '/' && (!prev || '(,=:[!&|?{};+-*%<>~^'.includes(prev) || /\b(return|typeof|case|in|of)$/.test(s.slice(Math.max(0, i - 8), i).trimEnd()))) {
      // a regex literal: skip to its closing slash (classes may hold '/')
      let j = i + 1; let cls = false;
      for (; j < s.length; j++) { const c = s[j]; if (c === '\\') { j += 1; continue; } if (c === '\n') break; if (c === '[') cls = true; else if (c === ']') cls = false; else if (c === '/' && !cls) break; }
      if (s[j] === '/') { i = j; while (/[a-z]/i.test(s[i + 1] || '')) i += 1; prev = '/'; continue; }
    }
    if (ch === '(' || ch === '[' || ch === '{') stack.push({ ch, line });
    else if (ch === ')' || ch === ']' || ch === '}') {
      const t = stack.pop();
      if (ch === '}' && t?.ch === '${') { prev = '}'; continue; }   // back into the template
      if (!t || t.ch !== PAIR[ch]) return t ? `'${ch}' on line ${line} does not match '${t.ch}' from line ${t.line}` : `an extra '${ch}' on line ${line}`;
    }
    prev = ch;
  }
  const open = stack[stack.length - 1];
  if (open) return `${open.ch === '`' ? 'a template string' : `'${open.ch}'`} opened on line ${open.line} never closes — the file looks cut off`;
  return null;
}

export function checkApp(files) {
  const o = appOutline(files);
  const problems = [];
  // A Bevy game (Rust → wasm): its own checks (services/apps/bevy).
  let manifest = {};
  try { manifest = files['app.json'] != null ? JSON.parse(files['app.json']) || {} : {}; } catch { manifest = {}; }
  if (manifest.engine === 'bevy') {
    problems.push(...checkBevy(files, manifest));
    if (files['icon.svg'] != null) { const ip = iconProblem(files['icon.svg']); if (ip) problems.push(`icon.svg: ${ip}`); }
    return { ok: problems.length === 0, problems, outline: { ...o, kind: 'bevy', entry: 'src/main.rs' } };
  }
  const has = (p) => files[p] != null;
  if (o.kind === 'module') {
    let manifestOk = true;
    if (files['app.json'] != null) { try { JSON.parse(files['app.json']); } catch { manifestOk = false; problems.push('app.json is not valid JSON.'); } }
    if (!o.entry || !has(o.entry)) problems.push(`The entry module ${o.entry || '(none)'} does not exist — add src/main.js or set "entry" in app.json.`);
    for (const m of o.modules) {
      for (const spec of m.imports) {
        if (spec.startsWith('@app/')) { if (!has(spec.slice(5))) problems.push(`${m.path}: imports ${spec}, which is not in the project.`); }
        else if (spec.startsWith('.') || spec.startsWith('/')) problems.push(`${m.path}: "${spec}" — relative imports do not work here; use "@app/${spec.replace(/^\.?\.?\//, '')}" (the path from the project root).`);
        else if (manifestOk && !/^https?:/.test(spec) && !(spec in o.libraries)) problems.push(`${m.path}: imports "${spec}", which is not in app.json "imports" (add it with an exact esm.sh version).`);
      }
      // JSX needs a compiler this runtime does not have.
      const code = String(files[m.path]);
      const syn = syntaxProblem(code);
      if (syn) problems.push(`${m.path}: ${syn}.`);
      if (/return\s*\(\s*<[A-Za-z]/.test(code) || /=>\s*<[A-Za-z][\w.]*[\s>/]/.test(code)) problems.push(`${m.path}: looks like JSX — there is no compiler; use html\`…\` from @app/src/html.js.`);
    }
    for (const [name, url] of Object.entries(o.libraries)) {
      if (/^https:\/\/esm\.sh\//.test(url) && !/@\d+\.\d+\.\d+/.test(url)) problems.push(`app.json: "${name}" has no exact version (${url}) — pin it, e.g. @1.2.3.`);
    }
  } else {
    const html = String(files['index.html'] || '');
    if (!html.trim()) problems.push('index.html is empty.');
    const refs = [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)["']/gi)].map(x => x[1]).filter(u => !/^(https?:|data:|\/\/)/i.test(u));
    for (const r of refs) if (!has(r.replace(/^\.?\//, '').split(/[?#]/)[0])) problems.push(`index.html refers to ${r}, which is not in the project.`);
    // Its own scripts (files and inline) must at least be whole.
    for (const [path, text] of Object.entries(files)) {
      if (!/\.m?js$/i.test(path)) continue;
      const syn = syntaxProblem(text);
      if (syn) problems.push(`${path}: ${syn}.`);
    }
    [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].forEach((m, n) => {
      if (/type=["'](?!module|text\/javascript)/i.test(m[0].slice(0, 80))) return;
      const syn = syntaxProblem(m[1]);
      if (syn) problems.push(`index.html, inline script ${n + 1}: ${syn}.`);
    });
    if (!/<\/html>\s*$/i.test(html.trim()) && /<html[\s>]/i.test(html)) problems.push('index.html does not end with </html> — it looks cut off.');
  }
  if (files['icon.svg'] != null) { const ip = iconProblem(files['icon.svg']); if (ip) problems.push(`icon.svg: ${ip}`); }
  return { ok: problems.length === 0, problems, outline: o };
}

// ── icon.svg: does the drawing fill its box? ───────────────────────────────
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
/** Points a path passes through (end points and control points; enough for its extent). */
function pathPoints(d) {
  const pts = []; let x = 0, y = 0, sx = 0, sy = 0;
  const toks = String(d || '').match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  let i = 0, cmd = null;
  const n = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    if (!cmd) break;
    const rel = cmd === cmd.toLowerCase(); const C = cmd.toUpperCase();
    if (C === 'Z') { x = sx; y = sy; cmd = null; continue; }
    const take = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 }[C];
    if (!take || i + take > toks.length) break;
    const a = []; for (let k = 0; k < take; k++) a.push(n());
    if (a.some(v => !Number.isFinite(v))) break;
    if (C === 'H') x = rel ? x + a[0] : a[0];
    else if (C === 'V') y = rel ? y + a[0] : a[0];
    else if (C === 'A') { x = rel ? x + a[5] : a[5]; y = rel ? y + a[6] : a[6]; }
    else {
      for (let k = 0; k < take - 2; k += 2) pts.push([rel ? x + a[k] : a[k], rel ? y + a[k + 1] : a[k + 1]]);
      x = rel ? x + a[take - 2] : a[take - 2]; y = rel ? y + a[take - 1] : a[take - 1];
    }
    pts.push([x, y]);
    if (C === 'M') { sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
  }
  return pts;
}
/** The drawing's extent → a problem in words, or null. Exported for tests. */
export function iconProblem(svg) {
  const t = String(svg || '');
  if (!/<svg[\s>]/i.test(t)) return 'not an SVG.';
  const vb = /viewBox=["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)/i.exec(t);
  if (!vb) return 'no viewBox — use viewBox="0 0 24 24" so it scales.';
  const [vx, vy, vw, vh] = vb.slice(1).map(Number);
  if (!(vw > 0 && vh > 0)) return 'its viewBox has no size.';
  const pts = [];
  const attr = (tag, k) => num((new RegExp(`\\b${k}=["']([^"']+)`, 'i').exec(tag) || [])[1]);
  for (const m of t.matchAll(/<(rect|circle|ellipse|line|polygon|polyline|path)\b[^>]*>/gi)) {
    const tag = m[0]; const kind = m[1].toLowerCase();
    if (/transform=/i.test(tag)) return null;   // can't measure reliably: don't guess
    const sw = (attr(tag, 'stroke-width') || 0) / 2;
    const add = (px, py, r = 0) => { pts.push([px - r - sw, py - r - sw]); pts.push([px + r + sw, py + r + sw]); };
    if (kind === 'rect') { const x = attr(tag, 'x') || 0, y = attr(tag, 'y') || 0; add(x, y); add(x + (attr(tag, 'width') || 0), y + (attr(tag, 'height') || 0)); }
    else if (kind === 'circle') add(attr(tag, 'cx') || 0, attr(tag, 'cy') || 0, attr(tag, 'r') || 0);
    else if (kind === 'ellipse') { const cx = attr(tag, 'cx') || 0, cy = attr(tag, 'cy') || 0; add(cx - (attr(tag, 'rx') || 0), cy - (attr(tag, 'ry') || 0)); add(cx + (attr(tag, 'rx') || 0), cy + (attr(tag, 'ry') || 0)); }
    else if (kind === 'line') { add(attr(tag, 'x1') || 0, attr(tag, 'y1') || 0); add(attr(tag, 'x2') || 0, attr(tag, 'y2') || 0); }
    else if (kind === 'polygon' || kind === 'polyline') { const p = (/points=["']([^"']+)/i.exec(tag) || [])[1] || ''; const ns = p.match(/-?\d*\.?\d+/g) || []; for (let k = 0; k + 1 < ns.length; k += 2) add(+ns[k], +ns[k + 1]); }
    else { const d = (/\bd=["']([^"']+)/i.exec(tag) || [])[1]; for (const [px, py] of pathPoints(d)) add(px, py); }
  }
  if (!pts.length) return 'it draws nothing (no shapes found).';
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const w = Math.min(Math.max(...xs), vx + vw) - Math.max(Math.min(...xs), vx);
  const h = Math.min(Math.max(...ys), vy + vh) - Math.max(Math.min(...ys), vy);
  const fill = Math.max(w / vw, h / vh);
  if (fill < 0.6) return `the drawing covers only ${Math.round(fill * 100)}% of its ${vw}×${vh} box — it will look tiny. Scale it up so it spans about 1.5 to ${vw - 1.5}.`;
  return null;
}

/** A document that is really a web page (an assistant wrote an app into a report) → its HTML, else null. */
export function asAppPage(text) {
  const t = String(text || '').trim();
  if (/^<!doctype html|^<html[\s>]/i.test(t)) return t;
  const fence = /```html\s*\n([\s\S]*?)\n```/i.exec(t);
  if (fence && fence[1].length > t.length * 0.7 && /<(body|script|div)\b/i.test(fence[1])) return fence[1].trim();
  return null;
}
