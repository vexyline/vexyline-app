/**
 * WEB stand-in for expo-file-system/legacy (round 64; round 65: uploads and downloads with fetch).
 * The calls the app makes, on the web file store (file-system.js).
 */
import { File, Directory, Paths } from './file-system';

export const documentDirectory = Paths.document.uri;
export const cacheDirectory = Paths.cache.uri;
export const EncodingType = { UTF8: 'utf8', Base64: 'base64' };
export const FileSystemUploadType = { BINARY_CONTENT: 0, MULTIPART: 1 };
export async function getInfoAsync(uri) { const f = new File(uri); if (f.exists) return { exists: true, uri, size: f.size, isDirectory: false, modificationTime: f.modificationTime }; const d = new Directory(uri); return { exists: d.exists, uri, isDirectory: d.exists, size: d.exists ? d.size : 0 }; }
export async function readAsStringAsync(uri, o = {}) { const f = new File(uri); return o.encoding === 'base64' ? f.base64() : f.text(); }
export async function writeAsStringAsync(uri, text, o = {}) { const f = new File(uri); if (o.encoding === 'base64') { const bin = atob(text); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); f.write(b); } else f.write(text); }
export async function deleteAsync(uri) { const f = new File(uri); if (f.exists) f.delete(); else new Directory(uri).delete(); }
export async function makeDirectoryAsync(uri) { new Directory(uri).create({ intermediates: true, idempotent: true }); }
export async function readDirectoryAsync(uri) { return new Directory(uri).list().map(x => x.name); }
export async function copyAsync({ from, to }) { new File(to).write(await bytesOf(from)); }
export async function moveAsync({ from, to }) { new File(from).move(new File(to)); }
export async function getFreeDiskStorageAsync() { try { const e = await navigator.storage.estimate(); return Math.max(0, (e.quota || 0) - (e.usage || 0)); } catch { return 0; } }
export async function getTotalDiskCapacityAsync() { try { return (await navigator.storage.estimate()).quota || 0; } catch { return 0; } }

/**
 * The bytes behind a uri: a file in the web store, or what the browser hands out for a picked file
 * (blob: / data: URLs from the picker). Tested.
 */
export async function bytesOf(uri) {
  const f = new File(uri);
  if (f.exists) return f.bytes();
  if (/^(blob:|data:)/.test(String(uri))) return new Uint8Array(await (await fetch(uri)).arrayBuffer());
  throw new Error(`File does not exist: ${uri}`);
}

/** GET url → the file at destUri. { status, uri, headers, mimeType } like the phone's. */
export async function downloadAsync(url, destUri, o = {}) {
  const r = await fetch(url, { headers: o.headers || {} });
  const headers = {}; r.headers.forEach((v, k) => { headers[k] = v; });
  if (r.ok) new File(destUri).write(new Uint8Array(await r.arrayBuffer()));
  return { status: r.status, uri: destUri, headers, mimeType: headers['content-type'] || null };
}

/** The file at uri as the request body → { status, body (text), headers }. */
export async function uploadAsync(url, uri, o = {}) {
  const body = await bytesOf(uri);
  const r = await fetch(url, { method: o.httpMethod || 'POST', headers: o.headers || {}, body });
  const headers = {}; r.headers.forEach((v, k) => { headers[k] = v; });
  return { status: r.status, body: await r.text(), headers };
}

export default { documentDirectory, cacheDirectory, EncodingType, FileSystemUploadType, getInfoAsync, readAsStringAsync, writeAsStringAsync, deleteAsync, makeDirectoryAsync, readDirectoryAsync, copyAsync, moveAsync, getFreeDiskStorageAsync, getTotalDiskCapacityAsync, downloadAsync, uploadAsync, bytesOf };
