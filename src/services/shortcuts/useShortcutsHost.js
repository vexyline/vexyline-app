/**
 * THE APP'S SHORTCUTS AND THE CALL OVERLAY, wired (round 137). Mounted once (RootNavigator):
 *
 *   keys        one keydown listener (web and desktop); your combos from Settings over the defaults
 *   global      on the desktop, the actions marked "also in other apps" (microphone, overlay) are
 *               registered with the system — and `vexyline --action <id>` does any of them
 *   actions     the call's (microphone, camera, screen, overlay, layout, leave) act on the call you
 *               are in; the app's (search, Settings, this list) navigate
 *   overlay     the desktop's small call window: on while you are in a call and it is switched on,
 *               fed with who is there, who speaks, who is muted — and the theme's colours
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { IS_DESKTOP } from '../../platform/capabilities';
import { invoke, listen } from '../../platform/desktop';
import { navRef } from '../../navigation/navRef';
import { useTheme } from '../../theme';
import { t as tx } from '../../i18n';
import { setCallLayout, setCallOverlay } from '../../store/slices/uiSlice';
import { installShortcuts, setBindings, bindings, onShortcut, fire, ACTIONS, tauriAccelerator } from './shortcuts';
import { useCurrentCall, useRoomCall, useRoomSpeaking, peopleIn } from '../calls/callStore';
import { callMedia } from '../calls/mediaEngine';
import { nextLayout } from '../calls/callLayout';
import { rgbOf } from '../../utils/colors';
import { nativeCallsAvailable, setAudioChoice } from '../../platform/desktop/nativeRtc';

const WEB = Platform.OS === 'web';
let globalState = { failed: {}, wayland: false };
const globalSubs = new Set();
/** What the system said about the global shortcuts (Settings shows it). */
export const globalShortcutsState = () => globalState;
export function onGlobalShortcuts(fn) { globalSubs.add(fn); return () => globalSubs.delete(fn); }

/** Round 138: "move it" — the overlay takes the mouse until Done (Settings → Calls). Not kept. */
let movingNow = false;
const movingSubs = new Set();
export const overlayMoving = () => movingNow;
export function onOverlayMoving(fn) { movingSubs.add(fn); return () => movingSubs.delete(fn); }
export function setOverlayMoving(on) { movingNow = !!on; movingSubs.forEach(f => { try { f(); } catch { /* */ } }); }

