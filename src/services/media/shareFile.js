/**
 * Share a FILE (a photo, a recording, an export) to another app.
 *
 * React Native's Share only sends text on Android — `url` is iOS-only — so
 * sharing a photo to Telegram sent the file path as a message, not the photo.
 * expo-sharing hands the file itself to the system share sheet (a content
 * URI with the right type). Falls back to text sharing where it is missing.
 */
import { Share, Platform } from 'react-native';
import { shareInBrowser } from './webFiles';

let Sharing = null;
try {
  // eslint-disable-next-line global-require
  Sharing = require('expo-sharing');
} catch { Sharing = null; }

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', mov: 'video/quicktime', pdf: 'application/pdf', zip: 'application/zip', md: 'text/markdown', txt: 'text/plain' };

export const mimeOf = (uri = '') => MIME[(String(uri).split('?')[0].split('.').pop() || '').toLowerCase()] || undefined;

/** → true when the share sheet opened with the file. */
export async function shareFile(uri, { mimeType, title } = {}) {
  if (!uri) return false;
  // The web app (round 77): the file itself — the share sheet where there is one, else a download.
  if (Platform.OS === 'web') return (await shareInBrowser(uri, { mimeType: mimeType || mimeOf(uri), title }).catch(() => 'failed')) !== 'failed';
  try {
    if (Sharing?.isAvailableAsync && await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: mimeType || mimeOf(uri), dialogTitle: title || undefined });
      return true;
    }
  } catch { /* fall through to text */ }
  await Share.share({ url: uri, message: title || uri, title: title || undefined }).catch(() => {});
  return false;
}
