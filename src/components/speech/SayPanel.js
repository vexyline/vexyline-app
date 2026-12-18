/**
 * The pronunciation panel: floats over the app, starts in the centre, can be
 * DRAGGED anywhere, stays open while you read — tapping another marked word
 * updates it (and plays it). Shows the transcription, the language, what is
 * speaking; and when the phone has no voice for the language, a way to
 * install one.
 */
import { t as tx } from '../../i18n';
import React, { useRef, useSyncExternalStore } from 'react';
import { View, Text, Pressable, Animated, PanResponder, StyleSheet, Dimensions, Platform, Linking, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { sayState, subscribeSay, playCurrent, closeSay } from '../../services/speech/sayPanel';
import { useTheme } from '../../theme';

const { width: W, height: H } = Dimensions.get('window');
const PANEL_W = Math.min(300, W - 32);

export default function SayPanel() {
  const s = useSyncExternalStore(subscribeSay, sayState, sayState);
  const theme = useTheme();
  const c = theme.colors;
  const pos = useRef(new Animated.ValueXY({ x: (W - PANEL_W) / 2, y: H * 0.38 })).current;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
    onPanResponderGrant: () => { pos.extractOffset(); },
    onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
    onPanResponderRelease: () => { pos.flattenOffset(); },
  })).current;
  if (!s.open) return null;

  const openVoiceSettings = () => {
    if (Platform.OS === 'android') Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings());
    else Linking.openSettings();
  };

  return (
    <Animated.View {...pan.panHandlers} style={[st.panel, { width: PANEL_W, backgroundColor: c.bgElevated, borderColor: c.border, transform: pos.getTranslateTransform() }]}>
      <View style={st.grip}><View style={[st.gripBar, { backgroundColor: c.border }]} /></View>
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <Text style={[st.word, { color: c.textPrimary }]} selectable>{s.word}</Text>
          <Text style={[st.ipa, { color: c.textSecondary }]} selectable>{s.ipa}{s.lang ? `   ${s.lang.toUpperCase()}` : ''}</Text>
        </View>
        <Pressable onPress={playCurrent} hitSlop={8} style={[st.play, { backgroundColor: c.accent }]} accessibilityLabel={tx('room.ui.sayPanel.listenAgain', 'Listen again')}>
          {s.status === 'playing' ? <ActivityIndicator size="small" color={c.bgBase} /> : <Feather name="volume-2" size={17} color={c.bgBase} />}
        </Pressable>
        <Pressable onPress={closeSay} hitSlop={10} style={st.close} accessibilityLabel={tx('room.ui.sayPanel.close', 'Close')}>
          <Feather name="x" size={17} color={c.textGhost} />
        </Pressable>
      </View>
      {!!s.note && <Text style={[st.note, { color: s.status === 'failed' ? c.danger : c.textGhost }]}>{s.note}</Text>}
      {s.needsVoice && (
        <Pressable onPress={openVoiceSettings} style={[st.install, { borderColor: c.border }]}>
          <Feather name="download" size={13} color={c.textSecondary} />
          <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{tx('room.ui.sayPanel.installAVoiceForThis', 'Install a voice for this language')}</Text>
        </Pressable>
      )}
      <Text style={[st.hint, { color: c.textGhost }]}>{tx('room.ui.sayPanel.tapOtherWordsToHear', 'Tap other words to hear them · drag to move')}</Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  panel: { position: 'absolute', left: 0, top: 0, zIndex: 900, elevation: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingBottom: 10,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  grip: { alignItems: 'center', paddingVertical: 6 },
  gripBar: { width: 34, height: 4, borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { fontSize: 20, fontWeight: '800' },
  ipa: { fontSize: 14, fontFamily: 'monospace', marginTop: 2 },
  play: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  close: { width: 28, height: 38, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, marginTop: 8 },
  install: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginTop: 8 },
  hint: { fontSize: 11, marginTop: 8 },
});
