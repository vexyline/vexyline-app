/**
 * Assistant replies, outside React.
 *
 * A reply used to belong to the room screen: useLLM held the request and the
 * thread history, and leaving the room aborted the answer. Now a reply is a
 * JOB (kind 'chat'):
 *
 *   - it keeps generating after the user leaves the room — the text streams
 *     into messageStore, which is module-level and persisted, so the room
 *     shows the finished reply when reopened;
 *   - it appears in the Notebook's dock while running and can be cancelled
 *     there (the room's own dock hides chat jobs: the bubble already shows it);
 *   - its snapshot records the job id, so Message info and the Jobs screen
 *     point at each other.
 *
 * TOOLS. With a provider that supports tools, the turn is an agent loop
 * (services/context/agent.js): the bubble shows what it is doing as
 * `activity` ("Searching: …", "Reading example.com") and the job's detail
 * says the same. When the model starts a document (create_document), the
 * rest of its output streams into a `report` artifact in the Notebook, the
 * reply becomes a short link to it (message.artifactId), and the document
 * is indexed so later turns can look things up in it.
 *
 * One reply per room at a time: sending while a reply is running stops it
 * first, which is what the composer's stop button did before.
 *
 * INVARIANTS (carried over from useLLM)
 *   - `full` from the provider is authoritative; never `full += token`
 *     (on-device, `token` IS the accumulated string).
 *   - A stopped reply keeps its partial text, and the partial goes into
 *     history so the next turn has coherent context.
 *   - History per room lives here, newest first, seeded from SQLite on the
 *     first turn after launch.
 *   - The WHOLE assistant record travels into runTurn (blueprint, knowledge,
 *     connectionId); picking fields is how features break silently.
 */
import { generateLocalId } from '../../utils/guestId';
import { asAppPage } from '../apps/inspect';
import { messageStore } from '../../db/store';
import { recentTurns, listMessages } from '../../db/messages';
import { listMemory } from '../../db/snapshots';
import { runTurn } from '../context/contextManager';
import { interruptOnDevice } from '../executorchService';
import { startJob, cancelJob, appDispatch } from '../jobs/jobs';
import { placeFor } from '../context/place';
import { addArtifact, patchArtifact, removeArtifact } from '../../store/slices/notebookSlice';
import { setDraft, endDraft } from '../../features/notebook/documentDrafts';
import { ingestArtifact } from '../rag/ingest';
import { describeImages } from '../vision/describe';
import { cachedToolResult, cacheToolResult } from '../../db/facts';
import { capabilitiesSnapshot, toolGaps } from '../context/capabilities';
import { SESSION_ID } from '../session';
import { appGetState } from '../appState';
import { resolveProvider } from '../llm/registry';
import { updateRoomMeta } from '../../store/slices/roomsSlice';
import { syncConversation, syncNotebook } from '../map';
import { readBytes } from '../documents/storage';
import { systemPromptFor } from '../../features/assistants/blueprint';
import { describeLLMError } from '../llm/errors';
import { connectionById, connectionLabel, connectionForRole } from '../llm/registry';
import { isPrivateRoom, onDeviceConnection } from '../e2e/privacy';
import { answerOnHost, roomHostOnline, setMentionResponder } from '../server/roomSync';
import { tagOf } from '../../features/people/mentions';
import { namesHandle, assistantHandle } from '../../features/people/handles';
import { notify } from '../../ui/notifyStore';
import { transcribeAudio } from '../speech/transcribeAudio';
import { t as tx, originOf } from '../../i18n';

const FLUSH_MS = 60;
const MAX_HISTORY = 120;   // the budget cuts long before this; this is memory

// roomId -> [{ id, role, originalText, createdAt }], NEWEST FIRST.
const HISTORIES = new Map();
// roomId -> { jobId, replyId }
const running = new Map();

const now = () => new Date().toISOString();
const words = (s) => (s ? s.trim().split(/\s+/).length : 0);

function pushHistory(roomId, entry) {
  if (!HISTORIES.has(roomId)) HISTORIES.set(roomId, []);
  const h = HISTORIES.get(roomId);
  h.unshift(entry);
  if (h.length > MAX_HISTORY) h.length = MAX_HISTORY;
}

export function clearHistory(roomId) { HISTORIES.set(roomId, []); }
export function clearAllHistories() { HISTORIES.clear(); }

// Messages sent to a room while its reply works (round 38 V3): roomId → [{ text, id, … }].
const inbox = new Map();

/** The job id of the reply running in a room, or null. */
export const runningReply = (roomId) => running.get(roomId)?.jobId || null;

/**
 * HYBRID: THE PHONE STARTS, THE HOST FINISHES (round 43 A7 — first step).
 * A reply working on this phone when the app goes to the background (and
 * stays there a few seconds) is HANDED OVER to the room's host: the host gets
 * the assistant's settings (its key sealed to it), answers the same message,
 * and this phone's half-written reply goes. Only in a room synced with a host
 * that is online, for an assistant whose model the host can run.
 */
// Round 56: almost at once — Android pauses the app's JavaScript soon after it leaves the screen,
// and an 8 s timer often never fired: the turn stopped instead of going on on the host.
const HANDOFF_AFTER_MS = 600;
let bgWatch = null;
let bgTimer = null;
function watchBackground() {
  if (bgWatch) return;
  try {
    const { AppState } = require('react-native');   // eslint-disable-line global-require
    bgWatch = AppState.addEventListener('change', (st) => {
      clearTimeout(bgTimer);
      if (st === 'background') bgTimer = setTimeout(() => { handOffRunning().catch(() => {}); }, HANDOFF_AFTER_MS);
    });
  } catch { bgWatch = { remove() {} }; }
}

export async function handOffRunning() {
  const state = appGetState?.();
  if (!state) return 0;
  let n = 0;
  for (const [roomId, r] of [...running]) {
    const room = (state.rooms?.rooms || []).find(x => x.id === roomId);
    if (!room?.sync?.instanceId || !roomHostOnline(roomId) || !r.userMessageId) continue;
    const a = (state.contacts?.contacts || []).find(x => x.id === r.assistantId);
    const conns = state.connections?.connections || [];
    const { hostSpecOf, pushHostConfig } = require('../../features/assistants/hostConfig');   // eslint-disable-line global-require
    if (!a || !hostSpecOf(a, conns)) continue;
    try {
      await pushHostConfig(room.sync.instanceId, a, conns, { answersOn: a.answersOn === 'host' ? 'host' : 'device', withKeys: true });
      const { turnStateOf } = require('../agent/turnState');   // eslint-disable-line global-require
      const turn = turnStateOf({ messageId: r.userMessageId, replyId: r.replyId, steps: r.steps || [] });
      const job = await answerOnHost(roomId, r.userMessageId, a.id, { handoff: true, turn });
      if (!job) continue;
      cancelJob(r.jobId);
      messageStore.remove(roomId, [r.replyId]);
      n += 1;
    } catch (e) { console.warn('[handoff]', e?.message); }
  }
  return n;
}

