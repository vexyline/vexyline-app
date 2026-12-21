/**
 * Where the app's space goes, for Settings → Data and storage, and the
 * clean-ups offered there. Sizes are summed per folder (the native folder
 * size when the platform gives it, else file by file) — slowly enough to
 * leave the screen responsive: one folder per turn.
 */
import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { invoke, isDesktop } from '../../platform/desktop';

/** The parts shown in the chart, in order. `dirs`: folders under the app's documents. */
export const BUCKETS = [
  // Every folder the app writes (round 58): pictures, drafts, apps and what hosts send were all
  // counted as "App data" before.
  { id: 'notebook', dirs: ['imports', 'notebook', 'masks', 'pictures', 'drafts'], color: '#4F8EF7' },
  { id: 'workspaces', dirs: ['workspaces', 'apps'], color: '#22C55E' },
  { id: 'synced', dirs: ['synced', 'blob-cache', 'avatars'], color: '#06B6D4' },
  { id: 'speech', dirs: ['tts'], color: '#F59E0B' },
  { id: 'models', dirs: ['react-native-executorch', 'models'], color: '#A855F7' },
  { id: 'cache', cache: true, color: '#94A3B8' },
  { id: 'other', color: '#64748B' },
];

const yieldTurn = () => new Promise(r => setTimeout(r, 0));

// The legacy API measures a folder on a BACKGROUND thread (getInfoAsync with
// size). The new API's dir.info() does it synchronously ON THE JS THREAD —
// for the whole documents folder that was the freeze on opening Data and
// storage, every time (round 33 M9).
let Legacy = null;
try { Legacy = require('expo-file-system/legacy'); } catch { Legacy = null; }   // eslint-disable-line global-require

/** Bytes in a folder (0 when missing). */
export async function folderSize(dir) {
  try {
    if (!dir.exists) return 0;
    if (Legacy?.getInfoAsync) {
      const info = await Legacy.getInfoAsync(dir.uri, { size: true });
      if (typeof info?.size === 'number' && info.size >= 0) return info.size;
    }
  } catch { /* walk it */ }
  let total = 0;
  let seen = 0;
  const walk = async (d) => {
    let entries = [];
    try { entries = d.list(); } catch { return; }
    for (const e of entries) {
      if (e instanceof Directory) await walk(e);
      else total += e.size || 0;
      if (++seen % 300 === 0) await yieldTurn();
    }
  };
  await walk(dir);
  return total;
}

/** → { buckets: [{ id, bytes, color }], total, free } */
export async function storageUsage() {
  const docTotal = await folderSize(Paths.document);
  await yieldTurn();
  const out = [];
  let known = 0;
  for (const b of BUCKETS) {
    if (b.id === 'other') continue;
    let bytes = 0;
    if (b.cache) bytes = await folderSize(Paths.cache);
    else for (const name of b.dirs) { bytes += await folderSize(new Directory(Paths.document, name)); await yieldTurn(); }
    if (!b.cache) known += bytes;
    out.push({ id: b.id, bytes, color: b.color });
  }
  out.push({ id: 'other', bytes: Math.max(0, docTotal - known), color: BUCKETS.find(x => x.id === 'other').color });
  let free = null;
  try { free = Paths.availableDiskSpace; } catch { free = null; }
  // THE WEB (round 73): the database and the files live in the browser's storage for this site; the
  // browser says how much it uses and how much it allows. "App data" is what the folders don't explain,
  // "free" is what the browser still allows this site — not the disk.
  if (Platform.OS === 'web') {
    try {
      const est = await navigator.storage?.estimate?.();
      if (est?.usage != null) {
        const other = out.find(b => b.id === 'other');
        const counted = out.reduce((n, b) => n + (b.id === 'other' ? 0 : b.bytes), 0);
        // Round 183: the desktop app's files are on the disk (vxfs), not in the page's storage — both count.
        other.bytes = isDesktop() ? other.bytes + est.usage : Math.max(other.bytes, est.usage - counted);
        free = est.quota != null ? Math.max(0, est.quota - est.usage) : null;
      }
    } catch { /* the browser does not say */ }
    // Round 181: the desktop app keeps its files on the disk (vxfs) — the space left is the disk's,
    // not the 1 GiB WebKitGTK allows the page.
    if (isDesktop()) {
      const disk = await invoke('vxfs_free').catch(() => null);
      if (typeof disk === 'number') free = disk;
      // Round 187: and the database is on the disk too (vxdb) — no longer in the page's storage.
      const dbs = await invoke('vxdb_list').catch(() => null);
      if (Array.isArray(dbs)) out.find(b => b.id === 'other').bytes += dbs.reduce((n, [, size]) => n + (Number(size) || 0), 0);
    }
  }
  const result = { buckets: out, total: out.reduce((n, b) => n + b.bytes, 0), free, at: Date.now() };
  saveLastUsage(result);
  return result;
}

// The last reading, kept in a small file: the screen shows it in its FIRST
// frame — even right after the app starts — and refreshes underneath.
const LAST = () => new File(Paths.document, 'storage-usage.json');
export function lastUsage() {
  try { const f = LAST(); return f.exists ? JSON.parse(f.textSync() || 'null') : null; } catch { return null; }
}
function saveLastUsage(u) {
  try { const f = LAST(); if (!f.exists) f.create(); f.write(JSON.stringify(u)); } catch { /* next time */ }
}

/** Empty the cache folder (thumbnails, temporary exports, staged files). → bytes freed */
export async function clearCache() {
  const before = await folderSize(Paths.cache);
  try {
    for (const e of Paths.cache.list()) { try { e.delete(); } catch { /* in use */ } }
  } catch { /* nothing */ }
  return Math.max(0, before - await folderSize(Paths.cache));
}

export const fmtBytes = (n) => (n == null ? '—' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
