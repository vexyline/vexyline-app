/**
 * A file from the internet into the Notebook (and the chat): a direct link
 * to a video, a photo or a document. It is downloaded, recognised by its
 * type (the link's ending, else the file's first bytes), and imported the
 * same way as one picked on the phone. Pages (a YouTube page, an article)
 * are not files: those are read with the web tools instead.
 */
import { File, Directory, Paths } from 'expo-file-system';
import { importImage, importVideo, importDocument } from './importDocument';

const MAX_BYTES = 300 * 1024 * 1024;
const EXT = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', mkv: 'video/x-matroska',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic',
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json',
};

export const isUrl = (s) => /^https?:\/\/\S+$/i.test(String(s || '').trim());
const extOf = (url) => (String(url).split(/[?#]/)[0].split('/').pop().split('.').slice(1).pop() || '').toLowerCase();

/** The type from the first bytes (base64 of a few KB). */
export function sniffMime(head) {
  const b = Uint8Array.from(atob(String(head || '').slice(0, 64)), c => c.charCodeAt(0));
  const hex = (i, n) => Array.from(b.slice(i, i + n)).map(x => x.toString(16).padStart(2, '0')).join('');
  if (hex(0, 3) === 'ffd8ff') return 'image/jpeg';
  if (hex(0, 4) === '89504e47') return 'image/png';
  if (hex(0, 4) === '47494638') return 'image/gif';
  if (hex(0, 4) === '52494646' && hex(8, 4) === '57454250') return 'image/webp';
  if (hex(4, 4) === '66747970') return 'video/mp4';            // ....ftyp
  if (hex(0, 4) === '1a45dfa3') return 'video/webm';
  if (hex(0, 4) === '25504446') return 'application/pdf';     // %PDF
  if (hex(0, 4) === '504b0304') return 'application/zip';     // a .docx is a zip
  return null;
}

/**
 * → { kind: 'video'|'image'|'document', job } | throws Error with userMessage.
 * who: { roomId, assistantId, dispatch, userId, displayName, onSaved }
 */
export async function importFromUrl(url, who = {}) {
  const u = String(url || '').trim();
  if (!isUrl(u)) throw Object.assign(new Error('not_a_link'), { userMessage: 'That is not a link (https://…).' });
  const dir = new Directory(Paths.cache, 'downloads');
  if (!dir.exists) dir.create({ intermediates: true });
  let file;
  try {
    file = await File.downloadFileAsync(u, dir, { idempotent: true });
  } catch (e) {
    throw Object.assign(new Error('download_failed'), { userMessage: `Could not download it (${e?.message || 'no answer'}).` });
  }
  if ((file.size || 0) > MAX_BYTES) { try { file.delete(); } catch { /* */ } throw Object.assign(new Error('too_large'), { userMessage: 'That file is larger than 300 MB.' }); }
  let mime = EXT[extOf(u)] || EXT[extOf(file.uri)] || null;
  if (!mime) {
    try { mime = sniffMime((await file.base64()).slice(0, 64)); } catch { mime = null; }
  }
  if (mime === 'application/zip' && /\.docx$/i.test(u)) mime = EXT.docx;
  const name = decodeURIComponent(String(u).split(/[?#]/)[0].split('/').pop() || 'download') || 'download';
  const asset = { uri: file.uri, fileName: name, name, mimeType: mime || 'application/octet-stream', size: file.size || null };
  if (/^video\//.test(mime || '')) return { kind: 'video', job: importVideo({ asset, ...who }) };
  if (/^image\//.test(mime || '')) return { kind: 'image', job: importImage({ asset, ...who }) };
  if (mime && /pdf|word|text|json|markdown|csv/.test(mime)) return { kind: 'document', job: importDocument({ asset, ...who }) };
  try { file.delete(); } catch { /* */ }
  throw Object.assign(new Error('not_a_file'), { userMessage: 'That link is a page, not a video, photo or document file. Open the page and copy the direct link to the file.' });
}
