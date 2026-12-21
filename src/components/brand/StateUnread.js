/**
 * THE SAVED STATE COULD NOT BE READ AT START (round 190). The app used to open its first screen as if
 * nobody had ever signed in ("after Shift+F5 it signed me out"): signing in again there built a second,
 * empty app over the one still stored. Now it says so first — Try again reads it again (a reload); what
 * is stored is never overwritten meanwhile (store/safeStorage.js). On a phone: close and open the app.
 * "Continue anyway" opens the first screen.
 */
import React from 'react';
import { View, Text, Pressable, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

export default function StateUnread({ onContinue }) {
  const { colors: c } = useTheme();
  const t = useT();
  // The web page (and the desktop app) loads again; a phone app is closed and opened again by hand.
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  const again = () => { try { window.location.reload(); } catch { /* */ } };
  return (
    <View style={{ flex: 1, backgroundColor: c.bgBase, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
      <Feather name="alert-triangle" size={26} color={c.warning || c.textSecondary} />
      <Text style={{ color: c.textPrimary, fontSize: 17, fontWeight: '700', textAlign: 'center' }}>
        {t('storage.unread.title', 'Your saved data was not read')}
      </Text>
      <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center', maxWidth: 420, lineHeight: 20 }}>
        {web
          ? t('storage.unread.body', 'You are still signed in, and nothing was deleted — this start could not read it in time. Try again first.')
          : t('storage.unread.bodyApp', 'You are still signed in, and nothing was deleted — this start could not read it in time. Close the app and open it again.')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 28, marginTop: 6 }}>
        <Pressable onPress={onContinue} accessibilityRole="button" hitSlop={8}>
          <Text style={{ color: c.textSecondary, fontWeight: '700', fontSize: 14 }}>{t('storage.unread.continue', 'Continue anyway')}</Text>
        </Pressable>
        {web && (
          <Pressable onPress={again} accessibilityRole="button" hitSlop={8}>
            <Text style={{ color: c.accent, fontWeight: '700', fontSize: 14 }}>{t('common.retry', 'Try again')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
