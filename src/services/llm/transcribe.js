/**
 * Hosted speech recognition: any OpenAI-compatible /audio/transcriptions
 * endpoint (OpenAI, Groq, a Whisper server on your network). Used when the
 * "Speech to text" task is routed to a connection with a recognition model
 * (connection.sttModel, or a main model named like one — types.taskModel): the phone's recogniser still shows the words live
 * while you speak, and the recording is then transcribed by the provider —
 * which also detects the language by itself.
 */
import { connectionsForRole, eachForRole } from './registry';
import { appGetState } from '../appState';
import { loadKey } from './secrets';
import { postForm } from './postForm';
import { getPreset, taskModel } from './types';
import { privateNow } from '../e2e/privacy';

/** The recognition connection, or null (the phone's own recogniser then). */
export function transcriptionConnection(assistant = null) {
  return transcriptionConnections(assistant)[0] || null;
}

/** Round 133: every recognition connection in the job's order (its fallbacks too). */
export function transcriptionConnections(assistant = null) {
  // Round 96: in an encrypted room your voice is written on this device only.
  if (privateNow()) return [];
  return connectionsForRole('stt', assistant).filter(c => c && c.id !== 'local' && taskModel(c, 'stt'));
}

/**
 * For transcribing a RECORDING (round 79: a voice message): the routed one, else any connection
 * with a recognition model (Vexyline Cloud's Whisper — its `sttModel`), else null.
 */
export function recordingConnection(state = appGetState()) {
  if (privateNow()) return null;
  const routed = transcriptionConnection();
  if (routed) return routed;
  const list = state?.connections?.connections || [];
  return list.find(c => c && c.id !== 'local' && c.sttModel && (c.hasKey || c.managed)) || null;
}

const mimeOf = (uri) => (/\.wav$/i.test(uri) ? 'audio/wav' : /\.(m4a|mp4|aac)$/i.test(uri) ? 'audio/mp4' : /\.ogg$/i.test(uri) ? 'audio/ogg' : 'audio/mpeg');

/** A recorded file → its text (null when nothing came back). lang: an ISO code to force, or null to detect. */
export async function transcribeHosted(uri, { lang = null, signal, connection = null, assistant = null } = {}) {
  // Round 133: without a connection named, the job's order — the next one when one fails.
  if (!connection) {
    const list = transcriptionConnections(assistant);
    const any = list.length ? list : [recordingConnection()].filter(Boolean);
    if (!any.length || !uri) return null;
    return eachForRole(any, (c) => transcribeHosted(uri, { lang, signal, connection: c }));
  }
  const c = connection;
  if (!c || !uri) return null;
  const key = c.hasKey ? await loadKey(c.id) : null;
  const root = String(c.baseUrl || getPreset(c.kind)?.baseUrl || '').replace(/\/+$/, '');
  const name = String(uri).split('/').pop() || 'speech.wav';
  // File parts go through XMLHttpRequest (round 47 G1): the app's fetch refuses them.
  const res = await postForm(`${root}/audio/transcriptions`, {
    headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(c.headers || {}) },
    parts: [['file', { uri, name, type: mimeOf(uri) }], ['model', taskModel(c, 'stt')], ...(lang && lang !== 'auto' ? [['language', String(lang).slice(0, 2)]] : [])],
    signal,
  });
  if (!res.ok) throw Object.assign(new Error(`stt_http_${res.status}`), { status: res.status });
  const j = await res.json().catch(() => null);
  const text = String(j?.text || '').trim();
  return text || null;
}
