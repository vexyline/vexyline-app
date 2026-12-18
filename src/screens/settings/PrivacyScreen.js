/**
 * Privacy → Proxies. Route the app's requests through relays the user controls (the native proxy
 * section) and what happens when they fail. Mechanics and limits: services/network/proxy.js.
 * (Round 114: the old per-proxy editor's leftovers — state, handlers, styles — removed; nothing
 * showed them.)
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';

import SettingsPage from '../../components/settings/SettingsPage';
import NativeProxySection from '../../components/settings/NativeProxySection';
import { SectionHeader, Card, Footnote, Toggle } from '../../components/settings/SettingsPrimitives';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { setAllowDirect, setBypassLocal } from '../../store/slices/privacySlice';

function SwitchRow({ label, hint, value, onChange, theme }) {
  const c = theme.colors;
  return (
    <View style={st.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={[st.label, { color: c.textPrimary }]}>{label}</Text>
        {!!hint && <Text style={[st.hint, { color: c.textGhost }]}>{hint}</Text>}
      </View>
      <Toggle value={value} onValueChange={onChange} />
    </View>
  );
}

export default function PrivacyScreen() {
  const theme = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const { allowDirect, bypassLocal } = useSelector(st2 => st2.privacy);

  return (
    <SettingsPage title={t('settings.nav.proxies', 'Proxies')} subtitle={t('privacy.proxiesSubtitle', 'Route network requests through your own proxy')} icon="globe">
      <NativeProxySection theme={theme} t={t} />

      <SectionHeader title={t('privacy.behaviour', 'When proxies fail')} />
      <Card>
        <SwitchRow theme={theme} value={allowDirect} onChange={v => dispatch(setAllowDirect(v))}
          label={t('privacy.allowDirect', 'Connect directly if every proxy fails')}
          hint={allowDirect ? t('privacy.directOn', 'Requests still work, but your address is visible') : t('privacy.directOff', 'Requests stop instead of leaking your address')} />
        <SwitchRow theme={theme} value={bypassLocal} onChange={v => dispatch(setBypassLocal(v))}
          label={t('privacy.bypassLocal', "Don't proxy the local network")}
          hint={t('privacy.bypassHint', 'Ollama or LM Studio on your Wi-Fi stays direct')} />
      </Card>

      <Footnote>
        {t('privacy.proxyCoverage', 'Covered: model providers, web search, Wikipedia, reading pages. Not covered: downloading on-device models and live rooms, which use the phone\'s own networking.')}
      </Footnote>

    </SettingsPage>
  );
}

const st = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  label: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 12, marginTop: 2 },
});
