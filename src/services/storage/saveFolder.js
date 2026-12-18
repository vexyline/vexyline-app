/**
 * Where saved files go on Android (like Telegram's Downloads/Telegram): the
 * folder you chose once — the picker opens in Downloads, where you can make
 * "Vexyline" — is remembered and used for every Download after that.
 * Settings → Data and storage shows it and can change it. iOS saves through
 * the share sheet (Save to Files), so there is nothing to remember there.
 */
import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';

const FILE = 'save-folder.json';
const DOWNLOADS = 'content://com.android.externalstorage.documents/document/primary%3ADownload';

const read = () => {
  try {
    const f = new File(Paths.document, FILE);
    return f.exists ? JSON.parse(f.textSync()) : null;
  } catch { return null; }
};

const write = (v) => {
  try {
    const f = new File(Paths.document, FILE);
    if (!f.exists) f.create();
    f.write(JSON.stringify(v));
  } catch { /* not remembered: asked again next time */ }
};

/** → { uri, name } | null */
export const saveFolder = () => read();

export function forgetSaveFolder() {
  try { new File(Paths.document, FILE).delete(); } catch { /* none */ }
}

/** Ask for the folder (starting in Downloads) and remember it. → Directory | null */
export async function chooseSaveFolder() {
  if (Platform.OS !== 'android') return null;
  let dir = null;
  try { dir = await Directory.pickDirectoryAsync(DOWNLOADS); } catch { dir = null; }
  if (!dir) return null;
  const name = decodeURIComponent(String(dir.uri).split('%3A').pop() || dir.name || 'folder').replace(/%2F/gi, '/');
  write({ uri: dir.uri, name });
  return dir;
}

/** The remembered folder, still writable — or one chosen now. → Directory | null */
export async function folderForSaving() {
  const saved = read();
  if (saved?.uri) {
    try {
      const dir = new Directory(saved.uri);
      if (dir.exists !== false) return dir;
    } catch { /* permission gone: choose again */ }
  }
  return chooseSaveFolder();
}
