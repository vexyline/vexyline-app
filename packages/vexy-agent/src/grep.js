/**
 * grep for assistants: a regular expression over a project's text files,
 * with the lines around each hit — the fast way to find code before reading
 * it (read ranges) or reaching for a project map (big projects, dependency
 * tracing). Storage-free: `list()` → [{ path, size }], `read(path)` → text.
 * Used by the app (a workspace on the phone) and the host's task worker.
 */
const BINARY = /\.(png|jpe?g|gif|webp|bmp|ico|zip|gz|tar|7z|pdf|docx|xlsx|pptx|mp3|m4a|wav|ogg|mp4|mov|webm|ttf|otf|woff2?|wasm|so|dylib|exe|bin|sqlite|db|lock)$/i;
const MAX_FILE = 512 * 1024;

/** "src/**\/*.js", "*.{js,ts}", "lib/" → a RegExp over paths (null: every file). */
export function globToRegex(glob) {
  const g = String(glob || '').trim();
  if (!g) return null;
  if (g.endsWith('/')) return new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&')}`);
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const ch = g[i];
    if (ch === '*' && g[i + 1] === '*') { re += '.*'; i += 1; if (g[i + 1] === '/') i += 1; }
    else if (ch === '*') re += '[^/]*';
    else if (ch === '?') re += '[^/]';
    else if (ch === '{') { const end = g.indexOf('}', i); re += `(${g.slice(i + 1, end).split(',').map(x => x.replace(/[.+^$()|[\]\\]/g, '\\$&')).join('|')})`; i = end; }
    else re += ch.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(g.includes('/') ? `^${re}$` : `(^|/)${re}$`);
}

/**
 * → { hits: [{ path, line, text, before: [..], after: [..] }], files, scanned, more, error? }
 * pattern: a JS regular expression (or a plain string with literal: true).
 */
export async function grepFiles({ list, read }, { pattern, literal = false, ignoreCase = false, glob = null, context = 2, max = 60 } = {}) {
  let re;
  try {
    const src = literal ? String(pattern).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : String(pattern);
    re = new RegExp(src, ignoreCase ? 'i' : '');
  } catch (e) { return { hits: [], files: 0, scanned: 0, more: 0, error: `Bad pattern: ${e.message}` }; }
  const pathRe = globToRegex(glob);
  const files = (await list()).filter(f => !BINARY.test(f.path) && f.size <= MAX_FILE && (!pathRe || pathRe.test(f.path)))
    .sort((a, b) => a.path.localeCompare(b.path));
  const hits = []; let more = 0; let scanned = 0; const inFiles = new Set();
  const ctxN = Math.max(0, Math.min(8, parseInt(context, 10) || 0));
  for (let k = 0; k < files.length; k++) {
    if (k % 25 === 24) await new Promise(r => setTimeout(r, 0));   // the screen keeps drawing
    const text = await Promise.resolve(read(files[k].path)).catch(() => null);
    if (text == null || /\u0000/.test(text.slice(0, 1000))) continue;
    scanned += 1;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i])) continue;
      inFiles.add(files[k].path);
      if (hits.length >= max) { more += 1; continue; }
      hits.push({
        path: files[k].path, line: i + 1, text: lines[i].slice(0, 300),
        before: lines.slice(Math.max(0, i - ctxN), i).map(l => l.slice(0, 200)),
        after: lines.slice(i + 1, i + 1 + ctxN).map(l => l.slice(0, 200)),
      });
    }
  }
  return { hits, files: inFiles.size, scanned, more };
}

/** Hits → compact text: per file, numbered lines; ">" marks the hit. */
export function grepText(r, { pattern } = {}) {
  if (r.error) return r.error;
  if (!r.hits.length) return `No match for /${pattern}/ in ${r.scanned} file(s).`;
  const out = [`${r.hits.length + r.more} match(es) in ${r.files} file(s) (${r.scanned} scanned)${r.more ? ` — first ${r.hits.length} shown; narrow with glob or a tighter pattern` : ''}:`];
  let lastPath = null; let lastLine = -10;
  for (const h of r.hits) {
    if (h.path !== lastPath) { out.push(`\n${h.path}`); lastPath = h.path; lastLine = -10; }
    const first = h.line - h.before.length;
    if (first > lastLine + 1 && lastLine > 0) out.push('  …');
    h.before.forEach((l, j) => { const n = first + j; if (n > lastLine) out.push(`  ${n}  ${l}`); });
    out.push(`> ${h.line}  ${h.text}`);
    h.after.forEach((l, j) => out.push(`  ${h.line + 1 + j}  ${l}`));
    lastLine = h.line + h.after.length;
  }
  return out.join('\n');
}

