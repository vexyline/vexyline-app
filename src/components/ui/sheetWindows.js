/**
 * How many sheet windows are closing right now. A dialog (its own native
 * window) that opens while a sheet's window is closing flickered, and on
 * Android two windows changing at once could crash the app — so dialogs wait
 * until no sheet is mid-close (ConfirmDialogService).
 */
let closing = 0;
const waiters = [];

export const sheetWindows = {
  closeStarted() { closing += 1; },
  closeEnded() {
    closing = Math.max(0, closing - 1);
    if (!closing) waiters.splice(0).forEach(fn => { try { fn(); } catch { /* ignore */ } });
  },
  /** Run fn once no sheet is closing (at most `cap` ms later). */
  whenSettled(fn, cap = 450) {
    if (!closing) { fn(); return; }
    let done = false;
    const go = () => { if (!done) { done = true; fn(); } };
    waiters.push(go);
    setTimeout(go, cap);
  },
};
