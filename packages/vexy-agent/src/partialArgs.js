/**
 * Reading a tool call's arguments WHILE they stream, or after the length
 * limit cut them (round 32 A2 / A3): the JSON is unfinished, but its first
 * string fields are already there.
 *
 *   partialString(raw, 'path')     → the value so far ({ value, complete }) or null
 *   salvageWrite(raw)              → { path, content, append, baseRevision, workspaceId } of a cut write_file
 */

/** The (possibly unterminated) JSON string value of `key` in `raw`. */
export function partialString(raw, key) {
  const s = String(raw || '');
  const re = new RegExp(`"${key}"\\s*:\\s*"`, 'g');
  const m = re.exec(s);
  if (!m) return null;
  let i = m.index + m[0].length;
  let out = '';
  while (i < s.length) {
    const ch = s[i];
    if (ch === '"') return { value: out, complete: true };
    if (ch === '\\') {
      const n = s[i + 1];
      if (n === undefined) break;                       // cut inside an escape
      if (n === 'u') {
        const hex = s.slice(i + 2, i + 6);
        if (hex.length < 4 || !/^[0-9a-f]{4}$/i.test(hex)) break;
        out += String.fromCharCode(parseInt(hex, 16));
        i += 6; continue;
      }
      out += { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\', '/': '/' }[n] ?? n;
      i += 2; continue;
    }
    out += ch; i += 1;
  }
  return { value: out, complete: false };
}

const boolField = (raw, key) => { const m = new RegExp(`"${key}"\\s*:\\s*(true|false)`).exec(String(raw || '')); return m ? m[1] === 'true' : null; };

/**
 * A write_file cut by the length limit: what can be kept. Only whole lines
 * (the last, unfinished line is dropped) — the continuation starts on a
 * fresh line. null when nothing worth keeping arrived.
 */
export function salvageWrite(raw, { minChars = 200 } = {}) {
  const path = partialString(raw, 'path');
  const content = partialString(raw, 'content');
  if (!path?.complete || !path.value || !content || content.complete) return null;
  const cut = content.value.lastIndexOf('\n');
  const kept = cut > 0 ? content.value.slice(0, cut + 1) : '';
  if (kept.length < minChars) return null;
  return {
    path: path.value,
    content: kept,
    append: boolField(raw, 'append') === true,
    baseRevision: partialString(raw, 'base_revision')?.complete ? partialString(raw, 'base_revision').value : null,
    workspaceId: partialString(raw, 'workspace_id')?.complete ? partialString(raw, 'workspace_id').value : null,
    workspace: partialString(raw, 'workspace')?.complete ? partialString(raw, 'workspace').value : null,
  };
}
