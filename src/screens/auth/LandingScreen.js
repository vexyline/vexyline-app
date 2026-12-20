import { t as tx, currentLocale } from '../../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';

import LogoLoader from '../../components/brand/LogoLoader';
import MatrixField from '../../components/brand/MatrixField';
import Glitch from '../../components/brand/Glitch';
import { PickerSheet } from '../../components/settings/SettingsPrimitives';
import { useTheme } from '../../theme';
import { setGuestMode } from '../../store/slices/authSlice';
import { setAppLanguage, setDefaultLanguages } from '../../store/slices/uiSlice';
import { generateGuestId } from '../../utils/guestId';
import { useTranslation, setLocale, APP_LOCALES } from '../../i18n';
import { LANGUAGES } from '../../constants/languages';
import { APP_NAME, APP_TAGLINE, TAGLINE_IS_OWN } from '../../constants/brand';


// Many matrix chars for full background effect


// Minimal language pill: the language's short code and a chevron, no box —
// it opens the app's own bottom-sheet picker (PickerSheet).
function LangSelector({ currentLang, onPress, theme }) {
  const lang = LANGUAGES.find(l => l.code === currentLang) || LANGUAGES[0];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={tx('auth.ui.landingScreen.appLanguageName', 'App language: {{name}}', { name: lang.name })}
      style={({ pressed }) => [{
        flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'center',
        paddingHorizontal: 10, paddingVertical: 6, opacity: pressed ? 0.6 : 1,
      }]}
    >
      <Feather name="globe" size={13} color={theme.colors.textGhost} />
      <Text style={{ fontSize: 13, fontWeight: '600', letterSpacing: 0.6, color: theme.colors.textSecondary }}>
        {String(lang.code).toUpperCase()}
      </Text>
      <Feather name="chevron-down" size={12} color={theme.colors.textGhost} />
    </Pressable>
  );
}

