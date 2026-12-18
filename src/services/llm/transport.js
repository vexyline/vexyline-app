/**
 * HTTP for hosted providers.
 *
 * WHY NOT fetch FOR STREAMING. React Native's fetch is a polyfill over
 * XMLHttpRequest and exposes no `Response.body`. The previous adapters asked
 * the server to stream (`stream: true`), found no body reader, and called
 * `res.json()` on a text/event-stream body — which throws. The turn then
 * silently fell through to the on-device model, while "Send a test message"
 * (non-streaming) kept passing. Every hosted chat turn was affected.
 *
 * XMLHttpRequest DOES deliver partial text in React Native: with an
 * `onprogress` handler attached, `responseText` grows as bytes arrive. That is
 * the whole trick, and it works identically in browsers (Expo web).
 *
 *   streamLines({ url, headers, body, signal, onLine })
 *     → Promise<{ status, text }>   calls onLine(line) per complete line
 *   requestJSON({ url, method, headers, body, signal, timeoutMs })
 *     → Promise<json>               for short calls: tests, model lists, embeddings
 *
 * PRIVACY. Both go through services/network/proxy (throughPool) when Privacy
 * routes traffic via relays: a relay that is down or answers with its own 5xx
 * is skipped for the next one. A relay that drops a stream AFTER data arrived
 * is not retried elsewhere (the reply would restart and duplicate).
 *
 * Both reject with an Error carrying `status` and `detail` for HTTP errors,
 * `name = 'AbortError'` when the caller aborted, and `code = 'network'` or
 * `'timeout'` when the request never got an answer.
 */

import { throughPool, isRelayFailure } from '../network/proxy';

export function httpError(status, bodyText) {
  const err = new Error(`llm_http_${status}`);
  err.status = status;
  err.detail = extractMessage(bodyText);
  return err;
}

/** Providers wrap errors in JSON of different shapes; users need one sentence. */
function extractMessage(text) {
  if (!text) return '';
  try {
    const j = JSON.parse(text);
    const m = j?.error?.message || j?.error?.error?.message || j?.message
      || (typeof j?.error === 'string' ? j.error : null) || j?.detail;
    if (m) return String(m).slice(0, 300);
  } catch { /* not JSON */ }
  return String(text).slice(0, 300);
}

const abortError = () => {
  const e = new Error('aborted');
  e.name = 'AbortError';
  return e;
};

const networkError = (code) => {
  const e = new Error(code === 'timeout' ? 'llm_timeout' : 'llm_network');
  e.code = code;
  return e;
};

/** How long a stream may send only keep-alive comments before it counts as stalled (round 126). */
export const QUIET_MS = 240000;
/** An SSE line that carries something (data or an event name), not a ": keep-alive" comment. Pure — tested. */
export const sseAlive = (line) => /^(data|event):/.test(String(line || ''));

/**
 * POST and read the response line by line as it arrives. Lines are passed
 * without their trailing newline; blank lines are passed too (SSE uses them
 * as event separators). Resolves with the full text once the request ends,
 * so a server that ignored `stream: true` and answered with plain JSON can
 * still be parsed by the caller.
 */
export function streamLines({ url, headers = {}, ...rest }) {
  const once = (onLine) => throughPool(url, headers, (routed) => streamOnce({ ...rest, onLine, url: routed.url, headers: routed.headers, relay: !!routed.proxy }));
  if (!hasPageVisibility()) return once(rest.onLine);
  // Round 87: a web tab put in the background (Chrome on Android minimised) has its requests cut —
  // the reply failed with "Couldn't reach the server". Nothing arrived yet → ask again once the page
  // is back (a reply that had started is not restarted: it would come twice).
  let got = 0;
  let hidden = document.hidden;
  const mark = () => { if (document.hidden) hidden = true; };
  document.addEventListener('visibilitychange', mark);
  const count = (line) => { got += 1; return rest.onLine?.(line); };
  return once(count).catch(async (e) => {
    if (!retryWhenBack(e, { hidden: hidden || document.hidden, got, aborted: rest.signal?.aborted })) throw e;
    await whenVisible(rest.signal);
    return once(rest.onLine);
  }).finally(() => document.removeEventListener('visibilitychange', mark));
}

