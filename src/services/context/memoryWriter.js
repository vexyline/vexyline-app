/**
 * Writes the notes an assistant keeps about a user, after the turn, off the
 * hot path.
 *
 * The categories come from the assistant's blueprint (`tracks`): a tutor keeps
 * "level" and "weak spots", a coach "goals" and "progress", a character "story
 * so far". This file doesn't know any of that — it hands the categories and
 * the latest exchange to the 'intent' role (small, local, free by default) and
 * applies the add/update/remove ops it returns, and merges the L2 `facts`
 * (Claudish) it returns into db/facts.js — the layer every assistant reads.
 *
 * One queue per assistant: turns that finish while a write is running are
 * batched into the next write instead of racing it.
 *
 * WHO WRITES. The 'intent' role (the device by default), then the assistant's
 * own connection. Without that fallback, a user chatting through a cloud
 * provider with no on-device model loaded never got a single note — and saw
 * nothing, because there was nothing to show.
 *
 * VISIBLE. Every note records the reply it came from (source_message_id), and
 * each write that changed something emits a "noted" event: the conversation
 * shows a chip under that reply, the Notebook updates its notes section.
 */
import { withRole, connectionForRole, connectionsList, isModelConnection } from '../llm/registry';
import { listMemory, addMemory, updateMemory, deleteMemory } from '../../db/snapshots';
import { mergeFact } from '../../db/facts';
import { parseClaudish } from './claudish';
import { SESSION_ID } from '../session';
import { parseJsonObject } from '../../utils/json';
import { blueprintOf } from '../../features/assistants/blueprint';

const MAX_NOTES = 40;
const MAX_OPS = 5;
const MAX_PENDING = 6;

// ── change notifications (editor, info sheet, useLLM reload) ────────────────
const listeners = new Map();
export function onMemoryChanged(assistantId, cb) {
  if (!listeners.has(assistantId)) listeners.set(assistantId, new Set());
  listeners.get(assistantId).add(cb);
  return () => listeners.get(assistantId)?.delete(cb);
}
const anyListeners = new Set();
const notedListeners = new Set();

/** Any assistant's notes changed (the Notebook's notes section). */
export function onAnyMemoryChanged(cb) { anyListeners.add(cb); return () => anyListeners.delete(cb); }

/**
 * A write changed notes: { assistantId, roomId, messageId, added: [{ id, text,
 * track }], updated: [...], removed: n }.
 */
export function onNoted(cb) { notedListeners.add(cb); return () => notedListeners.delete(cb); }

function emit(assistantId) {
  listeners.get(assistantId)?.forEach((cb) => { try { cb(); } catch { /* listener bug */ } });
  anyListeners.forEach((cb) => { try { cb(assistantId); } catch { /* listener bug */ } });
}

/** For edits made by the user (notes screen, editor), so every view reloads. */
export function notifyMemoryChanged(assistantId) { emit(assistantId); }

