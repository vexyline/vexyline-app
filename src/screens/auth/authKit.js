/**
 * Shared parts of the account screens (round 64): fields, the error box, the server line, and
 * what happens once an account is linked.
 */
import React, { forwardRef, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { setGuestMode, updateGuestName } from '../../store/slices/authSlice';
import { setAppLanguage, setDefaultLanguages } from '../../store/slices/uiSlice';
import { setLocale, t as tx } from '../../i18n';
import { generateGuestId } from '../../utils/guestId';
import { CLOUD_URL } from '../../services/server/cloud';

/**
 * Signed in or signed up: the app opens. The device's own identity stays local-first (rooms with
 * assistants, the Library, on-device models work without the Cloud); the account is the linked host,
 * and its name becomes the name shown here.
 */
export function enterApp(dispatch, { appLang, displayName, inApp = false }) {
  // Already in the app (a guest who signed in later): keep its languages and settings, take the name.
  if (inApp) { if (displayName) dispatch(updateGuestName(displayName)); return; }
  dispatch(setAppLanguage(appLang));
  setLocale(appLang);
  dispatch(setGuestMode({ guestId: generateGuestId(), displayName: displayName || 'Guest' }));
  dispatch(setDefaultLanguages({ sourceLang: appLang, targetLang: appLang }));
}

export const Field = forwardRef(function Field({ s, theme, label, icon, hint, hintBad, secure, right, ...input }, ref) {
  const [shown, setShown] = useState(false);
  return (
    <View style={s.fieldWrap}>
      <Text style={s.label}>{label}</Text>
      <View style={s.inputRow}>
        {icon ? <Feather name={icon} size={16} color={theme.colors.textGhost} style={s.inputIcon} /> : null}
        <TextInput ref={ref} style={s.input} placeholderTextColor={theme.colors.textGhost} secureTextEntry={secure && !shown} autoCorrect={false} {...input} />
        {secure ? (
          <Pressable onPress={() => setShown(v => !v)} style={s.eyeBtn} hitSlop={8}
            accessibilityRole="button" accessibilityLabel={shown ? tx('auth.cloud.hidePassword', 'Hide password') : tx('auth.cloud.showPassword', 'Show password')}>
            <Feather name={shown ? 'eye-off' : 'eye'} size={16} color={theme.colors.textSecondary} />
          </Pressable>
        ) : right}
      </View>
      {hint ? <Text style={[s.hint, hintBad && { color: theme.colors.danger }]}>{hint}</Text> : null}
    </View>
  );
});

export function ErrorBox({ s, theme, text }) {
  if (!text) return null;
  return (
    <View style={s.errorBox} accessibilityLiveRegion="polite">
      <Feather name="alert-circle" size={14} color={theme.colors.danger} />
      <Text style={s.errorText}>{text}</Text>
    </View>
  );
}

/** "On Vexyline Cloud · Use another server" — a self-hosted address for people who run their own. */
export function ServerLine({ s, theme, t, server, setServer, open, setOpen }) {
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} style={s.serverLine} hitSlop={6}>
        <Feather name="cloud" size={13} color={theme.colors.textGhost} />
        <Text style={s.serverText}>
          {t('auth.cloud.onCloud', 'On Vexyline Cloud')} · <Text style={{ color: theme.colors.accent }}>{t('auth.cloud.otherServer', 'Use another server')}</Text>
        </Text>
      </Pressable>
    );
  }
  return (
    <Field s={s} theme={theme} label={t('auth.cloud.serverLabel', 'Server address')} icon="server" value={server} onChangeText={setServer}
      placeholder={CLOUD_URL} autoCapitalize="none" keyboardType="url"
      hint={t('auth.cloud.serverHint', 'Your own Vexyline server (for example 192.168.1.20:7480). Leave empty for Vexyline Cloud.')} />
  );
}

export function makeStyles(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },
    scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40, width: '100%', maxWidth: 480, alignSelf: 'center' },
    back: { padding: 4, alignSelf: 'flex-start', marginBottom: 28 },
    title: { fontSize: 28, fontWeight: theme.typography.weightBold, color: theme.colors.textPrimary, marginBottom: 8 },
    subtitle: { fontSize: theme.typography.sizeMd, color: theme.colors.textSecondary, marginBottom: 28, lineHeight: 22 },
    errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: `${theme.colors.danger}18`, borderRadius: theme.radii.sm, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: `${theme.colors.danger}40` },
    errorText: { fontSize: theme.typography.sizeSm, color: theme.colors.danger, flex: 1 },
    noteBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.colors.bgElevated, borderRadius: theme.radii.sm, padding: 12, marginBottom: 16 },
    noteText: { fontSize: theme.typography.sizeSm, color: theme.colors.textSecondary, flex: 1, lineHeight: 19 },
    fields: { gap: 16, marginBottom: 20 },
    fieldWrap: { gap: 6 },
    label: { fontSize: theme.typography.sizeSm, fontWeight: theme.typography.weightMedium, color: theme.colors.textSecondary },
    inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.bgInput, borderRadius: theme.radii.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 14 },
    inputIcon: { marginRight: 10 },
    input: { flex: 1, height: 48, fontSize: theme.typography.sizeMd, color: theme.colors.textPrimary },
    hint: { fontSize: 12, color: theme.colors.textGhost, lineHeight: 17 },
    eyeBtn: { padding: 8 },
    btnPrimary: { backgroundColor: theme.colors.accent, borderRadius: theme.radii.md, paddingVertical: 16, alignItems: 'center', marginBottom: 18 },
    btnPrimaryText: { fontSize: theme.typography.sizeMd, fontWeight: theme.typography.weightSemibold, color: theme.colors.bgBase },
    switchText: { textAlign: 'center', fontSize: theme.typography.sizeSm, color: theme.colors.textSecondary, paddingVertical: 6 },
    linkRight: { alignSelf: 'flex-end', paddingVertical: 4 },
    linkText: { fontSize: theme.typography.sizeSm, color: theme.colors.accent },
    serverLine: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingVertical: 8 },
    serverText: { fontSize: 13, color: theme.colors.textGhost },
    legal: { fontSize: 12, color: theme.colors.textGhost, textAlign: 'center', lineHeight: 17, marginTop: 10 },
  });
}
