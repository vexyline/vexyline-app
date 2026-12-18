/**
 * VEXYLINE CLOUD SERVICES ON THIS PHONE (round 66) — once you are signed in to a hosted Vexyline
 * (vexyline.com or another), its models and web search become ordinary connections:
 *
 *   "Vexyline Cloud" (kind vexyline)      the plan's models through the host's OpenAI-compatible
 *                                         endpoint — Free gets the free model; set as Assistant
 *                                         replies when nothing else answers them yet
 *   "Vexyline Cloud search" (searxng)     the host's SearXNG — set as Web search when none is set
 *
 * One models key per account (`cloud.modelKey`, `vxc_…`) — kept in the keychain like any provider
 * key, never in Redux. Asking again replaces it (the old one stops).
 */
import { connectionOf, onServerEvent } from './instances';
import { t as tx } from '../../i18n';
import { saveKey } from '../llm/secrets';
import { addConnection, updateConnection, setRole, setKeyPresent } from '../../store/slices/connectionsSlice';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLOUD_URL } from './cloud';
import { localFile } from './blobs';
import { setMyProfile } from '../../store/slices/uiSlice';

const PIC = 'vx.cloud.myPicture';
/**
 * Your picture and colour from Vexyline Cloud (round 82): the account card showed whatever this device
 * had been given once — a host's from long ago — and a picture set on the phone never reached the web
 * app. Taken when the Cloud's differs from the one taken last (by its hash). → true when changed.
 */
export async function adoptMyPicture(store, instanceId) {
  const conn = connectionOf(instanceId);
  if (!conn) return false;
  const acc = (await conn.request('account.update', {}))?.account || null;
  if (!acc) return false;
  let had = null;
  try { had = await AsyncStorage.getItem(`${PIC}.${instanceId}`); } catch { /* fine */ }
  const ui = store.getState().ui || {};
  const patch = {};
  if (acc.color && acc.color !== ui.myColor) patch.color = acc.color;
  if (acc.avatar && acc.avatar !== had) {
    patch.avatarUri = await localFile(instanceId, { hash: acc.avatar, mime: 'image/jpeg' });
    try { await AsyncStorage.setItem(`${PIC}.${instanceId}`, acc.avatar); } catch { /* next time */ }
  }
  if (!Object.keys(patch).length) return false;
  store.dispatch(setMyProfile(patch));
  return true;
}

export const CLOUD_MODELS_ID = 'vexyline-cloud';
export const CLOUD_SEARCH_ID = 'vexyline-cloud-search';

/** The two connections for a host at `url` (no key in them). Pure — tested. */
export function cloudConnections(url, models = []) {
  const base = String(url || '').replace(/\/+$/, '');
  const chat = models.find(m => m.kind === 'chat');
  // Round 77: pictures and speech to text through the Cloud too; translation and intent detection
  // with its FREE model (cheap, frequent jobs), whatever model answers chat.
  // Round 115: not a model GIVEN a number of times a day (Claude Haiku) — translating a conversation
  // is a request per message and would use the day's gift up; the truly free one.
  const free = models.find(m => m.kind === 'chat' && m.free && !(m.giftDay > 0));
  const image = models.find(m => m.kind === 'image' && !m.mature);
  const stt = models.find(m => m.kind === 'stt');
  return [
    { id: CLOUD_MODELS_ID, kind: 'vexyline', label: 'Vexyline Cloud', baseUrl: `${base}/v1/cloud/v1`, model: chat?.id || 'auto', hasKey: true, managed: 'cloud',
      ...(free ? { translateModel: free.id, intentModel: free.id } : {}), ...(image ? { imageModel: image.id } : {}), ...(stt ? { sttModel: stt.id } : {}) },
    { id: CLOUD_SEARCH_ID, kind: 'searxng', label: 'Vexyline Cloud search', baseUrl: `${base}/v1/cloud/search`, hasKey: true, managed: 'cloud' },
  ];
}

