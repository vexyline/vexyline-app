/**
 * A ROOM'S SHARED THINGS (round 84, asked for): what Room info shows in tabs — Media (pictures and
 * videos), Files, Voice (voice messages and audio) and Links — from the room's messages, newest first.
 * Pure — tested.
 */

export const MEDIA_TABS = ['media', 'files', 'voice', 'links'];

const URL_RE = /\bhttps?:\/\/[^\s<>"')\]]+/gi;

/** The web addresses in a text, without trailing punctuation, each once. */
export function linksIn(text) {
  const out = [];
  for (const m of String(text || '').match(URL_RE) || []) {
    const u = m.replace(/[.,;:!?]+$/, '');
    if (!out.includes(u)) out.push(u);
  }
  return out;
}

const isVideo = (a) => a?.type === 'video' || /^video\//.test(a?.mime || '');
const isImage = (a) => a?.type === 'image' || /^image\//.test(a?.mime || '');

/**
 * rows: [{ id, createdAt, displayName, text, attachments }] newest first →
 * { media: [...], files: [...], voice: [...], links: [...] }, each item
 * { key, messageId, at, from, kind, a?, url? }.
 */
export function groupMedia(rows, entryOf = () => null) {
  const out = { media: [], files: [], voice: [], links: [] };
  for (const r of rows || []) {
    const base = { messageId: r.id, at: r.createdAt || null, from: r.displayName || null };
    const seen = new Set();
    (r.attachments || []).forEach((a, i) => {
      if (!a || typeof a !== 'object') return;
      if (a.artifactId) { if (seen.has(a.artifactId)) return; seen.add(a.artifactId); }
      const key = `${r.id}:${i}`;
      // A Library entry sent in the room that is a picture or a video is media (it has its file).
      if (a.type === 'artifact') {
        const e = entryOf(a.artifactId);
        if (e && (e.type === 'image' || e.type === 'video') && (e.uri || e.thumbUri)) {
          out.media.push({ ...base, key, kind: e.type, a: { type: e.type, uri: e.uri, thumbUri: e.thumbUri, title: e.title, artifactId: e.id } });
          return;
        }
        if (e) { out.files.push({ ...base, key, kind: 'artifact', a: { ...a, title: a.title || e.title, entryType: e.type } }); return; }
      }
      if (isImage(a)) out.media.push({ ...base, key, kind: 'image', a });
      else if (isVideo(a)) out.media.push({ ...base, key, kind: 'video', a });
      else if (a.type === 'audio' || /^audio\//.test(a.mime || '')) out.voice.push({ ...base, key, kind: a.voiceNote ? 'voice' : 'audio', a });
      else if (a.type === 'file' || a.type === 'artifact' || a.type === 'document') out.files.push({ ...base, key, kind: a.type, a });
    });
    linksIn(r.text).forEach((url, i) => out.links.push({ ...base, key: `${r.id}:l${i}`, kind: 'link', url }));
  }
  return out;
}

/** "example.com" from an address (no www.). */
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return String(url || ''); } };
