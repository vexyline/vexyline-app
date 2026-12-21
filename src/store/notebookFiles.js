/**
 * Keeps the persisted state SMALL: long Notebook text lives in files, not in
 * the one AsyncStorage row that redux-persist writes.
 *
 * Why: redux-persist stores the whole state under one key. With documents
 * inside it, every change re-wrote every document's text, and on Android a
 * row past ~2 MB can't be read back ("Row too big to fit into CursorWindow")
 * — the saved state would be LOST on restart once the Notebook grew.
 *
 * Inbound (saving): content longer than INLINE_MAX is written to
 * documents/notebook/<id>.txt — only when it changed — and replaced by
 * { __file, len }. Outbound (loading): read back synchronously. The data
 * stays under the same key, so existing Notebooks migrate on their next save
 * with nothing lost; an entry whose file is missing keeps its preview.
 */
import { File, Directory, Paths } from 'expo-file-system';

export const INLINE_MAX = 4000;
const written = new Map();   // id -> signature of what's on disk

const sig = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
};

function fileFor(id) {
  const dir = new Directory(Paths.document, 'notebook');
  if (!dir.exists) dir.create();
  return new File(dir, `${String(id).replace(/[^\w-]/g, '_')}.txt`);
}

// Round 53: the same artifact object (unchanged in the state) → the same saved form, without
// hashing its text again. Every save (once a second while anything changes) hashed EVERY long
// document in the Library, character by character — a long freeze once the Library grew.
const outOf = new WeakMap();

export function externalize(a) {
  // Round 182: an entry whose text was still coming back when it was loaded keeps its file — never the
  // preview it shows meanwhile (saved, that preview had replaced a long document for good).
  if (a?.contentPending) {
    const { contentPending: pend, ...rest } = a;
    if (a.content === pend.shown) return { ...rest, content: pend.ref };
    return externalize(rest);              // edited meanwhile: what it says now
  }
  if (typeof a?.content !== 'string' || a.content.length <= INLINE_MAX) return a;
  const hit = outOf.get(a);
  if (hit) return hit;
  const out = externalizeNow(a);
  if (out !== a) outOf.set(a, out);
  return out;
}

function externalizeNow(a) {
  try {
    const f = fileFor(a.id);
    const s = sig(a.content);
    if (written.get(a.id) !== s) {
      if (!f.exists) f.create();
      f.write(a.content);
      written.set(a.id, s);
    }
    return { ...a, content: { __file: f.uri, len: a.content.length } };
  } catch {
    return a;   // couldn't write: keep it inline rather than lose it
  }
}

export function internalize(a) {
  const c = a?.content;
  // Round 182: an entry saved with only its preview by the start-up race (below) — still showing that
  // preview, unedited — gets its text back from its file, which was never deleted.
  if (a?.contentMissing && typeof c === 'string' && c === (a.preview || '')) return recovered(a);
  if (!c || typeof c !== 'object' || !c.__file) return a;
  try {
    const text = new File(c.__file).textSync();
    written.set(a.id, `${text.length}:loaded`);
    const out = { ...a, content: text };
    outOf.set(out, a);   // saved as it was loaded until it changes — no hashing on start
    return out;
  } catch {
    // Round 182: on the web and in the desktop app a long text comes back into memory in the background
    // at start (platform/web/file-system.js `hydrated`) — when the saved state was read first, the entry
    // showed its preview, was marked missing, and the next save kept only the preview: a long document
    // written by an assistant lost its text. Now the entry keeps its file and fillPending() puts the text
    // in as soon as it is there.
    try {
      if (new File(c.__file).exists) {
        const shown = a.preview || '';
        pending.add(a.id);
        return { ...a, content: shown, contentPending: { ref: c, shown } };
      }
    } catch { /* gone */ }
    return { ...a, content: a.preview || '', contentMissing: true };
  }
}

const pending = new Set();   // ids of entries whose text was still coming back when loaded

function recovered(a) {
  try {
    const f = fileFor(a.id);
    if (!f.exists) return a;
    const { contentMissing, ...rest } = a;
    try {
      const text = f.textSync();
      if (text.length <= a.content.length) return a;
      written.set(a.id, sig(text));
      return { ...rest, content: text };
    } catch {
      pending.add(a.id);
      return { ...rest, contentPending: { ref: { __file: f.uri, len: f.size || 0 }, shown: a.content } };
    }
  } catch { return a; }
}

/** Round 182: the texts that were still coming back at start, put into their entries (once each is
 *  readable). An entry edited meanwhile keeps the edit. → how many were filled. */
export async function fillPending(getState, dispatch, patch) {
  let n = 0;
  for (const id of [...pending]) {
    const a = (getState().notebook?.artifacts || []).find(x => x.id === id);
    pending.delete(id);
    if (!a?.contentPending) continue;
    try {
      const text = await new File(a.contentPending.ref.__file).text();
      const now = (getState().notebook?.artifacts || []).find(x => x.id === id);
      if (!now?.contentPending || now.content !== now.contentPending.shown) continue;
      written.set(id, sig(text));
      dispatch(patch({ id, content: text, contentPending: undefined }));
      n += 1;
    } catch { /* still not there: it stays pending in the saved state and comes back next start */ }
  }
  return n;
}

/** The Notebook slice, saved / loaded. */
export const saveNotebook = (inbound) => (inbound?.artifacts ? { ...inbound, artifacts: inbound.artifacts.map(externalize) } : inbound);
export const loadNotebook = (outbound) => (outbound?.artifacts ? { ...outbound, artifacts: outbound.artifacts.map(internalize) } : outbound);
