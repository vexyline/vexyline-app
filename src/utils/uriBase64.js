/**
 * A file's bytes as base64, wherever it is (round 87): a file here, or a web address (an entry
 * opened from a shared link keeps its files on the host that shared it).
 */
import { File } from 'expo-file-system';
import { bytesToBase64 } from './wav';

export const isWebUri = (uri) => /^https?:\/\//i.test(String(uri || ''));

export async function uriBase64(uri) {
  if (isWebUri(uri) || /^blob:/i.test(String(uri || ''))) {
    const r = await fetch(uri);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return bytesToBase64(new Uint8Array(await r.arrayBuffer()));
  }
  return new File(uri).base64();
}
