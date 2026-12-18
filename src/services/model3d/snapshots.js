/**
 * PICTURES OF A 3D MODEL, FOR ASSISTANTS (round 88 — "an assistant sees what it made"). A hidden
 * viewer (components/model3d/SnapshotHost, mounted once at the root) loads the entry and renders it
 * from the views asked; each picture comes back as a JPEG file the vision model can look at.
 *
 *   requestViews(entryId, views) → Promise<[uri]>     views: see cleanViews
 *   requestMap(entryId)          → Promise<map>       every part's world box, size, materials,
 *                                                      the lights, the named views (viewerPage inspect)
 *   useSnapshotQueue()           the host's queue (the job in progress)
 *   DEFAULT_VIEWS                front-left, back-right, top-down
 */
import { useSyncExternalStore } from 'react';

export const DEFAULT_VIEWS = [{ yaw: 35, pitch: 22 }, { yaw: 215, pitch: 22 }, { yaw: 0, pitch: 75 }];
export const MAX_VIEWS = 4;
const TIMEOUT_MS = 45000;

let queue = [];
const subs = new Set();
const changed = () => { queue = [...queue]; subs.forEach(f => { try { f(); } catch { /* */ } }); };

/**
 * Views asked → at most MAX_VIEWS, each one of (round 88 — views assistants can name and map):
 *   "front" | "back" | "left" | "right" | "top" | "bottom" | "iso"      a preset
 *   "focus:<part name>"                                                 that part fills the view
 *   "<a name>"                                                          one of the scene's own views
 *   { yaw, pitch, zoom, focus?, preset? }                               around the model (degrees)
 *   { position: [x,y,z], target: [x,y,z], fov? }                        an exact camera
 * Numbers kept in range. Pure — tested.
 */
export const PRESETS = ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'];
export function cleanViews(views) {
  const list = Array.isArray(views) && views.length ? views : (typeof views === 'string' && views ? [views] : DEFAULT_VIEWS);
  const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  const vec = (a) => (Array.isArray(a) && a.length === 3 && a.every(x => typeof x === 'number' && Number.isFinite(x)) ? a : null);
  return list.slice(0, MAX_VIEWS).map((v) => {
    if (typeof v === 'string') {
      const t = v.trim();
      if (PRESETS.includes(t.toLowerCase())) return { preset: t.toLowerCase() };
      if (/^focus:/i.test(t)) return { focus: t.slice(6).trim().slice(0, 80), yaw: 35, pitch: 22, zoom: 1 };
      return { view: t.slice(0, 80) };
    }
    const o = v && typeof v === 'object' ? v : {};
    if (vec(o.position)) return { position: vec(o.position), ...(vec(o.target) ? { target: vec(o.target) } : {}), ...(typeof o.fov === 'number' ? { fov: num(o.fov, 10, 100, 45) } : {}) };
    const out = { yaw: num(o.yaw, -360, 360, 35), pitch: num(o.pitch, -89, 89, 22), zoom: num(o.zoom, 0.25, 6, 1) };
    if (typeof o.preset === 'string' && PRESETS.includes(o.preset)) { out.preset = o.preset; if (typeof o.yaw !== 'number') delete out.yaw; if (typeof o.pitch !== 'number') delete out.pitch; }
    if (typeof o.focus === 'string' && o.focus.trim()) out.focus = o.focus.trim().slice(0, 80);
    if (typeof o.fov === 'number') out.fov = num(o.fov, 10, 100, 45);
    return out;
  });
}

/** Say a view in words (for what the assistant reads back). Pure. */
export function viewLabel(v) {
  if (v.position) return `camera at [${v.position.join(', ')}]${v.target ? ` looking at [${v.target.join(', ')}]` : ''}`;
  if (v.view) return `view "${v.view}"`;
  const parts = [v.preset, v.focus ? `focus ${v.focus}` : null, typeof v.yaw === 'number' ? `yaw ${v.yaw}°` : null, typeof v.pitch === 'number' ? `pitch ${v.pitch}°` : null, v.zoom && v.zoom !== 1 ? `zoom ${v.zoom}` : null].filter(Boolean);
  return parts.join(', ') || 'default';
}

export function requestMap(entryId) {
  return new Promise((resolve, reject) => {
    const job = { id: `map_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, kind: 'inspect', entryId, views: [], resolve, reject };
    job.timer = setTimeout(() => finish(job, new Error('The 3D viewer did not answer in time.')), TIMEOUT_MS);
    queue.push(job);
    changed();
  });
}

export function requestViews(entryId, views) {
  return new Promise((resolve, reject) => {
    const job = { id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, entryId, views: cleanViews(views), resolve, reject };
    job.timer = setTimeout(() => finish(job, new Error('The 3D viewer did not answer in time.')), TIMEOUT_MS);
    queue.push(job);
    changed();
  });
}

/** The host is done with a job: its pictures, or why not. */
export function finish(job, errOrUris) {
  clearTimeout(job.timer);
  queue = queue.filter(j => j !== job);
  changed();
  if (errOrUris instanceof Error) job.reject(errOrUris); else job.resolve(errOrUris);
}

export function useSnapshotQueue() {
  return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => queue);
}

// The web app opened with ?vxtest=1 (checks in a browser) can ask for pictures directly.
try { if (typeof window !== 'undefined' && /[?&]vxtest=1\b/.test(window.location?.search || '')) window.__vxRequestViews = requestViews; } catch { /* not a browser */ }
