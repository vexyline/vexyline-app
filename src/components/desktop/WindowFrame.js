/**
 * The desktop app's own window frame (round 138 — "remove the border for desktop but dragging would
 * work by header? how do we maximize the window without occupying extra space … only on desktops …
 * and resizing the window?"). Nothing takes room:
 *
 *   drag       press on the top of the window (the header's empty parts — not its buttons, fields or
 *              links) and move; double click there maximizes / restores
 *   resize     the window's edges and corners (6 px, invisible)
 *   buttons    minimize · maximize · close appear in the top-right corner when the pointer comes near,
 *              and fade away after
 *
 * Only in the desktop app on Linux and Windows with its own frame (desktop/src-tauri/src/frame.rs).
 */
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { IS_DESKTOP } from '../../platform/capabilities';
import { invoke } from '../../platform/desktop';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

/** The top band that drags the window (px). */
export const DRAG_BAND = 56;
const INTERACTIVE = 'button,a,input,textarea,select,[role="button"],[role="link"],[role="switch"],[role="tab"],[role="checkbox"],[role="slider"],[contenteditable="true"],[tabindex]:not([tabindex="-1"]),[data-no-drag]';

/** Does a press here move the window? Pure — tested. */
export function dragsWindow({ clientY, button, target }) {
  if (button !== 0 || clientY > DRAG_BAND) return false;
  return !target?.closest?.(INTERACTIVE);
}
/** Which edge a point is on (6 px), for resizing. Pure — tested. → 'n' | 'se' | … | null */
export function edgeAt(x, y, w, h, band = 6) {
  const n = y <= band; const s = y >= h - band; const wv = x <= band; const e = x >= w - band;
  return (n ? 'n' : s ? 's' : '') + (wv ? 'w' : e ? 'e' : '') || null;
}
const CURSOR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };

export default function WindowFrame() {
  const [state, setState] = useState(null);   // { ownFrame, maximized }
  const [near, setNear] = useState(false);
  const c = useTheme().colors;
  const t = useT();
  useEffect(() => {
    if (!IS_DESKTOP || Platform.OS !== 'web') return undefined;
    let alive = true;
    invoke('window_ctl', { op: 'state' }).then((s) => { if (alive) setState(s); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const own = !!state?.ownFrame;
  useEffect(() => {
    if (!own || typeof document === 'undefined') return undefined;
    const g = globalThis;
    let hideTimer = null;
    let pressed = null;   // a press on the top band: it drags once the pointer moves (a click stays a click)
    const ctl = (op, edge) => invoke('window_ctl', { op, edge: edge || null }).then(setState).catch(() => {});
    const onDown = (e) => {
      const edge = state?.maximized ? null : edgeAt(e.clientX, e.clientY, g.innerWidth, g.innerHeight);
      if (edge && e.button === 0) { e.preventDefault(); ctl('resize', edge); return; }
      pressed = dragsWindow(e) ? { x: e.clientX, y: e.clientY } : null;
    };
    const onUp = () => { pressed = null; };
    const onDbl = (e) => { if (dragsWindow({ clientY: e.clientY, button: 0, target: e.target })) ctl('maximize'); };
    const onMove = (e) => {
      if (pressed && (e.buttons & 1) && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 4) { pressed = null; ctl('drag'); return; }
      const edge = state?.maximized ? null : edgeAt(e.clientX, e.clientY, g.innerWidth, g.innerHeight);
      document.documentElement.style.cursor = edge ? CURSOR[edge] : '';
      const inCorner = e.clientY < 64 && e.clientX > g.innerWidth - 200;
      if (inCorner) { clearTimeout(hideTimer); setNear(true); } else if (!hideTimer) { hideTimer = setTimeout(() => { hideTimer = null; setNear(false); }, 900); }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mouseup', onUp, true);
    document.addEventListener('dblclick', onDbl, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mouseup', onUp, true);
      document.removeEventListener('dblclick', onDbl, true);
      document.documentElement.style.cursor = '';
      clearTimeout(hideTimer);
    };
  }, [own, state?.maximized]);
  if (!own) return null;
  const btn = (icon, label, op, danger) => (
    <Pressable key={op} onPress={() => invoke('window_ctl', { op }).then(setState).catch(() => {})} accessibilityRole="button" accessibilityLabel={label}
      style={({ hovered }) => ({ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? (danger ? c.danger : c.bgHover || c.border) : c.bgElevated, borderWidth: 1, borderColor: c.border })}>
      {({ hovered }) => <Feather name={icon} size={14} color={hovered && danger ? c.bgBase : c.textSecondary} />}
    </Pressable>
  );
  return (
    <View pointerEvents={near ? 'box-none' : 'none'} dataSet={{ noDrag: '' }}
      style={{ position: 'absolute', top: 8, right: 10, zIndex: 9999, flexDirection: 'row', gap: 6, opacity: near ? 1 : 0, transitionDuration: '180ms', transitionProperty: 'opacity' }}>
      {btn('minus', t('window.minimize', 'Minimize'), 'minimize')}
      {btn(state?.maximized ? 'minimize-2' : 'maximize-2', state?.maximized ? t('window.restore', 'Restore') : t('window.maximize', 'Maximize'), 'maximize')}
      {btn('x', t('window.close', 'Close'), 'close', true)}
    </View>
  );
}

/** Settings → About (desktop app): the app's own frame, or the system's. */
export function FrameSetting({ Card, Row, Toggle }) {
  const t = useT();
  const [state, setState] = useState(null);
  useEffect(() => { invoke('window_ctl', { op: 'state' }).then(setState).catch(() => {}); }, []);
  if (!state || state.os === 'macos') return null;
  return (
    <Card>
      <Row icon="maximize" label={t('window.ownFrame', 'The app\'s own window frame')}
        value={t('window.ownFrameHint', 'No title bar: drag the window by its top, double-click to maximize, its edges resize it, and the buttons appear in the top-right corner')}
        right={<Toggle value={!!state.ownFrame} accessibilityLabel={t('window.ownFrame', 'The app\'s own window frame')}
          onValueChange={(v) => invoke('window_frame', { own: v }).then(() => invoke('window_ctl', { op: 'state' })).then(setState).catch(() => {})} />} />
    </Card>
  );
}