const hasPageVisibility = () => typeof document !== 'undefined' && typeof document.addEventListener === 'function' && 'hidden' in document;

/** Ask again after the page comes back? Only a network failure, while hidden, before any of the reply. Pure — tested. */
export const retryWhenBack = (e, { hidden, got, aborted }) => !!e && (e.code === 'network' || e.code === 'timeout') && !!hidden && !got && !aborted;

function whenVisible(signal) {
  return new Promise((resolve, reject) => {
    if (!document.hidden) { resolve(); return; }
    const done = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', done); signal?.removeEventListener?.('abort', stop); resolve(); } };
    const stop = () => { document.removeEventListener('visibilitychange', done); reject(abortError()); };
    document.addEventListener('visibilitychange', done);
    signal?.addEventListener?.('abort', stop);
  });
}

/**
 * `timing` (optional object) is filled as the request goes — where a reply's
 * wait comes from: { sentAt, headersAt, firstChunkAt, doneAt, chunks, bytes }.
 * A long answer that arrives in ONE chunk means streaming was buffered on the
 * way (the platform or a proxy), not a slow model.
 */
function streamOnce({ url, headers = {}, body, signal, onLine, idleTimeoutMs = 90000, alive = null, quietMs = QUIET_MS, relay = false, timing = null }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }

    const xhr = new XMLHttpRequest();
    let seen = 0;          // chars of responseText already split into lines
    let pending = '';      // an incomplete last line
    let settled = false;
    let idle = null;
    let quiet = null;      // round 126: no real line (only keep-alive comments) for this long → stalled

    const finish = (fn, v) => {
      if (settled) return;
      settled = true;
      clearTimeout(idle);
      clearTimeout(quiet);
      signal?.removeEventListener?.('abort', onAbort);
      // Let go of the request and its whole response text once settled (round 52): the handlers
      // held them — and the native request — for as long as anything held the promise.
      xhr.onprogress = null; xhr.onload = null; xhr.onerror = null; xhr.ontimeout = null; xhr.onreadystatechange = null;
      pending = '';
      fn(v);
    };
    const armIdle = () => {
      clearTimeout(idle);
      idle = setTimeout(() => { xhr.abort(); finish(reject, networkError('timeout')); }, idleTimeoutMs);
    };
    // Round 126: a model stream that only says it is "still processing" (SSE comments — some
    // services send them every few seconds while an answer is stuck upstream) kept `idle` from ever
    // firing: a document stayed "Writing…" for over an hour. Only lines that carry something re-arm this.
    const armQuiet = () => {
      if (!alive) return;
      clearTimeout(quiet);
      quiet = setTimeout(() => { xhr.abort(); finish(reject, Object.assign(networkError('timeout'), { detail: `nothing arrived for ${Math.round(quietMs / 1000)} seconds (only keep-alive signals)` })); }, quietMs);
    };
    const onAbort = () => { xhr.abort(); finish(reject, abortError()); };

    const drain = (final) => {
      const text = xhr.responseText || '';
      if (text.length <= seen && !final) return;
      pending += text.slice(seen);
      seen = text.length;
      let cut;
      while ((cut = pending.indexOf('\n')) !== -1) {
        const line = pending.slice(0, cut).replace(/\r$/, '');
        pending = pending.slice(cut + 1);
        if (alive && alive(line)) armQuiet();
        try { onLine?.(line); } catch (e) { xhr.abort(); finish(reject, e); return; }
      }
      if (final && pending) {
        const last = pending; pending = '';
        try { onLine?.(last); } catch (e) { finish(reject, e); }
      }
    };

    xhr.open('POST', url);
    Object.entries(headers).forEach(([k, v]) => { if (v != null) xhr.setRequestHeader(k, String(v)); });
    xhr.responseType = 'text';

    xhr.onreadystatechange = () => {
      if (timing && xhr.readyState >= 2 && !timing.headersAt) timing.headersAt = Date.now();
    };
    xhr.onprogress = () => {
      if (timing) {
        const len = (xhr.responseText || '').length;
        if (len > (timing.bytes || 0)) {
          if (!timing.firstChunkAt) timing.firstChunkAt = Date.now();
          timing.chunks = (timing.chunks || 0) + 1;
          timing.bytes = len;
        }
      }
      armIdle();
      // Error bodies are read whole in onload; only stream a 2xx.
      if (xhr.status >= 200 && xhr.status < 300) drain(false);
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        const e = httpError(xhr.status, xhr.responseText);
        if (relay && isRelayFailure(xhr.status, h => xhr.getResponseHeader?.(h))) e.relayFailure = true;
        finish(reject, e);
        return;
      }
      if (timing) {
        timing.doneAt = Date.now();
        const len = (xhr.responseText || '').length;
        if (len > (timing.bytes || 0)) { timing.chunks = (timing.chunks || 0) + 1; timing.bytes = len; if (!timing.firstChunkAt) timing.firstChunkAt = timing.doneAt; }
      }
      drain(true);
      finish(resolve, { status: xhr.status, text: xhr.responseText || '' });
    };
    // Couldn't reach the relay (nothing received yet): let the pool try the next.
    const netFail = (code) => {
      const e = networkError(code);
      if (relay && !seen) { e.relayFailure = true; e.detail = code === 'timeout' ? 'timed out' : 'unreachable'; }
      finish(reject, e);
    };
    xhr.onerror = () => netFail('network');
    xhr.ontimeout = () => netFail('timeout');

    signal?.addEventListener?.('abort', onAbort);
    armIdle();
    armQuiet();
    if (timing) timing.sentAt = Date.now();
    xhr.send(typeof body === 'string' ? body : JSON.stringify(body));
  });
}

