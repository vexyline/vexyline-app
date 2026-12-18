/**
 * The proxy LIST with fallback (modules/vexy-proxy does one proxy at a time):
 * the proxies are tried IN ORDER and the first that works is applied. If none
 * works, the first stays applied — requests fail rather than going direct
 * (the point of a privacy proxy). Turning the switch off clears the native
 * proxy but keeps the list. Passwords: secure store, one per proxy.
 * Checked at start, on returning to the app, and on "Check now".
 */
import { AppState } from 'react-native';
import { appGetState, appDispatchAction as dispatch } from '../appState';
import { saveKey, loadKey, deleteKey } from '../llm/secrets';
import { applyProxy, clearProxy, runProxyTest, proxyModuleAvailable } from './nativeProxy';
import { setNetActive, setNetStatus, upsertNetProxy, removeNetProxy } from '../../store/slices/privacySlice';

const keyId = (id) => `netproxy:${id}`;
const state = () => appGetState().privacy || {};

export async function saveNetProxy(p, password) {
  dispatch(upsertNetProxy(p));
  if (password != null && password !== '') await saveKey(keyId(p.id), password);
}
export async function deleteNetProxy(id) {
  dispatch(removeNetProxy(id));
  await deleteKey(keyId(id)).catch(() => {});
}
async function configOf(p) {
  return { type: p.type, host: p.host, port: p.port, username: p.username || null, password: p.username ? await loadKey(keyId(p.id)) : null, bypassLocal: p.bypassLocal !== false };
}

let checking = null;
/** Pick and apply the first working proxy. → { active, results } */
export function checkProxies(deps = {}) {
  // deps: only for tests (the native module doesn't exist there).
  const d = { available: proxyModuleAvailable, test: runProxyTest, apply: applyProxy, clear: clearProxy, ...deps };
  if (checking) return checking;
  checking = (async () => {
    const s = state();
    if (!d.available()) return { active: null, results: [] };
    if (!s.netProxyOn) { d.clear(); dispatch(setNetActive(null)); return { active: null, results: [] }; }
    const list = (s.netProxies || []).filter(p => p.enabled !== false);
    const results = [];
    for (const p of list) {
      const cfg = await configOf(p);
      const r = await d.test(cfg).catch(e => ({ ok: false, error: e?.message }));
      const text = r.ok ? `${r.ms} ms` : (r.error || `HTTP ${r.status || '?'}`);
      dispatch(setNetStatus({ id: p.id, ok: !!r.ok, text }));
      results.push({ id: p.id, ok: !!r.ok });
      if (r.ok) { d.apply(cfg); dispatch(setNetActive(p.id)); return { active: p.id, results }; }
    }
    // None works: stay on the first (fail closed, never silently direct).
    if (list[0]) { d.apply(await configOf(list[0])); dispatch(setNetActive(list[0].id)); }
    return { active: list[0]?.id || null, results, allFailed: true };
  })().finally(() => { checking = null; });
  return checking;
}

let started = false;
export function startProxyManager() {
  if (started) return;
  started = true;
  checkProxies();
  AppState.addEventListener('change', (st) => { if (st === 'active') checkProxies(); });
}