export default function LandingScreen({ navigation }) {
  const theme = useTheme();
  const dispatch = useDispatch();
  const t = useTranslation();

  // From the app's setting, not local state: choosing a language re-renders
  // the app from the root, which re-created this screen with 'en' (the pill
  // showed English while the app was already in the chosen language).
  const appLang = useSelector(st => st.ui.appLanguage) || currentLocale() || 'en';
  const [showLangPicker, setShowLangPicker] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(32)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, tension: 55, friction: 12, useNativeDriver: true }),
    ]).start();
    // Never left invisible (round 82): on an Android phone the page stayed at the word rain — no
    // logo, no buttons — when the fade did not run. Whatever happens, it is all there after 1.5 s.
    const sure = setTimeout(() => { fadeAnim.setValue(1); slideAnim.setValue(0); }, 1500);
    return () => clearTimeout(sure);
  }, []);

  const handleGuest = () => {
    // Set app language preference
    dispatch(setAppLanguage(appLang));
    setLocale(appLang);
    dispatch(setGuestMode({ guestId: generateGuestId(), displayName: 'Guest' }));
    // No separate "translate into" step: the default language is the app
    // language (changeable in Settings → Translation). setDefaultLanguages
    // also marks onboarding done, so the app opens straight away.
    dispatch(setDefaultLanguages({ sourceLang: appLang, targetLang: appLang }));
  };

  const handleSelectLang = (code) => {
    dispatch(setAppLanguage(code));
    if (setLocale(code)) Alert.alert(t('settings.rtlRestartTitle', 'Reopen Vexyline'), t('settings.rtlRestart', 'Close Vexyline and open it again to see it in the new direction.'));
    setShowLangPicker(false);
  };

  const s = makeStyles(theme);

  return (
    <View style={s.container}>
      {/* The glitch strips are gone (round 82, asked for): the word rain only. */}
      <MatrixField theme={theme} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* Language selector top right */}
        <View style={{ alignItems: 'flex-end', paddingHorizontal: 20, paddingTop: 8 }}>
          <LangSelector currentLang={appLang} onPress={() => setShowLangPicker(true)} theme={theme} />
        </View>

        {/* Center content */}
        <View style={s.center}>
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }], alignItems: 'center', gap: 16 }}>
            {/* The Vexyline mark, drawn in (themed; neutral on first launch). */}
            <Glitch strength={5}><LogoLoader size={112} theme={theme} /></Glitch>

            <Text style={s.appName}>{APP_NAME}</Text>
            <Text style={s.tagline}>{TAGLINE_IS_OWN ? APP_TAGLINE : t('about.tagline', 'People and AI assistants, working together.')}</Text>
          </Animated.View>
        </View>

        {/* Bottom CTAs */}
        <Animated.View style={[s.ctas, { opacity: fadeAnim }]}>
          <Pressable
            style={({ pressed }) => [s.btnPrimary, { backgroundColor: theme.colors.accent }, pressed && { opacity: 0.88 }]}
            onPress={handleGuest}
          >
            <Feather name="zap" size={18} color={theme.colors.bgBase} />
            <Text style={[s.btnPrimaryTxt, { color: theme.colors.bgBase }]}>{t('auth.landing.tryWithout', 'Try without account')}</Text>
          </Pressable>

          <View style={s.divRow}>
            <View style={[s.line, { backgroundColor: theme.colors.border }]} />
            <Text style={[s.divTxt, { color: theme.colors.textGhost }]}>{t('common.or', "or")}</Text>
            <View style={[s.line, { backgroundColor: theme.colors.border }]} />
          </View>

          <Pressable
            style={({ pressed }) => [s.btnSecondary, { borderColor: theme.colors.borderStrong }, pressed && { backgroundColor: theme.colors.bgElevated }]}
            onPress={() => navigation.navigate('Register')}
          >
            <Text style={[s.btnSecondaryTxt, { color: theme.colors.textPrimary }]}>{t('auth.landing.createAccount', "Create account")}</Text>
          </Pressable>

          <Pressable onPress={() => navigation.navigate('Login')}>
            <Text style={[s.loginLink, { color: theme.colors.textSecondary }]}>
              {t('auth.landing.alreadyHaveAccount', "Already have an account?")}{' '}
              <Text style={{ color: theme.colors.accent }}>{t('auth.landing.signIn', "Sign in")}</Text>
            </Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>

      {/* The app's own BottomSheet, INLINE (drawn in the screen, not a Modal):
          the same draggable sheet as everywhere else. The Modal host never
          appeared on this screen on some devices. */}
      <PickerSheet
        inline
        visible={showLangPicker}
        onClose={() => setShowLangPicker(false)}
        title={t('auth.landing.appLanguage', 'App language')}
        data={APP_LOCALES.map((l) => {
          const lang = LANGUAGES.find(x => x.code === l.code) || l;
          return { id: lang.code, label: `${lang.flag || ''}  ${lang.nativeName || lang.name}`.trim(), meta: lang.name };
        })}
        selectedId={appLang}
        renderMeta={i2 => i2.meta}
        onSelect={i2 => handleSelectLang(i2.id)}
      />
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    logoRing: { width: 88, height: 88, borderRadius: 44, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
    logoCore: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
    appName: { fontSize: 36, fontWeight: '800', color: theme.colors.textPrimary, letterSpacing: -1 },
    tagline: { fontSize: 15, color: theme.colors.textSecondary, textAlign: 'center', lineHeight: 22, maxWidth: 260 },
    ctas: { paddingHorizontal: 24, paddingBottom: 12, gap: 12 },
    btnPrimary: { borderRadius: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    btnPrimaryTxt: { fontSize: 16, fontWeight: '700' },
    divRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    line: { flex: 1, height: 0.5 },
    divTxt: { fontSize: 12 },
    btnSecondary: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', borderWidth: 1 },
    btnSecondaryTxt: { fontSize: 16, fontWeight: '600' },
    loginLink: { textAlign: 'center', fontSize: 14, paddingVertical: 4 },
  });
}
