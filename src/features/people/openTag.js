/**
 * A #tag tapped in a message (round 36 S13): a SPACE of the room's server →
 * Rooms inside that server with the space open; a SERVER you are in → Rooms
 * inside it; a server you are not in (by its #handle on the room's host) →
 * its preview, and Join when it is open.
 */
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { lookupServer, joinByHandle } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import { tagOf } from './mentions';
import { navRef } from '../../navigation/navRef';

export function openTag(tag, { pools, navigation, t }) {
  const low = String(tag || '').toLowerCase();
  // Out of the room the ordinary way first (round 38 B5: jumping straight into
  // the tabs from a room left the Rooms screen frozen), then to the server / space.
  const goRooms = (params) => {
    const go = () => (navRef.isReady() ? navRef : navigation).navigate('Tabs', { screen: 'Home', params: { screen: 'HomeMain', params: { ...params, at: Date.now() } } });
    if (navigation.canGoBack?.()) {
      try { navigation.setOptions?.({ animation: 'none' }); } catch { /* not a native stack */ }
      navigation.goBack();
      setTimeout(go, 60);
    } else go();
  };
  const space = pools.server ? (pools.server.spaces || []).find(sp => tagOf(sp.name) === low) : null;
  if (space) { goRooms({ openServer: pools.server.id, openSpace: space.id }); return; }
  const mine = pools.tags.find(x => x.group === 'servers' && x.token.slice(1).toLowerCase() === low);
  if (mine) { goRooms({ openServer: mine.id.replace(/^server:/, '') }); return; }
  if (!pools.hostId) { notify({ kind: 'info', icon: 'hash', text: t('people.noSuchTag', 'No space or server called #{{tag}} here', { tag }) }); return; }
  lookupServer(pools.hostId, low).then((sv) => {
    ConfirmDialogService.show({
      title: `#${sv.handle} · ${sv.name}`,
      message: [sv.description, t('servers.join.members', '{{n}} member(s)', { n: sv.members })].filter(Boolean).join('\n\n')
        + (sv.open ? '' : `\n\n${t('servers.join.inviteOnly', 'Joined by invitation only — ask someone there for a link.')}`),
      confirmLabel: sv.open ? t('servers.join.join', 'Join') : t('common.ok', 'OK'),
      onConfirm: async () => {
        if (!sv.open) return;
        try { const s = await joinByHandle(pools.hostId, sv.handle); if (s) goRooms({ openServer: s.id }); } catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); }
      },
    });
  }).catch(() => notify({ kind: 'info', icon: 'hash', text: t('people.noSuchTag', 'No space or server called #{{tag}} here', { tag }) }));
}
