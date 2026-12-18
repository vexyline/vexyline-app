/**
 * In-app notifications — a pill at the top of the screen for the result of
 * an action ("Saved 17 workflows to Downloads/Vexyline"). Tap: it opens to
 * show more (the detail) and its buttons; it leaves by itself after a while
 * unless opened. Later: any part of the app can post one with actions.
 *
 *   notify({ text, detail?, kind?: 'ok'|'error'|'info', icon?, actions?: [{ label, run }], ms? })
 */
const listeners = new Set();
let items = [];
let seq = 0;

const emit = () => listeners.forEach(l => { try { l(items); } catch { /* */ } });

export function notify(n) {
  if (!n?.text) return null;
  const item = { id: ++seq, kind: 'info', ms: n.actions?.length ? 6000 : 3500, ...n, at: Date.now() };
  items = [...items.filter(x => x.text !== item.text), item].slice(-3);
  emit();
  return item.id;
}

export function dismiss(id) {
  items = items.filter(x => x.id !== id);
  emit();
}

export const notifications = () => items;
export function subscribeNotifications(l) { listeners.add(l); return () => listeners.delete(l); }

/** The usual message for a save (services/media/save.js, transfer.js results). */
export function notifySaved(r, { what = 'File', tr = (k, d, v) => (v ? d.replace(/\{\{(\w+)\}\}/g, (m, x) => v[x]) : d) } = {}) {
  if (!r) return;
  if (r.ok) notify({ kind: 'ok', icon: 'check', text: tr('notify.saved', '{{what}} saved', { what }), detail: r.where ? tr('notify.savedWhere', 'Saved as {{where}}', { where: r.where }) : null });
  else if (r.reason === 'cancelled') notify({ kind: 'info', icon: 'x', text: tr('notify.notSaved', 'Not saved — no folder chosen') });
  else if (r.reason === 'empty') notify({ kind: 'info', icon: 'info', text: tr('notify.nothingToSave', 'Nothing to save') });
  else notify({ kind: 'error', icon: 'alert-triangle', text: tr('notify.saveFailed', 'Could not save'), detail: r.reason || r.error || null });
}

/**
 * LAYERS (round 43 U1): a bottom sheet or a viewer is a native Modal — a
 * window ABOVE the app's root, where the pills were drawn (under it). Each
 * open Modal registers a layer; the pills are drawn by the TOPMOST one only.
 *
 *   const top = useNotifyLayer(active)   // true when this layer draws the pills
 */
let layers = [];
const layerSubs = new Set();
let layerSeq = 0;
const emitLayers = () => layerSubs.forEach(l => { try { l(); } catch { /* */ } });
export function pushLayer() { const id = ++layerSeq; layers = [...layers, id]; emitLayers(); return id; }
export function popLayer(id) { layers = layers.filter(x => x !== id); emitLayers(); }
export const topLayer = () => (layers.length ? layers[layers.length - 1] : 0);
export function subscribeLayers(l) { layerSubs.add(l); return () => layerSubs.delete(l); }
