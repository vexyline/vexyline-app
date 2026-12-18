/**
 * An assistant's OWN files: a default workspace per assistant ("<name> —
 * files"), made the first time it needs one, where it creates files of any
 * kind (a .zip, a Word file, a CSV, a script…). A file is LINKED from the
 * chat (an attachment `{ type: 'file', workspaceId, path, name, size }`) —
 * not every file becomes a Notebook entry. Tap → the file inspector, with
 * Download and Share.
 *
 * Text files go through the workspace journal (history, undo); binary ones
 * (zip, docx, images…) are written as they are.
 */
import { File, Paths } from 'expo-file-system';
import { appGetState, appDispatchAction as appDispatch } from '../appState';
import { addArtifact } from '../../store/slices/notebookSlice';
import { ensureProject, ensureWorkspace } from '../../db/workspaces';
import { writeBase64, readBase64, listFiles } from '../workspace/storage';
import { writeTracked, newChangeSet } from '../workspace/journal';
import { base64ToBytes } from '../workspace/transfer';
import { bytesToBase64 } from '../../utils/wav';
import { docxFromMarkdown, zipEntries, mimeOfName } from './makeFiles';

const safeId = (s) => String(s || 'assistant').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48);
export const ownWorkspaceId = (assistantId) => `ws_files_${safeId(assistantId)}`;

/** The assistant's default workspace — made (record + Notebook entry) on first use. → { id, name, projectId } */
export async function ensureOwnWorkspace(assistant, { roomId = null } = {}) {
  const id = ownWorkspaceId(assistant?.id);
  const name = `${assistant?.name || 'Assistant'} — files`;
  const arts = appGetState().notebook?.artifacts || [];
  const existing = arts.find(a => a.type === 'workspace' && a.workspaceId === id);
  if (existing) return { id, name: existing.title, projectId: existing.projectId || `project_${id}` };
  const projectId = `project_${id}`;
  await ensureProject({ id: projectId, displayName: name });
  await ensureWorkspace({ id, projectId, displayName: name, rootKey: id });
  appDispatch(addArtifact({
    id: `art_${id}`, type: 'workspace', title: name, projectId, workspaceId: id, origin: 'assistant',
    createdAt: new Date().toISOString(), roomId: null, assistantId: assistant?.id || null,
    preview: 'Files this assistant made', content: `Files ${assistant?.name || 'the assistant'} made for you.`,
    ownFiles: true, ...(roomId ? { firstRoomId: roomId } : {}),
  }));
  return { id, name, projectId };
}

const cleanPath = (p) => String(p || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();

/** The size of a workspace file in bytes (0 when missing). */
export function fileSize(workspaceId, path) {
  try {
    const f = new File(Paths.document, 'workspaces', workspaceId, cleanPath(path));
    return f.exists ? (f.size ?? 0) : 0;
  } catch { return 0; }
}

/**
 * Make a file. kind:
 *   'text'   content as it is (any text format: .md .csv .json .py …)
 *   'docx'   content is Markdown → a Word file
 *   'zip'    files: [paths] (folders included with a trailing "/" or as a prefix) → one archive
 *   'base64' content_base64 → bytes (anything a script produced)
 * → { path, size, mime }
 */
export async function makeFile(workspaceId, { path, kind, content = '', base64 = null, files = [], title = '', actor = 'assistant', changeSet = null }) {
  const p = cleanPath(path);
  if (!p) throw new Error('A file needs a path, e.g. report.docx');
  if (kind === 'docx') {
    writeBase64(workspaceId, p, bytesToBase64(docxFromMarkdown(content, { title })));
  } else if (kind === 'zip') {
    const all = listFiles(workspaceId).map(f => f.path);
    const want = (files || []).map(cleanPath).filter(Boolean);
    const chosen = want.length
      ? all.filter(f => f !== p && want.some(w => f === w || f.startsWith(w.endsWith('/') ? w : `${w}/`)))
      : all.filter(f => f !== p && !/\.zip$/i.test(f));
    if (!chosen.length) throw new Error(`Nothing to put in the archive${want.length ? ` (no files match ${want.join(', ')})` : ''}.`);
    const entries = {};
    for (const f of chosen) {
      const b64 = await readBase64(workspaceId, f);
      if (b64 != null) entries[f] = base64ToBytes(b64);
    }
    writeBase64(workspaceId, p, bytesToBase64(zipEntries(entries)));
  } else if (kind === 'base64') {
    writeBase64(workspaceId, p, String(base64 || '').replace(/\s+/g, ''));
  } else {
    await writeTracked(workspaceId, p, String(content ?? ''), { changeSet: changeSet || newChangeSet(), label: `${actor}: files`, actor });
  }
  return { path: p, size: fileSize(workspaceId, p), mime: mimeOfName(p) };
}

/** Which kind a path asks for when the caller didn't say. */
export function kindFor(path, { hasBase64 = false } = {}) {
  if (hasBase64) return 'base64';
  if (/\.docx$/i.test(path)) return 'docx';
  if (/\.zip$/i.test(path)) return 'zip';
  return 'text';
}

/** The chat attachment for a workspace file. */
export function fileAttachment(workspaceId, path, { size = null } = {}) {
  const p = cleanPath(path);
  return { type: 'file', workspaceId, path: p, name: p.split('/').pop(), size: size ?? fileSize(workspaceId, p), mime: mimeOfName(p) };
}
