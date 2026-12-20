/**
 * Your Vexyline Cloud account (round 64 → 73): its page on vexyline.com and deleting it. Used by the
 * profile sheet's Cloud account — Settings no longer has a separate section for it.
 */
import { connectionOf, unlink } from '../../services/server/instances';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';

import { openWeb } from '../../utils/safeLink';
/** Delete the Vexyline Cloud account (round 64): the password, then the host removes it and this phone unlinks. */
export function askDeleteCloudAccount(entry, t) {
  ConfirmDialogService.show({
    title: t('cloudAccount.deleteTitle', 'Delete your account?'),
    message: t('cloudAccount.deleteBody', 'Your account on Vexyline Cloud is deleted for good: your projects and machines stop, your keys are erased, you leave every server, all your devices are signed out. What is only on this phone stays here. Write your password to confirm.'),
    input: { placeholder: t('auth.cloud.passwordLabel', 'Password'), secure: true, maxLength: 200 },
    confirmLabel: t('cloudAccount.deleteConfirm', 'Delete for good'),
    destructive: true,
    onConfirm: async (password) => {
      if (!password) return;
      try {
        await connectionOf(entry.id).request('account.delete', { password });
        await unlink(entry.id).catch(() => {});
        notify({ kind: 'ok', icon: 'check', text: t('cloudAccount.deleted', 'Your account was deleted') });
      } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); }
    },
  });
}

/**
 * Round 70: this account on vexyline.com (its account page: plan, credits, the self-hosted licence) —
 * a one-time link signs it in there, so nothing is typed again.
 */
export async function openCloudAccountOnWeb(entry, t) {
  try {
    const r = await connectionOf(entry.id).request('account.webLink', {});
    if (r?.url && !openWeb(r.url)) throw new Error('not a web address');
  } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || t('cloudAccount.webFailed', 'The website could not be opened') }); }
}