/** One short request with a deadline. Uses fetch: no streaming needed. */
export function requestJSON({ url, headers = {}, viaProxy = null, ...rest }) {
  return throughPool(
    url, headers,
    (routed) => requestOnce({ ...rest, url: routed.url, headers: routed.headers, relay: !!routed.proxy }),
    { only: viaProxy },   // test one relay (Privacy screen)
  );
}

async function requestOnce({
  url, method = 'GET', headers = {}, body, signal, timeoutMs = 30000, relay = false,
}) {
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  signal?.addEventListener?.('abort', onAbort);
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeoutMs);

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
      signal: ctl.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      const e = httpError(res.status, text);
      if (relay && isRelayFailure(res.status, h => res.headers?.get?.(h))) e.relayFailure = true;
      throw e;
    }
    try { return text ? JSON.parse(text) : {}; } catch { throw httpError(res.status, `invalid JSON: ${text.slice(0, 120)}`); }
  } catch (e) {
    if (e?.status) throw e;
    if (e?.name === 'AbortError' && !timedOut) throw abortError();
    const ne = networkError(timedOut ? 'timeout' : 'network');
    if (relay) { ne.relayFailure = true; ne.detail = timedOut ? 'timed out' : 'unreachable'; }
    throw ne;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
}

/**
 * Server-sent events on top of streamLines. Calls onEvent(eventName, data)
 * for every `data:` line. `[DONE]` (OpenAI) is passed through as data.
 */
export async function streamSSE({ onEvent, ...opts }) {
  let event = 'message';
  let sawData = false;
  const out = await streamLines({
    alive: sseAlive,
    ...opts,
    onLine: (line) => {
      if (!line) { event = 'message'; return; }
      if (line.startsWith('event:')) { event = line.slice(6).trim(); return; }
      if (line.startsWith('data:')) {
        sawData = true;
        onEvent(event, line.slice(5).trim());
      }
    },
  });
  return { ...out, sawData };
}
