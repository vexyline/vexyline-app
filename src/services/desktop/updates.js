/**
 * DESKTOP UPDATES (round 118). The desktop app looks for a new version a minute after it starts and
 * then every six hours (desktop/src-tauri/src/update.rs — signed releases from the project's GitHub):
 *
 *   how 'self'    Windows, macOS, the AppImage: "Restart to update" installs it (its signature checked)
 *   how 'system'  the .deb, .rpm and AUR package: the system's package manager updates it — the app
 *                 says a version is out and where it is
 *
 * Settings → About shows the same, with "Check now". In a browser nothing here runs.
 */
import { isDesktop, invoke, channel, openExternal } from '../../platform/desktop';

export const RELEASES = 'https://github.com/vexyline/vexyline-app/releases/latest';
const FIRST = 60 * 1000;
const EVERY = 6 * 60 * 60 * 1000;

let state = { checking: false, found: null, error: null, installing: false, done: 0, total: null, checkedAt: null };
const subs = new Set();
const set = (p) => { state = { ...state, ...p }; subs.forEach(f => { try { f(); } catch { /* its own */ } }); };
export const updatesSnapshot = () => state;
export const subscribeUpdates = (f) => { subs.add(f); return () => subs.delete(f); };

/** What to offer for an update found. Pure — tested. */
export function updateOffer(found) {
  if (!found?.version) return null;
  if (found.how === 'self') return { kind: 'install', version: found.version };
  if (found.how === 'system') return { kind: 'package', version: found.version, url: RELEASES };
  return null;
}

export async function checkUpdates() {
  if (!isDesktop()) return null;
  set({ checking: true, error: null });
  try {
    const found = await invoke('update_check');
    set({ checking: false, found: found || null, checkedAt: Date.now() });
    return found || null;
  } catch (e) {
    set({ checking: false, error: String(e?.message || e), checkedAt: Date.now() });
    return null;
  }
}

export async function installUpdate() {
  if (!isDesktop() || state.installing) return;
  set({ installing: true, done: 0, total: null, error: null });
  try {
    // The app restarts when it is installed (this never returns then).
    await invoke('update_install', { onProgress: channel(({ done, total }) => set({ done, total })) });
  } catch (e) {
    set({ installing: false, error: String(e?.message || e) });
    throw e;
  }
}

export const openReleases = () => openExternal(RELEASES).catch(() => {});

let started = false;
/** The checks, and one notice per version found. `say(offer)` shows it (RootNavigator: a notify). */
export function startUpdateChecks(say) {
  if (started || !isDesktop()) return;
  started = true;
  let told = null;
  const run = async () => {
    const offer = updateOffer(await checkUpdates());
    if (offer && offer.version !== told) { told = offer.version; say?.(offer); }
  };
  setTimeout(run, FIRST);
  setInterval(run, EVERY);
}
