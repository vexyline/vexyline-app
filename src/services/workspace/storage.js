/**
 * Workspaces: an uploaded project, unpacked into its own folder
 * (documents/workspaces/<id>/…). The original archive is kept unchanged next
 * to it (original.zip), per docs/plans/mapped-context.md.
 *
 * Paths are always relative to the workspace root and can't escape it
 * ("../" is refused), so a crafted archive can't write elsewhere.
 */
import { writeBase64 as writePieces } from '../../utils/writeBase64';
import { File, Directory, Paths } from 'expo-file-system';

const ROOT = 'workspaces';
const clean = (p) => {
  const parts = String(p || '').replace(/\\/g, '/').split('/').filter(x => x && x !== '.');
  if (parts.some(x => x === '..')) throw Object.assign(new Error('bad_path'), { detail: `Refused path outside the workspace: ${p}` });
  return parts.join('/');
};

export const workspaceDir = (id) => new Directory(Paths.document, ROOT, id);

/**
 * A workspace's files copied into another workspace — its CONTENTS, at the top (round 94: copying a
 * project into a server's Library put every file inside one folder named after the old workspace,
 * "ws_local…", because copying a folder into a folder keeps its name; and on the web, files not
 * yet read back into memory were left out). Folder by folder, file by file. → files copied
 */
export function copyWorkspace(fromId, toId) {
  const from = workspaceDir(fromId);
  if (!from.exists) throw Object.assign(new Error('no_workspace'), { detail: fromId });
  const mk = (d) => { try { if (!d.exists) d.create({ intermediates: true, idempotent: true }); } catch { /* exists */ } };
  let n = 0;
  const nameOf = (x) => x.name || decodeURIComponent(String(x.uri || '').replace(/\/+$/, '').split('/').pop() || '');
  const walk = (src, dest) => {
    mk(dest);
    for (const child of src.list()) {
      if (child instanceof Directory) { walk(child, new Directory(dest, nameOf(child))); continue; }
      const to = new File(dest, nameOf(child));
      try { child.copy(to); n += 1; }
      catch {
        // The web: a file kept only in the browser's storage comes back first.
        child.bytes?.().then(b => to.write(b)).catch(() => {});
        n += 1;
      }
    }
  };
  walk(from, workspaceDir(toId));
  return n;
}

/**
 * Make every folder above a file, one level at a time. File.create() does NOT
 * create parents ("No such file or directory" — a new workspace had no folder,
 * scripts/x.py had no scripts/, the sync's .vexyline/ was missing), and the
 * `intermediates` option isn't honoured by every expo-file-system version —
 * so level by level, checking each, works everywhere.
 */
function ensureParents(id, relPath) {
  const parts = [ROOT, id, ...clean(relPath).split('/').slice(0, -1)];
  for (let i = 1; i <= parts.length; i += 1) {
    const d = new Directory(Paths.document, ...parts.slice(0, i));
    if (!d.exists) d.create();
  }
}

/** A file ready to write: parents made, the file created if it's new. */
function fileForWrite(id, relPath) {
  ensureParents(id, relPath);
  const f = new File(Paths.document, ROOT, id, clean(relPath));
  if (!f.exists) f.create();
  return f;
}

/**
 * Every write and delete of a workspace file is announced HERE (round 54) — files a sync, a
 * download or an assistant's binary output wrote never reached the open file list.
 * Internal files (.vexyline/…) are not announced.
 */
const fileListeners = new Set();
export function onFileWritten(fn) { fileListeners.add(fn); return () => fileListeners.delete(fn); }
export function announceFile(id, relPath) {
  if (/^\.vexyline\//.test(String(relPath || ''))) return;
  fileListeners.forEach((f) => { try { f(id, relPath); } catch { /* a listener's problem */ } });
}

export function writeFile(id, relPath, content) {
  const f = fileForWrite(id, relPath);
  f.write(content);
  announceFile(id, relPath);
  return f.uri;
}

export async function readFile(id, relPath) {
  const f = new File(Paths.document, ROOT, id, clean(relPath));
  if (!f.exists) return null;
  return f.text();
}

export function keepArchive(id, bytes) {
  const f = fileForWrite(id, 'original.zip');
  f.write(bytes);
  return f.uri;
}

export function removeWorkspace(id) {
  try { workspaceDir(id).delete(); } catch { /* already gone */ }
}

// ── For the journal and sync ────────────────────────────────────────────────
const SKIP = new Set(['.vexyline', 'original.zip', '.git', 'node_modules', '__pycache__', '.venv', 'venv', 'target', 'build', 'dist']);

/** Every file of the workspace (relative paths), skipping app/build folders. */
export function listFiles(id) {
  const out = [];
  const walk = (dir, prefix) => {
    let entries = [];
    try { entries = dir.list(); } catch { return; }
    for (const e of entries) {
      const name = e.name || e.uri.split('/').filter(Boolean).pop();
      if (SKIP.has(name)) continue;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (e instanceof Directory) walk(e, rel);
      else out.push({ path: rel, size: e.size ?? 0, mtime: e.modificationTime ?? 0 });
    }
  };
  walk(workspaceDir(id), '');
  return out;
}

/**
 * Round 116 ("see hidden folders in workspaces files… like .vexyline so we could also see context
 * cards"): with `hidden`, the dot folders (.vexyline — the context cards, .git, .venv) are listed
 * too. Pure — tested.
 */
export const shownWhenHidden = (name) => String(name).startsWith('.');

/**
 * ONE folder's entries, not the whole tree (listFiles walks everything — on
 * a large project that blocked the screen for seconds). Folders first.
 * → { dirs: [{ name, path }], files: [{ name, path, size }] }. `hidden`: the dot folders too.
 */
export function listDir(id, relPath = '', { hidden = false } = {}) {
  const dir = relPath ? new Directory(workspaceDir(id), clean(relPath)) : workspaceDir(id);
  let entries = [];
  try { entries = dir.list(); } catch { return { dirs: [], files: [] }; }
  const dirs = []; const files = [];
  for (const e of entries) {
    const name = e.name || e.uri.split('/').filter(Boolean).pop();
    if (SKIP.has(name) && !(hidden && shownWhenHidden(name))) continue;
    const path = relPath ? `${relPath}/${name}` : name;
    if (e instanceof Directory) dirs.push({ name, path });
    else files.push({ name, path, size: e.size ?? 0 });
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return { dirs, files };
}

export async function readBase64(id, relPath) {
  const f = new File(Paths.document, ROOT, id, clean(relPath));
  if (!f.exists) return null;
  return f.base64();
}

export function writeBase64(id, relPath, b64) {
  const f = fileForWrite(id, relPath);
  writePieces(f, b64);
  announceFile(id, relPath);
}

/** The uri a file of the workspace is (or will be) at, its folders made — for streamed downloads. */
export function fileUriForWrite(id, relPath) {
  ensureParents(id, relPath);
  return new File(Paths.document, ROOT, id, clean(relPath)).uri;
}

/** The uri of an existing file of the workspace (null if none). */
export function fileUri(id, relPath) {
  const f = new File(Paths.document, ROOT, id, clean(relPath));
  return f.exists ? f.uri : null;
}

export function deleteFile(id, relPath) {
  const f = new File(Paths.document, ROOT, id, clean(relPath));
  if (f.exists) { f.delete(); announceFile(id, relPath); }
}
