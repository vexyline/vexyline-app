/**
 * "Test" per KIND of connection — each checks what that thing actually does:
 *   runner   GET /info           → who/where it runs, token, file sync
 *   searxng  a real JSON search  → results, or the classic failures
 *   (AI models keep provider.test(): a real message)
 */
import { runnerInfo } from '../runner/client';

/** What people type for a runner → a full base URL. */
export function normalizeRunnerAddress(input) {
  let s = String(input || '').trim().replace(/\/+$/, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  try {
    const u = new URL(s);
    // A bare host over plain http gets the runner's default port.
    if (!u.port && u.protocol === 'http:') u.port = '8765';
    return u.toString().replace(/\/+$/, '');
  } catch {
    return s;
  }
}

const reach = (addr) => `Couldn't reach ${addr}. Is the runner started, on the same network as the phone (or reachable from it), and the port open in the PC's firewall?`;

export async function testRunner({ baseUrl, token }) {
  const url = normalizeRunnerAddress(baseUrl);
  if (!url) return { ok: false, text: 'Enter the PC\'s address (IP, IP:port or domain).' };
  try {
    const info = await runnerInfo({ baseUrl: url, token });
    const fs = info?.fs ? 'workspace sync: yes' : 'workspace sync: no — update runner.py for sync';
    return {
      ok: true, url,
      text: `Connected as ${info.user || '?'} on ${info.host || '?'} (${info.platform || '?'}) · ${fs}${info.readonly ? ' · read-only' : ''}${info.allowList ? ' · allow-list on' : ''}`,
    };
  } catch (e) {
    const st = e?.status;
    if (st === 401) return { ok: false, url, text: 'The runner answered, but the token is wrong (it must match --token).' };
    if (st === 404) return { ok: false, url, text: `Something answered at ${url}, but it isn't the Vexyline runner.` };
    return { ok: false, url, text: reach(url) };
  }
}

export async function testSearxng({ baseUrl, fetchImpl = fetch }) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { ok: false, text: 'Enter the instance address.' };
  const url = `${/^https?:\/\//i.test(base) ? base : `https://${base}`}/search?q=${encodeURIComponent('vexyline test')}&format=json`;
  let res;
  try {
    res = await fetchImpl(url, { headers: { Accept: 'application/json' } });
  } catch {
    return { ok: false, text: `Couldn't reach ${base}. Check the address (and that the phone can reach it).` };
  }
  if (res.status === 403 || res.status === 429) {
    return { ok: false, text: `${base} blocks apps (its bot limiter answered ${res.status}). Public instances often do: run your own SearXNG, or use one with the limiter off.` };
  }
  const body = await res.text().catch(() => '');
  let j = null;
  try { j = JSON.parse(body); } catch { j = null; }
  if (!j) {
    return { ok: false, text: `${base} answered with a web page, not JSON — its JSON output is switched off. On your instance add "json" to search.formats in settings.yml.` };
  }
  const n = (j.results || []).length;
  return n
    ? { ok: true, text: `${n} results · first: “${String(j.results[0].title || j.results[0].url || '').slice(0, 70)}”` }
    : { ok: true, text: 'The instance answered (no results for the test query — its engines may be limited).' };
}
