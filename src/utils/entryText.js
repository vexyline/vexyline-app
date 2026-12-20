/**
 * A Library entry's text (round 147). Most keep it in `content`; an imported document (a PDF, a Word
 * file, a .md …) keeps what was read out of it in a file of its own (`textUri`, importDocument.js).
 * Syncing to a host and sharing a link used `content` only — an imported document reached the host
 * and the link's page as "no content yet". Both read it through here now.
 */
import { File } from 'expo-file-system';
import { isLocalFile } from './localUri';

/** The text, or null when it has none (or its file is gone). */
export async function entryText(a) {
  if (typeof a?.content === 'string') return a.content;
  if (!a?.textUri || !isLocalFile(a.textUri)) return null;
  try {
    const f = new File(a.textUri);
    return f.exists ? await f.text() : null;
  } catch { return null; }
}

/** Does the entry's text live in a file of its own (not in `content`)? Pure — tested. */
export const textInFile = (a) => typeof a?.content !== 'string' && !!a?.textUri && isLocalFile(a.textUri);
