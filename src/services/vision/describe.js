/**
 * The "eyes" step: a vision-capable model looks at the photos and writes a
 * SHORT, structured description for the assistant that will answer.
 *
 * ECONOMY. This call gets only the photos and the user's request — not the
 * conversation, not the assistant's instructions. The answering turn then
 * gets ~80 words instead of image bytes (which cost hundreds to thousands of
 * tokens each, on every later turn too). If the answering model needs more,
 * it calls look_again with a narrow question (injectors/vision.js), and only
 * that question goes back here with the photo.
 *
 * WHO SEES. Role 'vision' if assigned; else the assistant's own models that
 * can see; else any provider that can. Nothing can → the caller says so.
 */
import { imageForModel } from './imageForModel';
import { withRole, connectionById, connectionsList, isModelConnection, connectionsForRole, connectionLabel } from '../llm/registry';
import { getPreset } from '../llm/types';

const VISION_SYSTEM = `You are the eyes for another assistant that cannot see images. Look at the image(s) and write ONLY what that assistant needs for the user's request, in this format:
WHAT: <one line: what it is>
DETAILS: <only what is visible: brand, model, printed text (OCR, exact), colours, sizes, counts>
FOR THE REQUEST: <what matters for the request; if they want to find or buy it, give an exact search query>
At most 80 words. Never guess beyond what is visible; write "unclear" when unsure.`;

const VISION_MODEL = /vision|[-_ ]vl\b|vl-|llava|gpt-4o|gpt-4\.1|gpt-5|o3|o4|claude|gemini|llama-4|pixtral|qwen.*vl|minicpm-v|moondream|gemma-3/i;

/**
 * The assistant's perspective in ~one line: its name, what it is, what it
 * cares about. Capped — the eyes step must stay small.
 */
export function perspectiveOf(assistant) {
  if (!assistant) return '';
  const bp = assistant.blueprint || {};
  const what = String(assistant.description || bp.description || '').trim();
  const goals = (bp.goals || assistant.goals || []).slice(0, 3).join('; ');
  const line = [assistant.name, what && `— ${what}`, goals && `(cares about: ${goals})`].filter(Boolean).join(' ');
  return line.length > 220 ? `${line.slice(0, 217)}…` : line;
}

/** Can this connection's model read images? Preset flag, else the model name. */
export function canSee(connection, model = null) {
  if (!connection || connection.id === 'local' || !isModelConnection(connection)) return false;
  const m = model || connection.model || '';
  if (connection.kind === 'anthropic') return true;
  if (getPreset(connection.kind)?.capabilities?.supportsVision && VISION_MODEL.test(m)) return true;
  return VISION_MODEL.test(m);
}

/** The ordered tiers to try for seeing, or [] if nothing can. */
export function visionTiers(assistant) {
  // Round 133: the job's whole order (an assistant's own, else the app's), then its models.
  const roles = connectionsForRole('vision', assistant);
  const out = [];
  const push = (connectionId, model = null) => {
    if (out.some(t => t.connectionId === connectionId && t.model === model)) return;
    const c = connectionById(connectionId);
    if (c && canSee(c, model)) out.push({ connectionId, model });
  };
  roles.forEach(r => { if (r && r.id !== 'local') push(r.id); });
  (assistant?.models || []).forEach(t => push(t.connectionId, t.model || null));
  if (assistant?.connectionId) push(assistant.connectionId, assistant.model || null);
  connectionsList().forEach(c => push(c.id));
  return out;
}

// Base64 without btoa (not guaranteed on Hermes).
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toBase64(bytes) {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) { const n = bytes[i] << 16; out += `${B64[(n >> 18) & 63]}${B64[(n >> 12) & 63]}==`; }
  if (rest === 2) { const n = (bytes[i] << 16) | (bytes[i + 1] << 8); out += `${B64[(n >> 18) & 63]}${B64[(n >> 12) & 63]}${B64[(n >> 6) & 63]}=`; }
  return out;
}


/**
 * @param images   [{ uri, mime }]
 * @param readBytes (uri) => Promise<Uint8Array>   (injected: file access differs per platform/test)
 * → { text, connection, model, ms, usage, sent: { images, questionChars } }
 */
export async function describeImages({ images, question, assistant, readBytes, signal, onActivity, roomId = null }) {
  const tiers = visionTiers(assistant);
  if (!tiers.length) {
    throw Object.assign(new Error('no_vision_model'), {
      detail: 'None of your models can see images. Add one that can (Claude, GPT-4o, Gemini…) or set "Seeing images" in Providers and machines.',
    });
  }
  const parts = [];
  // One at a time, each shrunk natively first (round 51 — whole photos ran the phone out of memory).
  for (const im of images) {
    const ready = await imageForModel(im, { roomId, readBytes, toBase64 });
    parts.push({ type: 'image', mime: ready.mime, data: ready.data });
  }
  const q = String(question || '').trim() || 'Describe the image.';
  // WHO is looking, compressed: two assistants see the same photo differently
  // (a chef reads a label for ingredients, a shopper for a model number). A
  // line of perspective, not the assistant's instructions.
  const lens = perspectiveOf(assistant);
  parts.push({ type: 'text', text: `${lens ? `Looking for: ${lens}\n` : ''}User's request: ${q}` });
  const started = Date.now();
  onActivity?.(images.length > 1 ? `Looking at ${images.length} photos` : 'Looking at the photo');
  return withRole('vision', async (provider, connection) => {
    const out = await provider.generate({
      messages: [{ role: 'system', content: VISION_SYSTEM }, { role: 'user', content: parts }],
      maxTokens: 300,
    }, { signal });
    return {
      text: (out.text || '').trim(),
      connection,
      label: connectionLabel(connection),
      model: out.meta?.model || connection.model,
      ms: Date.now() - started,
      usage: out.usage || null,
      sent: { images: images.length, questionChars: q.length },
    };
  }, { tiers, signal });
}
