/**
 * A file sent from a machine (send_files) → a Notebook entry, like any
 * import: images become image entries (the reply shows them as a gallery), a
 * .zip becomes a workspace, documents become documents. → the entry's id
 */
import { writeBase64 } from '../../utils/writeBase64';
import { File, Paths } from 'expo-file-system';
import { importImage, importDocument } from '../documents/importDocument';
import { importWorkspaceZip } from '../workspace/importZip';
import { whenFinished } from '../jobs/jobs';
import { appDispatchAction } from '../appState';
import { generateLocalId } from '../../utils/guestId';
import { throughPool } from '../network/proxy';
import { bytesToBase64 } from '../../utils/wav';
import { imageSizeB64 } from '../../utils/imageSize';

const IMAGE = /\.(png|jpe?g|gif|webp|bmp)$/i;
const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  zip: 'application/zip', pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', html: 'text/html',
};

export async function receiveFile({ path, b64, roomId = null, assistantId = null }) {
  const name = String(path).split('/').pop() || 'file';
  const ext = (name.split('.').pop() || '').toLowerCase();
  const f = new File(Paths.cache, `received_${generateLocalId()}_${name.replace(/[^\w.-]+/g, '_')}`);
  f.create();
  writeBase64(f, b64);
  const asset = { uri: f.uri, name, fileName: name, mimeType: MIME[ext] || 'application/octet-stream', size: f.size,
    // Its resolution, read from the bytes: shown on the entry, keeps its shape.
    ...(IMAGE.test(name) ? imageSizeB64(b64) || {} : {}) };
  const dispatch = appDispatchAction;
  if (IMAGE.test(name)) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out saving the image')), 60000);
      importImage({ asset, roomId, assistantId, dispatch, onSaved: (saved) => { clearTimeout(timer); resolve(saved.artifactId); } });
    });
  }
  const job = ext === 'zip'
    ? importWorkspaceZip({ asset, roomId, assistantId, dispatch })
    : importDocument({ asset, roomId, assistantId, dispatch });
  const done = await whenFinished(job.id);
  if (!done?.artifactId) throw new Error(done?.error || 'not imported');
  return done.artifactId;
}

const IMAGE_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp' };
const MAX_WEB_IMAGE = 15 * 1024 * 1024;

/**
 * An image from the web → an image entry. Through the privacy proxies like
 * every other request; only real images (by content type), 15 MB at most.
 * → the entry's id
 */
export async function receiveWebImage({ url, title = null, roomId = null, assistantId = null, signal }) {
  const res = await throughPool(url, { Accept: 'image/*' }, routed => fetch(routed.url, { headers: routed.headers, signal }));
  if (!res.ok) throw new Error(`the site answered ${res.status}`);
  const type = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const ext = IMAGE_MIME[type];
  if (!ext) throw new Error(`not an image (${type || 'unknown type'})`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > MAX_WEB_IMAGE) throw new Error('larger than 15 MB');
  let name = title || decodeURIComponent(new URL(url).pathname.split('/').pop() || '') || 'image';
  if (!/\.(png|jpe?g|gif|webp|bmp)$/i.test(name)) name = `${name.replace(/\.[a-z0-9]+$/i, '')}.${ext}`;
  return receiveFile({ path: name, b64: bytesToBase64(buf), roomId, assistantId });
}
