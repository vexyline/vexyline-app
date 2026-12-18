/**
 * BLOCKED USERS of a server (round 36 S11): who is banned (BAN), why and when;
 * Unban lets them come back (with an invite, or its #handle when open).
 */
import React, { useCallback, useState } from 'react';
import { View, Text } from 'react-native';
import { useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import { useT } from '../../i18n/useT';
import { useTheme } from '../../theme';
import SettingsPage from '../../components/settings/SettingsPage';
import { Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import Skeleton from '../../components/ui/Skeleton';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { listBans, unbanMember } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

export default function ServerBansScreen({ route }) {
  const t = useT();
  const theme = useTheme();
  const c = theme.colors;
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId)) || null;
  const [bans, setBans] = useState(null);
  const load = useCallback(() => { if (server) listBans(server).then(setBans).catch((e) => { setBans([]); notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); }); }, [server]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!server) return <SettingsPage title={t('servers.bans.title', 'Blocked users')} icon="slash"><Footnote>{t('servers.gone', 'This server is not here any more.')}</Footnote></SettingsPage>;
  const unban = (b) => ConfirmDialogService.show({
    title: t('servers.bans.unbanTitle', 'Unban {{name}}?', { name: b.displayName || `@${b.handle}` }),
    message: t('servers.bans.unbanBody', 'They can join again with an invite (or its #handle when the server is open).'),
    confirmLabel: t('servers.bans.unban', 'Unban'),
    onConfirm: async () => { try { await unbanMember(server, b.id); load(); } catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); } },
  });
  return (
    <SettingsPage title={t('servers.bans.title', 'Blocked users')} subtitle={server.name} icon="slash">
      <Card>
        {bans === null && <View style={{ padding: 8 }}><Skeleton.Rows rows={3} rowH={48} /></View>}
        {bans?.length === 0 && <Text style={{ padding: 16, color: c.textGhost, textAlign: 'center' }}>{t('servers.bans.none', 'Nobody is blocked.')}</Text>}
        {(bans || []).map(b => (
          <Row key={b.id} icon="slash" label={b.displayName || `@${b.handle || '?'}`}
            value={[b.handle ? `@${b.handle}` : null, b.reason, b.at ? new Date(b.at).toLocaleDateString() : null].filter(Boolean).join(' · ')}
            right={<Text onPress={() => unban(b)} style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>{t('servers.bans.unban', 'Unban')}</Text>} />
        ))}
      </Card>
      <Footnote>{t('servers.bans.note', 'Ban someone from their profile: ⋮ → Ban from the server.')}</Footnote>
    </SettingsPage>
  );
}
