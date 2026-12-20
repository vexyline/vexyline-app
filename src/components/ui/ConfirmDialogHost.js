/**
 * ConfirmDialogHost
 *
 * Mount this ONCE, as the last child of your root <View> (or inside a
 * React Native Modal at root level), so it renders above every screen.
 *
 * Example — App.js / RootLayout.jsx:
 *
 *   import ConfirmDialogHost from './ConfirmDialogHost';
 *
 *   export default function App() {
 *     return (
 *       <ThemeProvider>
 *         <NavigationContainer>
 *           ...your navigator...
 *         </NavigationContainer>
 *
 *         <ConfirmDialogHost />   ← last child, always on top
 *       </ThemeProvider>
 *     );
 *   }
 *
 * Then anywhere in the app call ConfirmDialogService.show({ ... }).
 */

import { t as tx } from '../../i18n';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onShortcut } from '../../services/shortcuts/shortcuts';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../../theme';
import ConfirmDialogService from './ConfirmDialogService';

export default function ConfirmDialogHost() {
  const theme = useTheme();

  const [opts, setOpts]       = useState(null); // current dialog options
  const [visible, setVisible] = useState(false); // Modal visibility
  const [checked, setChecked] = useState(false); // opts.checkbox, if any
  const [text, setText]       = useState('');    // opts.input, if any
  const [choice, setChoice]   = useState(null);  // opts.choices, if any
  const scale   = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const gen = useRef(0);   // which dialog is showing (a confirm may open the next one)

  // Register this component as the singleton handler.
  useEffect(() => {
    ConfirmDialogService._register((nextOpts) => {
      if (nextOpts) {
        gen.current += 1;
        setOpts(nextOpts);
        setChecked(!!nextOpts.checkbox?.initial);   // unchecked unless asked
        setText(nextOpts.input?.initial || '');
        setChoice(nextOpts.choices?.find(c => c.selected)?.id ?? nextOpts.choices?.[0]?.id ?? null);
        setVisible(true);
      } else {
        animateOut(() => setVisible(false));
      }
    });
    return () => ConfirmDialogService._register(null);
  }, []);

  // Animate in once the card has its FINAL size (its first layout): the text
  // used to fill in a frame after the card appeared — the flicker.
  const shownFor = useRef(null);
  useEffect(() => {
    if (visible) { scale.setValue(0.96); opacity.setValue(0); shownFor.current = null; }
  }, [visible, opts, scale, opacity]);
  const onCardLayout = useCallback(() => {
    if (!visible || shownFor.current === opts) return;
    shownFor.current = opts;
    Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          stiffness: 300,
          damping: 24,
          mass: 0.8,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 120,
          useNativeDriver: true,
        }),
      ]).start();
  }, [visible, opts, scale, opacity]);

  const animateOut = useCallback((onDone) => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 0.92,
        stiffness: 300,
        damping: 24,
        mass: 0.8,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(onDone);
  }, [scale, opacity]);

  const handleCancel = useCallback(() => {
    animateOut(() => {
      setVisible(false);
      opts?.onCancel?.();
    });
  }, [animateOut, opts]);

  // Round 162: Esc is Cancel (web and desktop) — the newest of what is open closes first.
  useEffect(() => (visible && opts ? onShortcut('escape', handleCancel) : undefined), [visible, opts, handleCancel]);

  // input.mustMatch (round 44 D1): Confirm stays off until the text is exactly that (any case).
  const inputOk = !opts?.input || (opts.input.mustMatch
    ? text.trim().toLowerCase() === String(opts.input.mustMatch).trim().toLowerCase()
    : text.trim().length > 0);
  const handleConfirm = useCallback(() => {
    if (opts?.input && !inputOk) return;
    // The action starts NOW, while the card fades (round 41 M4: a spinner put
    // in place by onConfirm appeared only after the exit animation). A dialog
    // the action opens next is not hidden by this one's fade ending.
    const g = gen.current;
    animateOut(() => { if (gen.current === g) setVisible(false); });
    // With choices: { text, choice } (input + choices) or the choice; else the
    // typed text (opts.input), else the checkbox's value (opts.checkbox).
    if (opts?.choices) opts.onConfirm?.(opts.input ? { text: text.trim(), choice } : choice);
    else opts?.onConfirm?.(opts.input ? text.trim() : checked);
  }, [animateOut, opts, checked, text, choice]);

  if (!visible || !opts) return null;

  const accent = opts.destructive
    ? theme.colors.danger
    : theme.colors.accent;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"       // we drive our own animation
      // Both bars: the dialog's own window otherwise drew the navigation bar
      // (and status bar icons) its own way for a frame — the flicker on open.
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={handleCancel}
    >
      {/* Full-screen backdrop — tapping it cancels. It fades with the card (a
          hard black frame before the card was the other half of the flicker). */}
      <Animated.View style={[s.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleCancel} />
      </Animated.View>

      {/* Vertically / horizontally centred card */}
      <View style={s.center} pointerEvents="box-none">
        <Animated.View
          onLayout={onCardLayout}
          style={[
            s.card,
            {
              backgroundColor:
                theme.colors.bgSurface ?? theme.colors.bgElevated,
              borderColor: theme.colors.border,
              opacity,
              transform: [{ scale }],
            },
          ]}
        >
          {/* Round 98: the side margins sit on a box around the text — padding on a Text of two or more
              lines was dropped on some phones, so the words started at the card's edge. */}
          {!!opts.title && (
            <View style={s.titleBox}>
              <Text style={[s.title, { color: theme.colors.textPrimary }]}>{opts.title}</Text>
            </View>
          )}

          {!!opts.message && (
            <View style={s.msgBox}>
              <Text style={[s.msg, { color: theme.colors.textSecondary }]}>{opts.message}</Text>
            </View>
          )}

          {/* Optional choices: opts.choices = [{ id, label, hint?, selected? }] — one is picked. */}
          {!!opts.choices && (
            <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 6 }}>
              {opts.choices.map(ch => {
                const on = ch.id === choice;
                return (
                  <Pressable key={ch.id} onPress={() => setChoice(ch.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1,
                      borderColor: on ? accent : theme.colors.border, backgroundColor: on ? `${accent}14` : 'transparent' }}>
                    <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: on ? accent : theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>
                      {on && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: accent }} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, color: theme.colors.textPrimary, fontWeight: '600' }} numberOfLines={1}>{ch.label}</Text>
                      {!!ch.hint && <Text style={{ fontSize: 12, color: theme.colors.textSecondary }} numberOfLines={1}>{ch.hint}</Text>}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Optional text: opts.input = { placeholder, initial, maxLength } → onConfirm(text). */}
          {!!opts.input && (
            <TextInput
              value={text}
              onChangeText={setText}
              autoFocus
              placeholder={opts.input.placeholder}
              placeholderTextColor={theme.colors.textGhost}
              maxLength={opts.input.maxLength || 60}
              // input.secure (round 64): a password — hidden, no autocorrect.
              secureTextEntry={!!opts.input.secure}
              autoCapitalize={opts.input.secure ? 'none' : undefined}
              autoCorrect={opts.input.secure ? false : undefined}
              onSubmitEditing={handleConfirm}
              returnKeyType="done"
              style={[s.input, { color: theme.colors.textPrimary, borderColor: theme.colors.border, backgroundColor: theme.colors.bgBase }]}
            />
          )}

          {/* Optional checkbox: opts.checkbox = { label, initial } → onConfirm(checked). */}
          {!!opts.checkbox && (
            <Pressable onPress={() => setChecked(v => !v)} accessibilityRole="checkbox" accessibilityState={{ checked }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 16 }}>
              {/* Checked: a solid square of the accent inside its box — no tick (round 40 H6). */}
              <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center', borderColor: checked ? accent : theme.colors.border }}>
                {checked && <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: accent }} />}
              </View>
              <Text style={{ flex: 1, fontSize: 14, color: theme.colors.textPrimary }}>{opts.checkbox.label}</Text>
            </Pressable>
          )}

          <View style={[s.row, { borderTopColor: theme.colors.border }]}>
            {/* Cancel */}
            <Pressable
              style={({ pressed }) => [
                s.btn,
                pressed && { backgroundColor: theme.colors.bgElevated },
              ]}
              onPress={handleCancel}
            >
              <Text style={[s.btnTxt, { color: theme.colors.textSecondary }]}>
                {opts.cancelLabel ?? tx('common.ui.confirmDialogHost.cancel', 'Cancel')}
              </Text>
            </Pressable>

            <View style={[s.vline, { backgroundColor: theme.colors.border }]} />

            {/* Confirm */}
            <Pressable
              style={({ pressed }) => [
                s.btn,
                pressed && { backgroundColor: accent + '18' },
              ]}
              onPress={handleConfirm}
              disabled={!inputOk}
            >
              <Text style={[s.btnTxt, { color: accent, fontWeight: '700', opacity: inputOk ? 1 : 0.4 }]}>
                {opts.confirmLabel ?? tx('common.ui.confirmDialogHost.confirm', 'Confirm')}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  titleBox: { paddingTop: 20, paddingHorizontal: 22, alignSelf: 'stretch' },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  msgBox: { paddingTop: 8, paddingBottom: 20, paddingHorizontal: 22, alignSelf: 'stretch' },
  msg: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    marginHorizontal: 20,
    marginBottom: 16,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  row: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  vline: { width: StyleSheet.hairlineWidth },
  btn: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnTxt: { fontSize: 15 },
});
