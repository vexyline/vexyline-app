/**
 * The desktop app's own window frame (round 138 — "remove the border for desktop but dragging would
 * work by header? how do we maximize the window without occupying extra space … only on desktops …
 * and resizing the window?"). Nothing takes room:
 *
 *   drag       press on the top of the window (the header's empty parts and its wide titles — not its
 *              buttons, fields or links) and move; double click on an empty part maximizes / restores
 *   resize     the window's edges and corners (6 px, invisible)
 *   buttons    round 172 — "they appear the first time you enter in header and they cover the buttons
 *              on header and never disappear … it should show those icons inside a special area and
 *              it hide when it is not needed … only when we get too close to the top edge … not in full
 *              screen … the maximizing button doesn't work in my i3": a strip of its own, centred at
 *              the top of every screen, shown only when the pointer reaches the top edge, hidden again
 *              once it moves away or leaves the window; never while something is full screen (a video,
 *              an app, the window itself). A tiling window manager (i3, sway, Hyprland…) places windows
 *              itself: only Close there, and no edges to resize or double click to maximize.
 *              (They never hid before: the hide timer was cleared but not forgotten, so no new one was set.)
 *
 * Only in the desktop app on Linux and Windows, which always have this frame (desktop/src-tauri/src/frame.rs;
 * round 172: the setting for the system's frame is gone from About — "remove this from about app").
 */
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { IS_DESKTOP } from '../../platform/capabilities';
import { invoke } from '../../platform/desktop';
import { isImmersive, onImmersive } from '../../services/media/immersive';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

/** The top band that drags the window (px). */
export const DRAG_BAND = 56;
/** How close to the top edge the pointer comes to show the buttons (px). */
export const REVEAL_EDGE = 8;
/** The strip's buttons, its padding, and its top: 24 + 2 × 3 + 2 × 1 = 32 px, centred in the 52 px header. */
export const BUTTON_H = 24;
export const STRIP_PAD = 3;
export const STRIP_TOP = 10;

/** Around the strip, the pointer keeps it shown (px). */
const KEEP_MARGIN = 28;
const HIDE_AFTER = 450;   // ms after the pointer has gone
const INTERACTIVE = 'button,a,input,textarea,select,[role="button"],[role="link"],[role="switch"],[role="tab"],[role="checkbox"],[role="slider"],[contenteditable="true"],[tabindex]:not([tabindex="-1"]),[data-no-drag]';

/**
 * A wide title in a header that is also a button (a server's name in server mode, a room's or an
 * assistant's name): round 172 — "dragging the window by header doesn't work when we are inside server
 * mode" — the server's name spans the bar, so there was nothing left to drag by. A press on it that
 * MOVES drags the window; a click stays a click (it opens the details).
 */
export const MOVES_WINDOW = '[data-window-drag]';
/** Does a press here move the window? `titles`: a wide title button counts (not for a double click). Pure — tested. */
export function dragsWindow({ clientY, button, target }, { titles = true } = {}) {
  if (button !== 0 || clientY > DRAG_BAND) return false;
  const hit = target?.closest?.(INTERACTIVE);
  if (!hit) return true;
  return titles && !!hit.matches?.(MOVES_WINDOW);
}
/** Which edge a point is on (6 px), for resizing. Pure — tested. → 'n' | 'se' | … | null */
export function edgeAt(x, y, w, h, band = 6) {
  const n = y <= band; const s = y >= h - band; const wv = x <= band; const e = x >= w - band;
  return (n ? 'n' : s ? 's' : '') + (wv ? 'w' : e ? 'e' : '') || null;
}
/**
 * Are the window's buttons shown for a pointer at (x, y)? At the top edge: yes. Already shown: while
 * the pointer stays on or near the strip (`rect`). Pure — tested.
 */
export function stripShows({ x, y, shown, rect }) {
  if (y <= REVEAL_EDGE) return true;
  if (!shown || !rect) return false;
  return x >= rect.left - KEEP_MARGIN && x <= rect.right + KEEP_MARGIN && y <= rect.bottom + KEEP_MARGIN;
}
/** Which buttons: a tiling window manager has nothing to minimize or maximize. Pure — tested. */
export function buttonsFor(state) {
  return state?.tiling ? ['close'] : ['minimize', 'maximize', 'close'];
}
const CURSOR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };

