/**
 * Saving entries to the phone.
 *   Photos → the gallery, in a "Vexyline" album (write-only permission).
 *   Audio → a file where you choose (Android: a folder; iOS: the share sheet).
 *   Reports, summaries, notes → a Markdown (.md) file.
 *   Workspaces / workflows keep their own export (services/workspace/transfer).
 */
import { Asset, Album, requestPermissionsAsync } from 'expo-media-library';
import { File, Paths } from 'expo-file-system';
import { shareFile } from './shareFile';
import { mimeOfName } from '../files/makeFiles';
import { strToU8 } from 'fflate';
import { saveExport, exportWorkspace, exportWorkflow } from '../workspace/transfer';
import { standalonePage } from '../apps/appPage';
import { Platform } from 'react-native';
import { downloadInBrowser } from './webFiles';
import { pictureName } from './pictureName';

export { pictureName };
import { isDesktop, invoke } from '../../platform/desktop';
import { rememberSaved, savedPathOf, showSaved } from './savedPlaces';

/** Round 132: "Show in folder" for a picture this computer saved (null: none). */
export const savedPlace = (uri) => savedPathOf(uri);
/** Show it → whether it was still there (a message says so when not). */
export async function revealSaved(uri) {
  const ok = await showSaved(uri);
  if (!ok) { try { require('../../ui/notifyStore').notify({ kind: 'info', icon: 'folder', text: require('../../i18n').t('media.notThere', 'It is no longer in the folder — save it again') }); } catch { /* */ } }   // eslint-disable-line global-require
  return ok;
}

const ALBUM = 'Vexyline';
const safe = (s) => String(s || 'entry').replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'entry';

/** Photos into the gallery's "Vexyline" album. → { ok, count } | { ok: false, reason } */
export async function saveToGallery(uris) {
  const list = (uris || []).filter(Boolean);
  if (!list.length) return { ok: false, reason: 'empty' };
  if (Platform.OS === 'web') return saveOnWeb(list);
  const perm = await requestPermissionsAsync(true);
  if (!perm.granted) return { ok: false, reason: 'denied' };
  let album = await Album.get(ALBUM).catch(() => null);
  let count = 0;
  for (const uri of list) {
    const asset = album ? await Asset.create(uri, album) : await Asset.create(uri);
    if (!album) album = await Album.create(ALBUM, [asset], false);
    count += 1;
  }
  return { ok: true, count };
}

/**
 * Round 130: the web app has no gallery — "Save to gallery" did nothing there (the phones' media
 * library is not in a browser). The desktop app saves into Pictures/Vexyline and shows the file in its
 * folder; a browser downloads it (on a phone: its Downloads, where the gallery finds it).
 */
async function saveOnWeb(list) {
  const desktop = isDesktop();
  let count = 0; let where = null;
  for (const [i, uri] of list.entries()) {
    const name = pictureName(uri, i);
    if (desktop) {
      const bytes = await new File(uri).bytes().catch(async () => new Uint8Array(await (await fetch(uri)).arrayBuffer()));
      where = await invoke('media_save', { name, data: b64(bytes), reveal: i === list.length - 1 });
      rememberSaved(uri, where);   // round 132: its menu offers "Show in folder" from now on
    } else {
      await downloadInBrowser(uri, { title: name });
    }
    count += 1;
  }
  return { ok: true, count, where };
}
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }

/** A file in a workspace (an assistant's file linked in the chat, or any project file): saved where you choose. */
export async function downloadWorkspaceFile(workspaceId, path) {
  const f = new File(Paths.document, 'workspaces', workspaceId, String(path || '').replace(/^\/+/, ''));
  if (!f.exists) return { ok: false, reason: 'missing' };
  const name = String(path).split('/').pop();
  return saveExport(name, await f.base64(), mimeOfName(name));
}

/** The same file to any app (the share sheet). */
export async function shareWorkspaceFile(workspaceId, path) {
  const f = new File(Paths.document, 'workspaces', workspaceId, String(path || '').replace(/^\/+/, ''));
  if (!f.exists) return { ok: false, reason: 'missing' };
  const name = String(path).split('/').pop();
  await shareFile(f.uri, { mimeType: mimeOfName(name), title: name });
  return { ok: true };
}

/** A file that came as a download (a file from another device of a synced room): saved where you choose. */
export async function downloadUriFile(uri, name) {
  const f = new File(uri);
  if (!f.exists) return { ok: false, reason: 'missing' };
  const n = safe(name || String(uri).split('/').pop());
  return saveExport(n, await f.base64(), mimeOfName(n));
}

/** Which kind of download an entry offers (null: none). */
const markdownOf = (a) => `# ${a.title || ''}\n\n${a.content || ''}`;

/**
 * Share an entry AS A FILE: a document as `.md`, an app as `.html` (a
 * modular app built into one page). Written to the cache, then the share sheet.
 */
export async function shareEntryFile(a, as = 'md') {
  const name = `${safe(a.title)}.${as}`;
  const body = as === 'html' ? (await standalonePage(a)).html : markdownOf(a);
  const f = new File(Paths.cache, name);
  try { if (f.exists) f.delete(); } catch { /* replaced below */ }
  f.create();
  f.write(body);
  return shareFile(f.uri, { mimeType: as === 'html' ? 'text/html' : 'text/markdown', title: a.title || undefined });
}

export function downloadKind(a) {
  if (!a) return null;
  if (a.type === 'workspace' || a.type === 'workflow') return null;   // their own export
  if (a.type === 'app' || a.type === 'model3d') return null;          // round 80: an app is not an .html download; a 3D model has Export
  if (a.type === 'image' && a.uri) return 'gallery';
  if ((a.type === 'audio' || a.type === 'video') && a.uri) return 'file';
  if (typeof a.content === 'string' && a.content.trim()) return 'markdown';
  return null;
}

export async function downloadEntry(a) {
  switch (downloadKind(a)) {
    case 'gallery': return saveToGallery([a.uri]);
    case 'file': {
      const f = new File(a.uri);
      const ext = (a.uri.split('?')[0].split('.').pop() || 'm4a').toLowerCase();
      return saveExport(`${safe(a.title)}.${ext}`, await f.base64(), mimeOfName(`x.${ext}`));
    }
    case 'markdown': return saveExport(`${safe(a.title)}.md`, strToU8(markdownOf(a)), 'text/markdown');
    case 'html': return saveExport(`${safe(a.title)}.html`, strToU8((await standalonePage(a)).html), 'text/html');
    default:
      if (a?.type === 'workspace') return exportWorkspace(a);
      if (a?.type === 'workflow') return exportWorkflow(a);
      return { ok: false, reason: 'nothing to save' };
  }
}
