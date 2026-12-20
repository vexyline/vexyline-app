/**
 * The notification pills (ui/notifyStore): at the BOTTOM, just above the tab
 * bar — they slide up, leave by themselves, and a swipe sideways sends one
 * away. A tap opens one (its detail and buttons) and keeps it until closed;
 * a notice with an action but no detail shows its button right on the pill.
 * Over everything, but it never blocks touches outside the pill.
 */
import React, { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { t as tx } from '../../i18n';
import Animated, { FadeIn, FadeOut, LinearTransition, useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { TAB_BAR_H } from '../../features/rooms/constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme';
import { subscribeNotifications, notifications, dismiss, subscribeLayers, topLayer, pushLayer, popLayer } from '../../ui/notifyStore';

const Pill = memo(function Pill({ item, theme }) {
  const c = theme.colors;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open || item.sticky) return undefined;   // sticky: stays until swiped away or acted on (the call pill)
    const id = setTimeout(() => dismiss(item.id), item.ms);
    return () => clearTimeout(id);
  }, [open, item.id, item.ms]);
  const tint = item.kind === 'error' ? c.danger : item.kind === 'ok' ? c.accent : c.textSecondary;
  const inline = !item.detail && item.actions?.length === 1;   // its one button right on the pill
  // Round 100: a long text (an error from a network: "insufficient funds for gas …") opens too —
  // the whole text, selectable, with Copy — instead of staying cut on one line.
  const long = String(item.text || '').length > 44;
  const more = !!item.detail || long || (!!item.actions?.length && !inline);
  // Swipe sideways to send it away. Round 102: a swiped pill leaves WITHOUT the fade-out — on the web
  // the fade played on a copy back at the centre ("disappears, appears in the middle, disappears").
  // Still there on the web (the state change re-rendered it first): no exit animation on the web.
  const [swiped, setSwiped] = useState(false);
  // On the web: no state change (a re-render put it back for a frame) — straight out.
  const gone = React.useCallback(() => {
    if (Platform.OS === 'web') { dismiss(item.id); return; }
    setSwiped(true); setTimeout(() => dismiss(item.id), 0);
  }, [item.id]);
  const x = useSharedValue(0);
  const swipe = React.useMemo(() => Gesture.Pan().activeOffsetX([-12, 12]).failOffsetY([-12, 12])
    .onUpdate((e) => { x.value = e.translationX; })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 90 || Math.abs(e.velocityX) > 700) {
        x.value = withTiming(Math.sign(e.translationX || e.velocityX) * 500, { duration: 160 }, () => runOnJS(gone)());
      } else x.value = withTiming(0, { duration: 160 });
    }), [x, gone]);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], opacity: 1 - Math.min(1, Math.abs(x.value) / 260) }));
  return (
    <GestureDetector gesture={swipe}>
    <Animated.View entering={FadeIn.duration(120)} exiting={swiped || Platform.OS === 'web' ? undefined : FadeOut.duration(140)} layout={LinearTransition.duration(160)}
      style={[st.pill, open && st.open, { backgroundColor: c.bgElevated, borderColor: c.border }, moved]}>
      {/* Round 51: one row in the normal flow — the icon, the text taking the room, then the
          buttons at its end (top-right when opened). Absolutely placed buttons slid outside the pill. */}
      <View style={[st.row, open && st.rowOpen]}>
        <Pressable onPress={() => (more ? setOpen(v => !v) : dismiss(item.id))} style={[st.main, open && st.mainOpen]} accessibilityRole="button" accessibilityLabel={item.text}>
          <Feather name={item.icon || (item.kind === 'error' ? 'alert-triangle' : item.kind === 'ok' ? 'check' : 'info')} size={15} color={tint} style={open ? st.iconOpen : null} />
          <Text style={[st.text, open && st.textOpen, { color: c.textPrimary }]} numberOfLines={open ? undefined : 1} selectable={open}>{item.text}</Text>
          {more && !open && <Feather name="chevron-down" size={14} color={c.textGhost} />}
        </Pressable>
        {inline && !open && (
          <Pressable hitSlop={8} onPress={() => { dismiss(item.id); item.actions[0].run?.(); }} style={[st.btn, { borderColor: c.border }]}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: c.accent }}>{item.actions[0].label}</Text>
          </Pressable>
        )}
        {open && (
          <View style={st.corner}>
            {long && (
              <Pressable hitSlop={8} onPress={() => { Clipboard.setStringAsync([item.text, item.detail].filter(Boolean).join('\n')).catch(() => {}); }} style={st.cornerBtn} accessibilityRole="button" accessibilityLabel={tx('common.copy', 'Copy')}>
                <Feather name="copy" size={14} color={c.textGhost} />
              </Pressable>
            )}
            <Pressable hitSlop={8} onPress={() => setOpen(false)} style={st.cornerBtn} accessibilityLabel={item.text}>
              <Feather name="chevron-up" size={15} color={c.textGhost} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} hitSlop={8} onPress={() => dismiss(item.id)} style={st.cornerBtn}>
              <Feather name="x" size={15} color={c.textGhost} />
            </Pressable>
          </View>
        )}
      </View>
      {open && !!item.detail && <Text style={[st.detail, { color: c.textSecondary }]}>{item.detail}</Text>}
      {open && !!item.actions?.length && (
        <View style={st.actions}>
          {item.actions.map(a => (
            <Pressable key={a.label} onPress={() => { dismiss(item.id); a.run?.(); }} style={[st.btn, { borderColor: c.border }]}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: c.accent }}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Animated.View>
    </GestureDetector>
  );
});