export default function WindowFrame() {
  const [state, setState] = useState(null);   // { ownFrame, maximized, fullscreen, tiling }
  const [near, setNear] = useState(false);
  const [full, setFull] = useState(() => isImmersive());
  const strip = useRef(null);
  const c = useTheme().colors;
  const t = useT();
  useEffect(() => {
    if (!IS_DESKTOP || Platform.OS !== 'web') return undefined;
    let alive = true;
    let timer = null;
    const read = () => invoke('window_ctl', { op: 'state' }).then((s) => { if (alive) setState(s); }).catch(() => {});
    read();
    // Maximized or full screen by the window manager (a key, a double click on its own title): read again.
    const onResize = () => { clearTimeout(timer); timer = setTimeout(read, 200); };
    globalThis.addEventListener?.('resize', onResize);
    return () => { alive = false; clearTimeout(timer); globalThis.removeEventListener?.('resize', onResize); };
  }, []);
  // Full screen inside the app (a video, an app in the Library) or a page's own (the browser's API).
  useEffect(() => {
    if (!IS_DESKTOP || typeof document === 'undefined') return undefined;
    const sync = () => setFull(isImmersive() || !!document.fullscreenElement);
    const off = onImmersive(sync);
    document.addEventListener('fullscreenchange', sync);
    return () => { off(); document.removeEventListener('fullscreenchange', sync); };
  }, []);
  const own = !!state?.ownFrame;
  const tiling = !!state?.tiling;
  useEffect(() => {
    if (!own || typeof document === 'undefined') return undefined;
    const g = globalThis;
    let hideTimer = null;
    let shown = false;
    let pressed = null;   // a press on the top band: it drags once the pointer moves (a click stays a click)
    let dragged = false;  // this press became a drag: its click (on a title) opens nothing
    const fixed = tiling || state?.maximized || state?.fullscreen;   // no edges to pull
    const ctl = (op, edge) => invoke('window_ctl', { op, edge: edge || null }).then(setState).catch(() => {});
    const show = (on) => {
      if (on) { clearTimeout(hideTimer); hideTimer = null; if (!shown) { shown = true; setNear(true); } return; }
      if (!shown || hideTimer) return;
      hideTimer = setTimeout(() => { hideTimer = null; shown = false; setNear(false); }, HIDE_AFTER);
    };
    const onDown = (e) => {
      const edge = fixed ? null : edgeAt(e.clientX, e.clientY, g.innerWidth, g.innerHeight);
      if (edge && e.button === 0) { e.preventDefault(); ctl('resize', edge); return; }
      dragged = false;
      pressed = dragsWindow(e) ? { x: e.clientX, y: e.clientY } : null;
    };
    const onClick = (e) => { if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); } };
    const onUp = () => { pressed = null; };
    const onDbl = (e) => { if (!tiling && dragsWindow({ clientY: e.clientY, button: 0, target: e.target }, { titles: false })) ctl('maximize'); };
    const onMove = (e) => {
      if (pressed && (e.buttons & 1) && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 4) { pressed = null; dragged = true; ctl('drag'); return; }
      const edge = fixed ? null : edgeAt(e.clientX, e.clientY, g.innerWidth, g.innerHeight);
      document.documentElement.style.cursor = edge ? CURSOR[edge] : '';
      const rect = strip.current?.getBoundingClientRect?.() || null;
      show(stripShows({ x: e.clientX, y: e.clientY, shown, rect }));
    };
    // Out of the window (through its top edge too): gone shortly after.
    const onLeave = () => show(false);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mouseup', onUp, true);
    document.addEventListener('dblclick', onDbl, true);
    document.addEventListener('click', onClick, true);
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseup', onUp, true);
      document.removeEventListener('dblclick', onDbl, true);
      document.removeEventListener('click', onClick, true);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.documentElement.style.cursor = '';
      clearTimeout(hideTimer);
      setNear(false);
    };
  }, [own, tiling, state?.maximized, state?.fullscreen]);
  if (!own) return null;
  const visible = near && !full && !state?.fullscreen;
  const press = (op) => invoke('window_ctl', { op }).then(setState).catch(() => {});
  const BUTTON = {
    minimize: { icon: 'minus', label: t('window.minimize', 'Minimize') },
    maximize: state?.maximized
      ? { icon: 'minimize-2', label: t('window.restore', 'Restore') }
      : { icon: 'maximize-2', label: t('window.maximize', 'Maximize') },
    close: { icon: 'x', label: t('window.close', 'Close'), danger: true },
  };
  const ops = buttonsFor(state);
  // Round 177: smaller than the header's own buttons and centred in the header with room around
  // it (it was as tall as they are and its border touched the header's edges); a lone Close (a
  // tiling window manager) is a circle.
  const lone = ops.length === 1;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 9999, alignItems: 'center' }}>
      <View ref={strip} pointerEvents={visible ? 'auto' : 'none'} dataSet={{ noDrag: '' }} aria-hidden={!visible}
        style={{
          marginTop: STRIP_TOP, flexDirection: 'row', gap: 2, padding: STRIP_PAD, borderRadius: 16,
          backgroundColor: c.bgElevated, borderWidth: 1, borderColor: c.border,
          shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 4 },
          opacity: visible ? 1 : 0, transform: [{ translateY: visible ? 0 : -10 }],
          transitionDuration: '160ms', transitionProperty: 'opacity, transform',
        }}>
        {ops.map((op) => {
          const b = BUTTON[op];
          return (
            <Pressable key={op} onPress={() => press(op)} accessibilityRole="button" accessibilityLabel={b.label} focusable={visible}
              style={({ hovered }) => ({ width: lone ? BUTTON_H : 30, height: BUTTON_H, borderRadius: BUTTON_H / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? (b.danger ? c.danger : c.bgHover || c.border) : 'transparent' })}>
              {({ hovered }) => <Feather name={b.icon} size={13} color={hovered && b.danger ? c.bgBase : c.textSecondary} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
