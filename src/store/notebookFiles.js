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
  if (!c || typeof c !== 'object' || !c.__file) return a;
  try {
    const text = new File(c.__file).textSync();
    written.set(a.id, `${text.length}:loaded`);
    const out = { ...a, content: text };
    outOf.set(out, a);   // saved as it was loaded until it changes — no hashing on start
    return out;
  } catch {
    return { ...a, content: a.preview || '', contentMissing: true };
  }
}

/** The Notebook slice, saved / loaded. */
export const saveNotebook = (inbound) => (inbound?.artifacts ? { ...inbound, artifacts: inbound.artifacts.map(externalize) } : inbound);
export const loadNotebook = (outbound) => (outbound?.artifacts ? { ...outbound, artifacts: outbound.artifacts.map(internalize) } : outbound);
