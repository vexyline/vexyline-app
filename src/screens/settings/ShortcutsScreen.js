/**
 * KEYBOARD SHORTCUTS (round 137 — "we should be able to select our own combinations"). Every action
 * with its combo; tap one and press the keys you want (Esc: no change). Global ones (desktop) also
 * work with the app in the background — and from the command line, for Wayland desktops.
 */
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import { setShortcut, resetShortcuts } from '../../store/slices/uiSlice';
import { IS_DESKTOP, IS_WEB } from '../../platform/capabilities';
import { ACTIONS, bindings, display, isMac, recordNext, checkCombo, normalize, keyboardPresent, onKeyboardSeen } from '../../services/shortcuts/shortcuts';
import { globalShortcutsState, onGlobalShortcuts } from '../../services/shortcuts/useShortcutsHost';
import { notify } from '../../ui/notifyStore';

/** Each action's name — literal calls, so every language gets them. */
function nameOf(id, t) {
  switch (id) {
    case 'toggleMic': return t('shortcuts.toggleMic', 'Microphone on / off');
    case 'toggleCam': return t('shortcuts.toggleCam', 'Camera on / off');
    case 'toggleScreen': return t('shortcuts.toggleScreen', 'Share your screen');
    case 'toggleOverlay': return t('shortcuts.toggleOverlay', 'Call overlay on / off');
    case 'cycleLayout': return t('shortcuts.cycleLayout', 'Call layout: auto, grid, speaker');
    case 'leaveCall': return t('shortcuts.leaveCall', 'Leave the call');
    case 'pushToTalk': return t('shortcuts.pushToTalk', 'Push to talk (hold)');
    case 'search': return t('shortcuts.search', 'Search');
    case 'settings': return t('shortcuts.settings', 'Settings');
    case 'shortcuts': return t('shortcuts.shortcuts', 'This list of shortcuts');
    default: return id;
  }
}
function whyNot(code, t) {
  if (code === 'needs_modifier') return t('shortcuts.needsModifier', 'Add Ctrl, ⌘ or Alt — a plain key would fire while you type.');
  if (code === 'reserved') return t('shortcuts.reserved', 'That one is the system\'s (copy, paste, undo, close…).');
  if (code?.startsWith('taken:')) return t('shortcuts.taken', 'Already used for “{{name}}”.', { name: nameOf(code.slice(6), t) });
  return t('shortcuts.empty', 'Not a shortcut.');
}

export default function ShortcutsScreen() {
  const t = useT();
  const c = useTheme().colors;
  const dispatch = useDispatch();
  const mine = useSelector(s => s.ui.shortcuts) || {};
  const b = useMemo(() => bindings(mine, { desktop: IS_DESKTOP }), [mine]);
  const mac = isMac();
  const [recording, setRecording] = useState(null);
  const g = useSyncExternalStore(onGlobalShortcuts, globalShortcutsState);
  const keyboard = useSyncExternalStore(onKeyboardSeen, () => keyboardPresent({ web: IS_WEB }));
  useEffect(() => {
    if (!recording) return undefined;
    return recordNext((combo) => {
      const action = recording;
      setRecording(null);
      if (!combo) return;   // Esc: unchanged
      const why = checkCombo(action, combo, b);
      if (why) { notify({ kind: 'error', icon: 'alert-triangle', text: whyNot(why, t) }); return; }
      dispatch(setShortcut({ action, combo: normalize(combo) }));
    });
  }, [recording, b, dispatch, t]);

  const row = (a) => {
    const combo = b[a.id];
    const failed = IS_DESKTOP && a.global && g.failed?.[a.id];
    const own = Object.prototype.hasOwnProperty.call(mine, a.id);
    return (
      <Row key={a.id} icon={a.global && IS_DESKTOP ? 'globe' : 'command'} label={nameOf(a.id, t)}
        value={recording === a.id ? t('shortcuts.pressNow', 'Press the keys now… (Esc: no change)')
          : failed ? t('shortcuts.globalFailed', 'Only inside the app — the system kept it: {{why}}', { why: String(failed).slice(0, 120) })
            : a.global && IS_DESKTOP ? t('shortcuts.global', 'Also in other apps and games') : null}
        onPress={() => setRecording(recording === a.id ? null : a.id)}
        right={(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: recording === a.id ? c.accent : c.border, backgroundColor: c.bgElevated }}>
              <Text style={{ color: combo ? c.textPrimary : c.textGhost, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                {recording === a.id ? '…' : combo ? display(combo, mac) : t('shortcuts.none', 'None')}
              </Text>
            </View>
            {own ? (
              <Pressable hitSlop={8} onPress={() => dispatch(setShortcut({ action: a.id, combo: undefined }))} accessibilityRole="button" accessibilityLabel={t('shortcuts.default', 'Back to the default')}>
                <Feather name="rotate-ccw" size={14} color={c.textGhost} />
              </Pressable>
            ) : combo ? (
              <Pressable hitSlop={8} onPress={() => dispatch(setShortcut({ action: a.id, combo: null }))} accessibilityRole="button" accessibilityLabel={t('shortcuts.clear', 'No shortcut')}>
                <Feather name="x" size={14} color={c.textGhost} />
              </Pressable>
            ) : null}
          </View>
        )} />
    );
  };
  const call = ACTIONS.filter(a => a.group === 'call' && (!a.desktopOnly || IS_DESKTOP));
  const app = ACTIONS.filter(a => a.group === 'app');
  return (
    <SettingsPage title={t('settings.nav.shortcuts', 'Keyboard shortcuts')} subtitle={t('shortcuts.subtitle', 'Tap one and press your own combination')} icon="command">
      {!keyboard ? <Card><Row icon="info" label={t('shortcuts.noKeyboard', 'No keyboard found yet')} value={t('shortcuts.noKeyboardHint', 'Connect one and press a key — these then work.')} /></Card> : null}
      <SectionHeader title={t('shortcuts.inCalls', 'In calls')} />
      <Card>{call.map(row)}</Card>
      <SectionHeader title={t('shortcuts.everywhere', 'Everywhere in the app')} />
      <Card>
        {app.map(row)}
        <Row icon="refresh-ccw" label={t('shortcuts.resetAll', 'Restore the defaults')} onPress={() => dispatch(resetShortcuts())} />
      </Card>
      {IS_DESKTOP ? (
        <Footnote>
          {g.wayland
            ? t('shortcuts.wayland', 'Wayland lets apps catch keys only in their own windows (and in games running through X11). For everywhere, add a shortcut in your desktop\'s keyboard settings that runs: vexyline --action toggleMic (or toggleOverlay, toggleCam, toggleScreen, cycleLayout, leaveCall).')
            : t('shortcuts.cli', 'Every call action also runs from a terminal or your desktop\'s own shortcuts: vexyline --action toggleMic (or toggleOverlay, toggleCam, toggleScreen, cycleLayout, leaveCall).')}
        </Footnote>
      ) : (
        <Footnote>{t('shortcuts.webNote', 'They work while the app is in front. Shortcuts with Ctrl / ⌘ also work while you type.')}</Footnote>
      )}
    </SettingsPage>
  );
}
