/**
 * BLOCKED PEOPLE (round 80) — Settings → Security and privacy → Blocked people. Everyone you
 * blocked, on every host; Unblock puts them back. Blocks are kept on your account (people.set),
 * so this list is the same on all your devices.
 */
import React from 'react';
import { View, Text } from 'react-native';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { usePeoplePrefs, unblock } from '../../features/people/peoplePrefs';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';

export default function BlockedScreen() {
  const t = useT();
  const c = useTheme().colors;
  const prefs = usePeoplePrefs();
  const list = Object.entries(prefs.blocked || {}).map(([key, v]) => ({ key, ...v })).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  const ask = (p) => ConfirmDialogService.show({
    title: t('people.unblockTitle', 'Unblock {{name}}?', { name: p.name || `@${p.handle || '…'}` }),
    message: t('people.unblockBody', 'They can write to you, invite you and call you again, as your rules in Accessibility allow.'),
    confirmLabel: t('people.unblock', 'Unblock'),
    onConfirm: () => unblock(p.key),
  });
  return (
    <SettingsPage title={t('settings.nav.blocked', 'Blocked people')} subtitle={t('settings.nav.blockedSub', 'On all your devices')} icon="slash">
      {list.length ? (
        <>
          <SectionHeader title={t('people.blockedCount', '{{n}} blocked', { n: list.length })} />
          <Card>
            {list.map(p => (
              <Row key={p.key} icon="user-x" label={p.name || (p.handle ? `@${p.handle}` : t('people.someone', 'Someone'))}
                value={p.handle && p.name ? `@${p.handle}` : null} onPress={() => ask(p)}
                right={<Text style={{ color: c.accent, fontWeight: '700' }}>{t('people.unblock', 'Unblock')}</Text>} />
            ))}
          </Card>
        </>
      ) : (
        <View style={{ paddingVertical: 28, alignItems: 'center' }}>
          <Text style={{ color: c.textGhost, fontSize: 14 }}>{t('people.noneBlocked', 'You have not blocked anyone.')}</Text>
        </View>
      )}
      <Footnote>{t('people.blockedNote', 'A blocked person cannot write to you, invite you or call you; their messages in shared rooms are hidden from you. They are not told. Block someone from their profile (tap their name or picture).')}</Footnote>
    </SettingsPage>
  );
}
