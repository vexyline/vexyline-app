/**
 * ConfirmDialogService
 *
 * Imperative API — works exactly like `Alert.alert` but respects your theme.
 *
 * Usage anywhere in the app (no imports of hooks or context needed):
 *
 *   import ConfirmDialog from './ConfirmDialogService';
 *
 *   ConfirmDialog.show({
 *     title:        'Delete conversation?',
 *     message:      'This cannot be undone.',
 *     confirmLabel: 'Delete',
 *     destructive:  true,
 *     onConfirm:    () => deleteRoom(id),
 *   });
 */

import { sheetWindows } from './sheetWindows';

let _handler = null;

const ConfirmDialogService = {
  /**
   * Called once by <ConfirmDialogHost /> at app root.
   * Do not call this yourself.
   * @param {(opts: object | null) => void} handler
   */
  _register(handler) {
    _handler = handler;
  },

  /**
   * Show a confirmation dialog.
   *
   * @param {{
   *   title?:        string,
   *   message?:      string,
   *   confirmLabel?: string,
   *   cancelLabel?:  string,
   *   destructive?:  boolean,
   *   input?:        { placeholder?: string, initial?: string, maxLength?: number },
   *   onConfirm?:    (value) => void,   // the typed text with `input`, the checkbox's value with `checkbox`
   *   onCancel?:     () => void,
   * }} opts
   */
  show(opts) {
    if (!_handler) {
      console.warn('[ConfirmDialog] No host mounted. Add <ConfirmDialogHost /> to your app root.');
      return;
    }
    // After any closing sheet has gone (two windows at once flickered).
    sheetWindows.whenSettled(() => _handler?.(opts));
  },

  /** Dismiss programmatically (e.g. on screen unmount). */
  dismiss() {
    _handler?.(null);
  },
};

export default ConfirmDialogService;
