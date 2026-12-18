/**
 * SIGN IN to Vexyline Cloud (round 64) — with a handle or the account's verified email — or to
 * your own server ("Use another server"). Forgot the password: a code goes to the verified email,
 * then a new password signs every other device out.
 */
import { instantBack } from '../../features/navigation/instantBack';
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';

import { useTheme } from '../../theme';
import { useTranslation, currentLocale } from '../../i18n';
import { signIn, forgot, reset } from '../../services/server/cloud';
import { serverText } from '../../services/server/protocol';
import { Field, ErrorBox, ServerLine, enterApp, makeStyles } from './authKit';

export default function LoginScreen({ navigation, route }) {
  const theme = useTheme();
  const dispatch = useDispatch();
  const t = useTranslation();
  const appLang = useSelector(st => st.ui.appLanguage) || currentLocale() || 'en';
  const s = useMemo(() => makeStyles(theme), [theme]);
  // Opened from inside the app (a guest): the app is already there — go back to it when done.
  const inApp = route?.name === 'CloudLogin' || route?.name === 'CloudRegister';
  const done = (displayName) => { enterApp(dispatch, { appLang, displayName, inApp }); if (inApp && navigation.canGoBack()) navigation.goBack(); };

  const [mode, setMode] = useState('signin');     // signin | forgot | reset
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [server, setServer] = useState('');
  const [serverOpen, setServerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const passwordRef = useRef(null);

  const run = async (fn) => {
    setError(null);
    setLoading(true);
    try { await fn(); } catch (e) { setError(serverText(e)); } finally { setLoading(false); }
  };

  const submit = () => {
    if (!who.trim()) { setError(t('auth.cloud.whoEmpty', 'Write your handle or email.')); return; }
    if (mode === 'signin') {
      if (!password) { setError(t('auth.cloud.passwordEmpty', 'Write your password.')); return; }
      run(async () => {
        const entry = await signIn({ who, password, url: server || undefined });
        done(entry?.displayName || entry?.handle);
      });
    } else if (mode === 'forgot') {
      run(async () => {
        await forgot(who, server || undefined);
        setNote(t('auth.cloud.codeSent', 'If that account has a confirmed email, a code is on its way. It works for 30 minutes.'));
        setMode('reset');
      });
    } else {
      if (code.trim().length < 4) { setError(t('auth.cloud.codeEmpty', 'Write the code from the email.')); return; }
      if (password.length < 8) { setError(t('auth.cloud.passwordShort', 'A password needs at least 8 characters.')); return; }
      run(async () => {
        await reset(who, code, password, server || undefined);
        const entry = await signIn({ who, password, url: server || undefined });
        done(entry?.displayName || entry?.handle);
      });
    }
  };

  const title = mode === 'signin' ? t('auth.login.title', 'Welcome back') : t('auth.cloud.resetTitle', 'Reset your password');
  const subtitle = mode === 'signin'
    ? t('auth.cloud.loginSubtitle', 'Sign in to bring your rooms, servers and Library to this device.')
    : mode === 'forgot'
      ? t('auth.cloud.forgotSubtitle', 'We send a code to your account’s confirmed email.')
      : t('auth.cloud.resetSubtitle', 'Write the code and a new password. Your other devices will be signed out.');
  const button = mode === 'signin' ? t('auth.login.submitButton', 'Sign in') : mode === 'forgot' ? t('auth.cloud.sendCode', 'Send the code') : t('auth.cloud.setPassword', 'Set the new password');

  return (
    <View style={s.container}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <Pressable style={s.back} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.back', 'Back')}
              onPress={() => { if (mode === 'signin') instantBack(navigation); else { setMode('signin'); setError(null); setNote(null); } }}>
              <Feather name="arrow-left" size={22} color={theme.colors.textSecondary} />
            </Pressable>

            <Text style={s.title}>{title}</Text>
            <Text style={s.subtitle}>{subtitle}</Text>

            <ErrorBox s={s} theme={theme} text={error} />
            {note ? (
              <View style={s.noteBox}>
                <Feather name="mail" size={14} color={theme.colors.textSecondary} />
                <Text style={s.noteText}>{note}</Text>
              </View>
            ) : null}

            <View style={s.fields}>
              <Field s={s} theme={theme} label={t('auth.cloud.whoLabel', 'Handle or email')} icon="at-sign" value={who} onChangeText={setWho}
                autoCapitalize="none" keyboardType="email-address" placeholder={t('auth.cloud.handlePlaceholder', 'your.handle')} editable={mode !== 'reset'}
                returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} />
              {mode === 'reset' ? (
                <Field s={s} theme={theme} label={t('auth.cloud.codeLabel', 'Code from the email')} icon="hash" value={code}
                  onChangeText={v => setCode(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} placeholder="123456" />
              ) : null}
              {mode !== 'forgot' ? (
                <Field ref={passwordRef} s={s} theme={theme} icon="lock" value={password} onChangeText={setPassword} secure placeholder="••••••••"
                  label={mode === 'reset' ? t('auth.cloud.newPasswordLabel', 'New password') : t('auth.cloud.passwordLabel', 'Password')}
                  returnKeyType="done" onSubmitEditing={submit} />
              ) : null}
              {mode === 'signin' ? (
                <Pressable style={s.linkRight} onPress={() => { setMode('forgot'); setError(null); }} hitSlop={6}>
                  <Text style={s.linkText}>{t('auth.cloud.forgot', 'Forgot your password?')}</Text>
                </Pressable>
              ) : null}
              <ServerLine s={s} theme={theme} t={t} server={server} setServer={setServer} open={serverOpen} setOpen={setServerOpen} />
            </View>

            <Pressable style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.88 }]} onPress={submit} disabled={loading} accessibilityRole="button">
              {loading ? <ActivityIndicator color={theme.colors.bgBase} /> : <Text style={s.btnPrimaryText}>{button}</Text>}
            </Pressable>

            {mode === 'signin' ? (
              <Pressable onPress={() => navigation.navigate(inApp ? 'CloudRegister' : 'Register')}>
                <Text style={s.switchText}>
                  {t('auth.login.noAccount', 'New here?')}{' '}
                  <Text style={{ color: theme.colors.accent }}>{t('auth.login.createAccount', 'Create account')}</Text>
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
