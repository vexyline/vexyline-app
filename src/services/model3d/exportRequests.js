/** "Export" from an entry's actions (round 80) → the open 3D viewer shows its export sheet. */
const subs = new Map();   // artifact id → Set(fn)
export function requestExport3d(id) { subs.get(id)?.forEach(f => { try { f(); } catch { /* */ } }); }
export function onExport3d(id, fn) {
  if (!subs.has(id)) subs.set(id, new Set());
  subs.get(id).add(fn);
  return () => subs.get(id)?.delete(fn);
}
