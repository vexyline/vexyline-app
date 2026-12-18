/**
 * The app side of modules/vexy-proxy: a pasted proxy string → a config, and
 * apply / test / status. The native module owns persistence (password
 * encrypted there), so nothing secret is kept in Redux.
 */
import { available, setProxy, getStatus, testProxy } from '../../../modules/vexy-proxy';
import { parseProxyString } from './proxy';

export const proxyModuleAvailable = () => available;

/** Parsed string + form fields → { type, host, port, username, password, bypassLocal } | { error } */
export function proxyConfigFrom(input, { username = '', password = '', bypassLocal = true } = {}) {
  const p = parseProxyString(input);
  if (p.kind !== 'http' && p.kind !== 'socks') {
    return { error: p.kind === 'relay' ? 'That is a relay address — add it under Relays.' : 'Not a proxy address. Examples: socks5://user:pass@host:1080, http://host:8080, host:3128.' };
  }
  return {
    type: p.kind, host: p.host, port: p.port,
    username: username || p.user || null,
    password: password || p.pass || null,
    bypassLocal: !!bypassLocal,
  };
}

/** The exit IP from a test response body (ipify JSON or plain text). */
export function exitIpOf(body) {
  const s = String(body || '');
  try { const j = JSON.parse(s); if (j?.ip) return j.ip; } catch { /* plain text */ }
  const m = /(\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]{6,})/i.exec(s);
  return m ? m[1] : null;
}

export const applyProxy = (config) => setProxy(config);
export const clearProxy = () => setProxy(null);
export const proxyStatus = () => getStatus();
export const runProxyTest = (config) => testProxy(config);
