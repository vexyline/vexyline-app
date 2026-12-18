/**
 * A SERVER'S AI SETTINGS. Its Providers, MCP servers and Routing are the
 * app's OWN screens with the server's id since round 41 (ProvidersScreen,
 * ConnectionEditorScreen, RolesScreen, McpServersScreen — data through
 * features/servers/useServerAi). What is left here: one assistant as the
 * server sees it.
 */
import { assistantSettingsAccess } from '../../features/servers/openAssistantSettings';
import React, { useEffect } from 'react';
import { useRoute } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import ServerAnswering from '../../components/servers/ServerAnswering';
import ServerAssistantAccess from '../../components/servers/ServerAssistantAccess';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { Footnote } from '../../components/settings/SettingsPrimitives';
import { can } from '../../services/server/serverSync';


// ── One assistant, as the server sees it ─────────────────────────────────
/**
 * "How it answers here" (round 39 S5). Yours: the assistant editor itself, on
 * its Model tab, with the server's part. Someone else's (you manage the
 * server's assistants): the server's part alone — its owner keeps the rest.
 */
export function ServerAssistantEditScreen({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const { serverId, assistantId } = useRoute().params || {};
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId) || null);
  // Round 132: "mine" = yours to edit (assistantSettingsAccess), not merely an assistant with the same id
  // on this device — the built-in Vexy put on your server sent this page to the editor, which sent it
  // back here (a built-in is not editable): the settings never opened, or the device's Vexy did.
  const userId = useSelector(st => st.auth?.user?.id || null);
  const mine = useSelector(st => assistantSettingsAccess({ server, assistantId, contacts: st.contacts?.contacts || [], userId }) === 'owner');
  const a = (server?.assistants || []).find(x => x.id === assistantId) || null;
  useEffect(() => {
    if (mine) { navigation.goBack(); setTimeout(() => navigation.navigate('AssistantEditor', { assistantId, serverId, tab: 'profile' }), 0); }
  }, [mine, navigation, assistantId, serverId]);
  if (!server || mine) return null;
  // Round 98: only those who manage the server's assistants (the host refuses the rest anyway).
  if (!can(server, 'MANAGE_ASSISTANTS')) {
    return (
      <SettingsPage title={a?.name || t('room.assistant', 'Assistant')} subtitle={server.name} icon="lock">
        <Footnote>{t('serverAi.noAccess', 'Only its owner and people who manage assistants in this server can change it.')}</Footnote>
      </SettingsPage>
    );
  }
  return (
    <SettingsPage title={a?.name || t('room.assistant', 'Assistant')} subtitle={t('serverAi.howHere', 'How it answers in {{server}}', { server: server.name })} icon="zap">
      {/* Its permissions here (round 42 A4/A5), then how it answers. */}
      <ServerAssistantAccess server={server} assistantId={assistantId} c={theme.colors} t={t} onRemoved={() => navigation.goBack()} />
      <ServerAnswering server={server} assistantId={assistantId} theme={theme} t={t} />
    </SettingsPage>
  );
}
