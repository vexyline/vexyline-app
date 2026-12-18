import { t as tx } from '../../i18n';
/**
 * TranslationSettingsScreen — the tiered translator, made visible.
 *
 * Translation has its own engine choice on purpose: the model that should
 * answer a question is rarely the model that should translate a sentence. A
 * small on-device model is usually the right translator (fast, offline, free)
 * even when chat is pointed at a hosted provider.
 *
 * The tier order is shown rather than configured as a free list: the order is
 * a property of the pipeline (exact → on-device → hosted), and what the user
 * actually decides is which tiers are allowed and who the hosted one is.
 */
import React, { useCallback, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, PickerSheet, Toggle, ChoiceLine } from '../../components/settings/SettingsPrimitives';
import { setRole } from '../../store/slices/connectionsSlice';
import {
  setTranslationTiers, setTranslationFormality, setTranslationDomain,
  setAutoDetectLang, setDefaultTranslationMode,
} from '../../store/slices/uiSlice';
import { APP_TRANSLATION_MODES } from '../../constants/roomSettings';
import { LOCAL_CONNECTION } from '../../services/llm/registry';
import { getPreset } from '../../services/llm/types';

const FORMALITY = ['auto', 'neutral', 'formal', 'informal'];
const DOMAIN = ['general', 'travel', 'medical', 'legal', 'technical'];

const LABELS = {
  get auto() { return tx('settings.translation.opt.auto', 'Automatic'); },
  get formal() { return tx('settings.translation.opt.formal', 'Formal'); },
  get informal() { return tx('settings.translation.opt.informal', 'Informal'); },
  get neutral() { return tx('settings.translation.opt.neutral', 'Neutral'); },
  get general() { return tx('settings.translation.opt.general', 'General'); },
  get technical() { return tx('settings.translation.opt.technical', 'Technical'); },
  get medical() { return tx('settings.translation.opt.medical', 'Medical'); },
  get legal() { return tx('settings.translation.opt.legal', 'Legal'); },
  get business() { return tx('settings.translation.opt.business', 'Business'); },
  get casual() { return tx('settings.translation.opt.casual', 'Casual'); },
  get literary() { return tx('settings.translation.opt.literary', 'Literary'); },
  get travel() { return tx('settings.translation.opt.travel', 'Travel'); },
};

