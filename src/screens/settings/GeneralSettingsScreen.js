/**
 * Everything that used to sit above the model section on the old Settings
 * screen: language defaults, mic mode, theme, app locale.
 *
 * The option lists are module scope. Built inside the component they rebuilt
 * ~100 objects on every render, including every render caused by toggling a
 * switch three rows away.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Alert, Platform, Dimensions } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';

import { useTheme, themes } from '../../theme';
import { useT } from '../../i18n/useT';
import { useTranslation, setLocale, APP_LOCALES } from '../../i18n';
import {
  setAppLanguage, setTheme, setDefaultLanguages, setAutoSpeakReplies, setDefaultTranscribeVoice, setCaptionsTranslate, setCallTranscriptInChat, setSttPhoneFirst } from '../../store/slices/uiSlice';
import { VOICE_INPUTS, voiceInputOf, setVoiceInput, voiceInputLabel, voiceInputHint } from '../../features/voice/voiceInput';
import { LANGUAGES, getLanguage } from '../../constants/languages';
import SettingsPage from '../../components/settings/SettingsPage';
import {
  SectionHeader, Card, Row, Footnote, PickerSheet, Toggle, ChoiceLine } from '../../components/settings/SettingsPrimitives';

const LANG_OPTIONS = LANGUAGES.map(l => ({
  id: l.code, label: l.nativeName || l.name, flag: l.flag, name: l.name,
}));
const APP_LOCALE_OPTIONS = APP_LOCALES.map(l => ({
  id: l.code, label: l.nativeName, name: l.name, flag: l.flag,
}));
const THEME_OPTIONS = Object.entries(themes).map(([id, th]) => ({
  id, label: th.name || id, accent: th.colors?.accent,
}));

// One screen, two pages: route.params.section 'conversation' (default) | 'appearance'.
export default function GeneralSettingsScreen({ route }) {
  const section = route?.params?.section === 'appearance' ? 'appearance' : 'conversation';
  const theme = useTheme();
  const dispatch = useDispatch();
  const t = useT();
  const tr = useTranslation();

  const autoSpeak = useSelector(st => st.ui.autoSpeakReplies);
  const phoneFirst = useSelector(st => st.ui.sttPhoneFirst !== false);
  const autoTranscribe = useSelector(st => !!st.ui.defaultTranscribeVoice);
  const voiceInput = useSelector(st => voiceInputOf(st.ui));
  const captionsTr = useSelector(st => st.ui.captionsTranslate !== false);
  const keepCallWords = useSelector(st => st.ui.callTranscriptInChat !== false);
  const activeTheme = useSelector(st => st.ui.activeTheme);
  const appLanguage = useSelector(st => st.ui.appLanguage);
  const defaultSourceLang = useSelector(st => st.ui.defaultSourceLang);
  const defaultTargetLang = useSelector(st => st.ui.defaultTargetLang);
  const autoDetectLang = useSelector(st => st.ui.autoDetectLang);

  const [sheet, setSheet] = useState(null);   // 'appLang'|'theme'|'source'|'target'
  // Round 181: the theme sheet as tall as its themes (up to 0.9 of the window) — at 0.4 five of the
  // eight showed and the rest needed a scroll (seen in the desktop app; on phones too).
  const themeSnap = Math.min(0.9, Math.max(0.4, (72 + THEME_OPTIONS.length * 59 + 48) / Dimensions.get('window').height));

  // Pickers are never rendered until one has been opened once; after that they
  // stay mounted so reopening is instant.
  const touched = useRef(false);
  if (sheet) touched.current = true;

  const currentAppLocale = useMemo(
    () => APP_LOCALES.find(l => l.code === appLanguage) || APP_LOCALES[0],
    [appLanguage],
  );
  const srcLang = getLanguage(defaultSourceLang);
  const tgtLang = getLanguage(defaultTargetLang);

  const closeSheet = useCallback(() => setSheet(null), []);

  const pickTheme = useCallback((i) => { dispatch(setTheme(i.id)); setSheet(null); }, [dispatch]);
  const pickAppLocale = useCallback((i) => {
    dispatch(setAppLanguage(i.id));
    // Round 120: to or from Arabic, a phone shows the new direction from its next start.
    if (setLocale(i.id)) Alert.alert(t('settings.rtlRestartTitle', 'Reopen Vexyline'), t('settings.rtlRestart', 'Close Vexyline and open it again to see it in the new direction.'));
    setSheet(null);
  }, [dispatch, t]);
  const pickLanguage = useCallback((i) => {
    dispatch(setDefaultLanguages(sheet === 'source'
      ? { sourceLang: i.id, targetLang: defaultTargetLang }
      : { sourceLang: defaultSourceLang, targetLang: i.id }));
    setSheet(null);
  }, [dispatch, sheet, defaultSourceLang, defaultTargetLang]);

  const renderFlag = useCallback((i) => <Text style={s.flag}>{i.flag}</Text>, []);
  const renderName = useCallback((i) => i.name, []);
  // Round 181: a ring in the border colour — Ink's near-black dot vanished on a dark sheet.
  const renderSwatch = useCallback((i) => (
    <View style={[s.swatch, { backgroundColor: i.accent || theme.colors.accent, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.borderStrong || theme.colors.border }]} />
  ), [theme]);

  return (
    <SettingsPage
      title={section === 'appearance' ? tr('settings.sections.appearance', 'Appearance') : t('settings.sections.conversation', 'Rooms')}
      subtitle={section === 'appearance' ? t('settings.appearance.subtitle', 'Theme and the language of the app') : t('settings.rooms.subtitle', 'Languages, voice and defaults for new rooms')}
      icon={section === 'appearance' ? 'droplet' : 'message-square'}>
      {section !== 'appearance' && (<>
      <SectionHeader
        title={t('settings.sections.conversation', 'Rooms')}
        hint={t('settings.sections.conversationHint', 'Defaults for new rooms')}
      />
      <Card>
        <Row
          icon="corner-up-right"
          label={t('settings.languages.source', 'I speak')}
          value={autoDetectLang
            ? t('settings.languages.autoValue', 'Detected per message')
            : `${srcLang?.flag || ''} ${srcLang?.nativeName || defaultSourceLang}`}
          onPress={autoDetectLang ? undefined : () => setSheet('source')}
          disabled={autoDetectLang}
        />
        <Row
          icon="corner-down-left"
          label={t('settings.languages.target', 'Translate to')}
          value={`${tgtLang?.flag || ''} ${tgtLang?.nativeName || defaultTargetLang}`}
          onPress={() => setSheet('target')}
        />
        {/* Round 96: one choice for how the mic listens (it was Mic mode + Hands-free, which could clash). */}
        <ChoiceLine icon="mic" label={tr('voice.input.label', 'Voice input')} options={VOICE_INPUTS} value={voiceInput}
          onChange={(m) => setVoiceInput(dispatch, m)} format={(m) => voiceInputLabel(tr, m)} />
        <Text style={{ fontSize: 12, lineHeight: 17, color: theme.colors.textGhost, paddingHorizontal: 14, paddingBottom: 10 }}>{voiceInputHint(tr, voiceInput)}</Text>
        {/* Round 177: voice mode hears through the phone's own recogniser first — words as you speak. */}
        {Platform.OS !== 'web' && (
          <Row
            icon="zap"
            label={tr('settings.sttPhone.label', 'Phone\'s own speech recognition')}
            value={phoneFirst
              ? tr('settings.sttPhone.on', 'Fastest: your words appear as you speak')
              : tr('settings.sttPhone.off', 'Off: your Speech to text provider, or the model in the app')}
            right={<Toggle value={phoneFirst} onValueChange={(v) => dispatch(setSttPhoneFirst(v))} />}
          />
        )}
        {/* Off by default: speaking every reply and translation aloud was
            on with no way to turn it off. */}
        <Row
          icon="volume-2"
          label={tr('settings.autoSpeak.label', 'Read messages aloud automatically')}
          value={tr('settings.autoSpeak.value', 'Assistant replies and translations')}
          right={<Toggle value={!!autoSpeak} onValueChange={(v) => dispatch(setAutoSpeakReplies(v))} />}
        />
        {/* Round 83: rooms that never chose follow this; a room can choose in its own settings. */}
        <Row
          icon="type"
          label={tr('settings.transcribeVoice.label', 'Transcribe voice messages')}
          value={tr('settings.transcribeVoice.value', 'New voice messages get their text by themselves')}
          right={<Toggle value={autoTranscribe} onValueChange={(v) => dispatch(setDefaultTranscribeVoice(v))} />}
        />
        <Row
          icon="type"
          label={tr('settings.captionsTranslate.label', 'Translate call captions')}
          value={tr('settings.captionsTranslate.value', 'Live captions in another language get a line in yours')}
          right={<Toggle value={captionsTr} onValueChange={(v) => dispatch(setCaptionsTranslate(v))} />}
        />
        <Row
          icon="mic"
          label={tr('settings.callTranscript.label', 'Keep the call\'s words in the chat')}
          value={tr('settings.callTranscript.value', 'With captions on, what you say is saved in the room as messages (a microphone marks them)')}
          right={<Toggle value={keepCallWords} onValueChange={(v) => dispatch(setCallTranscriptInChat(v))} />}
        />
      </Card>
      <Footnote>
        {t('settings.languages.detectNote',
          'A room decides where messages go, not where they come from — the language you speak is detected per message.')}
      </Footnote>
      </>)}

      {section === 'appearance' && (<>
      <SectionHeader title={t('settings.appearance.look', 'Look and language')} hint={t('settings.appearance.lookHint', 'How the app looks, and the language of its menus and buttons')} />
      <Card>
        <Row
          icon="droplet"
          iconColor={theme.colors.accent}
          label={tr('settings.theme.label', "Theme")}
          value={themes[activeTheme]?.name || activeTheme}
          onPress={() => setSheet('theme')}
        />
        <Row
          icon="globe"
          label={tr('settings.appLanguage', "App language")}
          value={`${currentAppLocale.flag} ${currentAppLocale.nativeName}`}
          onPress={() => setSheet('appLang')}
        />
      </Card>

      </>)}

      {touched.current && (
        <>
          <PickerSheet
            visible={sheet === 'appLang'}
            onClose={closeSheet}
            title={tr('settings.appLanguage', "App language")}
            data={APP_LOCALE_OPTIONS}
            selectedId={appLanguage || 'en'}
            renderLeading={renderFlag}
            renderMeta={renderName}
            onSelect={pickAppLocale}
          />
          <PickerSheet
            visible={sheet === 'theme'}
            onClose={closeSheet}
            title={tr('settings.theme.label', "Theme")}
            data={THEME_OPTIONS}
            selectedId={activeTheme}
            snapTo={themeSnap}
            renderLeading={renderSwatch}
            onSelect={pickTheme}
          />
          <PickerSheet
            visible={sheet === 'source' || sheet === 'target'}
            onClose={closeSheet}
            title={sheet === 'source'
              ? t('settings.languages.source', 'I speak')
              : t('settings.languages.target', 'Translate to')}
            subtitle={t('settings.languages.hint', 'Used when a room has no language set')}
            data={LANG_OPTIONS}
            selectedId={sheet === 'source' ? defaultSourceLang : defaultTargetLang}
            snapTo={0.7}
            renderLeading={renderFlag}
            renderMeta={renderName}
            onSelect={pickLanguage}
          />
        </>
      )}

    </SettingsPage>
  );
}

const s = StyleSheet.create({
  flag: { fontSize: 22 },
  swatch: { width: 22, height: 22, borderRadius: 11 },
});
