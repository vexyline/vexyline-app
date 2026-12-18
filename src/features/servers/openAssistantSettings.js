/**
 * An assistant's settings, from a server (round 42 A4): straight to the
 * assistant editor in that server's context (yours: every tab, Permissions =
 * the server's folders, Model = how it answers there); someone else's that
 * you manage: the server's page for it. No sheet in between.
 *
 * Round 98 ("make sure only those who have permissions can edit assistants on servers … public
 * assistants: users don't have access to settings"): who may open what is decided in ONE place —
 *   'owner'  — you made it (on this device; not one added from a server or from search): the editor
 *   'manage' — someone else's, and you may MANAGE_ASSISTANTS in this server: the server's part only
 *   null     — anyone else: no settings (the host refuses the changes too).
 */
import { can } from '../../services/server/serverSync';
import { canEditAssistant } from '../assistants/permissions';
import { notify } from '../../ui/notifyStore';
import { t as tx } from '../../i18n';

/** Pure — tested. */
export function assistantSettingsAccess({ server, assistantId, contacts = [], userId = null }) {
  if (!server || !assistantId) return null;
  const mine = contacts.find(x => x.id === assistantId && x.type === 'assistant');
  const own = !!mine && !mine.serverRef && mine.source !== 'installed' && !mine.isBuiltIn && canEditAssistant(mine, userId);
  if (own) return 'owner';
  return can(server, 'MANAGE_ASSISTANTS') ? 'manage' : null;
}

export function openAssistantSettings(navigation, { server, assistantId, mine, access, tab = 'profile' }) {   // its first tab, like everywhere (round 43 S8)
  const how = access !== undefined ? access : (mine ? 'owner' : can(server, 'MANAGE_ASSISTANTS') ? 'manage' : null);
  if (how === 'owner') navigation.navigate('AssistantEditor', { assistantId, serverId: server.id, tab });
  else if (how === 'manage') navigation.navigate('Settings', { screen: 'ServerAssistantEdit', params: { serverId: server.id, assistantId }, initial: false });
  else notify({ kind: 'info', icon: 'lock', text: tx('serverAi.noAccess', 'Only its owner and people who manage assistants in this server can change it.') });
}
