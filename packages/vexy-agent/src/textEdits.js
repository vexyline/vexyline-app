/**
 * The diff engine: line-addressed edits, applied programmatically.
 *
 * One engine for every text an assistant changes — Notebook documents today,
 * workspace files (projects from a zip) now, larger code later. The model
 * never resends a whole file: it names line ranges from a numbered read, and
 * gets back a small hunk, not the file.
 *
 *   Edit = { from_line, to_line?, replace, expect? }   replace lines (inclusive)
 *        | { after_line, insert }                       insert below a line (0 = top)
 *        | { find, replace }                            exact, unique passage
 *
 * RELIABILITY
 *   - Line numbers refer to the text AS READ, all edits in one call at once:
 *     they are applied bottom-up, so earlier numbers stay valid.
 *   - `expect` (the first line of the range as the model saw it, trimmed) is a
 *     guard: if the file moved since it was read, the edit is REJECTED with
 *     the current text of those lines, instead of landing in the wrong place.
 *   - Overlapping edits in one call are rejected, not guessed.
 *   - Line endings are preserved (\r\n files stay \r\n).
 *   - Every applied edit records what it replaced, so it can be undone
 *     exactly (revertEdits).
 */

const splitLines = (text) => {
  const eol = /\r\n/.test(text) ? '\r\n' : '\n';
  return { lines: String(text).split(/\r?\n/), eol };
};

/** "12| text" for lines [from, to] (1-based, inclusive), with a cursor inside long lines. */
export function numbered(text, { from = 1, fromChar = 0, to = Infinity, maxChars = 6000 } = {}) {
  const { lines } = splitLines(text);
  const out = [];
  let used = 0;
  let last = from - 1;
  let nextLine = Math.max(1, from);
  let nextChar = Math.max(0, fromChar);
  for (let i = Math.max(1, from); i <= Math.min(lines.length, to); i++) {
    const prefix = `${i}| `;
    const offset = i === from ? nextChar : 0;
    const available = Math.max(0, maxChars - used - prefix.length - 1);
    if (!available && out.length) break;
    if (out.length && lines[i - 1].length - offset > available) break;
    const line = lines[i - 1];
    let end = Math.min(line.length, offset + Math.max(1, available));
    if (end < line.length && end > offset && /[\uD800-\uDBFF]/.test(line[end - 1]) && /[\uDC00-\uDFFF]/.test(line[end])) end -= 1;
    if (end === offset) end = Math.min(line.length, offset + 2);
    const piece = line.slice(offset, end);
    const row = prefix + piece;
    out.push(row);
    used += row.length + 1;
    last = i;
    if (offset + piece.length < lines[i - 1].length) {
      nextLine = i;
      nextChar = offset + piece.length;
      break;
    }
    nextLine = i + 1;
    nextChar = 0;
  }
  return { text: out.join('\n'), from, to: last, nextLine, nextChar, total: lines.length, more: nextLine <= lines.length };
}

const norm = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');

/**
 * The new text of an edit (round 38 B15): models also write it as text /
 * content / new_text / with — those were ignored, so an edit "succeeded" with
 * +0 lines and the text was lost. Missing altogether → undefined (refused, so
 * nothing is deleted by accident; `replace: ""` or `delete: true` deletes).
 */
export function newTextOf(e, ...keys) {
  for (const k of [...keys, 'replace', 'text', 'content', 'new_text', 'newText', 'with', 'code']) {
    if (e?.[k] != null) return String(e[k]);
  }
  return e?.delete ? '' : undefined;
}
const MISSING = 'the edit has no new text — give it as "replace" (use replace: "" to delete lines)';

/**
 * Other names models use for the same edit (round 54): start_line / end_line, line, old_text…
 * Refused before, with nothing changed — the shape is understood now. Pure.
 */
export function canonicalEdit(e) {
  if (!e || typeof e !== 'object') return e;
  const x = { ...e };
  const pick = (to, ...names) => { if (x[to] == null) for (const n of names) if (x[n] != null) { x[to] = x[n]; break; } };
  pick('from_line', 'start_line', 'startLine', 'fromLine', 'line_start', 'start', 'line');
  pick('to_line', 'end_line', 'endLine', 'toLine', 'line_end', 'end');
  pick('after_line', 'afterLine', 'insert_after');
  pick('find', 'old_text', 'oldText', 'old_string', 'search', 'old');
  if (x.find != null && x.replace == null) pick('replace', 'new_string', 'newString', 'new');
  return x;
}

