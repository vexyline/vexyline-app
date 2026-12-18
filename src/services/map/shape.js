/**
 * DATA SHAPES (round 30 C4) — what a file's data looks like from the inside,
 * so an assistant adding to it inserts entries of the same structure instead
 * of rewriting the file:
 *
 *   CHARACTERS · array of 214 · items { char, pinyin, meaning, strokes[] }
 *     first item line 3, last item line 640 → add after line 640, same keys
 *
 * Works on JSON files and on JS/TS data literals (`const X = [ … ]`,
 * `export default { … }`, `module.exports = …`). A tolerant scanner, not a
 * parser: strings, comments and template literals are skipped; it reads the
 * nesting, the keys of the items and where each item starts.
 */

const MAX_TEXT = 600000;
const IDENT = /[A-Za-z0-9_$]/;

/** Scan a literal starting at text[i] ('[' or '{') → { end, kind, items: [{ line, keys, kind }], keys } */
function scanLiteral(text, i, lineAt) {
  const open = text[i];
  const kind = open === '[' ? 'array' : 'object';
  const stack = [open];
  const items = [];
  const topKeys = [];
  let itemStart = null;
  let itemKeys = null;
  let itemKind = null;
  let j = i + 1;
  const startItem = (at) => {
    if (itemStart != null) return;
    itemStart = at; itemKeys = []; itemKind = null;
  };
  const endItem = () => {
    if (itemStart == null) return;
    items.push({ line: lineAt(itemStart), keys: itemKeys, kind: itemKind });
    itemStart = null;
  };
  while (j < text.length && stack.length) {
    const ch = text[j];
    // strings / templates / comments
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch; const s0 = j; j++;
      while (j < text.length && text[j] !== q) { if (text[j] === '\\') j++; j++; }
      j++;
      if (stack.length === 1 && kind === 'array') { startItem(s0); if (!itemKind) itemKind = 'string'; }
      // a key in an object at depth 1 (top) or 2 (item of an array)
      const after = text.slice(j, j + 40).match(/^\s*:/);
      if (after) {
        const key = text.slice(s0 + 1, j - 1);
        if (stack.length === 1 && kind === 'object') topKeys.push(key);
        if (stack.length === 2 && kind === 'array' && itemKeys && stack[1] === '{') itemKeys.push(key);
      }
      continue;
    }
    if (ch === '/' && text[j + 1] === '/') { while (j < text.length && text[j] !== '\n') j++; continue; }
    if (ch === '/' && text[j + 1] === '*') { const e = text.indexOf('*/', j + 2); j = e < 0 ? text.length : e + 2; continue; }
    if (ch === '[' || ch === '{' || ch === '(') {
      if (stack.length === 1 && kind === 'array') { startItem(j); if (!itemKind) itemKind = ch === '{' ? 'object' : ch === '[' ? 'array' : 'value'; }
      stack.push(ch); j++; continue;
    }
    if (ch === ']' || ch === '}' || ch === ')') {
      stack.pop(); j++;
      if (!stack.length) { endItem(); return { end: j, kind, items, keys: topKeys }; }
      continue;
    }
    if (ch === ',' && stack.length === 1) { endItem(); j++; continue; }
    if (stack.length === 1 && kind === 'array' && !/\s/.test(ch)) { startItem(j); if (!itemKind) itemKind = /[0-9-]/.test(ch) ? 'number' : 'value'; }
    // unquoted keys: name: (object at top, or item objects)
    if (IDENT.test(ch) && (stack.length === 1 && kind === 'object' || (stack.length === 2 && kind === 'array' && stack[1] === '{'))) {
      const m = /^([A-Za-z_$][A-Za-z0-9_$]*)\s*:/.exec(text.slice(j, j + 80));
      const prev = text[j - 1];
      if (m && !IDENT.test(prev || '')) {
        if (stack.length === 1) topKeys.push(m[1]); else if (itemKeys) itemKeys.push(m[1]);
        j += m[0].length; continue;
      }
    }
    j++;
  }
  return null;   // unbalanced
}

function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  return (pos) => {
    let lo = 0; let hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
}

/** The common keys of the items (in order of first use), with how many items have each. */
function itemShape(items) {
  const counts = new Map();
  for (const it of items) for (const k of new Set(it.keys || [])) counts.set(k, (counts.get(k) || 0) + 1);
  const objects = items.filter(it => it.kind === 'object').length;
  const keys = [...counts.entries()].map(([k, n]) => (n === objects ? k : `${k}?`));
  return { keys, kinds: [...new Set(items.map(it => it.kind).filter(Boolean))] };
}

/** Data literals in one file → [{ name, kind, count, keys, itemKinds, firstLine, lastLine, line, endLine }] */
export function fileShapes(path, text) {
  if (!text || text.length > MAX_TEXT) return [];
  const lineAt = lineIndex(text);
  const out = [];
  const add = (name, at) => {
    const r = scanLiteral(text, at, lineAt);
    if (!r) return;
    const shape = r.kind === 'array' ? itemShape(r.items) : null;
    out.push({
      name, kind: r.kind, count: r.kind === 'array' ? r.items.length : r.keys.length,
      keys: r.kind === 'array' ? shape.keys : r.keys.slice(0, 40), itemKinds: shape?.kinds || [],
      line: lineAt(at), endLine: lineAt(r.end - 1),
      firstLine: r.items[0]?.line || null, lastLine: r.items[r.items.length - 1]?.line || null,
    });
  };
  if (/\.json$/i.test(path)) {
    const at = text.search(/[[{]/);
    if (at >= 0) add(path.split('/').pop(), at);
    return out;
  }
  const re = /(?:^|\n)\s*(?:export\s+)?(?:(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=|export\s+default|module\.exports\s*=|exports\.([A-Za-z_$][\w$]*)\s*=)\s*(?:Object\.freeze\()?\s*([[{])/g;
  let m;
  while ((m = re.exec(text)) && out.length < 30) {
    const at = m.index + m[0].length - 1;
    add(m[1] || m[2] || 'default', at);
  }
  // Only what is worth describing: data, not a 3-key config.
  return out.filter(s => (s.kind === 'array' ? s.count >= 3 : s.count >= 6));
}

/** One line per shape, written for an assistant. */
export function describeShape(s) {
  if (s.kind === 'array') {
    const items = s.keys.length ? `items { ${s.keys.slice(0, 16).join(', ')}${s.keys.length > 16 ? ', …' : ''} }` : `items: ${s.itemKinds.join(' | ') || 'values'}`;
    const where = s.lastLine ? ` · first item line ${s.firstLine}, last item line ${s.lastLine} → add new items after line ${s.lastLine} (before the closing at line ${s.endLine}), same shape` : '';
    return `${s.name} · array of ${s.count} · ${items}${where}`;
  }
  return `${s.name} · object with ${s.count} keys (${s.keys.slice(0, 12).join(', ')}${s.keys.length > 12 ? ', …' : ''}) · lines ${s.line}–${s.endLine}`;
}

export const shapesText = (path, text) => fileShapes(path, text).map(describeShape).join('\n');