const glassOf = (color, a) => { const rgb = rgbOf(color) || [12, 12, 16]; return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`; };

/** The overlay's picture of the call. Pure — tested. */
export function overlayState({ call, speaking, me, meDevice, muted, title, colors, t }) {
  const people = peopleIn(call).map((p) => {
    const mine = p.account === me && (!meDevice || !p.device || p.device === meDevice);
    return { name: mine ? t('call.overlay.you', 'You') : (p.name || '?'), speaking: speaking.has(`${p.account}:${p.device}`), muted: mine ? !!muted : p.mic === false, mine };
  });
  // Who speaks first, then you, then the others as they joined.
  people.sort((a, b) => (b.speaking - a.speaking) || (b.mine - a.mine));
  return {
    title: title || t('call.title', 'Call'), muted: !!muted, mutedLabel: t('call.overlay.muted', 'Muted'),
    moreLabel: people.length > 8 ? t('call.overlay.more', '+{{n}} more', { n: people.length - 8 }) : '',
    people: people.map(({ mine, ...p }) => p),
    colors: colors ? { glass: glassOf(colors.bgBase, 0.32), glassStrong: glassOf(colors.bgBase, 0.7), bg: colors.bgElevated, text: colors.textPrimary, dim: colors.textSecondary, accent: colors.accent, onAccent: colors.bgBase, danger: colors.danger, live: colors.online || colors.accent, line: colors.border } : null,
  };
}

let ptt = false;   // the microphone is on because push to talk is held
function callActions(dispatch, getState) {
  // Lazy: calls.js pulls in the whole call stack, only needed once a key is pressed.
  // eslint-disable-next-line global-require
  const calls = () => require('../calls/calls');
  const inCall = () => calls().currentCall()?.localRoomId || null;
  const offs = [
    onShortcut('toggleMic', () => { const id = inCall(); if (id) calls().setCallState(id, { mic: !callMedia().mic }).catch(() => {}); }),
    onShortcut('toggleCam', () => { const id = inCall(); if (id) calls().setCallState(id, { cam: !callMedia().cam }).catch(() => {}); }),
    onShortcut('toggleScreen', () => { const id = inCall(); if (id) calls().setCallState(id, { screen: !callMedia().screen }).catch(() => {}); }),
    onShortcut('leaveCall', () => { const id = inCall(); if (id) calls().leaveCall(id).catch(() => {}); }),
    // Round 139: push to talk — on while held; let go: off again (only if it was this key that turned it on).
    onShortcut('pushToTalk', (phase) => {
      const id = inCall();
      if (!id) { ptt = false; return; }
      if (phase === 'down' && !callMedia().mic) { ptt = true; calls().setCallState(id, { mic: true }).catch(() => {}); }
      else if (phase === 'up' && ptt) { ptt = false; calls().setCallState(id, { mic: false }).catch(() => {}); }
    }),
    onShortcut('toggleOverlay', () => { if (IS_DESKTOP) dispatch(setCallOverlay(!getState().ui.callOverlay)); }),
    onShortcut('cycleLayout', () => dispatch(setCallLayout(nextLayout(getState().ui.callLayout)))),
    onShortcut('search', () => { if (navRef.isReady()) navRef.navigate('Tabs', { screen: 'Home', params: { screen: 'HomeMain', params: { search: Date.now() } } }); }),
    onShortcut('settings', () => { if (navRef.isReady()) navRef.navigate('Tabs', { screen: 'Settings', params: { screen: 'SettingsMain' } }); }),
    onShortcut('shortcuts', () => { if (navRef.isReady()) navRef.navigate('Tabs', { screen: 'Settings', params: { screen: 'SettingsShortcuts', initial: false } }); }),
  ];
  return () => offs.forEach(f => f());
}

export function useShortcutsHost() {
  const dispatch = useDispatch();
  const mine = useSelector(st => st.ui.shortcuts) || null;
  // What the actions read when a key is pressed (the newest, without re-binding the keys).
  const ui = useRef({});
  ui.current = { callOverlay: !!useSelector(st => st.ui.callOverlay), callLayout: useSelector(st => st.ui.callLayout) || 'auto' };
  const b = useMemo(() => bindings(mine || {}, { desktop: IS_DESKTOP }), [mine]);

  useEffect(() => { if (WEB) installShortcuts(); return callActions(dispatch, () => ({ ui: ui.current })); }, [dispatch]);
  useEffect(() => { setBindings(b); }, [b]);
  // Round 139: the Linux app's call microphone and speakers, as chosen in Settings → Calls.
  const callMic = useSelector(st => st.ui.callMic) || null;
  const callSpeakers = useSelector(st => st.ui.callSpeakers) || null;
  useEffect(() => { if (nativeCallsAvailable()) setAudioChoice(callMic, callSpeakers); }, [callMic, callSpeakers]);
  // The desktop: global ones registered with the system; its events (and --action) → the actions.
  useEffect(() => {
    if (!IS_DESKTOP) return undefined;
    const map = {};
    for (const a of ACTIONS) if (a.global && b[a.id]) map[a.id] = tauriAccelerator(b[a.id]);
    invoke('shortcuts_global', { map }).then((r) => { globalState = { failed: r?.failed || {}, wayland: !!r?.wayland }; globalSubs.forEach(f => f()); }).catch(() => {});
    return undefined;
  }, [b]);
  useEffect(() => (IS_DESKTOP ? listen('vx-shortcut', (p) => { if (p?.action) fire(p.action, p.phase === 'down' || p.phase === 'up' ? p.phase : undefined); }) : undefined), []);
}

/** The overlay window: on while in a call (and switched on), always up to date. Desktop only. */
export function useCallOverlay() {
  const on = useSelector(st => st.ui.callOverlay) && IS_DESKTOP;
  const corner = useSelector(st => st.ui.callOverlayCorner) || 'top-right';
  const cur = useCurrentCall();
  const roomId = cur?.localRoomId || null;
  const call = useRoomCall(roomId);
  const speaking = useRoomSpeaking(roomId);
  const colors = useTheme().colors;
  const me = useRef({ account: null, device: null });
  const moving = useSyncExternalStore(onOverlayMoving, overlayMoving);
  // While you move it, it shows even outside a call (so there is something to move).
  const showing = !!(on && (roomId || moving));
  useEffect(() => {
    if (!IS_DESKTOP) return;
    invoke('overlay_show', { on: showing, corner, moving }).catch(() => {});
  }, [showing, corner, moving]);
  useEffect(() => {
    if (!showing) return undefined;
    // eslint-disable-next-line global-require
    const x = roomId ? require('../server/roomSync').syncedRoom(roomId) : null;
    // eslint-disable-next-line global-require
    const inst = x ? require('../server/instances').linkedInstance(x.instanceId) : null;
    me.current = { account: inst?.accountId || null, device: inst?.deviceId || null };
    const sample = { people: [{ account: 'me', device: 'd', name: tx('call.overlay.you', 'You'), mic: true }] };
    const send = () => invoke('overlay_state', { state: { ...overlayState({ call: roomId ? call : sample, speaking, me: me.current.account, meDevice: me.current.device, muted: !callMedia().mic, title: cur?.title, colors, t: tx }), moving, moveLabel: moving ? tx('calls.overlayMoveHint', 'Drag it where you want it — then Done in Settings') : '' } }).catch(() => {});
    send();
    // The page may still be loading the first time; and your own mute changes without the call.
    const timer = setInterval(send, 1000);
    return () => clearInterval(timer);
  }, [showing, call, speaking, colors, roomId, cur?.title, moving]);
}
