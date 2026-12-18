/**
 * The draw mode's colour circles: the colours you picked last (newest
 * first), kept on the device. A fresh install starts with a basic set.
 */
import { File, Paths } from 'expo-file-system';

export const DEFAULT_COLORS = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#0a84ff', '#af52de', '#ffffff', '#111111'];
const MAX = 8;
const FILE = 'draw-colors.json';
let cache = null;

export function recentColors() {
  if (cache) return cache;
  try {
    const f = new File(Paths.document, FILE);
    if (f.exists) {
      const v = JSON.parse(f.textSync());
      if (Array.isArray(v) && v.length) cache = v.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, MAX);
    }
  } catch { /* unreadable: defaults */ }
  if (!cache?.length) cache = DEFAULT_COLORS.slice();
  return cache;
}

/** A colour picked with the picker goes first; the oldest drops off. → the new list */
export function rememberColor(hex) {
  const c = String(hex || '').toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(c)) return recentColors();
  cache = [c, ...recentColors().filter(x => x.toLowerCase() !== c)].slice(0, MAX);
  try {
    const f = new File(Paths.document, FILE);
    if (!f.exists) f.create();
    f.write(JSON.stringify(cache));
  } catch { /* a cache */ }
  return cache;
}

/** HSV (h 0..360, s 0..1, v 0..1) → #rrggbb. A worklet: the picker runs it on the UI thread. */
export function hsvHex(h, s, v) {
  'worklet';
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const hex = (x) => {
    const n = Math.round(Math.max(0, Math.min(1, x)) * 255);
    return (n < 16 ? '0' : '') + n.toString(16);
  };
  return `#${hex(f(5))}${hex(f(3))}${hex(f(1))}`;
}

/** #rrggbb → { h, s, v } (to open the picker on the current colour). */
export function hexHsv(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
  if (!m) return { h: 0, s: 1, v: 1 };
  const [r, g, b] = [m[1], m[2], m[3]].map(x => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}
