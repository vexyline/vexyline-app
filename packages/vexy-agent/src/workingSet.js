/**
 * THE WORKING SET — the files a task has read, kept CURRENT and shown to the
 * model every round, so it never has to read them again (round 34: the
 * assistant re-read the same files over and over, because each read's
 * result was squeezed to a few lines one round later).
 *
 * How it works:
 *   - a read adds the lines it covered (whole file when it is small);
 *   - an edit or write replaces the text: the model always sees the file AS
 *     IT IS NOW, not as it was when read — and the lines it just changed;
 *   - render() lays it out, newest first, inside a character budget; files
 *     that don't fit are named with their ranges ("read again if needed");
 *   - a read of lines already shown (same revision) is answered with a
 *     pointer instead of the text (covers()).
 *   - toJSON() keeps paths + ranges only; fromJSON() + reload() bring the
 *     text back from storage on the next turn or on another machine (the
 *     host's worker), so "continue" starts with the same files at hand.
 *
 * Pure: no storage, no app imports (shared by the app and the host worker).
 */
const SMALL_LINES = 260;      // a file this short is shown whole once any part was read
const SMALL_CHARS = 14000;

const splitLines = (t) => String(t ?? '').split(/\r?\n/);

/** Merge [from, to] ranges (1-based, inclusive). */
export function mergeRanges(ranges) {
  const r = (ranges || []).filter(x => x && x[1] >= x[0]).map(x => [x[0], x[1]]).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const x of r) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1] + 1) last[1] = Math.max(last[1], x[1]);
    else out.push(x);
  }
  return out;
}

export function createWorkingSet({ maxChars = 40000, now = () => Date.now() } = {}) {
  const files = new Map();   // key `${ws}\u0000${path}` → { ws, path, revision, text, ranges, used, edited }
  const key = (ws, path) => `${ws || ''}\u0000${path}`;

  const isSmall = (text) => text.length <= SMALL_CHARS && splitLines(text).length <= SMALL_LINES;

  const api = {
    get maxChars() { return maxChars; },
    setBudget(n) { maxChars = Math.max(2000, Math.round(n)); },
    size: () => files.size,
    has: (ws, path) => files.has(key(ws, path)),
    get: (ws, path) => files.get(key(ws, path)) || null,

    /** A read of lines [from, to] of `text` (the whole current file). */
    touch(ws, path, text, { revision = null, from = 1, to = Infinity } = {}) {
      const total = splitLines(text).length;
      const k = key(ws, path);
      const f = files.get(k) || { ws, path, ranges: [], edited: null };
      const whole = isSmall(text);
      f.text = String(text ?? '');
      f.revision = revision;
      f.ranges = whole ? [[1, total]] : mergeRanges([...f.ranges, [Math.max(1, from), Math.min(total, to === Infinity ? total : to)]]);
      f.used = now();
      files.set(k, f);
      return f;
    },

    /**
     * Are lines [from, to] already shown, unchanged? → the ranges, or null.
     * (A different revision = the file changed under it: read it.)
     */
    covers(ws, path, { revision = null, from = 1, to = Infinity } = {}) {
      const f = files.get(key(ws, path));
      if (!f || (revision && f.revision && f.revision !== revision)) return null;
      const total = splitLines(f.text).length;
      const a = Math.max(1, from); const b = Math.min(total, to === Infinity ? total : to);
      return f.ranges.some(r => r[0] <= a && r[1] >= b) ? f.ranges : null;
    },

    /**
     * The file was changed (an edit, a write, a sync): its NEW text. `around`:
     * the changed lines in the new text (shown even if never read).
     */
    update(ws, path, text, { revision = null, around = null, created = false } = {}) {
      const k = key(ws, path);
      const f = files.get(k);
      const total = splitLines(text).length;
      if (!f && !created && !around) return null;   // a file it never looked at stays out
      const g = f || { ws, path, ranges: [], edited: null };
      g.text = String(text ?? '');
      g.revision = revision;
      g.edited = now();
      g.used = now();
      if (isSmall(g.text)) g.ranges = [[1, total]];
      else {
        const pad = around ? [[Math.max(1, around[0] - 3), Math.min(total, around[1] + 3)]] : [];
        g.ranges = mergeRanges([...g.ranges.map(r => [r[0], Math.min(total, r[1])]).filter(r => r[0] <= total), ...pad]);
      }
      files.set(k, g);
      return g;
    },

    forget(ws, path) { files.delete(key(ws, path)); },
    forgetWorkspace(ws) { for (const [k, f] of files) if (f.ws === ws) files.delete(k); },
    clear() { files.clear(); },

    /**
     * The block for the model. → { text, shown: [paths], left: [{ path, ranges }] }
     * Newest first; a file is shown whole-or-ranges if it fits, else listed.
     */
    render({ title = 'WORKING SET' } = {}) {
      const list = [...files.values()].sort((a, b) => (b.edited || b.used) - (a.edited || a.used));
      if (!list.length) return { text: '', shown: [], left: [] };
      const parts = [];
      const shown = []; const left = [];
      let used = 0;
      for (const f of list) {
        const lines = splitLines(f.text);
        const body = [];
        for (const [a, b] of f.ranges) {
          if (body.length) body.push('   ⋮');
          for (let i = a; i <= Math.min(b, lines.length); i++) body.push(`${i}| ${lines[i - 1]}`);
        }
        const head = `── ${f.path}${f.ws ? ` · workspace_id=${f.ws}` : ''}${f.revision ? ` · revision ${f.revision}` : ''} · ${f.ranges.length === 1 && f.ranges[0][0] === 1 && f.ranges[0][1] >= lines.length ? `all ${lines.length} lines` : `lines ${f.ranges.map(r => `${r[0]}–${r[1]}`).join(', ')} of ${lines.length}`}${f.edited ? ' · edited in this task' : ''}`;
        const block = `${head}\n${body.join('\n')}`;
        if (used + block.length > maxChars) { left.push({ path: f.path, ws: f.ws, ranges: f.ranges }); continue; }
        parts.push(block); shown.push(f.path); used += block.length + 1;
      }
      const tail = left.length ? `\nAlso read earlier, not shown (no room): ${left.map(x => `${x.path} ${x.ranges.map(r => `${r[0]}–${r[1]}`).join(',')}`).join('; ')} — read again only if you need them.` : '';
      const text = `${title} — the CURRENT text of the files you read in this task (edits included). Use it; do NOT read these lines again. Line numbers are valid for edit_file.\n${parts.join('\n')}${tail}`;
      return { text, shown, left };
    },

    /** Paths and ranges (no text): kept with the task. */
    toJSON() {
      return [...files.values()].sort((a, b) => (b.edited || b.used) - (a.edited || a.used)).slice(0, 40)
        .map(f => ({ ws: f.ws, path: f.path, ranges: f.ranges, edited: !!f.edited }));
    },

    /** Restore paths + ranges, reading each file's CURRENT text through `read(ws, path)` → { text, revision } | null. */
    async reload(saved, read) {
      for (const s of saved || []) {
        const r = await Promise.resolve(read(s.ws, s.path)).catch(() => null);
        if (!r || r.text == null) continue;
        const total = splitLines(r.text).length;
        files.set(key(s.ws, s.path), {
          ws: s.ws, path: s.path, text: r.text, revision: r.revision || null,
          ranges: isSmall(r.text) ? [[1, total]] : mergeRanges((s.ranges || []).map(x => [x[0], Math.min(total, x[1])]).filter(x => x[0] <= total)),
          used: now(), edited: s.edited ? now() : null,
        });
      }
      return api;
    },
  };
  return api;
}
