/**
 * A TURN AS DATA (round 45 C2) — what a phone hands to its host so the host
 * goes on from the same step. The host's twin is
 * server/crates/vexyline-server/src/agent/state.rs; both read and write this
 * JSON (version 1). Pure — tested.
 *
 *   { v: 1, message, reply, round, loaded: [group ids],
 *     messages: [{ role, content, toolCalls?, toolCallId? }],   // the model's own conversation, if kept
 *     steps: [{ kind, label, status } | { kind: 'note', label }],
 *     trace: [...],            // Message info "How it got here"
 *     entries: [ids], interrupted: { name, args } | null }
 */
export const TURN_STATE_VERSION = 1;

const cut = (s, n) => String(s ?? '').slice(0, n);

/** The turn of a reply working on this phone → the state the host continues from. */
export function turnStateOf({ messageId, replyId = null, round = 0, loaded = [], messages = [], steps = [], trace = [], entries = [] }) {
  if (!messageId) return null;
  const list = Array.isArray(steps) ? steps : [];
  const last = list[list.length - 1];
  // A step still running when it moved: its result never comes — the host is
  // told, and does not run it again blindly.
  const interrupted = last?.status === 'running' && last.kind !== 'note' ? { name: cut(last.label, 120) } : null;
  return {
    v: TURN_STATE_VERSION,
    message: String(messageId),
    reply: replyId ? String(replyId) : null,
    round: Math.max(0, Number(round) || 0),
    loaded: (loaded || []).map(String).slice(0, 30),
    messages: (messages || []).slice(-60),
    steps: list.slice(0, 60).map(x => (x?.kind === 'note'
      ? { kind: 'note', text: cut(x.label ?? x.text, 2000) }
      : { kind: String(x?.kind || 'step'), label: cut(x?.label, 200), status: x?.status === 'failed' ? 'failed' : x?.status === 'running' ? 'running' : 'done' })),
    trace: (trace || []).slice(0, 80),
    entries: (entries || []).map(String).slice(0, 12),
    interrupted,
  };
}

/** Is this a turn state this app can read? */
export const isTurnState = (s) => !!s && s.v === TURN_STATE_VERSION && typeof s.message === 'string' && !!s.message;
