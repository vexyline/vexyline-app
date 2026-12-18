/**
 * THE TRAY MENU IN THE APP'S LANGUAGE (round 131 — desktop/src-tauri/src/tray.rs makes the icon).
 * The native menu starts in English; the app sends its words once it knows its language, and again
 * when the language changes in Settings.
 */
import { invoke } from '../../platform/desktop';
import { t as tx, setLocale } from '../../i18n';

/** The words the tray menu shows. */
export const trayTexts = () => ({
  show: tx('desktop.tray.show', 'Show Vexyline'),
  keep: tx('desktop.tray.keep', 'Keep running when closed'),
  quit: tx('desktop.tray.quit', 'Quit Vexyline'),
});

/** Send the words now and whenever the app's language changes. Returns the unsubscribe. */
export function followTrayLanguage(store) {
  let last;
  const send = () => {
    const lang = store.getState().ui?.appLanguage || null;
    if (lang === last) return;
    last = lang;
    if (lang) setLocale(lang);
    invoke('tray_texts', trayTexts()).catch(() => {});
  };
  send();
  return store.subscribe(send);
}
