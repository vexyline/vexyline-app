/**
 * Six dots and a round-key number pad. Shakes (and vibrates) on `error`.
 * Used by the lock screen and by setting / changing / removing the PIN.
 */
import { t as tx } from '../../i18n';
import React, { useEffect, useRef } from 'react';
import { View, Text, Pressable, Animated, StyleSheet, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { PIN_LENGTH } from '../../services/security/appLock';
import { keyToPin } from '../../services/security/pinKeys';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/**
 * Round 108 — "in lock pin make possible to put pin from keyboard just by clicking keys": with a
 * keyboard (web, desktop), digits and Backspace work as the keys do — while `keys` is on (the lock
 * listens only while locked) and not while a text field has the focus. Nothing on screen says so.
 */

export default function PinPad({ value, onChange, error, disabled = false, theme, onBiometric = null, keys = true, compact = false }) {
  const c = theme.colors;
  const live = useRef({ value, onChange, disabled });
  useEffect(() => { live.current = { value, onChange, disabled }; });
  // Round 173 — "lock screen … doesn't even let us put pin code almost": what is typed so far, ahead of
  // the next render. On a busy phone (the app waking up behind the lock) taps came faster than the
  // screen redrew, each built on the same old value, and digits were lost.
  const typed = useRef(value);
  useEffect(() => { typed.current = value; }, [value]);
  const put = (next) => { if (next === typed.current) return; typed.current = next; live.current.onChange(next); };
  useEffect(() => {
    if (!keys || Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const on = (e) => {
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (live.current.disabled) return;
      const next = keyToPin(typed.current, e.key);
      if (next == null) return;
      e.preventDefault();
      put(next);
    };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [keys]);
  const shake = useRef(new Animated.Value(0)).current;
  // Shake only on a NEW mistake — not whenever the pad appears with an old
  // count (it went red and shook on every re-lock after one wrong try).
  const seen = useRef(error);
  const [red, setRed] = React.useState(false);
  useEffect(() => {
    if (!error || error === seen.current) { seen.current = error; return; }
    seen.current = error;
    setRed(true);
    setTimeout(() => setRed(false), 700);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    Animated.sequence([10, -10, 7, -7, 0].map(x => Animated.timing(shake, { toValue: x, duration: 45, useNativeDriver: true, isInteraction: false }))).start();
  }, [error, shake]);

  const press = (k) => {
    if (disabled) return;
    Haptics.selectionAsync().catch(() => {});
    const was = typed.current;
    put(k === 'del' ? was.slice(0, -1) : was.length < PIN_LENGTH ? was + k : was);
  };

  return (
    <View style={[st.wrap, compact && st.wrapC]}>
      <Animated.View style={[st.dots, { transform: [{ translateX: shake }] }]}>
        {Array.from({ length: PIN_LENGTH }).map((_, i) => (
          <View key={i} style={[st.dot, {
            borderColor: red ? c.danger : c.textSecondary,
            backgroundColor: i < value.length ? c.accent : (red ? c.danger : 'transparent'),
          }]} />
        ))}
      </Animated.View>
      <View style={st.grid}>
        {KEYS.map((k, i) => (k === '' ? (onBiometric ? (
          // Fingerprint / face on the left, mirroring delete on the right (round 40 A6).
          <Pressable key={i} onPress={onBiometric} disabled={disabled} style={({ pressed }) => [st.key, pressed && { backgroundColor: c.accentMuted }, disabled && { opacity: 0.4 }]}
            accessibilityRole="button" accessibilityLabel={tx('lock.biometric', 'Unlock with fingerprint')}>
            <Ionicons name="finger-print" size={28} color={c.textSecondary} />
          </Pressable>
        ) : <View key={i} style={st.key} />) : (
          // On touch-down (round 173): a digit counts the moment it is touched, not after the release.
          <Pressable key={i} onPressIn={() => press(k)} disabled={disabled}
            style={({ pressed }) => [st.key, k !== 'del' && { backgroundColor: pressed ? c.accentMuted : c.bgElevated }, disabled && { opacity: 0.4 }]}
            accessibilityRole="button" accessibilityLabel={k === 'del' ? tx('settings.ui.pinPad.delete', 'Delete') : k}>
            {k === 'del'
              ? <Feather name="delete" size={22} color={c.textSecondary} />
              : <Text style={[st.digit, { color: c.textPrimary }]}>{k}</Text>}
          </Pressable>
        )))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  // Round 120: a keypad keeps 1 2 3 from left to right in every language (Arabic, Hebrew… as phones' own
  // lock screens do) — on the lock screen, in App lock and in the wallet's / keys' PIN gate alike.
  wrap: { alignItems: 'center', gap: 34, direction: 'ltr' },
  wrapC: { gap: 18 },
  dots: { flexDirection: 'row', gap: 16, direction: 'ltr' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  // A little smaller, like a phone's own lock screen.
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: 3 * 68 + 2 * 20, gap: 20, justifyContent: 'center', direction: 'ltr' },
  key: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 26, fontWeight: '500' },
});
