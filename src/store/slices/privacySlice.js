/**
 * Privacy: route the app's network requests through a pool of relay
 * proxies. Tokens are NOT here (keychain, key `proxy_<id>`); this slice is
 * persisted. services/network/proxy.js reads it.
 */
import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  enabled: false,
  proxies: [],          // [{ id, label, url, mode: 'prefix' | 'header', hasToken }]
  allowDirect: false,   // every proxy failed → connect directly? (off = stop)
  bypassLocal: true,    // don't send LAN / localhost traffic through a relay
  // HTTP / SOCKS proxies (modules/vexy-proxy), in ORDER: the first that works
  // is used (fallback). Turning the switch off keeps the list.
  netProxyOn: false,
  netProxies: [],       // [{ id, name, type: 'http'|'socks', host, port, username, bypassLocal, enabled }]
  netActiveId: null,    // the one in use now
  netStatus: {},        // id → { ok, text, at }
  // Mature content (round 43 M2): the highest level shown — 0 everyone only … 3 adults.
  maturity: 0,
};

const privacySlice = createSlice({
  name: 'privacy',
  initialState,
  reducers: {
    setNetProxyOn(state, { payload }) { state.netProxyOn = !!payload; },
    upsertNetProxy(state, { payload }) {
      if (!state.netProxies) state.netProxies = [];
      const i = state.netProxies.findIndex(p => p.id === payload.id);
      if (i >= 0) state.netProxies[i] = { ...state.netProxies[i], ...payload };
      else state.netProxies.push({ enabled: true, bypassLocal: true, ...payload });
    },
    removeNetProxy(state, { payload: id }) {
      state.netProxies = (state.netProxies || []).filter(p => p.id !== id);
      if (state.netActiveId === id) state.netActiveId = null;
    },
    moveNetProxy(state, { payload: { id, by } }) {
      const list = state.netProxies || [];
      const i = list.findIndex(p => p.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
    },
    setNetActive(state, { payload }) { state.netActiveId = payload || null; },
    setNetStatus(state, { payload: { id, ...st } }) {
      if (!state.netStatus) state.netStatus = {};
      state.netStatus[id] = { ...st, at: new Date().toISOString() };
    },
    setMaturity(state, { payload }) { state.maturity = Math.max(0, Math.min(3, Number(payload) || 0)); },
    setProxyEnabled(state, { payload }) { state.enabled = !!payload; },
    setAllowDirect(state, { payload }) { state.allowDirect = !!payload; },
    setBypassLocal(state, { payload }) { state.bypassLocal = !!payload; },
    upsertProxy(state, { payload }) {
      const i = state.proxies.findIndex(p => p.id === payload.id);
      if (i >= 0) state.proxies[i] = { ...state.proxies[i], ...payload };
      else state.proxies.push(payload);
    },
    removeProxy(state, { payload: id }) { state.proxies = state.proxies.filter(p => p.id !== id); },
    moveProxy(state, { payload: { id, delta } }) {
      const i = state.proxies.findIndex(p => p.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= state.proxies.length) return;
      const [p] = state.proxies.splice(i, 1);
      state.proxies.splice(j, 0, p);
    },
  },
});

export const {
  setProxyEnabled, setAllowDirect, setBypassLocal, upsertProxy, removeProxy, moveProxy,
  setNetProxyOn, upsertNetProxy, removeNetProxy, moveNetProxy, setNetActive, setNetStatus, setMaturity } = privacySlice.actions;
export default privacySlice.reducer;
