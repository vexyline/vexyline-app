/**
 * ONE status bar for the whole app, following the theme: dark icons on a
 * light theme, light icons on a dark one. Screens used to each set
 * "light-content" — on the bright themes the clock, battery and Wi-Fi icons
 * were white on white.
 */
import React, { useEffect } from 'react';
import { AppState, StatusBar } from 'react-native';
import { useTheme } from '../../theme';

// expo-status-bar knows the edge-to-edge system bars (Android 15+), where the
// plain prop could be ignored — the icons stayed white on light themes.
let ExpoBar = null;
try { ExpoBar = require('expo-status-bar'); } catch { ExpoBar = null; }   // eslint-disable-line global-require

/** Is this colour light (relative luminance above the midpoint)? */
export function isLightColor(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(String(hex || ''));
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => {
    const c = parseInt(x, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4;
}

export const barStyleFor = (theme) => (isLightColor(theme?.colors?.bgBase) ? 'dark-content' : 'light-content');

export default function ThemedStatusBar() {
  const theme = useTheme();
  const style = barStyleFor(theme);
  // Applied imperatively too — on every theme change and when the app comes
  // back (another app, or a Modal's own window, may have changed it).
  useEffect(() => {
    const apply = () => {
      try { ExpoBar?.setStatusBarStyle?.(style === 'dark-content' ? 'dark' : 'light', false); } catch { /* fall back */ }
      try { StatusBar.setBarStyle(style, false); } catch { /* ignore */ }
    };
    apply();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') apply(); });
    return () => sub.remove();
  }, [style]);
  if (ExpoBar?.StatusBar) return <ExpoBar.StatusBar style={style === 'dark-content' ? 'dark' : 'light'} animated={false} />;
  return <StatusBar barStyle={style} animated={false} />;
}
