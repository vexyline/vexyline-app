/**
 * Image generation: any OpenAI-compatible /images/generations endpoint
 * (OpenAI gpt-image-*, a local server, or a bridge in front of something like
 * ComfyUI that speaks the same format). Used when "Image generation" is
 * routed to a connection with an image model — connection.imageModel, or a
 * main model named like one ("gpt-image-2", "flux…": types.taskModel).
 */
import { connectionsForRole, eachForRole } from './registry';
import { loadKey } from './secrets';
import { getPreset, taskModel } from './types';
import { postForm } from './postForm';
import { t as tx } from '../../i18n';

/** The connections that make pictures, in order (round 133: the job's fallbacks too). */
export function imageConnections(assistant = null) {
  return connectionsForRole('image', assistant).filter(c => c && c.id !== 'local' && taskModel(c, 'image'));
}

/** The image connection, or null (none routed). `assistant`: its own routing first (round 132). */
export function imageConnection(assistant = null) {
  return imageConnections(assistant)[0] || null;
}

/** For the capability contract (round 53): { ok } or why not, with a stable code. */
export function imageConnectionReady(assistant = null) {
  return imageConnection(assistant) ? { ok: true } : { ok: false, code: 'NO_PROVIDER', reason: 'No image model is routed (Settings → Routing → Image generation).' };
}

const SIZES = ['1024x1024', '1536x1024', '1024x1536', 'auto'];

/**
 * A prompt → { b64, ext } (PNG/JPEG bytes as base64).
 * size: '1024x1024' | '1536x1024' (landscape) | '1024x1536' (portrait).
 */
/** The most reference pictures one request carries (gpt-image takes up to 16). */
export const MAX_REFERENCES = 8;

/**
 * The multipart parts of an /images/edits request (round 46 G1): the prompt
 * and model, and every reference picture as `image[]` (gpt-image takes
 * several; DALL·E 2 one `image`). Pure — tested.
 * refs: [{ uri, mime?, name? }]
 */
/**
 * gpt-image answers as JPEG when asked (round 53): ~0.4 MB of base64 instead of a ~3 MB PNG —
 * each picture's answer is parsed and held in JavaScript, and eight in a row ran the phone out.
 */
export const compactOutput = (model) => /gpt-image/i.test(String(model || ''));

export function editParts({ model, prompt, size, refs, compact = compactOutput(model) }) {
  const many = !/dall-?e-?2/i.test(model);
  const list = (refs || []).filter(r => r?.uri).slice(0, many ? MAX_REFERENCES : 1);
  return [
    ['model', model], ['prompt', String(prompt || '').slice(0, 4000)], ['n', '1'], ['size', SIZES.includes(size) ? size : '1024x1024'],
    ...(/dall-?e/i.test(model) ? [['response_format', 'b64_json']] : []),
    ...(compact ? [['output_format', 'jpeg'], ['output_compression', '92']] : []),
    ...list.map((r, i) => [many ? 'image[]' : 'image', {
      uri: r.uri, type: r.mime || (/\.png($|\?)/i.test(r.uri) ? 'image/png' : 'image/jpeg'),
      name: r.name || `reference-${i + 1}.${/png/i.test(r.mime || r.uri) ? 'png' : 'jpg'}`,
    }]),
  ];
}

/**
 * With refs: the pictures it should start from or match (a person, a style,
 * a product) — sent to /images/edits (round 46 G1).
 */
/**
 * The routed image models as the assistant may name them: "Provider · model" (round 138 — "if an
 * assistant has access to various image models it could select an appropriate one, or by request").
 */
export const imageModelName = (c) => `${c.label || getPreset(c.kind)?.label || c.kind} · ${taskModel(c, 'image')}`;
export function imageModelNames(assistant = null) { return imageConnections(assistant).map(imageModelName); }
/** The routed order with the one asked for first (by its name, or just its model). Pure — tested. */
export function preferModel(list, wanted) {
  const w = String(wanted || '').trim().toLowerCase();
  if (!w) return list;
  const i = list.findIndex(c => imageModelName(c).toLowerCase() === w || String(taskModel(c, 'image') || '').toLowerCase() === w);
  return i <= 0 ? list : [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
}

export async function generateImage(prompt, { size = '1024x1024', refs = [], signal, fetchImpl = fetch, assistant = null, model = null } = {}) {
  const list = preferModel(imageConnections(assistant), model);
  if (!list.length) throw Object.assign(new Error('no_image_model'), { code: 'no_image_model' });
  // Round 133: the next in the job's order when one fails.
  return eachForRole(list, (c) => generateWith(c, prompt, { size, refs, signal, fetchImpl }));
}

async function generateWith(c, prompt, { size, refs, signal, fetchImpl }) {
  const key = c.hasKey ? await loadKey(c.id) : null;
  const root = String(c.baseUrl || getPreset(c.kind)?.baseUrl || '').replace(/\/+$/, '');
  const model = taskModel(c, 'image');
  const auth = { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(c.headers || {}) };
  const send = (compact) => {
    if (refs?.length) {
      // File parts go through XMLHttpRequest (round 47 G1): the app's fetch refuses them.
      return postForm(`${root}/images/edits`, { headers: auth, parts: editParts({ model, prompt, size, refs, compact }), signal });
    }
    const body = { model, prompt: String(prompt || '').slice(0, 4000), n: 1, size: SIZES.includes(size) ? size : '1024x1024' };
    // DALL·E answers with a URL unless asked; gpt-image always returns base64.
    if (/dall-?e/i.test(model)) body.response_format = 'b64_json';
    if (compact) { body.output_format = 'jpeg'; body.output_compression = 92; }
    return fetchImpl(`${root}/images/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify(body),
      signal,
    });
  };
  let compact = compactOutput(model);
  let res = await send(compact);
  // A service in front of the model that does not know the JPEG options: once more without.
  if (!res.ok && compact && res.status === 400) {
    const j = await res.json().catch(() => null);
    if (/output_(format|compression)|unknown parameter|unrecognized/i.test(j?.error?.message || '')) { compact = false; res = await send(false); }
    else throw Object.assign(new Error(j?.error?.message || `image_http_${res.status}`), { status: res.status });
  }
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    throw Object.assign(new Error(j?.error?.message || `image_http_${res.status}`), { status: res.status });
  }
  const j = await res.json().catch(() => null);
  const d = j?.data?.[0];
  if (d?.b64_json) return { b64: d.b64_json, ext: /jpe?g/i.test(j?.output_format || '') || (compact && d.b64_json.startsWith('/9j/')) ? 'jpg' : 'png', model };
  if (d?.url) {
    const r = await fetchImpl(d.url, { signal });
    const buf = await r.arrayBuffer();
    let bin = ''; const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { b64: globalThis.btoa(bin), ext: /\.jpe?g/i.test(d.url) ? 'jpg' : 'png', model };
  }
  throw new Error(tx('errors.noImage', 'The image service returned no image.'));
}
