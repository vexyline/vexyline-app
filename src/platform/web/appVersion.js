/**
 * THE WEB APP KNOWS WHEN IT WAS UPDATED (round 190). "After Shift+F5 I refreshed for the new version":
 * an open tab kept running the version it was loaded with; its screens' files were then gone from the
 * server and the call screen spun. The page now asks the server for its own address now and then (and when
 * the tab comes back into view): when that page starts other bundles, a new version is out — the app
 * offers Reload (a plain reload: the service worker gives the new page, the saved state stays).
 *
 * Only the browser: the desktop app (tauri://) has its own updates, and a phone has no page.
 */
const SCRIPT = /^\/_expo\/static\/js\/.+\.js$/;

/** The bundles a page starts, from its HTML (sorted, one string). Pure — tested. */
export const bundlesOf = (html) => [...String(html || '').matchAll(/<script[^>]+src="(\/_expo\/static\/js\/[^"?#]+\.js)"/g)]
  .map((m) => m[1]).sort().join(' ');

/** The bundles THIS page was started with (read once, when this file loads: the page's own script tags). */
function ownBundles() {
  try {
    if (typeof document === 'undefined' || typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return '';
    return [...document.querySelectorAll('script[src]')]
      .map((s) => { try { return new URL(s.src, location.href); } catch { return null; } })
      .filter((u) => u && u.origin === location.origin && SCRIPT.test(u.pathname))
      .map((u) => u.pathname).sort().join(' ');
  } catch { return ''; }
}
const RUNNING = ownBundles();
export const runningBundles = () => RUNNING;

/**
 * Is a newer version of the app on the server? → true (yes), false (the same), null (could not tell:
 * offline, an error page, not a browser). `fetchImpl` / `running` for tests.
 */
export async function newerVersion({ fetchImpl = globalThis.fetch, running = RUNNING, base = '' } = {}) {
  if (!running || typeof fetchImpl !== 'function') return null;
  try {
    const res = await fetchImpl(`${base}/?vx-version=${Date.now()}`, { cache: 'no-store', credentials: 'same-origin' });
    if (!res?.ok) return null;
    const there = bundlesOf(await res.text());
    if (!there) return null;
    return there !== running;
  } catch { return null; }
}

/**
 * Look now and then: a minute after the start, every 20 minutes, and when the tab is shown again (at most
 * every 5 minutes). `onNew` is called once per page. → stop().
 */
export function watchForUpdates(onNew, { first = 60_000, every = 20 * 60_000, again = 5 * 60_000 } = {}) {
  if (!RUNNING || typeof window === 'undefined') return () => {};
  let told = false;
  let last = 0;
  const look = async () => {
    if (told) return;
    last = Date.now();
    if (await newerVersion()) { told = true; try { onNew(); } catch { /* */ } }
  };
  const t1 = setTimeout(look, first);
  const t2 = setInterval(look, every);
  const shown = () => { if (document.visibilityState === 'visible' && Date.now() - last > again) look(); };
  document.addEventListener('visibilitychange', shown);
  return () => { clearTimeout(t1); clearInterval(t2); document.removeEventListener('visibilitychange', shown); };
}

/** Load the page again (the saved state is written on the way out, store/index.js). */
export function reloadApp() {
  try { window.location.reload(); } catch { /* */ }
}
