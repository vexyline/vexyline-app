/**
 * CREATE AN ACCOUNT on Vexyline Cloud (round 64) — or on your own server ("Use another server").
 * The account is a linked host (services/server/cloud.js): a handle, a name, an email for codes
 * and password resets, a password. Rules are checked here first (the host checks again).
 */
import { instantBack } from '../../features/navigation/instantBack';
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';

import { useTheme } from '../../theme';
import { useTranslation, currentLocale } from '../../i18n';
import { signUp, handleProblem, emailProblem } from '../../services/server/cloud';
import { serverText } from '../../services/server/protocol';
import { Field, ErrorBox, ServerLine, enterApp, makeStyles } from './authKit';

export default function RegisterScreen({ navigation, route }) {
  const theme = useTheme();
  const dispatch = useDispatch();
  const t = useTranslation();
  const appLang = useSelector(st => st.ui.appLanguage) || currentLocale() || 'en';
  const s = useMemo(() => makeStyles(theme), [theme]);
  // Opened from inside the app (a guest): the app is already there — go back to it when done.
  const inApp = route?.name === 'CloudLogin' || route?.name === 'CloudRegister';
  const done = (displayName) => { enterApp(dispatch, { appLang, displayName, inApp }); if (inApp && navigation.canGoBack()) navigation.goBack(); };

  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState('');
  const [serverOpen, setServerOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const handleRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  // The words for what cloud.js finds wrong (literal keys, so they are translated).
  const handleText = (p) => ({
    empty: t('auth.cloud.handleEmpty', 'Choose a handle.'),
    short: t('auth.cloud.handleShort', 'A handle has at least 3 characters.'),
    long: t('auth.cloud.handleLong', 'A handle has at most 32 characters.'),
    chars: t('auth.cloud.handleChars', 'Letters, digits, dots, dashes and underscores only.'),
  })[p] || null;
  const emailText = (p) => ({
    empty: t('auth.cloud.emailEmpty', 'Add your email: codes and password resets go there.'),
    bad: t('auth.cloud.emailBad', 'That does not look like an email address.'),
  })[p] || null;

  const hp = handle ? handleProblem(handle) : null;
  const ep = (tried || email.includes('@')) && email ? emailProblem(email) : null;
  const pwShort = password.length > 0 && password.length < 8;
  const handleHint = hp ? handleText(hp) : t('auth.cloud.handleHint', 'People find and mention you as @handle. 3–32 letters, digits, dots, dashes or underscores.');
  const emailHint = ep ? emailText(ep) : t('auth.cloud.emailHint', 'For codes and password resets. Never shown to other people.');

  const submit = async () => {
    setTried(true);
    const problem = handleText(handleProblem(handle)) || emailText(emailProblem(email));
    if (problem) { setError(problem); return; }
    if (password.length < 8) { setError(t('auth.cloud.passwordShort', 'A password needs at least 8 characters.')); return; }
    setError(null);
    setLoading(true);
    try {
      const { account } = await signUp({ handle, displayName: displayName || handle, email, password, url: server || undefined });
      done(account?.displayName || displayName || handle);
    } catch (e) {
      setError(serverText(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={s.container}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <Pressable style={s.back} onPress={() => instantBack(navigation)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.back', 'Back')}>
              <Feather name="arrow-left" size={22} color={theme.colors.textSecondary} />
            </Pressable>

            <Text style={s.title}>{t('auth.register.title', 'Create your account')}</Text>
            <Text style={s.subtitle}>{t('auth.cloud.registerSubtitle', 'Your rooms, servers and Library on every device — and people can find you by your handle.')}</Text>

            <ErrorBox s={s} theme={theme} text={error} />

            <View style={s.fields}>
              <Field s={s} theme={theme} label={t('auth.cloud.nameLabel', 'Your name')} icon="user" value={displayName} onChangeText={setDisplayName}
                placeholder={t('auth.cloud.namePlaceholder', 'How people see you')} returnKeyType="next" onSubmitEditing={() => handleRef.current?.focus()} maxLength={60} />
              <Field ref={handleRef} s={s} theme={theme} label={t('auth.cloud.handleLabel', 'Handle')} icon="at-sign" value={handle}
                onChangeText={v => setHandle(v.replace(/\s/g, '').toLowerCase())} autoCapitalize="none" placeholder={t('auth.cloud.handlePlaceholder', 'your.handle')}
                hint={handleHint}
                hintBad={!!hp} returnKeyType="next" onSubmitEditing={() => emailRef.current?.focus()} maxLength={33} />
              <Field ref={emailRef} s={s} theme={theme} label={t('auth.cloud.emailLabel', 'Email')} icon="mail" value={email} onChangeText={setEmail}
                autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com"
                hint={emailHint}
                hintBad={!!ep} returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} />
              <Field ref={passwordRef} s={s} theme={theme} label={t('auth.cloud.passwordLabel', 'Password')} icon="lock" value={password} onChangeText={setPassword}
                secure placeholder="••••••••" hint={t('auth.cloud.passwordHint', 'At least 8 characters.')} hintBad={pwShort} returnKeyType="done" onSubmitEditing={submit} />
              <ServerLine s={s} theme={theme} t={t} server={server} setServer={setServer} open={serverOpen} setOpen={setServerOpen} />
            </View>

            <Pressable style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.88 }]} onPress={submit} disabled={loading} accessibilityRole="button">
              {loading ? <ActivityIndicator color={theme.colors.bgBase} /> : <Text style={s.btnPrimaryText}>{t('auth.register.submitButton', 'Create account')}</Text>}
            </Pressable>

            <Pressable onPress={() => navigation.navigate(inApp ? 'CloudLogin' : 'Login')}>
              <Text style={s.switchText}>
                {t('auth.register.hasAccount', 'Already have an account?')}{' '}
                <Text style={{ color: theme.colors.accent }}>{t('auth.register.signIn', 'Sign in')}</Text>
              </Text>
            </Pressable>
            <Text style={s.legal}>{t('auth.cloud.legal', 'By creating an account you agree to the Terms and the Privacy Policy at vexyline.com.')}</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
