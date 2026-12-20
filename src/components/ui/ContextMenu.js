/**
 * ContextMenu — floating action menu near a trigger point.
 * Backdrop is a SIBLING, not a parent: wrapping the menu in a Pressable and
 * blocking propagation with onStartShouldSetResponder ate the scroll gesture.
 */
import React, { useRef, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, Pressable, Animated, 
  useWindowDimensions,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOverlap } from '../../hooks/useKeyboardHeight';
import { onShortcut } from '../../services/shortcuts/shortcuts';

const MENU_W = 176;   // was 210
const ITEM_H = 42;    // was 56
const EDGE = 12;

export default function ContextMenu({
  visible, onClose, items = [], onSelect,
  position = { top: 200, right: 20 },
  align = 'right',
  bottomInset = 0,          // extra space to stay clear of (tab bar, etc.)
}) {
  const theme = useTheme();
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();

    const kbOverlap = useKeyboardOverlap(winH, visible);

    const scale = useRef(new Animated.Value(0.95)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, tension: 140, friction: 12, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 90, useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(0.95);
      opacity.setValue(0);
    }
  }, [visible, scale, opacity]);

  const handleSelect = useCallback((id) => {
    onSelect?.(id);          // act immediately — the exit animation is cosmetic
    onClose();
    Animated.parallel([
      Animated.timing(scale, { toValue: 0.9, duration: 100, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 100, useNativeDriver: true }),
    ]).start();
  }, [scale, opacity, onClose, onSelect]);

  // Round 162: Esc closes the menu on the web and desktop (it stayed open; the next click landed behind it).
  useEffect(() => (visible && onClose ? onShortcut('escape', onClose) : undefined), [visible, onClose]);

  if (!visible) return null;

const rawX = position.x ?? (align === 'right'
    ? winW - (position.right ?? EDGE) - MENU_W
    : (position.left ?? EDGE));
  const rawY = position.y ?? position.top ?? 200;

  // Everything below this line is unavailable: safe area, tab bar, keyboard.
  const floor = winH - insets.bottom - bottomInset - Math.max(0, kbOverlap) - EDGE;
  const ceil = insets.top + EDGE;

  const available = Math.max(ITEM_H * 2, floor - ceil);
  const menuH = Math.min(items.length * ITEM_H + 8, available, winH * 0.6);

  // Prefer opening ABOVE the anchor when there is not enough room below —
  // a long-pressed bubble near the keyboard has plenty of space upward.
  const fitsBelow = rawY + menuH <= floor;
  const wantY = fitsBelow ? rawY : rawY - menuH - 8;
  const top = Math.min(Math.max(ceil, wantY), floor - menuH);

  const wantX = position.x != null
    ? (align === 'right' ? rawX - MENU_W
      : align === 'center' ? rawX - MENU_W / 2
      : rawX)
    : rawX;
  const left = Math.min(Math.max(EDGE, wantX), winW - MENU_W - EDGE);

  const scrollable = items.length * ITEM_H + 8 > menuH;

  return (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

      <Animated.View
        style={[
          s.menu,
          { top, left, height: menuH },
          { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.borderStrong },
          { opacity, transform: [{ scale }] },
        ]}
      >
          <Animated.ScrollView
            // Taps reach the items even with the keyboard open (the first tap
            // used to be spent dismissing it); the keyboard stays up.
            keyboardShouldPersistTaps="always"
            bounces={scrollable}
            scrollEnabled={scrollable}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingVertical: 4 }}
          >
            {items.map((item, i) => (
              <Pressable
                key={item.id}
                style={({ pressed }) => [
                  s.item,
                  i > 0 && { borderTopWidth: 0.5, borderTopColor: theme.colors.border },
                  pressed && { backgroundColor: theme.colors.bgBase },
                  item.destructive && pressed && { backgroundColor: theme.colors.danger + '18' },
                ]}
                onPress={() => handleSelect(item.id)}
              >
                <View style={[s.iconWrap, { backgroundColor: (item.color || theme.colors.textSecondary) + '18' }]}>
                  <Feather name={item.icon || 'circle'} size={13} color={item.color || theme.colors.textSecondary} />
                </View>
                <Text
                  numberOfLines={1}
                  style={[s.label, { color: item.destructive ? theme.colors.danger : item.color || theme.colors.textPrimary }]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </Animated.ScrollView>
        </Animated.View>
      </View>
  );
}

const s = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: MENU_W,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 16,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 11, paddingVertical: 8 },
  iconWrap: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontSize: 13, fontWeight: '500' },
});
