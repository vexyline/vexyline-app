/**
 * Round 187 — the web and desktop app: when the database could not be written to where it is kept (the
 * disk or the browser's storage is full, the app's folder can't be written), what was done since is only
 * in memory until a write works again. SQLite's worker (scripts/vendor/PersistedMemoryVFS.js) says so on
 * a BroadcastChannel; before, only the console heard it. The person now sees it once, and again when
 * the database is saved again. Phones keep the database in a file SQLite writes itself — nothing here.
 */
import { notice } from '../ui/notice';
import { t as tx } from '../i18n';

export const CHANNEL = 'vexy-db-status';

/** The notice for one message from the worker (or null). Pure — tested. */
export function savedNotice(m, t = tx) {
  if (!m || typeof m.saved !== 'boolean') return null;
  if (m.saved) return { text: t('db.saved.again', 'Saved again on this device'), kind: 'ok', icon: 'check' };
  return {
    text: m.full
      ? t('db.saved.full', 'This device is full: what you do now is not saved yet')
      : t('db.saved.failed', 'Could not save on this device: what you do now is not saved yet'),
    kind: 'error',
    detail: m.full ? t('db.saved.fullDetail', 'Free some space (Settings → Data and storage). It is saved as soon as there is room.') : (m.error || null),
    icon: 'alert-triangle',
    ms: 12000,
  };
}

let channel = null;
/** Starts listening, once (db.js, when the database opens on the web or the desktop app). */
export function watchSaved({ make = () => new BroadcastChannel(CHANNEL), show = notice } = {}) {
  if (channel || typeof BroadcastChannel !== 'function') return channel;
  try {
    channel = make();
    channel.onmessage = ({ data }) => { const n = savedNotice(data); if (n) show(n.text, n); };
    channel.unref?.();   // Node (the tests): a listening channel would keep the process running
  } catch { channel = null; }
  return channel;
}
