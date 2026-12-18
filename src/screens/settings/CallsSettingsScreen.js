/**
 * CALLS (round 137): the sounds, how people are laid out, the desktop's call overlay — and the way to
 * your keyboard shortcuts when this device has a keyboard.
 */
import React, { useSyncExternalStore } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, ChoiceLine, Toggle } from '../../components/settings/SettingsPrimitives';
import { setCallSounds, setCallLayout, setCallOverlay, setCallOverlayCorner } from '../../store/slices/uiSlice';
import { IS_DESKTOP, IS_WEB } from '../../platform/capabilities';
import { playCallSound } from '../../services/calls/callSounds';
import { MODES } from '../../services/calls/callLayout';
import { keyboardPresent, onKeyboardSeen } from '../../services/shortcuts/shortcuts';
import { onOverlayMoving, overlayMoving, setOverlayMoving } from '../../services/shortcuts/useShortcutsHost';

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'custom'];
const useKeyboard = () => useSyncExternalStore(onKeyboardSeen, () => keyboardPresent({ web: IS_WEB }));

export default function CallsSettingsScreen({ navigation }) {
  const t = useT();
  const c = useTheme().colors;
  const dispatch = useDispatch();
  const sounds = useSelector(s => s.ui.callSounds) !== false;
  const layout = useSelector(s => s.ui.callLayout) || 'auto';
  const overlay = !!useSelector(s => s.ui.callOverlay);
  const corner = useSelector(s => s.ui.callOverlayCorner) || 'top-right';
  const keyboard = useKeyboard();
  const layoutName = (m) => ({ auto: t('call.layout.autoShort', 'Auto'), grid: t('call.layout.gridShort', 'Grid'), speaker: t('call.layout.speakerShort', 'Speaker') }[m] || m);
  const cornerName = (k) => ({ 'top-left': t('calls.corner.topLeft', 'Top left'), 'top-right': t('calls.corner.topRight', 'Top right'), 'bottom-left': t('calls.corner.bottomLeft', 'Bottom left'), 'bottom-right': t('calls.corner.bottomRight', 'Bottom right'), custom: t('calls.corner.custom', 'Where you put it') }[k] || k);
  const moving = useSyncExternalStore(onOverlayMoving, overlayMoving);
  return (
    <SettingsPage title={t('settings.nav.calls', 'Calls')} subtitle={t('calls.subtitle', 'Sounds, layout, overlay and shortcuts')} icon="phone">
      <SectionHeader title={t('calls.sounds', 'Sounds')} />
      <Card>
        <Row icon="volume-2" label={t('calls.soundsLabel', 'Call sounds')}
          value={t('calls.soundsHint', 'Your microphone off and on, someone joining or leaving')}
          right={<Toggle value={sounds} onValueChange={(v) => { dispatch(setCallSounds(v)); if (v) setTimeout(() => playCallSound('join'), 50); }} accessibilityLabel={t('calls.soundsLabel', 'Call sounds')} />} />
        {sounds ? (
          <Row icon="play" label={t('calls.listen', 'Listen')} value={t('calls.listenHint', 'Off, on, someone joins, someone leaves')}
            onPress={() => { playCallSound('mute'); setTimeout(() => playCallSound('unmute'), 600); setTimeout(() => playCallSound('join', { now: Date.now() + 5000 }), 1300); setTimeout(() => playCallSound('leave', { now: Date.now() + 10000 }), 2400); }} />
        ) : null}
      </Card>

      <SectionHeader title={t('calls.layout', 'Layout')} />
      <Card>
        <ChoiceLine first icon="layout" label={t('calls.layoutLabel', 'People in a call')} options={MODES} value={layout}
          onChange={(v) => dispatch(setCallLayout(v))} format={layoutName} />
      </Card>
      <Footnote>
        {layout === 'grid' ? t('calls.layoutGrid', 'Everyone the same size, as many as stay readable — whoever spoke last first, and “+N” for the rest.')
          : layout === 'speaker' ? t('calls.layoutSpeaker', 'Whoever talks takes the stage (it waits a moment before switching, so a cough doesn\'t), everyone else in a strip beside it.')
            : t('calls.layoutAuto', 'Two of you: the other person large, you in a corner. A few: a grid sized to the screen. Many: the ones who spoke last. A shared screen or someone you tap: on the stage.')}
      </Footnote>

      {IS_DESKTOP ? (<>
        <SectionHeader title={t('calls.overlay', 'Overlay')} />
        <Card>
          <Row icon="layers" label={t('calls.overlayLabel', 'Call overlay')}
            value={t('calls.overlayHint', 'A small, see-through window over games and other apps: who is in the call, who speaks, who is muted')}
            right={<Toggle value={overlay} onValueChange={(v) => dispatch(setCallOverlay(v))} accessibilityLabel={t('calls.overlayLabel', 'Call overlay')} />} />
          {overlay ? (
            <ChoiceLine icon="move" label={t('calls.overlayCorner', 'Where')} options={CORNERS} value={corner}
              onChange={(v) => dispatch(setCallOverlayCorner(v))} format={cornerName} />
          ) : null}
          {/* Round 138: drag it where you want it; it stays there ("Where you put it"). */}
          {overlay ? (
            <Row icon={moving ? 'check' : 'move'} iconColor={moving ? c.accent : undefined}
              label={moving ? t('calls.overlayMoveDone', 'Done — keep it there') : t('calls.overlayMove', 'Move it')}
              value={moving ? t('calls.overlayMoveHint', 'Drag it where you want it — then Done in Settings') : t('calls.overlayMoveIdle', 'It shows now; drag it anywhere on the screen')}
              onPress={() => { if (moving) { setOverlayMoving(false); dispatch(setCallOverlayCorner('custom')); } else setOverlayMoving(true); }} />
          ) : null}
        </Card>
        <Footnote>{t('calls.overlayNote', 'It shows only while you are in a call, and the mouse goes through it. Turn it on or off with its shortcut, also from inside a game. On Wayland the desktop decides where new windows go.')}</Footnote>
      </>) : null}

      {keyboard ? (<>
        <SectionHeader title={t('calls.keyboard', 'Keyboard')} />
        <Card>
          <Row icon="command" iconColor={c.accent} label={t('settings.nav.shortcuts', 'Keyboard shortcuts')}
            value={t('calls.shortcutsHint', 'Mute, camera, leave, overlay… and your own combinations')} onPress={() => navigation.navigate('SettingsShortcuts')} />
        </Card>
      </>) : null}
    </SettingsPage>
  );
}
