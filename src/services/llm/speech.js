/**
 * Hosted text-to-speech: any OpenAI-compatible /audio/speech endpoint —
 * OpenAI itself, or a local-network server such as Kokoro-FastAPI, which
 * speaks many languages with one connection.
 *
 * The connection assigned to the 'tts' role must have a speech model
 * (connection.ttsModel). Voices: connection.ttsVoice is either one voice
 * ("alloy") or per-language pairs ("en=af_heart, es=ef_dora, *=af_heart").
 *
 * Audio is requested as raw PCM (16-bit little-endian, 24 kHz mono — the
 * OpenAI format) so it can be joined sample-for-sample with on-device audio.
 */
import { connectionsForRole, eachForRole, resolveProvider } from './registry';
import { loadKey } from './secrets';
import { getPreset, taskModel } from './types';
import { throughPool, isRelayFailure } from '../network/proxy';

export const HOSTED_PCM_RATE = 24000;

/** The speech connection, or null when none is set up. */
export function speechConnection(assistant = null) {
  return speechConnections(assistant)[0] || null;
}

/** Round 133: the voices in the job's order (its fallbacks too). */
export function speechConnections(assistant = null) {
  return connectionsForRole('tts', assistant).filter(c => c && c.id !== 'local' && taskModel(c, 'tts'));
}

export function voiceFor(connection, lang) {
  const spec = String(connection?.ttsVoice || '').trim();
  if (!spec) return 'alloy';
  if (!spec.includes('=')) return spec;
  const pairs = Object.fromEntries(spec.split(',').map(p => p.split('=').map(x => x.trim())).filter(p => p[0] && p[1]));
  return pairs[lang] || pairs['*'] || Object.values(pairs)[0];
}

/** Can the hosted voice read `lang`? Per-language maps must list it (or *). */
export function hostedSpeaks(connection, lang) {
  if (!connection) return false;
  const spec = String(connection.ttsVoice || '');
  if (!spec.includes('=')) return true;   // one multilingual voice (OpenAI)
  return new RegExp(`(^|,)\\s*(${lang}|\\*)\\s*=`).test(spec);
}

const pcm16ToFloat32 = (buf) => {
  const view = new DataView(buf);
  const out = new Float32Array(Math.floor(buf.byteLength / 2));
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 32768;
  return out;
};

/** → Float32Array at HOSTED_PCM_RATE */
export async function synthesizeHosted(text, { lang, speed = 1.0, signal, connection = null, connections = null } = {}) {
  // Round 133: an order of voices — the next one when one fails (the plan's: an assistant's own, else the app's).
  if (!connection) {
    const list = (connections && connections.length ? connections : speechConnections());
    if (!list.length) throw new Error('no_speech_provider');
    return eachForRole(list, (c) => synthesizeHosted(text, { lang, speed, signal, connection: c }));
  }
  // Round 132: the voice the plan chose.
  const c = connection;
  if (!c) throw new Error('no_speech_provider');
  const key = c.hasKey ? await loadKey(c.id) : null;
  const root = String(c.baseUrl || getPreset(c.kind)?.baseUrl || '').replace(/\/+$/, '');
  const url = `${root}/audio/speech`;
  const headers = { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(c.headers || {}) };
  const body = JSON.stringify({ model: taskModel(c, 'tts'), voice: voiceFor(c, lang), input: text, response_format: 'pcm', speed });
  const res = await throughPool(url, headers, async (routed) => {
    let r;
    try {
      r = await fetch(routed.url, { method: 'POST', headers: routed.headers, body, signal });
    } catch (e) {
      if (routed.proxy && e?.name !== 'AbortError') throw Object.assign(new Error('relay'), { relayFailure: true, detail: 'unreachable' });
      throw e;
    }
    if (routed.proxy && isRelayFailure(r.status, h => r.headers?.get?.(h))) {
      throw Object.assign(new Error('relay'), { relayFailure: true, detail: `HTTP ${r.status}` });
    }
    return r;
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw Object.assign(new Error(`tts_http_${res.status}`), { status: res.status, detail: detail.slice(0, 200) });
  }
  return pcm16ToFloat32(await res.arrayBuffer());
}

// Kept for callers that want the provider object (tests, future engines).
export const speechProvider = async () => { const c = speechConnection(); return c ? resolveProvider(c) : null; };
