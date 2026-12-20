/**
 * The server's REST routes (server/crates/vexyline-server/src/http.rs).
 * Every call: JSON in and out, a timeout, and a ServerError with the
 * server's code and sentence when it refuses ("network" when it cannot be
 * reached at all). `fetchImpl` is injectable for tests.
 */
import { ServerError } from './protocol';
import { t as tx } from '../../i18n';

const TIMEOUT_MS = 12000;

export async function call(base, path, { method = 'GET', body = null, token = null, fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  let res;
  try {
    res = await fetchImpl(`${base}${path}`, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl?.signal,
    });
  } catch (e) {
    const host = (() => { try { return new URL(base).host; } catch { return base; } })();
    throw new ServerError('network', e?.name === 'AbortError'
      ? tx('servers.err.timeout', 'No answer from {{host}} in {{s}} s.', { host, s: Math.round(timeoutMs / 1000) })
      : unreachableText(base, host));
  } finally { if (timer) clearTimeout(timer); }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) throw ServerError.from(data?.code ? data : { code: 'internal', message: `HTTP ${res.status}` }, res.status);
  return data;
}

export const instanceInfo = (base, o) => call(base, '/v1/instance', o);
export const pair = (base, body, o) => call(base, '/v1/pair', { ...o, method: 'POST', body });
export const signIn = (base, body, o) => call(base, '/v1/sessions', { ...o, method: 'POST', body });
export const register = (base, body, o) => call(base, '/v1/accounts', { ...o, method: 'POST', body });
export const refresh = (base, refreshToken, o) => call(base, '/v1/sessions/refresh', { ...o, method: 'POST', body: { refreshToken } });
export const signOut = (base, token, o) => call(base, '/v1/sessions/current', { ...o, method: 'DELETE', token });
export const me = (base, token, o) => call(base, '/v1/me', { ...o, token });
export const devices = (base, token, o) => call(base, '/v1/devices', { ...o, token });
export const revokeDevice = (base, token, id, o) => call(base, `/v1/devices/${encodeURIComponent(id)}`, { ...o, method: 'DELETE', token });
export const devicePairing = (base, token, o) => call(base, '/v1/devices/pairing', { ...o, method: 'POST', token, body: {} });
export const updateMe = (base, token, body, o) => call(base, '/v1/me', { ...o, method: 'PATCH', token, body });
export const setEmail = (base, token, email, o) => call(base, '/v1/me/email', { ...o, method: 'POST', token, body: { email } });
export const verifyEmail = (base, token, code, o) => call(base, '/v1/me/email/verify', { ...o, method: 'POST', token, body: { code } });
export const forgotPassword = (base, who, o) => call(base, '/v1/password/forgot', { ...o, method: 'POST', body: { who } });
export const resetPassword = (base, who, code, password, o) => call(base, '/v1/password/reset', { ...o, method: 'POST', body: { who, code, password } });
export const previewInvite = (base, code, o) => call(base, `/v1/invites/${encodeURIComponent(code)}`, o);
/** Signed in (token): join. Not signed in: { handle, password, displayName? } makes the account too → { session, instance, serverId }. */
export const acceptInvite = (base, body, token, o) => call(base, '/v1/invites/accept', { ...o, method: 'POST', body, token });

/**
 * Why a server cannot be reached, said for where we are (round 159). In a BROWSER the network is rarely the
 * reason: an https page may not call an http:// server at all, and a server must accept the page's address
 * (every server accepts app.vexyline.com from 19 Dec 2026; an older one needs VEXYLINE_WEB_ORIGINS).
 */
export function unreachableText(base, host, page = (typeof document !== 'undefined' && typeof location !== 'undefined') ? location : null) {
  if (page) {
    if (page.protocol === 'https:' && /^http:\/\//i.test(String(base || ''))) {
      return tx('servers.err.mixedWeb', 'This page is secure (https), so the browser blocks a server at a plain http address like {{host}}. Use the Vexyline app, or give the server an https address.', { host });
    }
    return tx('servers.err.unreachableWeb', "Can't reach {{host}} from this browser. Is the server running and up to date? An older server accepts this web app only when VEXYLINE_WEB_ORIGINS includes {{origin}}.", { host, origin: page.origin });
  }
  return tx('servers.err.unreachable', 'Can\'t reach {{host}}. Is the server running, and is this phone on the same network (or VPN)?', { host });
}