/** Stop the room's running reply. Its partial text stays. */
export function stopRoom(roomId) {
  const r = running.get(roomId);
  if (r) cancelJob(r.jobId);
}

function subjectOf(assistant) {
  return {
    ...assistant,
    id: assistant.id || null,
    systemPrompt: systemPromptFor(assistant),
    contextStrategy: assistant.contextStrategy || 'session',
    connectionId: assistant.connectionId || null,
  };
}

const ASKS_TO_SEARCH = /\b(search|look up|lookup|google|wikipedia|wiki|internet|online|web|latest|news|busca|buscar|cherche|szukaj)\b/i;

/**
 * One line for the bubble when a reply succeeded with a caveat, else null.
 * (Details stay in Message info.)
 */
/**
 * The reply says it changed or saved something, but no tool that changes or
 * saves anything succeeded in this reply → say so on the message. A model
 * claiming an edit it never made ("I've updated the document") was the
 * failure in the reported transcript; this makes it visible every time.
 */
const CLAIM = /\b(i(?:'ve| have)? (?:edited|updated|changed|saved|fixed|rewritten|rewrote|modified|added)|(?:has|have) been (?:edited|updated|saved|changed|modified)|(?:he|ya) (?:editado|actualizado|guardado))/i;
// Cyrillic: no \b (it never matches next to Cyrillic letters in JavaScript).
const CLAIM_RU = /(изменил|обновил|сохранил|отредактировал|исправил)/i;
// Round 122: what a step's words were made from (the key and its values) goes with them — the
// bubble words them again in the language shown now. "↳ " (a helper's step) stays in front.
function withOrigin(label) {
  const plain = String(label).replace(/^↳ /, '');
  const o = originOf(plain);
  return o ? { o, ...(plain !== label ? { sub: true } : {}) } : { o: undefined };
}

const CHANGING = new Set(['edit_document', 'create_document', 'edit_file', 'undo_edit', 'undo_file_edit', 'forward_artifact', 'save_facts', 'set_reminder', 'run_command', 'mcp_call',
  // Round 122: goals and reminders change things too — "I changed the goal to 19:40" after set_goal
  // got "No change was saved" under it.
  'remind', 'remember', 'ask_approval', 'machine_run', 'machine_browse', 'post_to_room']);
// Any tool whose name says it changes something (set_goal, delete_goal, pause_goal, plan_update…).
const CHANGING_NAME = /^(set|save|create|edit|update|delete|remove|pause|start|finish|stop|cancel|plan)_/;
export function unbackedClaim(text, toolLog = [], wroteDocument = false) {
  if (wroteDocument || !(CLAIM.test(String(text || '')) || CLAIM_RU.test(String(text || '')))) return null;
  if (toolLog.some(t => (CHANGING.has(t.name) || CHANGING_NAME.test(String(t.name || ''))) && t.ok !== false)) return null;
  return 'No change was saved in this reply — no edit tool ran.';
}

export function noticeFor(turn, { assistant, userText = '' }) {
  const failed = (turn.attempts || []).filter(a => a.error && a.error !== 'not loaded');
  if (failed.length) {
    const who = connectionLabel(connectionById(failed[0].connectionId)) || failed[0].connectionId;
    const by = turn.connection?.id === 'local' ? 'this device' : connectionLabel(turn.connection);
    return `${who} failed (${failed[0].error}); answered by ${by}.`;
  }
  const toolErr = (turn.toolLog || []).filter(tl => !tl.ok);
  if (toolErr.length) {
    return `${toolErr.length === 1 ? 'A' : toolErr.length} ${toolErr[0].name === 'read_page' ? 'page read' : 'search'}${toolErr.length > 1 ? 'es' : ''} failed; the answer may be incomplete.`;
  }
  if (!turn.toolsOffered && assistant?.webSearch !== false && ASKS_TO_SEARCH.test(userText)) {
    return `Can't search with ${turn.connection?.id === 'local' ? 'the on-device model' : connectionLabel(turn.connection)}: answered from what it knows.`;
  }
  return null;
}

/**
 * Post the user's message and start the assistant's reply as a job.
 *
 * @param onFinished (text) => void   called once with the final text on
 *        success only (not on stop or failure). The room uses it for
 *        auto-speak — and must check it is still mounted.
 * @returns { jobId, replyId, userMessageId }
 */
/**
 * @param ephemeral  a spirit asked from the composer: the question and the
 *        reply are shown to this user only and never written to the
 *        conversation (db/store.js skips SQLite for ephemeral messages). Its
 *        thread is kept under its own history key, so the room's assistant
 *        doesn't inherit it. The spirit still has its full abilities.
 */
/** The room a spirit is asked in, compact: last messages, ~220 chars each. */
async function roomAsideOf(roomId) {
  // Round 96: in an encrypted room a spirit sees only what is addressed to it — not the conversation.
  if (isPrivateRoom(roomId)) return null;
  const rows = (await listMessages(roomId, { limit: 24 }).catch(() => []))
    .filter(m => !m.ephemeral && m.originalText?.trim()).slice(0, 16).reverse();
  if (!rows.length) return null;
  const room = (appGetState().rooms?.rooms || []).find(r => r.id === roomId);
  const line = (m) => `${m.displayName || (m.role === 'assistant' ? 'Assistant' : 'User')}: ${m.originalText.replace(/\s+/g, ' ').slice(0, 220)}`;
  return { title: room?.title || null, transcript: rows.map(line).join('\n') };
}

/** "The first words of the question" as a title: the fallback, no model call. */
export function quickTitle(text) {
  // Latin, Cyrillic, CJK, digits — no \p{L} (not guaranteed on Hermes).
  const words = String(text || '').replace(/[\n\r]+/g, ' ').replace(/[^A-Za-z0-9\u00c0-\u024f\u0400-\u04ff\u4e00-\u9fff\s'-]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const t = words.slice(0, 6).join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

async function nameConversation(roomId, assistant, userText, replyText, connection = null) {
  const room = (appGetState().rooms?.rooms || []).find(r => r.id === roomId);
  if (!room || room.titleAuto === false) return;                       // renamed by the user
  if (room.title && room.title !== assistant.name && room.title !== room.code) return;   // already named
  let title = null;
  try {
    // The provider that JUST answered (the one the user chose) — the
    // 'intent' role is usually the small on-device model or unset. And room
    // to think: at maxTokens 16 a reasoning model returned nothing, so the
    // first-words fallback won every time.
    const provider = connection ? await resolveProvider(connection) : null;
    if (provider) {
      const out = await provider.generate({
        messages: [
          { role: 'system', content: 'Give a 2-5 word title for this conversation. Reply with the title only, no quotes.' },
          { role: 'user', content: `${String(userText).slice(0, 300)}\n---\n${String(replyText).slice(0, 200)}` },
        ],
        maxTokens: 400,
        temperature: 0.2,
      });
      const line = String(out?.text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim().split('\n')[0] || '';
      title = line.replace(/^(title:\s*)/i, '').replace(/^["'«“*]+|["'»”.*]+$/g, '').trim().slice(0, 60) || null;
    }
  } catch { title = null; }
  title = title && title.split(/\s+/).length <= 8 ? title : quickTitle(userText);
  if (title) appDispatch(updateRoomMeta({ roomId, changes: { title, titleAuto: true } }));
}

const MAX_HANDOFFS = 3;
const handoffTarget = (id) => (appGetState().contacts?.contacts || []).find(c => c.id === id && c.type === 'assistant') || null;   // a chain of hand-offs stops here: no endless loops

/**
 * @param from  a hand-off: { assistant, depth } — the step comes from another
 *        assistant, not the user. Its instructions are shown as a message
 *        from that assistant to this one, and this turn reads them as the
 *        request. Chains stop at MAX_HANDOFFS.
 */
// ── Photos and what a model saw in them ─────────────────────────────────────
const SEEN_KEEP = 4;

/** Photos from this room's last few messages that no model has described yet. */
/** Entries with this message, and forwarded since this assistant last answered (newest first, ≤ 4). */
function sharedEntriesFor(roomId, sentEntries = [], assistantId = null) {
  const out = [...(sentEntries || [])];
  try {
    for (const m of (messageStore.snapshot(roomId)?.data || []).slice(0, 12)) {
      if (m.role === 'assistant' && (!assistantId || m.assistantId === assistantId)) break;
      if (!m.forwarded) continue;
      for (const a of m.attachments || []) if (a.type === 'artifact' && a.artifactId) out.push(a);
    }
  } catch { /* */ }
  const seen = new Set();
  return out.filter(a => a?.artifactId && !seen.has(a.artifactId) && seen.add(a.artifactId)).slice(0, 4);
}

/** Their text, written out — each cut to its share of `budget` characters, with its id to read on. */
async function entryExcerpts(list, { budget = 24000 } = {}) {
  // eslint-disable-next-line global-require
  const { artifactPlainText } = require('../../features/notebook/plainText');
  const arts = appGetState().notebook?.artifacts || [];
  const each = Math.floor(budget / Math.max(1, list.length));
  const parts = [];
  for (const a of list) {
    const art = arts.find(x => x.id === a.artifactId);
    if (!art) continue;
    let text = '';
    try { text = (await artifactPlainText(art, { colors: {} })).text || ''; } catch { text = ''; }
    if (!text.trim()) continue;
    const cut = text.length > each;
    parts.push(`[Attached entry ${art.id}: ${art.title || 'Library entry'}]\n${text.slice(0, each)}${cut ? `\n[…continues — read_artifact(id: "${art.id}", from_char/from_line) for the rest]` : ''}\n[End of ${art.title || 'entry'}]`);
  }
  return parts.join('\n\n');
}

/**
 * Photos the model should SEE with this turn. Every photo people sent since this assistant last
 * answered (round 74: a FORWARDED photo was skipped when a model had described it elsewhere — its
 * `seen` came from another room — so "make a picture of the last image" never looked at it), then
 * older recent ones no model has described yet. Newest first, at most 4.
 */
function unseenRecentPhotos(roomId, already = [], assistantId = null) {
  try {
    const have = new Set(already.map(a => a.artifactId).filter(Boolean));
    const arts = appGetState().notebook?.artifacts || [];
    const recent = (messageStore.snapshot(roomId)?.data || []).slice(0, 8);   // newest first (the list's order)
    const out = [];
    let fresh = true;   // newer than this assistant's last answer
    for (const m of recent) {
      if (m.role === 'assistant' && (!assistantId || m.assistantId === assistantId || m.userId === assistantId)) fresh = false;
      for (const a of m.attachments || []) {
        if (a.type !== 'image' || !a.uri || !a.artifactId || have.has(a.artifactId)) continue;
        const art = arts.find(x => x.id === a.artifactId);
        if (!art) continue;
        if ((fresh && m.role !== 'assistant') || !(art.seen?.length)) { out.push(a); have.add(a.artifactId); }
      }
    }
    return out.slice(0, 4);
  } catch { return []; }
}

function rememberSeen(images, entry) {
  const arts = appGetState().notebook?.artifacts || [];
  for (const im of images) {
    if (!im.artifactId) continue;
    const art = arts.find(x => x.id === im.artifactId);
    if (!art) continue;
    const seen = [{ ...entry, text: String(entry.text || '').slice(0, 1200), at: now() }, ...(art.seen || [])].slice(0, SEEN_KEEP);
    appDispatch(patchArtifact({ id: art.id, seen }));
  }
}

/**
 * A finished "document" that is really a web page (an assistant wrote an app
 * as a report) becomes an App entry — the page runs instead of showing as text.
 */
function finishedDocument(text) {
  const page = asAppPage(text);
  return page ? { type: 'app', content: page } : { content: text };
}

export function sendAssistantMessage({
  roomId, assistant, text, userId = null, displayName = null, avatarColor = null,
  multiparty = false, onFinished, attachments = [], ephemeral = false, from = null,
  // A message already in the room (someone else's, in a server) that this assistant answers.
  existingMessageId = null,
  // Round 121: what the room shows for the asking message when the model gets more (a goal's check: "⏱ <goal>").
  shownAs = null,
}) {
  // Round 96 — an ENCRYPTED room: only an assistant with an on-device model answers there (nothing
  // of the room may go to a provider). Others say why, once, and do not run.
  if (isPrivateRoom(roomId)) {
    const conn = (assistant?.connectionId && connectionById(assistant.connectionId)) || connectionForRole('chat');
    if (!onDeviceConnection(conn)) {
      notify({ kind: 'info', icon: 'lock', text: tx('e2e.assistantBlocked', '{{name}} does not answer in encrypted rooms — only assistants with an on-device model do.', { name: assistant?.name || tx('e2e.theAssistant', 'This assistant') }) });
      onFinished?.(null);
      return null;
    }
  }
  const requestedAt = Date.now();   // the reply's timeline starts at the tap
  const sentMedia = (attachments || []).filter(a => (a.type === 'image' || a.type === 'video') && a.uri);
  // Notebook entries going with the message (pasted text): their cards show
  // in the bubble, and the turn sees them as attached (contextManager).
  const sentEntries = (attachments || []).filter(a => a.type === 'artifact' && a.artifactId);
  // A video reaches a seeing model as its still frame (a model cannot watch it).
  const sentImages = sentMedia
    .map(a => (a.type === 'video' ? (a.thumbUri ? { ...a, type: 'image', uri: a.thumbUri, mime: 'image/jpeg', videoFrame: true } : null) : a))
    .filter(Boolean);
  // Round 173 — "when I create 1v1 room with assistant … I can't send voice message it just shows uploaded …
  // in room nothing ever appears": a voice message counted as nothing here (only photos, videos and texts
  // did) and was dropped after it had been saved. Now it shows at once; what it says is transcribed, and
  // the assistant answers those words (they show under the recording, as any transcript does).
  const sentAudio = (attachments || []).filter(a => a.type === 'audio' && a.uri);
  if (roomId && assistant && !existingMessageId && !text?.trim() && sentAudio.length && !sentMedia.length && !sentEntries.length) {
    const id = generateLocalId();
    messageStore.add(roomId, { id, clientMessageId: id, avatarColor, userId, displayName, originalText: '', role: 'user', isOwn: true, createdAt: now(), ephemeral, attachments: sentAudio });
    transcribeAudio(sentAudio[0]).then(
      (heard) => sendAssistantMessage({ roomId, assistant, text: heard, userId, displayName, avatarColor, multiparty, onFinished, ephemeral, from, existingMessageId: id }),
      (e) => {
        notify({ kind: 'error', icon: 'mic-off', text: e?.code === 'noProvider'
          ? tx('assistant.voice.noSpeech', '{{name}} cannot hear voice messages: add a provider with speech to text (Settings → Routing).', { name: assistant.name })
          : e?.code === 'empty' ? tx('room.transcribe.empty', 'No words were heard in it')
            : tx('room.transcribe.failed', 'Could not transcribe it — try again') });
        onFinished?.(null);
      },
    );
    return { jobId: null, replyId: null, userMessageId: id, listening: true };
  }
  if (!roomId || !assistant || (!text?.trim() && !sentMedia.length && !sentEntries.length)) return null;
  // Photos sent alone: the bubble shows just the photos; the model is asked about them.
  const shownText = text || '';
  if (!text?.trim() && !sentMedia.length) {
    // eslint-disable-next-line no-param-reassign
    text = sentEntries.length > 1 ? 'Read the attached texts.' : 'Read the attached text.';
  } else if (!text?.trim()) {
    // eslint-disable-next-line no-param-reassign
    text = sentMedia.some(a => a.type === 'video')
      ? (sentMedia.length > 1 ? 'What is in these photos and videos? (Videos are shown as one still frame.)' : 'What is in this video? (You see one still frame of it.)')
      : (sentMedia.length > 1 ? 'What is in these photos?' : 'What is in this photo?');
  }
  // Photos from the last few messages that no model has looked at yet (sent
  // alone, or when no seeing model was available): looked at now, with this
  // question — the photo is not forgotten just because the reply came later.
  const images = [...sentImages, ...unseenRecentPhotos(roomId, sentImages, assistant?.id)];
  // A reply of THIS assistant is working: the message is not a stop — it is
  // shown now and the reply reads it at its next step (round 38 V3).
  const busy = running.get(roomId);
  if (busy && busy.assistantId === assistant.id && !ephemeral && !from && !existingMessageId && text?.trim() && !sentMedia.length) {
    const id = generateLocalId();
    messageStore.add(roomId, { id, clientMessageId: id, avatarColor, userId, displayName, originalText: shownText, role: 'user', isOwn: true, createdAt: now() });
    inbox.set(roomId, [...(inbox.get(roomId) || []), { text, id, userId, displayName, avatarColor }]);
    return { jobId: busy.jobId, replyId: busy.replyId, userMessageId: id, queued: true };
  }
  stopRoom(roomId);

  const subject = subjectOf(assistant);
  const strategy = subject.contextStrategy;

  // One thread per spirit, so an aside never joins the room's history.
  const historyKey = ephemeral ? `${roomId}#spirit:${assistant.id}` : roomId;

  const userMessageId = existingMessageId || generateLocalId();
  if (!existingMessageId) messageStore.add(roomId, from ? {
    // A hand-off: shown as the first assistant speaking to this one.
    id: userMessageId, clientMessageId: userMessageId,
    userId: from.assistant.id, assistantId: from.assistant.id,
    displayName: `${from.assistant.name} → ${assistant.name}`,
    avatarColor: from.assistant.avatarColor,
    originalText: text, role: 'assistant', isOwn: false, createdAt: now(), handoff: true,
  } : {
    id: userMessageId, clientMessageId: userMessageId,
    avatarColor, userId, displayName,
    originalText: shownAs || shownText, role: 'user', isOwn: true, createdAt: now(), ephemeral, ...(shownAs ? { goalCheck: true } : {}),
    ...(sentMedia.length || sentEntries.length ? { attachments: [...sentMedia, ...sentEntries] } : {}),
  });

  // ANSWERS ON THE HOST (round 37 H2): the phone only sends; the host answers —
  // its reply streams back into the room, and goes on while this phone sleeps.
  // With the host out of reach, this phone answers as before.
  const room = (appGetState()?.rooms?.rooms || []).find(r => r.id === roomId);
  // A PUBLIC assistant of a server (round 39 S7): its host answers this message
  // by itself (the room's only assistant) — this phone only sends it.
  // A SERVER room, and the server's host answers this assistant (round 42 A1 —
  // servers are host-first): the host replies; this phone answering too would
  // write it twice.
  if (!ephemeral && !from && room?.serverId) {
    const sv = (appGetState()?.contacts?.servers || []).find(x => x.id === room.serverId);
    const sa = (sv?.assistants || []).find(x => x.id === assistant.id);
    if (sa && (sa.answersOn === 'host' || sa.served)) return { jobId: null, replyId: null, userMessageId, onHost: true };
  }
  // A server's assistant kept as a contact (round 41 E2): its owner's phone or
  // the host answers in its server — this phone only sends, never answers it.
  if (!ephemeral && !from && ((assistant.remote && !assistant.useOwnProvider) || assistant.serverRef)) {
    if (!room?.sync?.instanceId || !roomHostOnline(roomId)) {
      notify({ kind: 'error', icon: 'wifi-off', text: tx('publicAssistants.offline', '{{name}} answers on its host — this room is not connected to it right now', { name: assistant.name }) });
    }
    return { jobId: null, replyId: null, userMessageId, onHost: true };
  }
  if (!ephemeral && !from && !existingMessageId && assistant.answersOn === 'host' && room?.sync?.instanceId
    && (!assistant.hostInstance || assistant.hostInstance === room.sync.instanceId) && roomHostOnline(roomId)) {
    answerOnHost(roomId, userMessageId, assistant.id).catch((e) => notify({
      kind: 'error', icon: 'alert-triangle',
      text: tx('assistant.host.failed', '{{name}} could not answer on your host: {{why}}', { name: assistant.name, why: String(e?.message || e) }),
    }));
    return { jobId: null, replyId: null, userMessageId, onHost: true };
  }

  // `let` (round 56): a message sent while it works moves the rest of the reply into a NEW bubble
  // under that message — replyId then names the new one.
  let replyId = `${generateLocalId()}_ai`;
  messageStore.add(roomId, {
    id: replyId, clientMessageId: replyId,
    userId: assistant.id, assistantId: assistant.id, displayName: assistant.name, avatarColor: assistant.avatarColor || null,
    originalText: '', role: 'assistant', isOwn: false,
    isTranslating: true, createdAt: now(), ephemeral,
  });

  const job = startJob({
    kind: 'chat',
    title: assistant.name || 'Assistant',
    roomId, messageId: replyId, assistantId: assistant.id,
    params: { chars: text.length },
  });
  running.set(roomId, { jobId: job.id, replyId, assistantId: assistant.id, userMessageId });
  watchBackground();
  job.detail('Thinking…');

  // Cancelling from anywhere (dock, Jobs screen, stop button) must also halt
  // an on-device decode, which does not listen to the AbortSignal.
  job.signal.addEventListener?.('abort', () => { try { interruptOnDevice?.(); } catch { /* none */ } });

  let streamed = '';
  let timer = null;
  let activity = null;
  // The reply so far is closed as it is; the turn goes on in a new bubble at the end of the room.
  const splitReply = () => {
    clearTimeout(timer); timer = null;
    const run = steps[steps.length - 1];
    if (run?.status === 'running') run.status = 'done';
    const nextId = `${generateLocalId()}_ai`;
    messageStore.patch(roomId, replyId, {
      originalText: streamed, isTranslating: false, activity: null, steps: steps.map(x => ({ ...x })), continuedIn: nextId,
    });
    replyId = nextId;
    steps.length = 0;
    streamed = '';
    activity = null;
    messageStore.add(roomId, {
      id: replyId, clientMessageId: replyId,
      userId: assistant.id, assistantId: assistant.id, displayName: assistant.name, avatarColor: assistant.avatarColor || null,
      originalText: '', role: 'assistant', isOwn: false, isTranslating: true, createdAt: now(), continues: true,
    });
    const r = running.get(roomId);
    if (r) running.set(roomId, { ...r, replyId });
  };
  let visionFailed = null;
  let detailAt = 0;
  const flush = () => {
    timer = null;
    messageStore.patch(roomId, replyId, { originalText: streamed, isTranslating: false });
    // The word count once per flush, not per token (round 51: counting the whole text on every
    // token is quadratic — a long reply froze the app). Round 54: at most once a second — each
    // one is a store change that every mounted screen's selectors re-run for.
    const now = Date.now();
    if (now - detailAt >= 1000) { detailAt = now; job.detail(`${words(streamed)} words`); }
  };
  // Every activity is also a STEP, kept on the message (migration v5) so the
  // bubble can list what the reply went through, live and afterwards.
  const steps = [];
  // The steps travel with a hand-off to the host (round 56: they were never on the running entry).
  { const r0 = running.get(roomId); if (r0?.jobId === job.id) r0.steps = steps; }
  // Handed over mid-way (round 45 C2): the host gets these steps and goes on from them.
  { const rr = running.get(roomId); if (rr && rr.jobId === job.id) rr.steps = steps; }
  const kindOf = (label) => (
    /^Searching/.test(label) ? 'search'
      : /^Reading|^Rereading/.test(label) ? 'read'
        : /^Looking (at|again)/.test(label) ? 'vision'       // the photo
          : /^Looking things up/.test(label) ? 'lookup'      // local knowledge search
            : /^Summarising/.test(label) ? 'summarize'
              : /^Writing|^Starting/.test(label) ? 'document'
                : /^Making a picture/.test(label) ? 'image'
                : /manual/.test(label) ? 'help'
                  : /too large/.test(label) ? 'retry'
                    : /^Loading/.test(label) ? 'load' : 'step');
  const setActivity = (label) => {
    activity = label || null;
    const last = steps[steps.length - 1];
    // Nothing found: the lookup step disappears (it was noise that lingered
    // on screen while the model worked).
    if (label && last?.kind === 'lookup' && /^Nothing relevant/.test(label)) {
      steps.pop();
      activity = null;
      messageStore.patch(roomId, replyId, { activity: null, steps: steps.map(x => ({ ...x })) });
      return;
    }
    // The wait for the model: shown as it happens, not kept as a step.
    if (label && /^Asking /.test(label)) {
      const run = steps[steps.length - 1];
      if (run?.status === 'running') run.status = 'done';
      messageStore.patch(roomId, replyId, { activity: label, steps: steps.length ? steps.map(x => ({ ...x })) : null });
      job.detail(label);
      return;
    }
    // "Read 3 passages: …" is the RESULT of the lookup step, not a new one:
    // it replaces that step's label.
    if (label && last?.kind === 'lookup' && /^Read /.test(label)) {
      last.label = label;
      Object.assign(last, withOrigin(label));
      last.status = 'done';
      messageStore.patch(roomId, replyId, { activity: null, steps: steps.map(x => ({ ...x })) });
      activity = null;
      return;
    }
    // The same step, further along ("Writing a.js · 4,000 characters so far"),
    // or announced while streaming and then run: one step, its label updated.
    const base = (x) => String(x || '').split(' · ')[0];
    if (label && last?.status === 'running' && base(last.label) === base(label)) {
      last.label = label;   // the plain label again once it runs
      Object.assign(last, withOrigin(label));
      messageStore.patch(roomId, replyId, { activity: label, steps: steps.map(x => ({ ...x })) });
      job.detail(label);
      return;
    }
    if (last?.status === 'running' && last.label !== label) last.status = 'done';
    // The same words again after the last one ENDED is a new step (round 54): the second, third…
    // picture of a run showed as the first one still going.
    if (label && (last?.label !== label || last.status !== 'running')) steps.push({ label, kind: kindOf(label), status: 'running', ...withOrigin(label) });
    messageStore.patch(roomId, replyId, { activity, steps: steps.map(x => ({ ...x })) });
    if (label) job.detail(label);
  };
  /** The step that just ran ended: mark it (a tool reports ok/failed). */
  const endStep = (ok, detail, inspect = null) => {
    const last = steps[steps.length - 1];
    if (last?.status === 'running') last.status = ok ? 'done' : 'failed';
    if (last && detail) last.detail = String(detail).slice(0, 400);   // expandable under the step
    // A file step opens its diff / the lines read (the bubble's step link).
    if (last && inspect?.workspaceId && inspect?.path) last.inspect = { kind: inspect.kind, workspaceId: inspect.workspaceId, path: String(inspect.path).slice(0, 300), changeSet: inspect.changeSet || null, from: inspect.from || null, to: inspect.to || null };
    messageStore.patch(roomId, replyId, { steps: steps.map(x => ({ ...x })) });
  };
  /** Close the steps: anything still running is done. */
  const finishSteps = () => {
    steps.forEach((x) => { if (x.status === 'running') x.status = 'done'; });
    return steps.map(x => ({ ...x }));
  };

  // Document mode (create_document): the artifact is made on start and
  // filled as the text streams in, throttled like the bubble.
  let doc = null;            // { id, title, kind } — the one being written
  const docIds = [];         // every document this reply wrote (several are allowed)
  const replyFiles = [];     // files linked on this reply (make_file / send_file)
  let docTimer = null;
  let docText = '';
  // Live text goes to documentDrafts, NOT redux (see there): redux gets the
  // content once, when writing ends.
  const flushDoc = () => {
    docTimer = null;
    if (doc) setDraft(doc.id, docText);
    if (doc) job.detail(`Writing “${doc.title}” · ${words(docText)} words`);
  };
  const onDocumentStart = ({ title, kind, place = null }) => {
    const id = generateLocalId();
    // Where it goes (round 42 A7/A8): a server room → the server's Library; a chosen folder.
    const where = place || placeFor({ roomId, assistant });
    doc = { id, title, kind };
    // Framework v2 metadata: who/what made it, what the app could do at the
    // time, and what it could not (so a later reader knows the conditions).
    const snap = capabilitiesSnapshot(assistant);
    appDispatch(addArtifact({
      id, type: 'report', title, kind, content: '', writing: true, origin: 'assistant',
      createdAt: now(), roomId, messageId: replyId, assistantId: assistant.id, jobId: job.id,
      ...(where.serverId ? { serverId: where.serverId } : {}), ...(where.folderId ? { folderId: where.folderId } : {}),
      sessionId: SESSION_ID,
      source: { instance_id: assistant.id, session_id: SESSION_ID, connectionId: assistant.connectionId || null },
      capabilities_snapshot: snap,
      tool_gaps: toolGaps(snap),
      revisions: [],
    }));
    docIds.push(id);
    messageStore.patch(roomId, replyId, { artifactId: docIds[0], artifactIds: [...docIds], isTranslating: false });
    job.patch({ artifactId: docIds[0] });
  };
  // One document finished and the reply goes on (another document, or a
  // short answer): save this one now, exactly as at the end of a reply.
  const onDocumentDone = (_d, text) => {
    if (!doc) return;
    clearTimeout(docTimer); docTimer = null;
    const done = finishedDocument(text);
    appDispatch(patchArtifact({ id: doc.id, ...done, writing: false }));
    endDraft(doc.id);
    ingestArtifact({ id: doc.id, type: done.type || 'report', title: doc.title, content: done.content, assistantId: assistant.id, roomId }).catch(() => {});
    doc = null;
    docText = '';
  };
  // create_document turned out to be the wrong move (nothing written): the
  // empty entry goes, and the reply is no longer linked to it.
  const onDocumentCancel = () => {
    if (!doc) return;
    appDispatch(removeArtifact(doc.id));
    const at = docIds.indexOf(doc.id);
    if (at >= 0) docIds.splice(at, 1);
    messageStore.patch(roomId, replyId, { artifactId: docIds[0] || null, artifactIds: docIds.length ? [...docIds] : null });
    job.patch({ artifactId: null });
    doc = null;
    docText = '';
  };
  const onDocumentToken = (full) => {
    docText = full;
    // Less often as it grows (round 51): the open document re-renders its whole text each time.
    if (!docTimer) docTimer = setTimeout(flushDoc, Math.min(1500, 400 + Math.floor((full?.length || 0) / 40)));
  };

  (async () => {
    // For a hand-off the model reads the other assistant's instructions as the
    // request, labelled, so it knows who is asking.
    const turnMessages = [{
      id: userMessageId, role: 'user', createdAt: now(),
      originalText: from ? `[${from.assistant.name} hands this step to you]\n${text}` : text,
    }];
    try {
      // A spirit's thread starts empty (nothing of it is stored); the room's
      // thread is seeded from SQLite on the first turn after launch.
      if (strategy !== 'none' && !HISTORIES.has(historyKey)) {
        const rows = ephemeral ? [] : await recentTurns(roomId, { exclude: [userMessageId, replyId] }).catch(() => []);
        if (!HISTORIES.has(historyKey)) HISTORIES.set(historyKey, rows);
      }
      const history = strategy === 'none' ? [] : (HISTORIES.get(historyKey) || []).slice();
      if (strategy !== 'none') pushHistory(historyKey, turnMessages[0]);

      // ── The eyes step (services/vision/describe.js): photos + the request
      // only → a short description the answering turn gets instead of image
      // bytes. A recorded job step and the first entry of the trace.
      const preSteps = [];
      let modelTurn = turnMessages;
      if (images.length) {
        try {
          const seen = await job.step({ kind: 'read', label: images.length > 1 ? 'Looking at the photos' : 'Looking at the photo' },
            () => describeImages({ images, question: text, assistant: subject, readBytes, signal: job.signal, onActivity: setActivity, roomId }));
          // What was seen stays WITH the photo (its info sheet shows it, and the
          // next turn knows it was looked at).
          rememberSeen(images, { text: seen.text, label: seen.label, model: seen.model, question: text });
          preSteps.push({
            kind: 'vision', model: seen.model, connectionId: seen.connection?.id, label: seen.label, ms: seen.ms,
            inImages: seen.sent.images, inChars: seen.sent.questionChars, outChars: seen.text.length, out: seen.text.slice(0, 400),
          });
          modelTurn = [{
            ...turnMessages[0],
            originalText: `${text}\n\n[Attached photo${images.length > 1 ? 's' : ''}, as seen by ${seen.label}:\n${seen.text}]`,
          }];
        } catch (e) {
          if (job.signal.aborted || e?.name === 'AbortError') throw e;
          preSteps.push({ kind: 'vision', ok: false, error: e?.detail || e?.message });
          endStep(false);
          modelTurn = [{ ...turnMessages[0], originalText: `${text}\n\n[A photo was attached, but it could not be read: ${e?.detail || e?.message}]` }];
          visionFailed = e?.detail || e?.message || 'could not read the photo';
        }
      }

      // The thread keeps the short description, so a follow-up ("a cheaper
      // one?") still knows what the photo showed — ~80 words, not the image.
      if (images.length) {
        const h = HISTORIES.get(historyKey);
        if (h?.[0]?.id === userMessageId) h[0] = { ...h[0], originalText: modelTurn[0].originalText };
      }

      // Entries that came with this message, or were forwarded here since its last reply (round 51):
      // their TEXT goes with the request — the assistant saw only "↪ Forwarded: <title>" and asked
      // for it to be pasted again. read_artifact still pages through anything longer.
      const shared = sharedEntriesFor(roomId, sentEntries, subject.id);
      if (shared.length) {
        const parts = await entryExcerpts(shared, { budget: 24000 });
        if (parts) modelTurn = [{ ...modelTurn[0], originalText: `${modelTurn[0].originalText}\n\n${parts}` }];
      }

      const memory = subject.id
        ? ((await listMemory(subject.id, { userId }).catch(() => [])) || [])
            .map(r => ({ id: r.id, text: r.text, track: r.track }))
        : [];

      const turn = await runTurn({
        role: 'chat',
        assistant: subject,
        roomId,
        messageId: replyId,
        turnMessages: modelTurn,
        userId,
        history,
        images: images.length ? images : null,
        preSteps,
        requestedAt,
        // A spirit sees the conversation it's asked about (compact).
        aside: ephemeral ? await roomAsideOf(roomId) : null,
        memory,
        multiparty,
        jobId: job.id,
        onToken: (_token, full) => {
          if (job.signal.aborted) return;
          if (activity) setActivity(null);   // the answer itself has started
          streamed = full ?? streamed;
          // Adaptive: 60 ms for short replies, up to 200 ms for long ones —
          // fluid either way, and the JS thread stays free (steps expandable).
          if (!timer) timer = setTimeout(flush, Math.min(260, FLUSH_MS + Math.floor((full?.length || 0) / 80)));
        },
        onActivity: setActivity,
        // Messages sent while it works (round 38 V3).
        // Round 56: once taken, the reply goes on in a NEW bubble below that message — what was done so
        // far stays in the bubble above it, finished.
        takeInput: () => {
          const q = inbox.get(roomId) || [];
          inbox.delete(roomId);
          if (q.length && !ephemeral) splitReply();
          return q.map(x => x.text);
        },
        // What it says between steps, kept in place (round 38 W2).
        onNarration: (said) => {
          const run = steps[steps.length - 1];
          if (run?.status === 'running') run.status = 'done';
          steps.push({ label: said, kind: 'note', status: 'done' });
          // Those words now live in the steps (round 42 B1): the reply's own
          // text starts empty for the next round — they showed twice, once
          // between the steps and once again under them while they ran.
          streamed = '';
          clearTimeout(timer); timer = null;
          messageStore.patch(roomId, replyId, { steps: steps.map(x => ({ ...x })), originalText: '' });
        },
        onStepEnd: endStep,
        // The card is shown to the user as a private message in the room:
        // they see what the assistant is about to draw on, before it does.
        // Entries a tool produced (files from a machine…): on this reply, with the documents.
        onAttach: (ids) => {
          for (const id of ids) if (!docIds.includes(id)) docIds.push(id);
          messageStore.patch(roomId, replyId, { artifactId: docIds[0], artifactIds: [...docIds] });
        },
        // Files a tool made (make_file / send_file): linked on this reply, not Notebook entries.
        onAttachFiles: (files) => {
          for (const f of files || []) {
            const i = replyFiles.findIndex(x => x.workspaceId === f.workspaceId && x.path === f.path);
            if (i >= 0) replyFiles[i] = f; else replyFiles.push(f);
          }
          messageStore.patch(roomId, replyId, { attachments: [...replyFiles] });
        },
        onCard: (card) => {
          const id = generateLocalId();
          messageStore.add(roomId, {
            id, clientMessageId: id, userId: assistant.id, assistantId: assistant.id,
            displayName: assistant.name, originalText: card.markdown, role: 'assistant',
            isOwn: false, createdAt: now(), ephemeral: true, contextCard: true,
          });
        },
        // Research already fetched in this room survives a failed turn.
        toolCache: {
          get: (name, args) => cachedToolResult(roomId, name, args),
          set: (name, args, content) => cacheToolResult(roomId, name, args, content),
        },
        // Each search/read is a recorded step: the Jobs screen keeps the trail.
        toolStep: (spec, fn) => job.step(spec, fn),
        onDocumentStart,
        onDocumentToken,
        onDocumentCancel,
        onDocumentDone,
        signal: job.signal,
      });

      const { text: out, snapshot } = turn;
      clearTimeout(timer);
      let finalText = (out && out.length >= streamed.length) ? out : streamed;
      // The answer is not its own last words between steps again (round 42 B1).
      {
        const lastNote = [...steps].reverse().find(x => x.kind === 'note');
        if (lastNote && finalText && lastNote.label.trim() === String(finalText).trim()) steps.splice(steps.indexOf(lastNote), 1);
      }
      const notice = visionFailed ? `Couldn't read the photo: ${visionFailed}`
        : unbackedClaim(finalText, turn?.toolLog || [], !!doc) || noticeFor(turn, { assistant, userText: text });
      if (doc) {
        // The document is the output; the reply is a short pointer to it.
        clearTimeout(docTimer);
        const done = finishedDocument(out || docText);
        appDispatch(patchArtifact({ id: doc.id, ...done, writing: false }));
        endDraft(doc.id);
        ingestArtifact({ id: doc.id, type: done.type || 'report', title: doc.title, content: done.content, assistantId: assistant.id, roomId })
          .catch(() => {});
        // The card under the message already shows the title and size: the
        // reply keeps only what the assistant actually wrote to the user
        // (usually nothing, since the document IS its output).
        finalText = streamed.trim();
      }
      // Documents finished earlier in the reply were saved as they ended.
      if (!doc && docIds.length) finalText = (out || streamed).trim();
      messageStore.patch(roomId, replyId, {
        originalText: finalText, isTranslating: false, activity: null, snapshotId: snapshot?.id || null,
        status: notice ? 'warning' : null, notice,
        steps: steps.length ? finishSteps() : null,
      });
      if (strategy !== 'none' && finalText) {
        pushHistory(historyKey, { id: replyId, role: 'assistant', originalText: finalText, createdAt: now() });
      }
      job.done({ result: { words: words(finalText), snapshotId: snapshot?.id || null } });
      try { onFinished?.(finalText); } catch { /* caller bug */ }

      // A new conversation gets a real name after its first exchange —
      // only while it still has the default (the assistant's name) and the
      // user hasn't renamed it. Background, tiny, never blocks the reply.
      if (!ephemeral && !from && !shownAs) nameConversation(roomId, subject, text, finalText, turn?.connection || null).catch(() => {});

      // Maps follow the work, incrementally and off the critical path: this
      // exchange joins the conversation map; a document it wrote joins the
      // Notebook map. Only new or changed owners are written.
      if (!ephemeral) {
        syncConversation(roomId).catch(() => {});
        if (doc || docIds.length) syncNotebook().catch(() => {});
      }

      // A hand-off: the named assistant takes the next turn, visibly.
      const depth = from?.depth || 0;
      if (turn.handoff && !ephemeral && depth < MAX_HANDOFFS) {
        const next = handoffTarget(turn.handoff.assistantId);
        if (next) {
          sendAssistantMessage({
            roomId, assistant: next, text: turn.handoff.instructions, userId, displayName,
            from: { assistant: subject, depth: depth + 1 },
          });
        }
      }
    } catch (err) {
      clearTimeout(timer);
      clearTimeout(docTimer);
      if (doc) { appDispatch(patchArtifact({ id: doc.id, content: docText, writing: false })); endDraft(doc.id); }
      if (job.signal.aborted || err?.name === 'AbortError') {
        // The record of what it did before the stop (contextManager saved it).
        messageStore.patch(roomId, replyId, {
          originalText: streamed.trim(),
          isTranslating: false, stopped: true, activity: null,
          steps: steps.length ? steps.map(x => ({ ...x, status: x.status === 'running' ? 'stopped' : x.status })) : null,
          snapshotId: err?.snapshotId || null,
        });
        if (strategy !== 'none' && streamed) {
          pushHistory(historyKey, { id: replyId, role: 'assistant', originalText: streamed, createdAt: now() });
        }
        job.cancel();   // no-op if the cancel came from the job itself
      } else {
        console.warn('[chat] turn failed:', err?.message || err);
        messageStore.patch(roomId, replyId, {
          originalText: describeLLMError(err, {
            connectionLabel: connectionLabel(connectionById(err?.connectionId)),
          }),
          isTranslating: false,
          activity: null,
          steps: steps.length ? steps.map(x => ({ ...x, status: x.status === 'running' ? 'failed' : x.status })) : null,
          failed: true,
          status: 'error',
          notice: err?.detail ? String(err.detail).slice(0, 160) : null,
          snapshotId: err?.snapshotId || null,
        });
        job.fail(err?.status ? `HTTP ${err.status}` : (err?.message || 'failed'));
      }
    } finally {
      if (running.get(roomId)?.jobId === job.id) running.delete(roomId);
      // Sent while it worked but the reply ended before reading it: answered now, in a reply of its own.
      const left = inbox.get(roomId);
      if (left?.length) {
        inbox.delete(roomId);
        const last = left[left.length - 1];
        setTimeout(() => sendAssistantMessage({
          roomId, assistant, text: left.map(x => x.text).join('\n\n'), userId: last.userId, displayName: last.displayName,
          avatarColor: last.avatarColor, existingMessageId: last.id, onFinished,
        }), 50);
      }
    }
  })();

  return { jobId: job.id, replyId, userMessageId };
}


/**
 * Someone in a SERVER room wrote "@Name …" for one of YOUR assistants that
 * answers on this phone (round 38 A1): it answers that message here. Members
 * who don't have the assistant can ask it — its owner's phone (or the host,
 * for one that answers there) does the work.
 */
setMentionResponder(({ room, message, instanceId }) => {
  const st = appGetState();
  const server = (st.contacts?.servers || []).find(x => x.id === room.serverId);
  const me = (st.instances?.list || []).find(x => x.id === instanceId)?.accountId;
  const text = String(message.originalText || '').toLowerCase();
  if (!server || !me || !text.includes('@')) return;
  for (const sa of server.assistants || []) {
    if (sa.ownerId !== me || sa.answersOn === 'host') continue;
    if (message.selfAnswer?.includes(sa.id)) continue;   // the asker's own phone answers it (round 39)
    // Round 116: the whole handle — "@vexy" was found in "@vexy-architect" and Vexy answered too.
    const named = namesHandle(text, sa.name) || namesHandle(text, tagOf(sa.name)) || namesHandle(text, assistantHandle(sa));
    if (!named) continue;
    const a = (st.contacts?.contacts || []).find(c => c.id === sa.id && c.type === 'assistant');
    if (!a) continue;
    sendAssistantMessage({ roomId: room.id, assistant: a, text: message.originalText, existingMessageId: message.id, multiparty: true });
  }
});

/**
 * Answer a server assistant's @mention with YOUR provider (round 39): its
 * instructions come from the server (shared because it allows this), the
 * model and key are yours, the reply goes into the room like any.
 */
export async function answerWithOwnProvider({ roomId, server, sa, text, messageId }) {
  let settings = null;
  try {
    // eslint-disable-next-line global-require
    settings = await require('../server/serverAi').assistantSettings(server, sa.id);
  } catch { settings = null; }
  if (!settings?.ownProvider) {
    notify({ kind: 'error', icon: 'alert-triangle', text: tx('serverAi.ownRefused', '{{name}} no longer allows your own provider — the server answers', { name: sa.name }) });
    return;
  }
  // eslint-disable-next-line global-require
  const { asLocalAssistant } = require('../../features/servers/ownProvider');
  await sendAssistantMessage({ roomId, assistant: asLocalAssistant(sa, settings), text, existingMessageId: messageId, multiparty: true });
}
