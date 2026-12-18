import { t as tx } from '../../i18n';
/**
 * Workspace ↔ machine sync, through the Command runner (/fs/*; one folder per
 * workspace on the machine, every path confined to it).
 *
 * The PHONE is the source of truth for the code: push() uploads only files
 * whose fingerprint differs, and deletes on the machine only files the phone
 * put there earlier and has since removed — build output and anything made
 * on the machine are never touched. pull(paths) brings chosen files back,
 * through the change journal (so they can be undone).
 *
 * syncBoth() is the everyday button (and what assistants use): what was
 * made or changed ON THE MACHINE since the last sync comes back, what the
 * phone changed goes out — so work an assistant did on the machine shows up
 * in the phone's workspace (round 33 B6). A file changed on both sides keeps
 * the phone's version; the machine's is saved next to it as <file>.machine.
 *
 * Fingerprint = SHA-256 of the file's base64 (the runner does the same).
 */
import { sha256 } from '../security/sha256';
import { listFiles, readBase64, readFile, writeFile, writeBase64, workspaceDir, fileUri, fileUriForWrite } from './storage';
import { hashFilesNative } from '../core/native';
import { writeTracked, newChangeSet } from './journal';
import { fsManifest, fsPut, fsDelete, fsGet, fsDownload, fsUpload, JSON_FILE_MAX } from '../runner/client';

const STATE = (runnerId) => `.vexyline/sync-${String(runnerId).replace(/[^\w-]/g, '_')}.json`;

/** The machine-side folder name for a workspace: readable, unique, safe. */
export const remoteName = (ws) => `${String(ws.name || 'project').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 40)}-${String(ws.id).slice(-6)}`.replace(/^[-.]+/, 'p');

/** { path: sha } for the workspace, reusing fingerprints of unchanged files. */
export async function localManifest(workspaceId) {
  let cache = {};
  try { cache = JSON.parse(await readFile(workspaceId, '.vexyline/hashes.json') || '{}'); } catch { cache = {}; }
  const out = {};
  const next = {};
  const files = listFiles(workspaceId);
  // Changed files are fingerprinted in the native core in ONE call (it reads
  // them itself — no base64 of every file through JS); without it, here.
  const stale = files.filter(f => cache[f.path]?.key !== `${f.size}:${f.mtime}`).map(f => f.path);
  const fresh = stale.length ? (await hashFilesNative(workspaceDir(workspaceId).uri, stale)) || {} : {};
  for (const f of files) {
    const key = `${f.size}:${f.mtime}`;
    let sha = cache[f.path]?.key === key ? cache[f.path].sha : fresh[f.path] || null;
    if (!sha) {
      const b64 = await readBase64(workspaceId, f.path);
      if (b64 == null) continue;
      sha = sha256(b64);
    }
    out[f.path] = sha;
    next[f.path] = { key, sha };
  }
  writeFile(workspaceId, '.vexyline/hashes.json', JSON.stringify(next));
  return out;
}

/** What push() would do, without doing it: { upload, remove, same }. */
export function planPush(local, remote, lastSynced = {}) {
  const upload = Object.keys(local).filter(p => remote[p] !== local[p]).sort();
  // Only files the PHONE put there before and no longer has.
  const remove = Object.keys(lastSynced).filter(p => !(p in local) && p in remote).sort();
  const same = Object.keys(local).length - upload.length;
  return { upload, remove, same };
}

export async function push(ws, runner, { token, signal, onProgress } = {}) {
  const name = remoteName(ws);
  const [local, remoteRes] = await Promise.all([localManifest(ws.id), fsManifest({ baseUrl: runner.baseUrl, token, ws: name, signal })]);
  let last = {};
  try { last = JSON.parse(await readFile(ws.id, STATE(runner.id)) || '{}'); } catch { last = {}; }
  const plan = planPush(local, remoteRes.files || {}, last);
  let done = 0;
  const sizes = Object.fromEntries(listFiles(ws.id).map(f => [f.path, f.size]));
  for (const p of plan.upload) {
    if ((sizes[p] || 0) > JSON_FILE_MAX) {
      // A large file goes as itself, streamed (round 39 G1).
      await fsUpload({ baseUrl: runner.baseUrl, token, ws: name, path: p, uri: fileUri(ws.id, p) });
    } else {
      const b64 = await readBase64(ws.id, p);
      await fsPut({ baseUrl: runner.baseUrl, token, ws: name, path: p, b64, signal });
    }
    done += 1;
    onProgress?.(done / Math.max(1, plan.upload.length + plan.remove.length), p);
  }
  for (const p of plan.remove) {
    await fsDelete({ baseUrl: runner.baseUrl, token, ws: name, path: p, signal });
    done += 1;
  }
  writeFile(ws.id, STATE(runner.id), JSON.stringify(local));
  return { ...plan, remote: name };
}

