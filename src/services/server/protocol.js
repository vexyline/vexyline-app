/**
 * The frame (server/crates/vexyline-protocol/src/envelope.rs):
 *   { v: 1, op: 'req' | 'res' | 'event', t, id?, seq?, room?, ok?, d }
 * Requests and their responses share `id`; events carry the room's `seq`.
 * The constants come from src/generated/protocol.js (generated from Rust).
 */
import { PROTOCOL_VERSION, MAX_FRAME, MAX_SERVER_FRAME, ERROR_CODES, REQUESTS, EVENTS, SERVER_MESSAGES } from '../../generated/protocol';
import { t as tx } from '../../i18n';

export { PROTOCOL_VERSION, MAX_FRAME, MAX_SERVER_FRAME, ERROR_CODES, REQUESTS, EVENTS, SERVER_MESSAGES };

export const req = (id, t, d = {}) => ({ v: PROTOCOL_VERSION, op: 'req', t, id, d });

/**
 * A frame from the server → the envelope, or { error } when it is not one. Round 107b: the server's
 * frames may be up to MAX_SERVER_FRAME (MAX_FRAME is what a DEVICE may send — the wallet's block
 * answers were dropped by it); one bigger still is refused WITH its request id, so the request fails
 * at once instead of waiting out its time.
 */
export function parseFrame(text, max = MAX_SERVER_FRAME) {
  const s = String(text ?? '');
  if (s.length > max) {
    const id = s.slice(0, 400).match(/"id"\s*:\s*"([^"]{1,100})"/)?.[1] || null;
    return { error: `frame of ${s.length} bytes`, id };
  }
  let e;
  try { e = JSON.parse(s); } catch { return { error: 'not JSON' }; }
  if (!e || typeof e !== 'object' || e.v !== PROTOCOL_VERSION || !['req', 'res', 'event'].includes(e.op) || typeof e.t !== 'string') {
    return { error: `not a v${PROTOCOL_VERSION} frame` };
  }
  if (e.d === undefined) e.d = null;
  return e;
}

/**
 * An error the server refused with (a `res` with ok: false, or an HTTP error
 * body `{ code, key, params, message }`) — or one the app noticed itself
 * (code 'network'). `key` + `params` are what to SHOW: serverText(err).
 */
export class ServerError extends Error {
  constructor(code, message, status = null, key = null, params = null) {
    super(message || code);
    this.name = 'ServerError';
    this.code = ERROR_CODES.includes(code) ? code : (code || 'internal');
    this.status = status;
    this.key = key;
    this.params = params || {};
  }
  /** From a refusal body (HTTP or a socket res). */
  static from(d, status = null) {
    return new ServerError(d?.code || 'internal', d?.message || null, status, d?.key || null, d?.params || null);
  }
}

/** What to show for an error, in the person's language (server texts are keys). */
export function serverText(err) {
  if (err?.key) {
    // Dynamic key: its English is in SERVER_MESSAGES; translations in locales/<lang>/server.json.
    return tx(err.key, SERVER_MESSAGES[err.key] || err.message || err.key, err.params || {});   // i18n-dynamic
  }
  return err?.message || String(err || '');
}

export const isKnownRequest = (t) => Object.prototype.hasOwnProperty.call(REQUESTS, t);
export const isKnownEvent = (t) => Object.prototype.hasOwnProperty.call(EVENTS, t);
