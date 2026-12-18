/**
 * The text of documents still being WRITTEN, outside redux.
 *
 * A document streams in for minutes. Pushing its growing text into the
 * notebook slice every few hundred ms made redux-persist re-serialise and
 * write the whole (persisted) notebook several times a second — the app
 * slowed to a crawl and could be killed. Now the live text lives here; the
 * artifact in redux gets its content once, when writing ends.
 *
 * Readers subscribe per artifact id (useDocumentDraft), so only the open
 * document screen and its link card re-render.
 */
import { useCallback, useSyncExternalStore } from 'react';

const drafts = new Map();     // artifactId -> text
const listeners = new Map();  // artifactId -> Set<cb>

/**
 * Round 53: the live text is ALSO kept on disk (documents/drafts/<id>.md, every few
 * seconds) — the app killed while writing a report left a document with 0 words. On the
 * next start `recoverDrafts` gives every document still marked "writing" what was saved.
 * Injected (no expo import here): node tests run this file as is.
 */
let disk = null;   // { write(id, text), read(id) → text | null, remove(id), list() → ids }
export function setDraftDisk(d) { disk = d; }
const SAVE_MS = 2500;
const pending = new Map();   // id -> timer

function saveSoon(id) {
  if (!disk || pending.has(id)) return;
  pending.set(id, setTimeout(() => {
    pending.delete(id);
    const text = drafts.get(id);
    if (text != null) { try { disk.write(id, text); } catch { /* the next tick tries again */ } }
  }, SAVE_MS));
}

export function setDraft(id, text) {
  drafts.set(id, text);
  saveSoon(id);
  listeners.get(id)?.forEach(cb => cb());
}
export function endDraft(id) {
  drafts.delete(id);
  clearTimeout(pending.get(id)); pending.delete(id);
  // The finished text is in redux now, saved within a second or so: the copy goes a little later.
  if (disk) setTimeout(() => { try { disk.remove(id); } catch { /* */ } }, 8000);
  listeners.get(id)?.forEach(cb => cb());
}
export const getDraft = (id) => drafts.get(id);

/**
 * After a restart: documents still marked as being written get the text saved on disk
 * (or are closed as they are) and say they were interrupted. → patches to dispatch. Pure
 * over the artifacts and the disk — tested.
 */
export function recoverDrafts(artifacts) {
  const out = [];
  for (const a of artifacts || []) {
    if (!a?.writing || drafts.has(a.id)) continue;
    let text = null;
    try { text = disk?.read(a.id) ?? null; } catch { text = null; }
    const kept = typeof a.content === 'string' ? a.content : '';
    out.push({ id: a.id, writing: false, interrupted: true, ...(text && text.length > kept.length ? { content: text } : {}) });
  }
  return out;
}

/** Live text of a document being written, or undefined. */
export function useDocumentDraft(id) {
  const sub = useCallback((cb) => {
    if (!listeners.has(id)) listeners.set(id, new Set());
    listeners.get(id).add(cb);
    return () => listeners.get(id)?.delete(cb);
  }, [id]);
  const get = useCallback(() => (id ? drafts.get(id) : undefined), [id]);
  return useSyncExternalStore(sub, get);
}
