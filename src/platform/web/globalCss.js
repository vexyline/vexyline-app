/**
 * Page-wide CSS for the web app (round 68): fields show no browser focus ring (the app draws its own
 * focus state — the ring was a white border around every search field), and taps don't flash. Round 133:
 * text is selectable only where it is marked so (<Text selectable>) and in fields.
 */
import { Platform } from 'react-native';

export const GLOBAL_CSS = `
input, textarea, select, [contenteditable="true"] { outline: none !important; }
input:focus, textarea:focus, select:focus { outline: none !important; box-shadow: none; }
* { -webkit-tap-highlight-color: transparent; }
/* Round 73: text fields never show a scroll bar (a one-line message showed one) — they still scroll. */
textarea { scrollbar-width: none; resize: none; }
textarea::-webkit-scrollbar { display: none; }
/* Round 133: an app, not a page — buttons, rows, tabs and headers don't turn into highlighted text
   when clicked, double-clicked or dragged. What is meant to be read and copied says so (selectable:
   messages, documents, code, tables, transcripts), and fields always are. */
html, body { -webkit-user-select: none; user-select: none; }
input, textarea, select, [contenteditable="true"], [contenteditable=""] { -webkit-user-select: text; user-select: text; }
`;

/**
 * A mouse wheel scrolls rows that only scroll sideways (round 72): the entity bar, the participants
 * bar, chips, carousels. A wheel moves up and down; over a row that can only move sideways, it moves
 * the row instead (a trackpad's own sideways swipe is left alone). Pure — tested.
 */
export function sidewaysTarget(el, getStyle) {
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    const cs = getStyle(e);
    const canX = /(auto|scroll)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1;
    const canY = /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1;
    if (canY) return null;   // a vertical list under the pointer takes the wheel
    if (canX) return e;
  }
  return null;
}

if (Platform.OS === 'web' && typeof window !== 'undefined' && !window.__vxWheel) {
  window.__vxWheel = true;
  window.addEventListener('wheel', (ev) => {
    if (ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    const row = sidewaysTarget(ev.target, (e) => getComputedStyle(e));
    if (!row) return;
    const before = row.scrollLeft;
    row.scrollLeft += ev.deltaY;
    if (row.scrollLeft !== before) ev.preventDefault();
  }, { passive: false });
}

if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('vx-global-css')) {
  const el = document.createElement('style');
  el.id = 'vx-global-css';
  el.textContent = GLOBAL_CSS;
  document.head.appendChild(el);
}

/**
 * THE KEYBOARD ON A PHONE'S BROWSER (round 122 — "the chat input has a very big bottom padding when
 * the keyboard appears"). The browser does not shrink the page for its keyboard: it PANS it — the
 * page slides up under the header, and what the app then measured from the smaller visible area
 * left an empty band under the composer. Instead the page is made exactly as tall as what is
 * visible and kept unpanned, so the composer sits on the keyboard with its own small padding, the
 * header stays, and nothing below it is empty. (Chrome on Android does the same by itself with
 * interactive-widget=resizes-content in index.html; Safari needs this.)
 *
 *   viewportFix({ layoutH, visibleH, offsetTop }) → { height: px | null, scroll: bool } — pure, tested.
 */
export function viewportFix({ layoutH, visibleH, offsetTop = 0 }) {
  if (!(layoutH > 0) || !(visibleH > 0)) return { height: null, scroll: false };
  // Less than a keyboard's worth smaller (the URL bar showing, a pinch): leave the page alone.
  const shrunk = layoutH - visibleH > 80;
  return { height: shrunk ? Math.round(visibleH) : null, scroll: offsetTop > 0.5 };
}

if (Platform.OS === 'web' && typeof window !== 'undefined' && window.visualViewport && !window.__vxViewport) {
  window.__vxViewport = true;
  const vv = window.visualViewport;
  const coarse = (() => { try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; } })();
  let full = window.innerHeight;
  let raf = 0;
  const apply = () => {
    raf = 0;
    const root = document.documentElement;
    if (!root.style.height) full = Math.max(full, window.innerHeight);
    const typing = !!document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName || '');
    const fix = viewportFix({ layoutH: full, visibleH: vv.height * (vv.scale || 1), offsetTop: vv.offsetTop });
    const h = typing && coarse && vv.scale <= 1.01 ? fix.height : null;
    const want = h ? `${h}px` : '';
    if (root.style.height !== want) { root.style.height = want; document.body.style.height = want; }
    if (h && fix.scroll) window.scrollTo(0, 0);
  };
  const later = () => { if (!raf) raf = requestAnimationFrame(apply); };
  vv.addEventListener('resize', later);
  vv.addEventListener('scroll', later);
  window.addEventListener('focusin', later);
  window.addEventListener('focusout', () => setTimeout(later, 50));
  window.addEventListener('orientationchange', () => { full = 0; setTimeout(() => { full = window.innerHeight; later(); }, 300); });
}