/** Bring chosen files from the machine into the workspace (journaled). */
export async function pull(ws, runner, paths, { token, signal, actor = 'sync' } = {}) {
  const name = remoteName(ws);
  const res = await fsGet({ baseUrl: runner.baseUrl, token, ws: name, paths, signal });
  const changeSet = newChangeSet();
  const changed = [];
  for (const [p, b64] of Object.entries(res.files || {})) {
    let text;
    try { text = decodeURIComponent(escape(atob(b64))); } catch { text = null; }
    // Binary files (images, a game's .wasm) are written as they are — they
    // were skipped, and reported "missing on the machine" (round 39 G1).
    if (text == null) { writeBase64(ws.id, p, b64); changed.push(p); continue; }
    const r = await writeTracked(ws.id, p, text, { changeSet, label: tx('steps.pulledFrom', 'Pulled from {{p1}}', { p1: runner.label || 'machine' }), actor });
    if (r.changed) changed.push(p);
  }
  for (const p of res.big || []) {
    await fsDownload({ baseUrl: runner.baseUrl, token, ws: name, path: p, destUri: fileUriForWrite(ws.id, p) });
    changed.push(p);
  }
  const got = new Set([...Object.keys(res.files || {}), ...(res.big || [])]);
  // What came back is now the same on both sides: remembered, so the next
  // two-way sync neither sends it back nor calls it a conflict (round 39 G1).
  if (got.size) {
    try {
      const remote = (await fsManifest({ baseUrl: runner.baseUrl, token, ws: name, signal })).files || {};
      let last = {};
      try { last = JSON.parse(await readFile(ws.id, STATE(runner.id)) || '{}'); } catch { last = {}; }
      for (const p of got) if (remote[p]) last[p] = remote[p];
      writeFile(ws.id, STATE(runner.id), JSON.stringify(last));
    } catch { /* the next sync compares contents anyway */ }
  }
  return { changed, missing: paths.filter(p => !got.has(p)), changeSet };
}

// Never brought back: build output, dependencies, caches, VCS.
const NO_PULL = /(^|\/)(node_modules|\.git|target|build|dist|__pycache__|\.venv|venv|\.vexyline|\.next|\.cache|\.gradle)(\/|$)/;
const MAX_PULL = 400;

/** What a two-way sync would do: { pull, push, conflicts } (paths). */
export function planBoth(local, remote, last = {}) {
  const pullList = []; const conflicts = [];
  for (const [p, sha] of Object.entries(remote || {})) {
    if (NO_PULL.test(p) || local[p] === sha) continue;
    const machineChanged = last[p] !== sha;
    const phoneChanged = p in local && last[p] !== local[p];
    if (!machineChanged) continue;                      // only the phone changed it: pushed
    if (phoneChanged && p in last) conflicts.push(p);    // both: keep the phone's, save the machine's beside it
    else if (!(p in local) || !phoneChanged) pullList.push(p);
    else conflicts.push(p);
  }
  return { pull: pullList.sort().slice(0, MAX_PULL), conflicts: conflicts.sort(), more: Math.max(0, pullList.length - MAX_PULL) };
}

/** Machine → phone for what changed there, then phone → machine. */
export async function syncBoth(ws, runner, { token, signal, actor = 'sync', onProgress } = {}) {
  const name = remoteName(ws);
  const [local, remoteRes] = await Promise.all([localManifest(ws.id), fsManifest({ baseUrl: runner.baseUrl, token, ws: name, signal })]);
  const remote = remoteRes.files || {};
  let last = {};
  try { last = JSON.parse(await readFile(ws.id, STATE(runner.id)) || '{}'); } catch { last = {}; }
  const plan = planBoth(local, remote, last);
  const changeSet = newChangeSet();
  const pulled = []; const binary = [];
  const want = [...plan.pull, ...plan.conflicts];
  for (let i = 0; i < want.length; i += 40) {
    const batch = want.slice(i, i + 40);
    const res = await fsGet({ baseUrl: runner.baseUrl, token, ws: name, paths: batch, signal });
    for (const [p, b64] of Object.entries(res.files || {})) {
      const dest = plan.conflicts.includes(p) ? `${p}.machine` : p;
      let text;
      try { text = decodeURIComponent(escape(atob(b64))); } catch { text = null; }
      if (text == null) { writeBase64(ws.id, dest, b64); binary.push(dest); continue; }
      const r = await writeTracked(ws.id, dest, text, { changeSet, label: tx('steps.pulledFrom', 'Pulled from {{p1}}', { p1: runner.label || 'machine' }), actor });
      if (r.changed) pulled.push(dest);
    }
    for (const p of res.big || []) {
      const dest = plan.conflicts.includes(p) ? `${p}.machine` : p;
      await fsDownload({ baseUrl: runner.baseUrl, token, ws: name, path: p, destUri: fileUriForWrite(ws.id, dest) });
      binary.push(dest);
    }
    onProgress?.(Math.min(0.5, (i + batch.length) / Math.max(1, want.length) / 2), batch[batch.length - 1]);
  }
  // The phone's side, now including what just came back (so it is not sent again).
  const pushed = await push(ws, runner, { token, signal, onProgress: (f, p) => onProgress?.(0.5 + f / 2, p) });
  return { pulled, binary, conflicts: plan.conflicts, more: plan.more, pushed };
}
