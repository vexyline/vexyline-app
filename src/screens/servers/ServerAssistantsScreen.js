/**
 * A server's ASSISTANTS (round 36 S14) — their own settings screen (they were
 * a section of Members and invites):
 *
 *   default assistants   added to every new room in the server (MANAGE_SERVER)
 *   each assistant       who runs it, which Library folders it may use (all,
 *                        or only some — its owner or MANAGE_ASSISTANTS), remove
 *   +                    invite one of yours (the invite sheet's assistant view)
 *
 * Where this is going (providers, keys, budgets, usage) is in
 * docs/plans/server-assistants.md.
 */
import { prefetchServerAi } from '../../features/servers/useServerAi';
import { store } from '../../store';
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { useTheme } from '../../theme';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle } from '../../components/settings/SettingsPrimitives';
import { PillButton } from '../../components/chrome/BarKit';
import AssistantAvatar from '../../components/assistants/AssistantAvatar';
import InviteSheet from '../../components/servers/InviteSheet';
import { openAssistantSettings, assistantSettingsAccess } from '../../features/servers/openAssistantSettings';
import { can, useServerMembers, updateServerIdentity } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

const EMPTY = [];
const fail = (e) => notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) });

export default function ServerAssistantsScreen({ route, navigation }) {
  const t = useT();
  const theme = useTheme();
  const c = theme.colors;
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId)) || null;
  const me = useSelector(st => (st.instances?.list || []).find(x => x.id === server?.instanceId)?.accountId) || null;
  // Its providers, routing and MCP servers fetched AHEAD (round 43 S7): their
  // pages open knowing what is there (and how many skeleton rows to draw).
  useEffect(() => { if (server && can(server, 'MANAGE_ASSISTANTS')) prefetchServerAi(server); }, [server?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const members = useServerMembers(serverId);
  const [inviting, setInviting] = useState(false);
  if (!server) return <SettingsPage title={t('servers.assistants.title', 'Assistants')} icon="zap"><Footnote>{t('servers.gone', 'This server is not here any more.')}</Footnote></SettingsPage>;
  const list = server.assistants || EMPTY;
  const defaults = new Set(server.defaultAssistants || []);
  const manageServer = can(server, 'MANAGE_SERVER');
  const ownerName = (id) => (id === me ? t('servers.people.yourAssistant', 'Yours') : members.find(m => m.id === id)?.displayName || t('servers.people.someones', 'A member\'s'));
  const toggleDefault = (id, on) => {
    const next = new Set(defaults);
    if (on) next.add(id); else next.delete(id);
    updateServerIdentity(server, { defaultAssistants: [...next] }).catch(fail);
  };
  return (
    <SettingsPage
      title={t('servers.assistants.title', 'Assistants')}
      subtitle={server.name}
      icon="zap"
      right={can(server, 'ADD_ASSISTANTS') ? <PillButton theme={theme} icon="plus" label={t('servers.invite.assistant', 'Invite an assistant')} onPress={() => setInviting(true)} /> : null}
    >
      <SectionHeader title={t('servers.assistants.inServer', 'In this server')} hint={t('servers.assistants.inServerHint2', 'Members ask them with @Name. Each answers on its owner\'s phone — or on the host, even while phones sleep')} />
      <Card>
        {!list.length && <Row icon="zap" label={t('servers.people.noAssistants', 'No assistants yet')} value={can(server, 'ADD_ASSISTANTS') ? t('servers.assistants.addHint', 'Tap + to invite one of yours') : null} />}
        {list.map(a => (
          <Pressable key={a.id} onPress={() => openAssistantSettings(navigation, { server, assistantId: a.id, access: assistantSettingsAccess({ server, assistantId: a.id, contacts: store.getState().contacts?.contacts || [], userId: store.getState().auth?.user?.id || null }) })} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
            <AssistantAvatar icon={a.icon || 'zap'} color={a.color || c.llm} uri={a.avatarUri || (store.getState().contacts?.contacts || []).find(x => x.id === a.id)?.avatarUri || null} size={34} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{a.name}</Text>
              <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>
                {[ownerName(a.ownerId), a.answersOn === 'host' ? t('servers.assistants.onHost', 'answers on the host') : t('servers.assistants.onPhone', 'answers on its owner\'s phone'), Array.isArray(a.folders) ? t('servers.assistants.someFolders', '{{n}} folder(s) of the Library', { n: a.folders.length }) : t('servers.assistants.allLibrary', 'the whole Library'), defaults.has(a.id) ? t('servers.assistants.default', 'default') : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.textGhost} />
          </Pressable>
        ))}
      </Card>
      {!!list.length && (<>
        <SectionHeader title={t('servers.assistants.defaults', 'Default assistants')} hint={t('servers.assistants.defaultsHint', 'Added to every new room (spaces can add their own)')} />
        <Card>
          {list.map(a => (
            <Row key={a.id} icon="zap" iconColor={a.color || c.llm} label={a.name}
              right={<Toggle value={defaults.has(a.id)} disabled={!manageServer} onValueChange={(v) => toggleDefault(a.id, v)} accessibilityLabel={a.name} />} />
          ))}
        </Card>
      </>)}
      {can(server, 'MANAGE_ASSISTANTS') && (<>
        <SectionHeader title={t('settings.sections.ai', 'Intelligence')} hint={t('serverAi.sectionHint', 'What its assistants answer with, on the host')} />
        <Card>
          <Row icon="cpu" label={t('serverAi.providers', 'Providers')} onPress={() => navigation.navigate('ServerProviders', { serverId: server.id })} />
          <Row icon="shuffle" label={t('serverAi.routing', 'Routing')} onPress={() => navigation.navigate('ServerRouting', { serverId: server.id })} />
          <Row icon="server" label={t('settings.nav.mcp', 'MCP servers')} onPress={() => navigation.navigate('ServerMcp', { serverId: server.id })} />
        </Card>
      </>)}
      <Footnote>{t('servers.assistants.note3', 'In this server\'s rooms an assistant reads the server\'s Library (the folders allowed here) — never its owner\'s own Library. It answers with its owner\'s model, or with the server\'s providers (tap it → How it answers here).')}</Footnote>
      <InviteSheet server={server} visible={inviting} start="assistant" onClose={() => setInviting(false)} />
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 8 },
  pad: { paddingHorizontal: 20, paddingBottom: 30, gap: 10 },
  sub: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 4 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingVertical: 4 },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingRight: 10 },
  cta: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  danger: { flexDirection: 'row', gap: 8, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
