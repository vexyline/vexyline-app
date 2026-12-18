/**
 * The actions on a server (community) that more than one screen offers.
 * Creating a server, a space and a room have their own screens since round
 * 35 (screens/servers, NewRoom with a server); inviting is the InviteSheet.
 * What is left: choosing the host, leaving. `t` is the caller's translator.
 */
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { leaveServer, deleteServer, forgetServer } from '../../services/server/serverSync';
import { statusOf } from '../../services/server/instances';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

const fail = (e) => notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) });

/** The host did not answer (offline, gone): not a refusal by the host. */
export const unreachable = (e) => !e?.key || /not connected|offline|timeout|network|timed out|unreachable/i.test(String(e?.message || e?.code || ''));

/**
 * Remove a server from this phone only (round 66) — when its host cannot be reached any more, so a
 * server that can never be left or deleted does not stay in the bar for ever.
 */
export function askForgetServer({ server, t, onDone }) {
  ConfirmDialogService.show({
    title: t('servers.forget.title', 'Remove {{name}} from this phone?', { name: server.name }),
    message: t('servers.forget.body', 'Its host cannot be reached, so it cannot be left or deleted there. This removes it, its rooms and its Library copies from this phone only. If the host comes back and you still belong, it appears again.'),
    confirmLabel: t('servers.forget.confirm', 'Remove from this phone'), destructive: true,
    onConfirm: () => { forgetServer(server); onDone?.(); },
  });
}
/** Leave / delete failed because the host is away → offer to remove it here. */
const failOrForget = (e, server, t, onDone) => (unreachable(e) ? askForgetServer({ server, t, onDone }) : fail(e));

/** The linked server to make a new server on: the only one, else the first connected. */
export function pickInstance(list) {
  if (!list?.length) return null;
  if (list.length === 1) return list[0];
  return list.find(x => statusOf(x.id).status === 'online') || list[0];
}

export function askLeaveServer({ server, t, onDone }) {
  ConfirmDialogService.show({
    title: t('servers.space.leaveTitle', 'Leave {{name}}?', { name: server.name }),
    message: t('servers.space.leaveBody', 'Its rooms disappear from this phone. You need a new invite to come back.'),
    confirmLabel: t('servers.space.leave', 'Leave'), destructive: true,
    onConfirm: async () => { try { await leaveServer(server); onDone?.(); } catch (e) { failOrForget(e, server, t, onDone); } },
  });
}

/**
 * Delete a server (round 44 D1) — its owner, typing its name to confirm. It is
 * deactivated at once for everyone; the host removes its data later.
 */
export function askDeleteServer({ server, t, onDone }) {
  ConfirmDialogService.show({
    title: t('servers.delete.title', 'Delete {{name}}?', { name: server.name }),
    message: t('servers.delete.body', 'Everyone loses its rooms, Library and assistants at once, and its #handle is free again. Type its name to confirm.'),
    input: { placeholder: server.name, mustMatch: server.name, maxLength: 80 },
    confirmLabel: t('servers.delete.confirm', 'Delete server'), destructive: true,
    onConfirm: async (typed) => { try { await deleteServer(server, typed); onDone?.(); } catch (e) { failOrForget(e, server, t, onDone); } },
  });
}

/** Delete a space (round 48): its name typed to confirm; its rooms stay in the server. */
export function askDeleteSpace({ server, space, t, onDone }) {
  // eslint-disable-next-line global-require
  const { deleteSpace } = require('../../services/server/serverSync');
  ConfirmDialogService.show({
    title: t('servers.spaces.deleteTitle', 'Delete the space {{name}}?', { name: space.name }),
    message: t('servers.spaces.deleteTyped', 'Its rooms stay in the server, outside any space. Type its name to confirm.'),
    input: { placeholder: space.name, mustMatch: space.name, maxLength: 80 },
    confirmLabel: t('servers.spaces.deleteConfirm', 'Delete space'), destructive: true,
    onConfirm: async () => { try { await deleteSpace(server, space.id); onDone?.(); } catch (e) { fail(e); } },
  });
}