export { upgradeCloudDefault } from './cloudDefault';

/** Translation and intent detection, when nothing does them yet: the Cloud's free model (round 77). */
function fillFreeRoles(store, models = []) {
  if (!(models || []).some(m => m.kind === 'chat' && m.free)) return;
  const roles = store.getState().connections.roles || {};
  for (const role of ['translate', 'intent']) if (!roles[role]) store.dispatch(setRole({ role, connectionId: CLOUD_MODELS_ID }));
}

/**
 * Get a models key from the host and add (or refresh) the connections. Roles are only filled
 * where nothing answers yet — your own providers are never replaced. → the models, or null.
 */
export async function connectCloudServices(store, instanceId) {
  const conn = connectionOf(instanceId);
  const inst = (store.getState().instances?.list || []).find(i => i.id === instanceId);
  if (!conn || !inst || inst.mode !== 'hosted') return null;
  const r = await conn.request('cloud.modelKey', {});
  if (!r?.key) return null;
  const st = store.getState().connections;
  for (const c0 of cloudConnections(inst.url, r.models || [])) {
    // The model chosen in the Cloud panel stays (round 77); a guest's was the free one.
    const prev = (st.connections || []).find(x => x.id === c0.id);
    // Round 80: the chosen picture model too (a refresh put the default back).
    // Round 92: speech to text and speech, chosen there too.
    const kept = {};
    if (prev?.managed === 'cloud') for (const k of ['model', 'imageModel', 'sttModel', 'ttsModel']) if (prev[k] !== undefined && (prev[k] || k !== 'model')) kept[k] = prev[k];
    const c = prev?.managed === 'cloud' ? { ...c0, ...kept } : c0;
    await saveKey(c.id, r.key);
    if (prev) store.dispatch(updateConnection(c)); else store.dispatch(addConnection(c));
    store.dispatch(setKeyPresent({ id: c.id, hasKey: true }));
  }
  const roles = store.getState().connections.roles || {};
  if (!roles.chat && (r.models || []).some(m => m.kind === 'chat')) store.dispatch(setRole({ role: 'chat', connectionId: CLOUD_MODELS_ID }));
  if (!roles.search) store.dispatch(setRole({ role: 'search', connectionId: CLOUD_SEARCH_ID }));
  fillFreeRoles(store, r.models);
  return r.models || [];
}

/**
 * At start: the first time a hosted instance says hello and this phone has no Cloud connections
 * yet, add them (a new sign-up gets models and search without a visit to Settings).
 */
/**
 * THE LIBRARY ON VEXYLINE CLOUD (round 78): signed in, entries from your other devices did not show —
 * keeping the Library there was off and nothing said so. Asked ONCE per account on this device
 * (it uploads what is here, so it is your choice); later: Settings → Connections → the host.
 */
const askedLibrary = new Set();
function askLibrarySync(store, instanceId) {
  const inst = (store.getState().instances?.list || []).find(i => i.id === instanceId);
  if (!inst || inst.mode !== 'hosted' || inst.notebookSync !== undefined || askedLibrary.has(instanceId)) return;
  askedLibrary.add(instanceId);
  // Signed in again (round 83): Library sync back as it was when you signed out — no question.
  // eslint-disable-next-line global-require
  require('./instances').keptSync().then((all) => {
    const kept = all[instanceId];
    if (kept?.notebookSync) {
      // eslint-disable-next-line global-require
      require('./notebookSync').setNotebookSync(instanceId, true, kept.syncScope !== undefined ? { scope: kept.syncScope } : {}).catch(() => {});
      return;
    }
    if (inst.libraryAsked) return;
    // An empty Library here (a new device, round 92: "it still asks to sync and starts progress"):
    // nothing would be uploaded, so nothing to ask — your entries from the Cloud simply come in.
    const nb = store.getState().notebook || {};
    const mine = (nb.artifacts || []).filter(a => !a.serverId && !a.previewing && !a.sharedFrom).length + (nb.folders || []).filter(f => !f.serverId).length;
    if (!mine) {
      // eslint-disable-next-line global-require
      const { upsertInstance } = require('../../store/slices/instancesSlice');
      store.dispatch(upsertInstance({ ...inst, libraryAsked: true }));
      // eslint-disable-next-line global-require
      require('./notebookSync').setNotebookSync(instanceId, true).catch(() => {});
      return;
    }
    askLibraryNow(store, inst, instanceId);
  }).catch(() => {});
}

