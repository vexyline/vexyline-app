/**
 * ACCOUNT SETTINGS (round 95, asked for: "remake the Email and password button in the user info sheet
 * into Account settings — a settings-style page with the same header, with email, password and more
 * later … move Delete account into that page's list").
 *
 * One account on one host: its address (always shown hidden — the host only sends it masked) and
 * password, and for Vexyline Cloud its page on vexyline.com and deleting it.
 *   navigate('SettingsAccount', { instanceId })
 */
import React from 'react';
import { View } from 'react-native';
import { useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import AccountSecurity from '../../components/servers/AccountSecurity';
import { askDeleteCloudAccount, openCloudAccountOnWeb } from '../../features/cloud/cloudAccount';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

export default function AccountSettingsScreen({ route }) {
  const c = useTheme().colors;
  const t = useT();
  const list = useSelector(st => st.instances?.list || []);
  const h = list.find(i => i.id === route?.params?.instanceId) || list.find(i => i.mode === 'hosted') || null;
  const cloud = h?.mode === 'hosted';
  return (
    <SettingsPage title={t('account.title', 'Account settings')} icon="user"
      subtitle={h ? [cloud ? t('servers.cloud', 'Vexyline cloud') : (h.name || h.url), h.handle ? `@${h.handle}` : null].filter(Boolean).join(' · ') : null}>
      {!h ? <Footnote>{t('account.none', 'Sign in to Vexyline Cloud or link a host to have an account.')}</Footnote> : (
        <>
          <SectionHeader title={t('account.signIn', 'Email and password')} hint={t('security.rowHint', 'Your address (shown hidden) and your password')} />
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <AccountSecurity instanceId={h.id} c={c} t={t} />
          </View>
          {cloud && (
            <>
              <SectionHeader title={t('account.more', 'Your account')} />
              <Card>
                <Row icon="external-link" label={t('cloudAccount.web', 'Your account on vexyline.com')} value={t('cloudAccount.webHint', 'Signed in there with one tap — orders and the self-hosted licence')} onPress={() => openCloudAccountOnWeb(h, t)} />
                <Row icon="trash-2" danger label={t('cloudAccount.delete', 'Delete my account')} value={t('cloudAccount.deleteHint', 'Your account and its data on Vexyline Cloud')} onPress={() => askDeleteCloudAccount(h, t)} />
              </Card>
            </>
          )}
          <Footnote>{t('account.note', 'Your address is never shown in full in the app — only its first letters.')}</Footnote>
        </>
      )}
    </SettingsPage>
  );
}
