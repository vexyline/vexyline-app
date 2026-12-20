import React, { useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, Pressable, Animated, LayoutAnimation,
  Platform, UIManager,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';

import { reduceMotion } from '../../ui/motion';
// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const ANIMATION_CONFIG = LayoutAnimation.create(200, 'easeInEaseOut', 'opacity');

/**
 * AdvancedSettings
 *
 * A collapsible section that starts closed. Tap the header row to toggle.
 * Children are rendered but hidden until expanded — keeps mount cost low
 * while avoiding re-mount flicker on each toggle.
 *
 * Props:
 *   label       – string shown in the toggle row (default: 'Advanced')
 *   defaultOpen – boolean, false by default
 *   children    – the settings content
 */
export default function AdvancedSettings({ label = 'Advanced', defaultOpen = false, children }) {
  const theme = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  const rotation = useRef(new Animated.Value(defaultOpen ? 1 : 0)).current;

  const toggle = useCallback(() => {
    if (!reduceMotion()) LayoutAnimation.configureNext(ANIMATION_CONFIG);
    Animated.timing(rotation, {
      toValue: open ? 0 : 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
    setOpen(v => !v);
  }, [open, rotation]);

  const chevronRotation = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  const s = makeStyles(theme);

  return (
    <View style={s.wrapper}>
      <Pressable
        onPress={toggle}
        style={({ pressed }) => [s.toggle, pressed && s.togglePressed]}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${label}, ${open ? 'collapse' : 'expand'}`}
      >
        <View style={s.toggleLeft}>
          <View style={s.iconDot}>
            <Feather name="sliders" size={12} color={theme.colors.textSecondary} />
          </View>
          <Text style={s.toggleLabel}>{label}</Text>
        </View>
        <Animated.View style={{ transform: [{ rotate: chevronRotation }] }}>
          <Feather name="chevron-down" size={16} color={theme.colors.textSecondary} />
        </Animated.View>
      </Pressable>

      {/* Always render children so pickers / inputs stay mounted */}
      <View style={[s.content, !open && s.contentHidden]} pointerEvents={open ? 'auto' : 'none'}>
        {children}
      </View>
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    wrapper: {
      marginTop: 4,
    },
    toggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 11,
      paddingHorizontal: 16,
      backgroundColor: theme.colors.bgElevated,
      borderRadius: theme.radii.md,
      borderWidth: 0.5,
      borderColor: theme.colors.border,
    },
    togglePressed: {
      opacity: 0.7,
    },
    toggleLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconDot: {
      width: 26,
      height: 26,
      borderRadius: 8,
      backgroundColor: theme.colors.bgBase,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 0.5,
      borderColor: theme.colors.border,
    },
    toggleLabel: {
      fontSize: 14,
      fontWeight: '500',
      color: theme.colors.textSecondary,
    },
    content: {
      marginTop: 1,
      overflow: 'hidden',
    },
    contentHidden: {
      height: 0,
      opacity: 0,
    },
  });
}
