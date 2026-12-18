import { t as tx } from '../../i18n';
import React from 'react';
import { View, Text, StyleSheet, Pressable, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';

import { useTheme } from '../../theme';
import { setDefaultLanguages } from '../../store/slices/uiSlice';
import { LANGUAGES } from '../../constants/languages';

const POPULAR = ['en', 'es', 'fr', 'de', 'pt', 'ru', 'zh', 'ja', 'ko', 'ar', 'hi', 'it', 'tr', 'pl', 'uk', 'fa', 'he'];
const SORTED = [...LANGUAGES.filter(l => POPULAR.includes(l.code)), ...LANGUAGES.filter(l => !POPULAR.includes(l.code))];

export default function OnboardingScreen({ navigation }) {
  const theme = useTheme();
  const dispatch = useDispatch();
  const appLang = useSelector(s => s.ui.appLanguage) || 'en';
  const s = makeStyles(theme);

  const handleSelect = (code) => {
    // Source = app language, target = selected
    dispatch(setDefaultLanguages({ sourceLang: appLang, targetLang: code }));
    // setDefaultLanguages sets onboardingDone=true → RootNavigator flips to AppStack
  };

  const renderItem = ({ item }) => {
    const isAppLang = item.code === appLang;
    if (isAppLang) return null; // skip own language
    return (
      <Pressable
        style={({ pressed }) => [s.item, pressed && { backgroundColor: theme.colors.bgElevated }]}
        onPress={() => handleSelect(item.code)}
      >
        <Text style={s.flag}>{item.flag}</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.itemName}>{item.nativeName || item.name}</Text>
          {!!item.nativeName && item.nativeName !== item.name && (
            <Text style={s.itemSub}>{item.name}</Text>
          )}
        </View>
        <Feather name="chevron-right" size={15} color={theme.colors.textGhost} />
      </Pressable>
    );
  };

  return (
    <View style={s.container}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={s.header}>
          <Text style={s.title}>{tx('auth.ui.onboardingScreen.defaultTranslation', 'Default translation')}</Text>
          <Text style={s.subtitle}>{tx('auth.ui.onboardingScreen.whatLanguageDoYouUsually', 'What language do you usually want to translate to?')}</Text>
          <Text style={s.hint}>{tx('auth.ui.onboardingScreen.youCanChangeThisAnytime', 'You can change this anytime in Settings.')}</Text>
        </View>
        <FlatList
          data={SORTED}
          keyExtractor={item => item.code}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={s.sep} />}
        />
        <Pressable style={s.skipBtn} onPress={() => handleSelect(appLang === 'en' ? 'es' : 'en')}>
          <Text style={[s.skipTxt, { color: theme.colors.textGhost }]}>{tx('auth.ui.onboardingScreen.skip', 'Skip')}</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },
    header: { padding: 20, paddingBottom: 14, gap: 6 },
    title: { fontSize: 24, fontWeight: '700', color: theme.colors.textPrimary, letterSpacing: -0.3 },
    subtitle: { fontSize: 15, color: theme.colors.textSecondary, lineHeight: 21 },
    hint: { fontSize: 12, color: theme.colors.textGhost },
    item: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, gap: 14 },
    flag: { fontSize: 22, width: 30 },
    itemName: { fontSize: 15, fontWeight: '500', color: theme.colors.textPrimary },
    itemSub: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 1 },
    sep: { height: 0.5, backgroundColor: theme.colors.border, marginLeft: 64 },
    skipBtn: { padding: 18, alignItems: 'center' },
    skipTxt: { fontSize: 13 },
  });
}