const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n)}…` : s || '');
const cleanNote = (s) => (typeof s === 'string'
  ? s.replace(/^[-*•\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 200)
  : '');

function systemFor(bp) {
  return [
    'You maintain short notes about a user for an assistant. Note categories:',
    ...bp.tracks.map(tr => `- ${tr.key}: ${tr.label}${tr.hint ? ` (${tr.hint})` : ''}`),
    '',
    'Output ONLY JSON: {"add":[{"track":"key","text":"..."}],"update":[{"ref":"n1","text":"..."}],"remove":["n2"]}',
    'Rules:',
    '- Only what the user said or clearly showed in the new messages. No guesses, no advice.',
    '- One fact per note, under 20 words, written about "the user".',
    '- Prefer updating an existing note over adding a near-duplicate.',
    '- Remove notes the new messages prove wrong or outdated.',
    '- If nothing is worth keeping: {"add":[],"update":[],"remove":[]}',
    '',
    // L2: the same evidence, as machine-readable facts (framework v2).
    'Also return "facts": an array of Claudish lines for facts worth keeping across assistants:',
    '  key=value|conf:0.0-1.0[|type:enum|unit:x|tags:a,b|exp:days]',
    '- dot.separated.keys, e.g. habits.smoking.frequency=never|conf:1.0',
    '- Values: a word, a number, true/false, or comma-separated for a list.',
    '- conf: 1.0 only for what the user stated plainly; 0.5–0.8 for what they implied.',
    '- exp: days after which it should be re-checked (moods, plans). Omit for lasting facts.',
    '- Only facts, never advice or summaries. No facts: "facts":[]',
  ].join('\n');
}

/** The assistant's record on this device (its routing), or null. */
function assistantRecord(id) {
  try { return require('../appState').appGetState()?.contacts?.contacts?.find(c => c.id === id && c.type === 'assistant') || null; } catch { return null; }   // eslint-disable-line global-require
}

async function writeNotes(assistantId, bp, batch, userId, connectionId) {
  const notes = (await listMemory(assistantId, { userId })) || [];
  const refs = notes.slice(0, MAX_NOTES).map((n, i) => ({ ...n, ref: `n${i + 1}` }));

  const user = [
    'Current notes:',
    refs.length ? refs.map(n => `${n.ref} [${n.track || '-'}] ${n.text}`).join('\n') : '(none)',
    '',
    'New messages:',
    ...batch.map(b => `User: ${clip(b.userText, 800)}\nAssistant: ${clip(b.reply, 600)}`),
  ].join('\n');

  // Round 133: the assistant's own order for background work, when it has one.
  const own = assistantRecord(assistantId);
  const ask = (options) => withRole('intent', async (provider) => {
    const out = await provider.generate({
      messages: [{ role: 'system', content: systemFor(bp) }, { role: 'user', content: user }],
      temperature: 0.1,
      maxTokens: 600,
    });
    return out?.text;
  }, { ...options, assistant: own });

  // The 'intent' role is the on-device model by default, and a small one
  // cannot reliably produce this JSON — the symptom being that notes simply
  // never appeared. If its answer isn't usable, ask a real model once
  // (the assistant's own connection, else any provider).
  let text = await ask({ extra: connectionId ? [connectionId] : 'hosted' });
  if (!parseJsonObject(text)) {
    const fallback = connectionId || connectionsList().find(c => c.id !== 'local' && isModelConnection(c))?.id;
    if (fallback && connectionForRole('intent').id === 'local') {
      if (__DEV__) console.log('[memory] on-device output unusable, retrying on', fallback);
      text = await ask({ connectionId: fallback });
    }
  }

  // The newest reply in the batch is the note's source.
  const last = batch[batch.length - 1] || {};
  const sourceMessageId = last.messageId || null;
  const added = [];
  const updated = [];

  const ops = parseJsonObject(text);
  if (!ops) {
    if (__DEV__) console.log('[memory] no usable notes JSON; nothing written');
    return;
  }

  const byRef = new Map(refs.map(n => [n.ref, n]));
  const trackKeys = new Set(bp.tracks.map(tr => tr.key));
  let changed = false;
  let removed = 0;

  for (const ref of (Array.isArray(ops.remove) ? ops.remove : []).slice(0, MAX_OPS)) {
    const n = byRef.get(ref);
    if (!n) continue;
    await deleteMemory(n.id);
    byRef.delete(ref);
    removed += 1; changed = true;
  }

  for (const u of (Array.isArray(ops.update) ? ops.update : []).slice(0, MAX_OPS)) {
    const n = byRef.get(u?.ref);
    const txt = cleanNote(u?.text);
    if (!n || !txt || txt === n.text) continue;
    await updateMemory(n.id, { text: txt, sourceMessageId });
    updated.push({ id: n.id, text: txt, track: n.track || null });
    changed = true;
  }

  const room = Math.max(0, MAX_NOTES - notes.length + removed);
  const seen = new Set(notes.map(n => (n.text || '').toLowerCase()));
  for (const a of (Array.isArray(ops.add) ? ops.add : []).slice(0, Math.min(MAX_OPS, room))) {
    const txt = cleanNote(a?.text);
    if (!txt || seen.has(txt.toLowerCase())) continue;
    seen.add(txt.toLowerCase());
    const track = trackKeys.has(a?.track) ? a.track : null;
    const id = await addMemory({ assistantId, userId, track, text: txt, sourceMessageId });
    added.push({ id, text: txt, track });
    changed = true;
  }

  // L2 facts: merged (db/facts.js applies confidence/lifecycle rules) with
  // scope 'global', so every assistant reads what this one established.
  // At most 3 facts per turn (was 12): facts are for durable things, and
  // twelve a turn is how the list grew until it was sent with every message.
  const factLines = Array.isArray(ops.facts) ? ops.facts.slice(0, 3) : [];
  if (factLines.length) {
    const { facts, errors } = parseClaudish(factLines.map(String).join('\n'));
    if (errors.length && __DEV__) console.log('[memory] claudish parse_error', errors.map(e => e.parse_error));
    for (const f of facts) {
      await mergeFact({
        ...f,
        scope: 'global',
        userId: userId || null,
        source: { instance_id: assistantId, session_id: SESSION_ID },
      }).catch(e => console.warn('[memory] fact', e?.message));
    }
  }

  if (changed) {
    emit(assistantId);
    const event = { assistantId, roomId: last.roomId || null, messageId: sourceMessageId, added, updated, removed };
    notedListeners.forEach((cb) => { try { cb(event); } catch { /* listener bug */ } });
  }
}

const queues = new Map();   // assistantId -> { running, pending: [] }

async function drain(assistantId, bp, q) {
  q.running = true;
  try {
    while (q.pending.length) {
      const batch = q.pending.splice(0);
      // Group by speaker: in a multiparty room each human gets their own notes.
      const byUser = new Map();
      batch.forEach((b) => {
        const k = b.userId || '';
        if (!byUser.has(k)) byUser.set(k, []);
        byUser.get(k).push(b);
      });
      for (const [userId, items] of byUser) {
        try {
          await writeNotes(assistantId, bp, items, userId || null, q.connectionId);
        } catch (e) {
          console.warn('[memory] write failed:', e?.message);
        }
      }
    }
  } finally {
    q.running = false;
  }
}

/**
 * Fire-and-forget after a successful turn. No-op for assistants that track
 * nothing.
 */
export function recordExchange({
  assistant, userText, reply, userId = null, messageId = null, roomId = null,
}) {
  if (!assistant?.id || !userText?.trim() || !reply?.trim()) return;
  const bp = blueprintOf(assistant);
  if (!bp?.tracks?.length) return;

  let q = queues.get(assistant.id);
  if (!q) { q = { running: false, pending: [] }; queues.set(assistant.id, q); }
  q.connectionId = assistant.connectionId || null;
  q.pending.push({ userText, reply, userId, messageId, roomId });
  if (q.pending.length > MAX_PENDING) q.pending.splice(0, q.pending.length - MAX_PENDING);
  if (!q.running) drain(assistant.id, bp, q);
}