/**
 * `layer`: 0 for the app's root; a Modal's own id (useNotifyLayer) inside a
 * sheet or a viewer — only the topmost layer draws (round 43 U1).
 */
export default function NotifyHost({ layer = 0, bottom = null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const items = useSyncExternalStore(subscribeNotifications, notifications);
  const top = useSyncExternalStore(subscribeLayers, topLayer);
  if (!items.length || top !== layer) return null;
  return (
    <View pointerEvents="box-none" style={[st.host, { bottom: bottom ?? (insets.bottom + TAB_BAR_H + 22)   /* the same height with a sheet open (round 83) */ }]}>
      {items.map(item => <Pill key={item.id} item={item} theme={theme} />)}
    </View>
  );
}

const st = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 6, zIndex: 1000, elevation: 1000, flexDirection: 'column-reverse' },
  pill: { maxWidth: '92%', alignSelf: 'center', minHeight: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, justifyContent: 'center', elevation: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  open: { borderRadius: 16, paddingVertical: 4, alignSelf: 'stretch', marginHorizontal: 16, maxWidth: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38 },
  rowOpen: { alignItems: 'flex-start', paddingTop: 4 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1, minHeight: 38 },
  mainOpen: { flex: 1, alignItems: 'flex-start', paddingTop: 6 },
  iconOpen: { marginTop: 2 },
  text: { flexShrink: 1, fontSize: 13.5, fontWeight: '600' },
  textOpen: { flex: 1 },
  corner: { flexDirection: 'row', marginRight: -6 },
  cornerBtn: { width: 30, height: 32, alignItems: 'center', justifyContent: 'center' },
  detail: { fontSize: 12.5, lineHeight: 18, paddingBottom: 8, paddingLeft: 24 },
  actions: { flexDirection: 'row', gap: 8, paddingBottom: 8, paddingLeft: 24, flexWrap: 'wrap' },
  btn: { paddingHorizontal: 12, height: 30, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
});

/** A Modal's own pills: <ModalNotify /> inside it (round 43 U1). */
export function ModalNotify({ bottom = null }) {
  const [id] = useState(() => pushLayer());
  useEffect(() => () => popLayer(id), [id]);
  // Placed INSIDE the window's own gesture root (round 44 B1): a second root
  // laid over the whole window took every touch — no sheet could be tapped.
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <NotifyHost layer={id} bottom={bottom} />
    </View>
  );
}
