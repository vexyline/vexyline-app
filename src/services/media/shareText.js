/**
 * Share TEXT (an address, a link, a message) — round 125. React Native's Share on the web is
 * `navigator.share`, which desktop browsers (Chrome on Linux and Windows, Firefox) and the desktop app's
 * webview do not have, so "Share" did nothing there. Now: the system share sheet where there is one;
 * otherwise the text is copied and a notice says so, so the button always does something.
 *
 *   → 'shared' | 'cancelled' | 'copied' | 'failed'
 */
import { Share, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { notify } from '../../ui/notifyStore';
import { t } from '../../i18n';

export async function shareText(message, { title, url } = {}) {
  const text = String(message || url || '');
  if (!text) return 'failed';
  if (Platform.OS !== 'web') {
    try { const r = await Share.share({ message: text, title: title || undefined }); return r?.action === Share.dismissedAction ? 'cancelled' : 'shared'; } catch { return 'failed'; }
  }
  const nav = globalThis.navigator;
  const data = { text, ...(title ? { title } : {}) };
  if (nav?.share && (!nav.canShare || nav.canShare(data))) {
    try { await nav.share(data); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  try {
    await Clipboard.setStringAsync(text);
    notify({ kind: 'ok', icon: 'copy', text: t('share.copied', 'Copied — paste it wherever you want to share it'), detail: text.length > 160 ? `${text.slice(0, 160)}…` : text });
    return 'copied';
  } catch {
    notify({ kind: 'error', icon: 'alert-triangle', text: t('share.failed', 'Could not share or copy this') });
    return 'failed';
  }
}