function askLibraryNow(store, inst, instanceId) {
  // eslint-disable-next-line global-require
  const { upsertInstance } = require('../../store/slices/instancesSlice');
  store.dispatch(upsertInstance({ ...inst, libraryAsked: true }));
  setTimeout(() => {
    // eslint-disable-next-line global-require
    const ConfirmDialogService = require('../../components/ui/ConfirmDialogService').default;
    // eslint-disable-next-line global-require
    const { setNotebookSync } = require('./notebookSync');
    ConfirmDialogService.show({
      title: tx('cloud.librarySync.title', 'Keep your Library on Vexyline Cloud?'),
      message: tx('cloud.librarySync.body', 'Your documents, photos, apps and projects are then the same on every device you sign in on — entries made elsewhere appear here. What is on this device is uploaded once. You can change what syncs later (Settings → Connections → Vexyline Cloud).'),
      confirmLabel: tx('cloud.librarySync.yes', 'Keep it there'),
      cancelLabel: tx('cloud.librarySync.no', 'Not now'),
      onConfirm: () => { setNotebookSync(instanceId, true).catch(() => {}); },
    });
  }, 2500);
}

/** Providers built with the old key are dropped (the registry builds them again with the new one). */
function invalidateCloud() {
  try {
    // eslint-disable-next-line global-require
    const { invalidateProvider } = require('../llm/registry');
    invalidateProvider(CLOUD_MODELS_ID); invalidateProvider(CLOUD_SEARCH_ID);
  } catch { /* */ }
}

export function configureCloudServices(store) {
  const tried = new Set();
  onServerEvent((instanceId, e) => {
    if (e.t !== 'hello' || tried.has(instanceId)) return;
    tried.add(instanceId);
    // Signed in after using the Cloud as a guest (round 77): the guest key only opens the free model
    // — Plus and Pro could not pick their paid models. The account's key replaces it.
    // Round 77: once per run, ALWAYS — the key is this device's own now, so asking again only
    // replaces this device's (an old account-wide key, stopped by another device, said "That key is
    // not valid" until Refresh). Your own providers and roles are never replaced.
    askLibrarySync(store, instanceId);
    if ((store.getState().instances?.list || []).find(i => i.id === instanceId)?.mode === 'hosted') adoptMyPicture(store, instanceId).catch(() => {});
    const had = (store.getState().connections?.connections || []).find(c => c.id === CLOUD_MODELS_ID);
    if (!had || had.managed === 'guest' || had.managed === 'cloud') connectCloudServices(store, instanceId).then(() => { invalidateCloud(); }).catch(() => tried.delete(instanceId));
  });
}

// ── WITHOUT AN ACCOUNT (round 74) ──
//
// Online and with no Cloud account, the app asks the Cloud once for a GUEST key (`POST /v1/cloud/guest`
// with a random id of this install — no name, no email): the Cloud's FREE model and its web search,
// a few dozen questions a day. They become the same two connections, marked `managed: 'guest'`, and
// Chat / Web search use them when nothing else is set — so Vexy answers from the first message.
// Signing in replaces them with the account's (same ids). Removing them in Providers is remembered:
// they are not added again.

const DEVICE = 'vx.cloudGuest.device';
const OFF = 'vx.cloudGuest.off';

