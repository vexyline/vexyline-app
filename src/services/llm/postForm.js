/**
 * A multipart POST with FILE parts ({ uri, name, type }) — through React
 * Native's XMLHttpRequest (round 47 G1). The app's global fetch (Expo's) does
 * not take React Native's file parts ("Unsupported FormDataPart
 * implementation"); XMLHttpRequest streams them from disk.
 *
 * parts: [[name, string | { uri, name, type }]] → { ok, status, json() }
 *
 * In a browser (round 79) a file part is read into a Blob first — the browser's FormData does not
 * take { uri }.
 */
import { Platform } from 'react-native';
import { File } from 'expo-file-system';

async function webParts(parts) {
  const out = [];
  for (const [k, v] of parts) {
    if (v && typeof v === 'object' && v.uri) {
      const bytes = await new File(v.uri).bytes();
      out.push([k, new Blob([bytes], { type: v.type || 'application/octet-stream' }), v.name || 'file']);
    } else out.push([k, v]);
  }
  return out;
}

export async function postForm(url, opts = {}) {
  const parts = Platform.OS === 'web' ? await webParts(opts.parts || []) : (opts.parts || []);
  return send(url, { ...opts, parts });
}

function send(url, { headers = {}, parts = [], signal = null, timeoutMs = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [k, v, name] of parts) { if (name) form.append(k, v, name); else form.append(k, v); }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    for (const [k, v] of Object.entries(headers || {})) if (v != null && !/^content-type$/i.test(k)) xhr.setRequestHeader(k, String(v));
    xhr.timeout = timeoutMs;
    // The answer is read ONCE and the request let go (round 53): a picture's answer is megabytes,
    // and the XHR (with its handlers and text) stayed reachable from the signal's listener.
    const release = () => { xhr.onload = null; xhr.onerror = null; xhr.ontimeout = null; };
    xhr.onload = () => {
      const status = xhr.status;
      let body = xhr.responseText || '';
      release();
      resolve({
        ok: status >= 200 && status < 300, status,
        json: async () => { const b = body; body = ''; return JSON.parse(b); },
        text: async () => { const b = body; body = ''; return b; },
      });
    };
    xhr.onerror = () => { release(); reject(new Error('network error')); };
    xhr.ontimeout = () => { release(); reject(new Error('timed out')); };
    if (signal) {
      if (signal.aborted) { reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); return; }
      const onAbort = () => { try { xhr.abort(); } catch { /* */ } release(); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); };
      signal.addEventListener?.('abort', onAbort, { once: true });
      xhr.onloadend = () => { signal.removeEventListener?.('abort', onAbort); xhr.onloadend = null; };
    }
    xhr.send(form);
  });
}
