/**
 * "What was noted after this reply?" — per message id, for the chip under an
 * assistant's reply.
 *
 * Two sources, one answer:
 *   live    memoryWriter's onNoted events, the moment a write lands;
 *   disk    assistant_memory.source_message_id, looked up in batches for
 *           replies rendered from history (one query per 50ms of new ids).
 *
 * The chip subscribes per message id (useSyncExternalStore), so a note landing
 * re-renders one chip, not the message list.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { memoryForMessages } from '../../db/snapshots';
import { onNoted, onAnyMemoryChanged } from '../../services/context/memoryWriter';
import { messageStore } from '../../db/store';

const byMessage = new Map();       // messageId -> { notes: [{ id, text, track }], assistantId }
const listeners = new Map();       // messageId -> Set<cb>
const requested = new Set();
let pending = new Set();
let timer = null;

const EMPTY = Object.freeze({ notes: [], assistantId: null });
const emit = (id) => listeners.get(id)?.forEach(cb => cb());

function set(messageId, entry) {
  byMessage.set(messageId, entry);
  emit(messageId);
}

onNoted(({ assistantId, messageId, added, updated }) => {
  if (!messageId) return;
  const prev = byMessage.get(messageId)?.notes || [];
  const next = [...prev.filter(n => !added.concat(updated).some(x => x.id === n.id)), ...added, ...updated];
  set(messageId, { notes: next, assistantId });
});

// A note deleted or edited elsewhere: refetch the messages we show chips for.
onAnyMemoryChanged(() => {
  const ids = [...byMessage.keys()];
  if (ids.length) memoryForMessages(ids).then(apply(ids)).catch(() => {});
});

const apply = (ids) => (rows) => {
  const grouped = new Map(ids.map(id => [id, []]));
  let assistant = new Map();
  rows.forEach((r) => {
    grouped.get(r.source_message_id)?.push({ id: r.id, text: r.text, track: r.track });
    assistant.set(r.source_message_id, r.assistant_id);
  });
  grouped.forEach((notes, id) => {
    const cur = byMessage.get(id);
    if (!notes.length && !cur) return;
    set(id, { notes, assistantId: assistant.get(id) || cur?.assistantId || null });
  });
};

function flush() {
  timer = null;
  const ids = [...pending];
  pending = new Set();
  if (ids.length) memoryForMessages(ids).then(apply(ids)).catch(() => {});
}

function request(messageId) {
  if (!messageId || requested.has(messageId)) return;
  requested.add(messageId);
  pending.add(messageId);
  if (!timer) timer = setTimeout(flush, 50);
}

// A room's first page: its replies' notes are read before the page shows.
messageStore.setPageHook(async (rows) => {
  const ids = (rows || []).filter(m => m.role === 'assistant' && m.id && !requested.has(m.id)).map(m => m.id);
  if (!ids.length) return;
  ids.forEach(id => requested.add(id));
  const found = await memoryForMessages(ids).catch(() => []);
  apply(ids)(found);
});

function subscribe(messageId, cb) {
  if (!listeners.has(messageId)) listeners.set(messageId, new Set());
  listeners.get(messageId).add(cb);
  return () => listeners.get(messageId)?.delete(cb);
}

/** { notes, assistantId } noted after this reply. `enabled` false = no lookup. */
export function useNoted(messageId, enabled = true) {
  useEffect(() => { if (enabled && messageId) request(messageId); }, [messageId, enabled]);
  const sub = useCallback(cb => subscribe(messageId, cb), [messageId]);
  const get = useCallback(() => byMessage.get(messageId) || EMPTY, [messageId]);
  return useSyncExternalStore(sub, get);
}
