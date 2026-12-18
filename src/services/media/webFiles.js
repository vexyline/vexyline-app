/**
 * FILES OUT OF THE WEB APP (round 77). In a browser there is no share sheet for files and no
 * Downloads folder to write into: "Download" said it was downloading and nothing came, "Share" did
 * nothing. Now: Download saves the file through the browser; Share hands the file to the system's
 * share sheet where the browser has one (phones), and downloads it otherwise.
 */
import { File } from 'expo-file-system';

async function blobOf(uri, mimeType) {
  let bytes = null;
  try {
    const f = new File(uri);
    if (f.exists) bytes = await f.bytes();
  } catch { bytes = null; }
  if (!bytes) {
    const res = await fetch(uri);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

const nameOf = (uri, title) => {
  const fromUri = decodeURIComponent(String(uri).split('?')[0].split('/').pop() || '');
  if (title && /\.\w{1,6}$/.test(title)) return title;
  return fromUri || title || 'file';
};

/** Save through the browser (the Downloads folder, or where the browser asks). → true */
export async function downloadInBrowser(uri, { mimeType, title } = {}) {
  const blob = await blobOf(uri, mimeType);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url; a.download = nameOf(uri, title); a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  } finally { setTimeout(() => URL.revokeObjectURL(url), 30000); }
  return true;
}

/** The system share sheet with the file (phones' browsers), else a download. → 'shared' | 'downloaded' | 'cancelled' */
export async function shareInBrowser(uri, { mimeType, title } = {}) {
  const blob = await blobOf(uri, mimeType);
  const file = new globalThis.File([blob], nameOf(uri, title), { type: blob.type || mimeType || 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: title || file.name }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  await downloadInBrowser(uri, { mimeType, title });
  return 'downloaded';
}
