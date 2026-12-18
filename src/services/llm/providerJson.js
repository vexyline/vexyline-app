/**
 * A provider as JSON — paste to fill the editor, copy to share or back up.
 * Accepts the usual spellings of each field:
 *   kind | provider | type          openai, anthropic, groq, ollama, …
 *   label | name
 *   baseUrl | base_url | url | endpoint | api_base
 *   apiKey | api_key | key | token
 *   model | default_model
 *   embedModel | embedding_model, contextWindow | context_window,
 *   ttsModel, ttsVoice, headers (object)
 * → { ok, fields, unknownKind? } | { ok: false, error }
 */
import { PROVIDER_PRESETS } from './types';

const pick = (o, ...names) => { for (const n of names) if (o[n] != null && o[n] !== '') return o[n]; return undefined; };

export function parseProviderJson(text) {
  let o;
  try { o = JSON.parse(String(text || '').trim()); } catch { return { ok: false, error: 'Not valid JSON.' }; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: 'Expected a JSON object.' };
  const rawKind = String(pick(o, 'kind', 'provider', 'type') || '').toLowerCase().trim();
  const preset = PROVIDER_PRESETS.find(p => p.kind === rawKind || p.label?.toLowerCase() === rawKind);
  const fields = {
    kind: preset?.kind || (rawKind ? 'openai' : undefined),   // unknown kinds: OpenAI-compatible
    label: pick(o, 'label', 'name'),
    baseUrl: pick(o, 'baseUrl', 'base_url', 'url', 'endpoint', 'api_base'),
    apiKey: pick(o, 'apiKey', 'api_key', 'key', 'token'),
    model: pick(o, 'model', 'default_model'),
    embedModel: pick(o, 'embedModel', 'embedding_model'),
    contextWindow: pick(o, 'contextWindow', 'context_window'),
    ttsModel: pick(o, 'ttsModel', 'tts_model'),
    ttsVoice: pick(o, 'ttsVoice', 'tts_voice'),
    sttModel: pick(o, 'sttModel', 'stt_model'),
    imageModel: pick(o, 'imageModel', 'image_model'),
    headers: o.headers && typeof o.headers === 'object' ? o.headers : undefined,
  };
  if (!Object.values(fields).some(v => v !== undefined)) return { ok: false, error: 'No provider fields found.' };
  return { ok: true, fields, unknownKind: rawKind && !preset ? rawKind : null };
}

/** The editor's fields as JSON (the key only if asked). */
export function providerToJson(f, { includeKey = false } = {}) {
  const o = {
    kind: f.kind, label: f.label || undefined, baseUrl: f.baseUrl || undefined, model: f.model || undefined,
    embedModel: f.embedModel || undefined, contextWindow: f.contextWindow || undefined,
    ttsModel: f.ttsModel || undefined, ttsVoice: f.ttsVoice || undefined, sttModel: f.sttModel || undefined, imageModel: f.imageModel || undefined,
    ...(includeKey && f.apiKey ? { apiKey: f.apiKey } : {}),
  };
  return JSON.stringify(o, null, 2);
}