/** Normalise one edit to a range on the current lines, or an error. */
function toRange(e0, lines, text) {
  const e = canonicalEdit(e0);
  if (e.after_line != null) {
    const at = parseInt(e.after_line, 10);
    if (!(at >= 0 && at <= lines.length)) return { error: `after_line ${e.after_line} is outside 0..${lines.length}` };
    const ins = newTextOf(e, 'insert');
    if (ins === undefined) return { error: MISSING };
    return { from: at + 1, to: at, insert: true, replace: ins };
  }
  if (e.from_line != null) {
    const from = parseInt(e.from_line, 10);
    const to = e.to_line != null ? parseInt(e.to_line, 10) : from;
    if (!(from >= 1 && to >= from && to <= lines.length)) {
      return { error: `lines ${from}-${to} are outside 1..${lines.length}` };
    }
    if (e.expect != null && norm(lines[from - 1]) !== norm(String(e.expect).split('\n')[0])) {
      return {
        error: `line ${from} has changed since it was read`,
        current: lines.slice(from - 1, to).map((l, i) => `${from + i}| ${l}`).join('\n'),
      };
    }
    const rep = newTextOf(e);
    if (rep === undefined) return { error: MISSING };
    return { from, to, replace: rep };
  }
  if (e.find != null) {
    const find = String(e.find);
    if (!find) return { error: 'find is empty' };
    const at = text.indexOf(find);
    if (at < 0) return { error: `not found: "${find.slice(0, 50)}"` };
    if (text.indexOf(find, at + 1) >= 0) return { error: `appears more than once: "${find.slice(0, 50)}" — use line numbers` };
    // Expand to whole lines so it composes with line edits.
    const startLine = text.slice(0, at).split(/\r?\n/).length;
    const endLine = text.slice(0, at + find.length).split(/\r?\n/).length;
    const block = lines.slice(startLine - 1, endLine).join('\n');
    const within = block.indexOf(find);
    const rep = newTextOf(e);
    if (rep === undefined) return { error: MISSING };
    return {
      from: startLine, to: endLine,
      replace: block.slice(0, within) + rep + block.slice(within + find.length),
    };
  }
  return { error: `an edit needs from_line (+ to_line) and replace, after_line and insert, or find and replace — got keys: ${Object.keys(e0 || {}).join(', ') || 'none'}` };
}

/**
 * Apply edits. → { text, applied: [{from,to,before,after}], rejected: [{edit, error, current?}], hunks }
 * Nothing is applied if ANY edit is rejected (all or nothing), so a partial
 * edit can't leave a half-changed file.
 */
export function applyEdits(text, edits = []) {
  const src = String(text ?? '');
  const { lines, eol } = splitLines(src);
  const ranges = [];
  const rejected = [];
  edits.forEach((e, i) => {
    const r = toRange(e, lines, src.replace(/\r\n/g, '\n'));
    if (r.error) rejected.push({ index: i, edit: e, error: r.error, current: r.current });
    else ranges.push({ ...r, index: i });
  });
  // Overlaps are ambiguous: reject both rather than guess an order.
  const sorted = [...ranges].sort((a, b) => a.from - b.from || a.to - b.to);
  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i - 1];
    const c = sorted[i];
    const overlap = !p.insert && !c.insert ? c.from <= p.to : (c.from <= p.to && !(c.insert && c.from === p.to + 1));
    if (overlap) rejected.push({ index: c.index, edit: edits[c.index], error: `overlaps another edit (lines ${p.from}-${p.to})` });
  }
  if (rejected.length) return { text: src, applied: [], rejected, hunks: [] };

  const out = lines.slice();
  const applied = [];
  for (const r of [...ranges].sort((a, b) => b.from - a.from || b.to - a.to)) {
    const before = r.insert ? [] : out.slice(r.from - 1, r.to);
    const after = r.replace === '' && !r.insert ? [] : r.replace.split(/\r?\n/);
    out.splice(r.from - 1, r.insert ? 0 : r.to - r.from + 1, ...after);
    applied.push({ from: r.from, to: r.insert ? r.from - 1 : r.to, insert: !!r.insert, before: before.join('\n'), after: after.join('\n'), newTo: r.from - 1 + after.length });
  }
  applied.reverse();
  const result = out.join(eol);
  return { text: result, applied, rejected: [], hunks: hunksFor(result, applied) };
}

/**
 * Small hunks around each change (±context lines), numbered against the NEW
 * text — what the model gets back instead of the whole file.
 */
export function hunksFor(newText, applied, context = 2) {
  const { lines } = splitLines(newText);
  // Recompute positions top-down: each earlier edit shifts later ones.
  let shift = 0;
  return applied.map((a) => {
    const start = a.from + shift;
    const len = a.after ? a.after.split('\n').length : 0;
    const removed = a.insert ? 0 : a.to - a.from + 1;
    shift += len - removed;
    const from = Math.max(1, start - context);
    const to = Math.min(lines.length, start + Math.max(len, 1) - 1 + context);
    return numbered(newText, { from, to, maxChars: 1200 }).text;
  });
}

/** Undo a set of applied edits (as returned by applyEdits) on the new text. */
export function revertEdits(text, applied = []) {
  const src = String(text ?? '');
  const { lines, eol } = splitLines(src);
  const out = lines.slice();
  // Top-down positions in the NEW text, then undo bottom-up.
  let shift = 0;
  const spans = applied.map((a) => {
    const start = a.from + shift;
    const len = a.after ? a.after.split('\n').length : 0;
    const removed = a.insert ? 0 : a.to - a.from + 1;
    shift += len - removed;
    return { start, len, a };
  });
  for (const { start, len, a } of spans.reverse()) {
    const now = out.slice(start - 1, start - 1 + len).join('\n');
    if (now !== a.after) return { error: 'The text changed after that edit, so it cannot be undone automatically.' };
    out.splice(start - 1, len, ...(a.insert || a.before === '' && a.to < a.from ? [] : a.before.split('\n')));
  }
  return { text: out.join(eol) };
}

/** A compact unified diff for display (Changes list, Message info). */
export function unifiedDiff(applied = []) {
  return applied.map((a) => {
    const head = a.insert ? `@@ insert after ${a.from - 1} @@` : `@@ ${a.from},${a.to - a.from + 1} @@`;
    const minus = a.insert ? [] : a.before.split('\n').map(l => `-${l}`);
    const plus = a.after === '' ? [] : a.after.split('\n').map(l => `+${l}`);
    return [head, ...minus, ...plus].join('\n');
  }).join('\n');
}