/** A random id for this install (no meaning, never linked to a person). */
function randomId() {
  const bytes = new Uint8Array(18);
  try { globalThis.crypto.getRandomValues(bytes); } catch { for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256); }
  return 'dev_' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/** The guest's connections: the account's shape, marked as a guest's. Pure — tested. */
export function guestConnections(url, r) {
  const list = cloudConnections(url, r?.models || []).map(c => ({ ...c, managed: 'guest', label: c.id === CLOUD_MODELS_ID ? 'Vexyline Cloud (free)' : c.label }));
  return r?.search === false ? list.filter(c => c.id !== CLOUD_SEARCH_ID) : list;
}

/** Should this install ask for a guest key now? Pure — tested. */
export function wantsGuest(state, off = false) {
  if (off || !state.auth?.isGuest) return false;                                    // "Try without account" only
  if ((state.instances?.list || []).some(i => i.mode === 'hosted')) return false;   // an account: its own key
  return !(state.connections?.connections || []).some(c => c.id === CLOUD_MODELS_ID);
}

/** "Don't use the Cloud without an account" — set when the guest connections are removed. */
export async function setGuestCloudOff(off = true) {
  try { if (off) await AsyncStorage.setItem(OFF, '1'); else await AsyncStorage.removeItem(OFF); } catch { /* fine */ }
}

/** Ask for a guest key and add the connections. → 'connected' | 'skipped' | an error key. */
export async function connectGuestCloud(store, { fetchImpl = globalThis.fetch, url = CLOUD_URL } = {}) {
  let off = false;
  try { off = (await AsyncStorage.getItem(OFF)) === '1'; } catch { /* fine */ }
  if (!wantsGuest(store.getState(), off)) return 'skipped';
  let device = null;
  try { device = await AsyncStorage.getItem(DEVICE); } catch { /* fine */ }
  if (!device) { device = randomId(); try { await AsyncStorage.setItem(DEVICE, device); } catch { /* fine */ } }
  const res = await fetchImpl(`${url}/v1/cloud/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ device }) });
  const r = await res.json().catch(() => null);
  if (!res.ok || !r?.key) return r?.error?.code || 'unavailable';
  if (!wantsGuest(store.getState(), off)) return 'skipped';   // signed in meanwhile
  const st = store.getState().connections;
  for (const c of guestConnections(url, r)) {
    await saveKey(c.id, r.key);
    if ((st.connections || []).some(x => x.id === c.id)) store.dispatch(updateConnection(c)); else store.dispatch(addConnection(c));
    store.dispatch(setKeyPresent({ id: c.id, hasKey: true }));
  }
  const roles = store.getState().connections.roles || {};
  if (!roles.chat && (r.models || []).some(m => m.kind === 'chat')) store.dispatch(setRole({ role: 'chat', connectionId: CLOUD_MODELS_ID }));
  if (!roles.search && r.search !== false) store.dispatch(setRole({ role: 'search', connectionId: CLOUD_SEARCH_ID }));
  fillFreeRoles(store, r.models);
  return 'connected';
}

/**
 * Once the saved state is loaded and the person is a guest (at start, or right after "Try without
 * account"); once more a minute later when the network wasn't there.
 */
export function configureGuestCloud(store) {
  let busy = false;
  let retried = false;
  const run = () => {
    if (busy) return;
    const st = store.getState();
    if (!st._persist?.rehydrated || !wantsGuest(st)) return;
    busy = true;
    connectGuestCloud(store).catch(() => 'offline').then((r) => {
      busy = false;
      if ((r === 'offline' || r === 'unavailable') && !retried) { retried = true; setTimeout(run, 60000); }
    });
  };
  let was = null;
  store.subscribe(() => {
    const st = store.getState();
    const now = `${!!st._persist?.rehydrated}:${!!st.auth?.isGuest}`;
    if (now !== was) { was = now; setTimeout(run, 1500); }
  });
  setTimeout(run, 2500);
}
