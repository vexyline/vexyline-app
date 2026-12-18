/**
 * The proxy pool: how a request reaches the internet when Privacy is on.
 *
 * RELAYS, NOT FORWARD PROXIES. React Native's fetch/XMLHttpRequest can't be
 * pointed at an HTTP or SOCKS proxy from JavaScript (that is native network
 * configuration). A relay is an HTTPS endpoint the user controls that
 * forwards the request to its target and streams the answer back
 * (docs/privacy-relay-worker.js is a ready Cloudflare Worker). Two ways to
 * address the target:
 *   prefix   GET/POST {relay}/{target url}          (cors-anywhere style)
 *   header   GET/POST {relay} with X-Target-URL     (worker style)
 * A token, when set, is sent as X-Relay-Token.
 *
 * POOL. Relays are tried in order. A RELAY failure (unreachable, timeout, or
 * a 5xx that didn't come from the target — relays mark forwarded responses
 * with `x-relay: ok`) puts that relay on a 60 s cooldown and the next one is
 * tried. The target's own errors (a provider's 401) are the answer and pass
 * through. When every relay fails: stop (default) or, if allowed, go direct.
 *
 * SCOPE. Everything that goes through services/llm/transport and
 * services/search: model providers (streaming too), web search, Wikipedia,
 * page reading. NOT covered: on-device model downloads and live rooms, which
 * use native networking — the Privacy screen says so.
 */
import { loadKey } from '../llm/secrets';

const COOLDOWN_MS = 60000;
let getState = () => ({ privacy: { enabled: false, proxies: [] } });
export function configureNetwork(store) { getState = () => store.getState(); }

const cooldown = new Map();   // proxy id -> until (ms)
const lastResult = new Map(); // proxy id -> { ok, at, error }
const listeners = new Set();
export const onProxyStatus = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };
const emit = () => listeners.forEach(cb => { try { cb(); } catch { /* ignore */ } });
export const proxyStatus = (id) => ({ ...(lastResult.get(id) || {}), coolingUntil: cooldown.get(id) || 0 });

const LOCAL = /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^/]+\.local(:|\/|$)|\[?::1)/i;

function settings() {
  const p = getState().privacy || {};
  return { enabled: !!p.enabled, proxies: p.proxies || [], allowDirect: !!p.allowDirect, bypassLocal: p.bypassLocal !== false };
}

/** Is this request going through relays at all? */
export function isProxied(url) {
  const s = settings();
  if (!s.enabled || !s.proxies.length) return false;
  return !(s.bypassLocal && LOCAL.test(url));
}

async function routeVia(proxy, url, headers) {
  const token = proxy.hasToken ? await loadKey(`proxy_${proxy.id}`).catch(() => null) : null;
  const base = String(proxy.url || '').replace(/\/+$/, '');
  const auth = token ? { 'X-Relay-Token': token } : {};
  if (proxy.mode === 'header') return { url: base, headers: { ...headers, ...auth, 'X-Target-URL': url } };
  return { url: `${base}/${url}`, headers: { ...headers, ...auth } };
}

/** A 5xx is the relay's own failure unless the relay marked it as forwarded. */
export const isRelayFailure = (status, getHeader) => status >= 500 && getHeader?.('x-relay') !== 'ok';

function mark(id, ok, error) {
  lastResult.set(id, { ok, at: Date.now(), error: error || null });
  if (ok) cooldown.delete(id); else cooldown.set(id, Date.now() + COOLDOWN_MS);
  emit();
}

/**
 * Run `send({ url, headers, proxy })` through the pool. `send` performs the
 * request and returns its result, or throws; it must throw an error with
 * `relayFailure: true` for relay-level failures (see isRelayFailure) so the
 * pool moves on, and any other error to stop there (the target answered).
 */
export async function throughPool(url, headers, send, { only = null } = {}) {
  if (!only && !isProxied(url)) return send({ url, headers, proxy: null });
  const s = settings();
  const now = Date.now();
  const pool = only ? [only] : s.proxies;
  // Cooling relays go last rather than being skipped: if all are cooling,
  // trying one beats failing without trying.
  const ordered = [...pool.filter(p => !(cooldown.get(p.id) > now)), ...pool.filter(p => cooldown.get(p.id) > now)];
  const failures = [];
  for (const proxy of ordered) {
    try {
      const routed = await routeVia(proxy, url, headers);
      const out = await send({ ...routed, proxy });
      mark(proxy.id, true);
      return out;
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      if (!e?.relayFailure) { mark(proxy.id, true); throw e; }   // the target's answer
      mark(proxy.id, false, e.detail || e.message);
      failures.push(`${proxy.label || proxy.url}: ${e.detail || e.message}`);
    }
  }
  if (!only && s.allowDirect) return send({ url, headers, proxy: null });
  throw Object.assign(new Error('all_proxies_failed'), {
    code: 'network',
    detail: `Every proxy failed (${failures.join('; ')}). Direct connections are off in Privacy.`,
  });
}

/**
 * Recognise a pasted proxy string.
 *   https://relay.example.workers.dev            relay (works)
 *   http://user:pass@1.2.3.4:8080                 HTTP proxy
 *   socks5://user:pass@host:1080                  SOCKS proxy
 *   1.2.3.4:8080  /  1.2.3.4:8080:user:pass       host:port[:user:pass]
 * → { kind: 'relay'|'http'|'socks'|'unknown', host, port, user, pass, url, supported, note }
 * HTTP/SOCKS need a native network module (JavaScript has no raw sockets
 * and HTTPS through a proxy needs a CONNECT tunnel) — recognised and
 * explained, not silently accepted.
 */
export function parseProxyString(input) {
  const s = String(input || '').trim();
  if (!s) return { kind: 'unknown', supported: false, note: '' };
  // HTTP/SOCKS work through the native proxy module (modules/vexy-proxy);
  // a build without it can't use them.
  const NATIVE = 'An HTTP/SOCKS proxy — set it under Proxy (HTTP / SOCKS).';
  let m = /^(socks5h?|socks4a?|socks):\/\/(?:([^:@/]+)(?::([^@/]*))?@)?([^:/]+):(\d{2,5})\/?$/i.exec(s);
  if (m) return { kind: 'socks', user: m[2] || null, pass: m[3] || null, host: m[4], port: +m[5], supported: true, note: NATIVE };
  m = /^https?:\/\/(?:([^:@/]+)(?::([^@/]*))?@)?([^:/]+):(\d{2,5})\/?$/i.exec(s);
  if (m) return { kind: 'http', user: m[1] || null, pass: m[2] || null, host: m[3], port: +m[4], supported: true, note: NATIVE };
  m = /^([a-z0-9.-]+):(\d{2,5})(?::([^:]+):(.+))?$/i.exec(s);
  if (m) return { kind: 'http', host: m[1], port: +m[2], user: m[3] || null, pass: m[4] || null, supported: true, note: NATIVE };
  if (/^https:\/\/[^\s]+$/i.test(s)) return { kind: 'relay', url: s.replace(/\/+$/, ''), supported: true, note: 'A relay — works in this build.' };
  if (/^http:\/\/[^\s]+$/i.test(s)) return { kind: 'relay', url: s.replace(/\/+$/, ''), supported: true, note: 'A relay over plain http — works on your own network only.' };
  return { kind: 'unknown', supported: false, note: 'Not recognised. Paste a relay URL (https://…), or host:port / scheme://user:pass@host:port.' };
}
