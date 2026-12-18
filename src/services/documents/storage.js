/**
 * Where imported files live: Paths.document/imports/<artifactId>/
 *
 *   original.<ext>   a durable copy — the picker's uri is a cache file the OS
 *                    may delete at any time
 *   text.md          the extracted text. The full text is a FILE, never redux
 *                    state: a 300-page PDF must not be persisted on every
 *                    store write. The artifact carries a short preview only.
 *
 * One folder per artifact, so deleting an artifact is one directory delete
 * (features/notebook/deleteArtifacts.js) and an orphan is easy to spot.
 * This module only ever deletes inside imports/.
 */
import { File, Directory, Paths } from 'expo-file-system';

const ROOT = 'imports';

const rootDir = () => new Directory(Paths.document, ROOT);

export function importDir(artifactId) {
  // Level by level: `intermediates` isn't honoured by every expo-file-system
  // version (a fresh install has no documents root yet).
  const root = new Directory(Paths.document, ROOT);
  if (!root.exists) root.create();
  const dir = new Directory(Paths.document, ROOT, artifactId);
  if (!dir.exists) dir.create();
  return dir;
}

const extOf = (name = '') => (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] || 'bin').toLowerCase();

/** Copy the picked file into the artifact's folder. → { uri, size } */
/**
 * The same, OFF the JS thread: File.copy is synchronous, and a large book
 * copied on the JS thread froze the app (only the keyboard still answered).
 * Falls back to the synchronous copy where the async one is missing.
 */
export async function keepOriginalAsync(artifactId, pickedUri, name) {
  const dir = importDir(artifactId);
  const dest = new File(dir, `original.${extOf(name)}`);
  if (dest.exists) dest.delete();
  try {
    // eslint-disable-next-line global-require
    const legacy = require('expo-file-system/legacy');
    if (legacy?.copyAsync) {
      await legacy.copyAsync({ from: pickedUri, to: dest.uri });
      const done = new File(dest.uri);
      return { uri: done.uri, size: done.size ?? null };
    }
  } catch { /* fall through */ }
  return keepOriginal(artifactId, pickedUri, name);
}

export function keepOriginal(artifactId, pickedUri, name) {
  const dir = importDir(artifactId);
  const dest = new File(dir, `original.${extOf(name)}`);
  if (dest.exists) dest.delete();
  new File(pickedUri).copy(dest);
  return { uri: dest.uri, size: dest.size ?? null };
}

export async function readBytes(uri) {
  return new File(uri).bytes();
}

export function writeText(artifactId, text) {
  const file = new File(importDir(artifactId), 'text.md');
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  return file.uri;
}

export async function readText(uri) {
  if (!uri) return '';
  const f = new File(uri);
  return f.exists ? f.text() : '';
}

export function exists(uri) {
  try { return !!uri && new File(uri).exists; } catch { return false; }
}

/** Delete an artifact's import folder. Refuses anything outside imports/. */
export function removeImport(dirUri) {
  if (!dirUri || !dirUri.includes(`/${ROOT}/`)) return;
  try {
    const dir = new Directory(dirUri);
    if (dir.exists) dir.delete();
  } catch { /* already gone */ }
}

/** Total bytes under imports/, for a storage row in Settings later. */
export function importsSize() {
  try {
    const walk = (d) => d.list().reduce((n, e) => n + (e instanceof Directory ? walk(e) : (e.size || 0)), 0);
    const r = rootDir();
    return r.exists ? walk(r) : 0;
  } catch { return 0; }
}