export default function TranslationSettingsScreen() {
  const theme = useTheme();
  const t = useT();
  const dispatch = useDispatch();

  const connections = useSelector(s => s.connections.connections);
  const roleId = useSelector(s => s.connections.roles.translate);
  const tiers = useSelector(s => s.ui.translationTiers) || { cache: true, local: true, hosted: false };
  const translateRole = useSelector(s => s.connections?.roles?.translate);
  const formality = useSelector(s => s.ui.translationFormality);
  const domain = useSelector(s => s.ui.translationDomain);
  const autoDetect = useSelector(s => s.ui.autoDetectLang);
  const defaultMode = useSelector(s => s.ui.defaultTranslationMode);

  const [sheet, setSheet] = useState(false);
  const all = [LOCAL_CONNECTION, ...connections];
  const current = all.find(c => c.id === (roleId || 'local')) || LOCAL_CONNECTION;

  const toggleTier = useCallback((tier) => (value) => {
    // Hosted: an explicit off is remembered (hostedOff), so an assigned
    // provider doesn't switch it back on by itself.
    dispatch(setTranslationTiers(tier === 'hosted'
      ? { ...tiers, hosted: value, hostedOff: !value }
      : { ...tiers, [tier]: value }));
  }, [dispatch, tiers]);

  const pick = useCallback((item) => {
    dispatch(setRole({ role: 'translate', connectionId: item.id === 'local' ? null : item.id }));
    setSheet(false);
  }, [dispatch]);

  return (
    <SettingsPage
      title={t('settings.nav.translation', 'Translation')}
      subtitle={t('settings.translation.subtitle', 'Tried in order, first usable answer wins')}
    >
      <SectionHeader title={t('settings.translation.tiers', 'Engines')} />
      <Card>
        <Row
          icon="database"
          label={t('settings.translation.cache', 'Exact matches')}
          value={t('settings.translation.cacheHint', 'Already translated in this room')}
          right={<Toggle
            value={tiers.cache !== false}
            onValueChange={toggleTier('cache')}
            trackColor={{ false: theme.colors.bgElevated, true: theme.colors.accent }}
            thumbColor="#fff"
          />}
        />
        <Row
          icon="smartphone"
          label={t('settings.translation.onDevice', 'On this device')}
          value={t('settings.translation.onDeviceHint', 'Offline, free, honours register')}
          right={<Toggle
            value={tiers.local !== false}
            onValueChange={toggleTier('local')}
            trackColor={{ false: theme.colors.bgElevated, true: theme.colors.accent }}
            thumbColor="#fff"
          />}
        />
        <Row
          icon="cloud"
          label={t('settings.translation.hosted', 'Hosted provider')}
          value={current.label || getPreset(current.kind)?.label || current.kind}
          onPress={() => setSheet(true)}
          right={<Toggle
            value={tiers.hostedOff !== true && (tiers.hosted === true || (!!translateRole && translateRole !== 'local'))}
            onValueChange={toggleTier('hosted')}
            trackColor={{ false: theme.colors.bgElevated, true: theme.colors.accent }}
            thumbColor="#fff"
          />}
        />
      </Card>
      <Footnote>
        {t('settings.translation.tierNote',
          'A tier that returns nothing falls through to the next one. With every tier off, messages are shown untranslated rather than faked.')}
      </Footnote>

      <SectionHeader title={t('settings.translation.style', 'Style')} />
      <Card>
        {/* Each choice on its own line under its label, wrapping: squeezed into
            the row's right-hand slot they overflowed and were cut off. */}
        <ChoiceLine
          icon="user"
          first
          label={t('settings.translation.formality', 'Register')}
          options={FORMALITY}
          value={formality || 'auto'}
          onChange={(v) => dispatch(setTranslationFormality(v))}
          format={(v) => LABELS[v] || v}
        />
        <ChoiceLine
          icon="book-open"
          label={t('settings.translation.domain', 'Domain')}
          options={DOMAIN}
          value={domain || 'general'}
          onChange={(v) => dispatch(setTranslationDomain(v))}
          format={(v) => LABELS[v] || v}
        />
      </Card>

      <SectionHeader title={t('settings.translation.automatic', 'Translate automatically')} hint={t('settings.translation.automaticHint', 'Every message\'s language is detected; rooms without their own choice translate like this')} />
      <Card>
        <ChoiceLine
          icon="repeat"
          label={t('settings.translation.whatGets', 'What gets translated')}
          options={APP_TRANSLATION_MODES.map(m => m.id)}
          value={defaultMode || 'always'}
          onChange={(v) => dispatch(setDefaultTranslationMode(v))}
          format={(v) => ({ always: t('settings.translation.modeAlways', 'Everything'), incoming: t('settings.translation.modeIncoming', 'Incoming only'), off: t('settings.translation.modeOff', 'Off') }[v] || v)}
        />
      </Card>
      <Footnote>{t('settings.translation.perRoom', 'A room can choose its own: its settings → What gets translated.')}</Footnote>

      <SectionHeader title={t('settings.translation.detection', 'Language detection')} />
      <Card>
        <Row
          icon="globe"
          label={t('settings.translation.autoDetect', 'Detect language per message')}
          value={t('settings.translation.autoDetectHint',
            'Off only if your speech model is English-only and mis-detects')}
          right={<Toggle
            value={autoDetect !== false}
            onValueChange={(v) => dispatch(setAutoDetectLang(v))}
            trackColor={{ false: theme.colors.bgElevated, true: theme.colors.accent }}
            thumbColor="#fff"
          />}
        />
      </Card>
      <Footnote>
        {t('settings.translation.routeNote',
          'Per-room routes (this language goes to that one) live in each room’s settings, where you can see and remove them.')}
      </Footnote>


      {/* Where this page's data lives — at the bottom, like on Privacy. */}
      <SectionHeader title={t('settings.dataTitle', 'Your data')} />
      <Footnote>
        {t('settings.translation.dataNote', 'Translations are saved on this phone and reused, so the same sentence is never translated twice. With the phrasebook or the on-device model, nothing leaves the phone; with a provider, only the message being translated is sent — to the provider you chose.')}
      </Footnote>

      <PickerSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={t('settings.translation.pickHosted', 'Hosted translator')}
        data={all.map(c => ({
          id: c.id,
          label: c.label || getPreset(c.kind)?.label || c.kind,
          name: c.model || '',
        }))}
        selectedId={current.id}
        snapTo={0.5}
        renderMeta={(i) => i.name}
        onSelect={pick}
      />
    </SettingsPage>
  );
}
