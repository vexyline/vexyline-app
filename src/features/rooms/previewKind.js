/**
 * What a room card says about its last message when it is not (only) text
 * (round 58): a voice message, photos, a document, a file — so a room whose
 * last message was a photo no longer shows an older text or "No messages".
 * Pure — tested.
 */
const isVideo = (a) => a?.type === 'video' || /^video\//.test(a?.mime || a?.mimeType || '');
const isImage = (a) => a?.type === 'image' || /^image\//.test(a?.mime || '');
const isAudio = (a) => a?.type === 'audio' || a?.kind === 'audio' || /^audio\//.test(a?.mime || a?.mimeType || '')
  || /\.(mp3|wav|m4a|ogg|oga|flac|aac|opus)$/i.test(a?.name || a?.title || a?.fileName || '');

/** → { kind: 'voice' | 'audio' | 'video' | 'image' | 'doc' | 'file' | null, count } */
export function mediaOf(m) {
  if (!m) return { kind: null, count: 0 };
  const atts = Array.isArray(m.attachments) ? m.attachments : [];
  // A voice message is one RECORDED in the composer (round 60); an audio file that was
  // attached is "Audio", and a reply's read-aloud sound (m.audio) is not a message's content.
  if (atts.some(a => a?.voiceNote)) return { kind: 'voice', count: 1 };
  // A video says "Video" (round 82: it said "File").
  const videos = atts.filter(isVideo).length;
  if (videos) return { kind: 'video', count: videos };
  if (atts.some(isAudio)) return { kind: 'audio', count: atts.filter(isAudio).length };
  const images = atts.filter(isImage).length;
  if (images) return { kind: 'image', count: images };
  const docs = atts.filter(a => a?.type === 'artifact').length + (m.artifactId ? 1 : 0) + (Array.isArray(m.artifactIds) ? m.artifactIds.length : 0);
  if (docs) return { kind: 'doc', count: docs };
  if (atts.length) return { kind: 'file', count: atts.length };
  return { kind: null, count: 0 };
}

/** The preview a card keeps: id, text, time and what came with it. */
export function previewFrom(m) {
  if (!m) return null;
  const media = mediaOf(m);
  const text = typeof m.originalText === 'string' ? m.originalText : '';
  if (!text.trim() && !media.kind) return null;
  return { id: m.id, originalText: text, createdAt: m.createdAt, media: media.kind, mediaCount: media.count };
}

export const MEDIA_ICON = { voice: 'mic', audio: 'music', video: 'video', image: 'image', doc: 'file-text', file: 'paperclip' };
