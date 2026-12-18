/** Round 130: the name a saved picture gets (Save to gallery on the web and desktop apps). */
/** A file name for a picture: its own name when it has one, else vexyline-<time>.<ext>. Pure — tested. */
export function pictureName(uri, i = 0, now = Date.now()) {
  const u = String(uri || '');
  let tail = u.split('#vxfs=')[1] || u.split('?')[0];
  try { tail = decodeURIComponent(tail); } catch { /* as it is */ }
  const fromPath = tail.split('/').pop() || '';
  if (/^[\w .()-]{1,100}\.(jpe?g|png|webp|gif|heic|mp4|mov|webm)$/i.test(fromPath)) return fromPath;
  const ext = /^data:image\/(\w+)/i.exec(u)?.[1]?.replace('jpeg', 'jpg') || 'jpg';
  return `vexyline-${new Date(now).toISOString().slice(0, 19).replace(/[:T]/g, '-')}${i ? `-${i + 1}` : ''}.${ext}`;
}
