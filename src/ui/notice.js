/**
 * A short confirmation ("Saved", "Exported 17 workflows") as the app's own
 * notification pill (ui/notifyStore + components/ui/NotifyHost).
 */
import { notify } from './notifyStore';

/** A short message — now the app's own notification pill (ui/notifyStore), on both platforms. */
export function notice(text, opts = {}) {
  if (text) notify({ text: String(text), ...opts });
}

/** The usual message after saving (services/media/save.js results). */
export function savedNotice(r, tr) {
  if (!r) return;
  if (r.ok) notice(r.count > 1 ? tr('notebook.actions.savedN', 'Saved {{n}} photos to the gallery', { n: r.count }) : tr('notebook.actions.saved', 'Saved'), { kind: 'ok', detail: r.where ? tr('notify.savedWhere', 'Saved as {{where}}', { where: r.where }) : null });
  else if (r.reason === 'denied') notice(tr('notebook.actions.savePermission', 'Allow Vexyline to save photos in Settings to save to the gallery'), { kind: 'error' });
  else if (r.reason === 'cancelled') notice(tr('notify.notSaved', 'Not saved — no folder chosen'));
  else notice(tr('notify.saveFailed', 'Could not save'), { kind: 'error', detail: r.reason || null });
}
