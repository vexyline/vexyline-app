/**
 * The notice after a forward (R3): "Forwarded to <n> conversation(s)" with an
 * "Open room" button when it went to exactly one conversation, so the person
 * can follow it there.
 */
import { notify } from '../../ui/notifyStore';
import { openRoomById } from '../jobs/openJob';

export function notifyForwarded(result, { navigation, store, tr }) {
  const posted = result?.posted || [];
  if (!posted.length) {
    notify({ kind: 'ok', icon: 'share', text: tr('notify.forwardedAccess', 'Shared with the assistant') });
    return;
  }
  const one = posted.length === 1 ? posted[0] : null;
  notify({
    kind: 'ok', icon: 'corner-up-right',
    text: one ? tr('notify.forwardedOne', 'Forwarded') : tr('notify.forwardedMany', 'Forwarded to {{n}} conversations', { n: posted.length }),
    actions: one ? [{ label: tr('notify.openRoom', 'Open room'), run: () => openRoomById(navigation, store, one) }] : undefined,
  });
}
