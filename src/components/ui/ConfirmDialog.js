/**
 * ConfirmDialog — themed replacement for `Alert.alert`.
 * `Alert` was never imported in RoomScreen, which is why deleting a
 * conversation crashed with "Property 'Alert' doesn't exist".
 *
 * Controlled component:
 *   <ConfirmDialog
 *     visible={!!confirm}
 *     title={confirm?.title}
 *     message={confirm?.message}
 *     confirmLabel="Delete"
 *     destructive
 *     onConfirm={confirm?.onConfirm}
 *     onCancel={() => setConfirm(null)}
 *   />
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { useTheme } from '../../theme';

export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel  = 'Cancel',
  destructive  = false,
  onConfirm,
  onCancel,
}) {
  const theme = useTheme();
  const scale   = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, stiffness: 300, damping: 24, mass: 0.8, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(0.92);
      opacity.setValue(0);
    }
  }, [visible, scale, opacity]);

  if (!visible) return null;
  const accent = destructive ? theme.colors.danger : theme.colors.accent;

  return (
  <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable style={s.backdrop} onPress={onCancel} />
      <View style={s.center} pointerEvents="box-none">
        <Animated.View
          style={[
            s.card,
            {
              backgroundColor: theme.colors.bgSurface || theme.colors.bgElevated,
              borderColor: theme.colors.border,
              opacity,
              transform: [{ scale }],
            },
          ]}
        >
          {!!title && <View style={s.titleBox}><Text style={[s.title, { color: theme.colors.textPrimary }]}>{title}</Text></View>}
          {!!message && <View style={s.msgBox}><Text style={[s.msg, { color: theme.colors.textSecondary }]}>{message}</Text></View>}

          <View style={[s.row, { borderTopColor: theme.colors.border }]}>
            <Pressable
              style={({ pressed }) => [s.btn, pressed && { backgroundColor: theme.colors.bgElevated }]}
              onPress={onCancel}
            >
              <Text style={[s.btnTxt, { color: theme.colors.textSecondary }]}>{cancelLabel}</Text>
            </Pressable>
            <View style={[s.vline, { backgroundColor: theme.colors.border }]} />
            <Pressable
              style={({ pressed }) => [s.btn, pressed && { backgroundColor: accent + '18' }]}
              onPress={() => { onCancel?.(); onConfirm?.(); }}
            >
              <Text style={[s.btnTxt, { color: accent, fontWeight: '700' }]}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  card: { width: '100%', maxWidth: 320, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  titleBox: { paddingTop: 20, paddingHorizontal: 22, alignSelf: 'stretch' },
  title: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  msgBox: { paddingTop: 8, paddingBottom: 20, paddingHorizontal: 22, alignSelf: 'stretch' },
  msg: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  row: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  vline: { width: StyleSheet.hairlineWidth },
  btn: { flex: 1, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { fontSize: 15 },
});
