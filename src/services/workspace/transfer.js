/**
 * Import and export for the Notebook (Notebook → Import & export).
 *
 *   importFiles({ dispatch, ... })   pick files: a .zip becomes a workspace
 *                                    (importZip — unpacked and mapped), a
 *                                    workflow Markdown becomes a workflow, any
 *                                    other supported file a document
 *   exportWorkspace(artifact)        the workspace's files as one .zip
 *   exportWorkflow(artifact)         the workflow as `<title>.workflow.md`
 *
 * Saving: on Android the user picks a folder (Storage Access Framework); on
 * iOS the share sheet offers "Save to Files". Nothing is uploaded anywhere.
 */
import { writeBase64 } from '../../utils/writeBase64';
import { Platform } from 'react-native';
import { downloadInBrowser } from '../media/webFiles';
import { shareFile } from '../media/shareFile';
import { folderForSaving, chooseSaveFolder, saveFolder } from '../storage/saveFolder';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { listFiles, readBase64 } from './storage';
import { importWorkspaceZip } from './importZip';
import { importDocument, importImage, importVideo, importAudio, isAudioFile, importModel } from '../documents/importDocument';
import { isModelFile } from '../model3d/scene';
import { SUPPORTED_MIME, formatOf } from '../documents/extract';
import { parseWorkflow } from '../workflows/workflow';
import { addArtifact } from '../../store/slices/notebookSlice';
import { generateLocalId } from '../../utils/guestId';
import { bytesToBase64 } from '../../utils/wav';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(256);
for (let i = 0; i < B64.length; i++) LOOKUP[B64.charCodeAt(i)] = i;
export function base64ToBytes(b64) {
  const s = String(b64 || '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const n = (LOOKUP[s.charCodeAt(i)] << 18) | (LOOKUP[s.charCodeAt(i + 1)] << 12) | (LOOKUP[s.charCodeAt(i + 2)] << 6) | LOOKUP[s.charCodeAt(i + 3)];
    out[o++] = (n >> 16) & 255;
    if (i + 2 < s.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < s.length) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}

const safeName = (s) => String(s || 'export').replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'export';
/** A workflow file: has a title and at least one step (workflow.js format). */
export const isWorkflowMarkdown = (text) => { try { return parseWorkflow(text).steps.length > 0 && /^#\s+\S/m.test(text); } catch { return false; } };

/** Save bytes where the user chooses. → { ok, where } | { ok: false, reason } */
/**
 * A file already on disk → the save folder (Android) or the share sheet, copied in pieces
 * (round 55): a dataset ZIP never passes through memory as base64.
 */
export async function saveFileExport(uri, name, mime) {
  const src = new File(uri);
  if (!src.exists) return { ok: false, reason: 'missing' };
  if (Platform.OS === 'android') {
    let dir = await folderForSaving();
    if (!dir) return { ok: false, reason: 'cancelled' };
    let f;
    try { f = dir.createFile(name, mime); }
    catch { dir = await chooseSaveFolder(); if (!dir) return { ok: false, reason: 'cancelled' }; f = dir.createFile(name, mime); }
    const r = src.open(); const w = f.open();
    try { for (let left = src.size || 0; left > 0;) { const b = r.readBytes(Math.min(196608, left)); if (!b.length) break; w.writeBytes(b); left -= b.length; } }
    finally { try { r.close(); } catch { /* */ } try { w.close(); } catch { /* */ } }
    return { ok: true, where: `${saveFolder()?.name || ''}/${name}` };
  }
  const res = await shareFile(src.uri, { mimeType: mime || 'application/octet-stream', title: name }).catch(() => null);
  return res === null ? { ok: false, reason: 'cancelled' } : { ok: true, where: name };
}

export async function saveExport(name, bytes, mime) {
  // Already base64 (a file read as it is): not decoded and encoded again — a video took seconds.
  const b64 = typeof bytes === 'string' ? bytes : bytesToBase64(bytes);
  if (Platform.OS === 'android') {
    // The folder chosen once (Downloads/Vexyline, say) — asked only the first time.
    let dir = await folderForSaving();
    if (!dir) return { ok: false, reason: 'cancelled' };
    let f;
    try { f = dir.createFile(name, mime); }
    catch {
      // The folder was removed or its permission revoked: choose again, once.
      dir = await chooseSaveFolder();
      if (!dir) return { ok: false, reason: 'cancelled' };
      f = dir.createFile(name, mime);
    }
    writeBase64(f, b64);
    return { ok: true, where: `${saveFolder()?.name || ''}/${name}` };
  }
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  writeBase64(f, b64);
  // The web app (round 77): saved by the browser, not shared.
  if (Platform.OS === 'web') {
    const ok = await downloadInBrowser(f.uri, { mimeType: mime || 'application/octet-stream', title: name }).catch(() => false);
    return ok ? { ok: true, where: name } : { ok: false, reason: 'failed' };
  }
  const r = await shareFile(f.uri, { mimeType: mime || 'application/octet-stream', title: name }).catch(() => null);
  return r === null ? { ok: false, reason: 'cancelled' } : { ok: true, where: name };
}

/** All of a workspace's files in one zip (the same layout an import reads back). */
export async function exportWorkspace(artifact) {
  const id = artifact.workspaceId;
  const files = listFiles(id);
  if (!files.length) return { ok: false, reason: 'empty' };
  const entries = {};
  for (const f of files) {
    const b64 = await readBase64(id, f.path);
    if (b64 != null) entries[`${safeName(artifact.title)}/${f.path}`] = base64ToBytes(b64);
  }
  const zip = zipSync(entries, { level: 6 });
  const r = await saveExport(`${safeName(artifact.title)}.zip`, zip, 'application/zip');
  return { ...r, files: files.length, bytes: zip.length };
}

export function exportWorkflow(artifact) {
  return saveExport(`${safeName(artifact.title)}.workflow.md`, strToU8(String(artifact.content || '')), 'text/markdown');
}

/**
 * Pick and import. Each file goes where it belongs; the Notebook shows the
 * result (imports run as jobs with progress). → { workspaces, workflows, documents, skipped }
 */
export async function importFiles({ dispatch, userId = null, displayName = null, folderId = null }) {
  const r = await DocumentPicker.getDocumentAsync({
    type: [...SUPPORTED_MIME, 'application/zip', 'application/x-zip-compressed', 'text/markdown', 'text/x-markdown', 'text/plain', 'text/csv', 'video/*', 'image/*', 'audio/*', 'model/*', 'application/sla', 'application/octet-stream'],
    copyToCacheDirectory: true,
    multiple: true,
  });
  const done = { workspaces: 0, workflows: 0, documents: 0, skipped: [] };
  if (r.canceled) return done;
  for (const asset of r.assets || []) {
    const name = asset.name || '';
    if (/\.zip$/i.test(name) || /zip/.test(asset.mimeType || '')) {
      // An export of workflows (exportMany: workflows/<title>.workflow.md)
      // comes back as workflow entries, not as a workspace full of .md files.
      let rest = true;
      try {
        const bytes = new Uint8Array(await new File(asset.uri).arrayBuffer());
        const entries = unzipSync(bytes, { filter: f => /(^|\/)workflows\/[^/]+\.workflow\.md$/i.test(f.name) });
        const names = Object.keys(entries);
        for (const n of names) {
          const text = strFromU8(entries[n]);
          if (!isWorkflowMarkdown(text)) continue;
          const wf = parseWorkflow(text);
          dispatch(addArtifact({ id: generateLocalId(), type: 'workflow', title: wf.title.slice(0, 80), content: text, origin: 'import', createdAt: new Date().toISOString(), roomId: null, assistantId: null, ...(folderId ? { folderId } : {}) }));
          done.workflows += 1;
        }
        // Anything besides the workflows? Then it is (also) a project.
        let others = 0;
        unzipSync(bytes, { filter: (f) => { if (!f.name.endsWith('/') && !/(^|\/)workflows\//i.test(f.name)) others += 1; return false; } });
        rest = others > 0 || !names.length;
      } catch { rest = true; }
      if (rest) { importWorkspaceZip({ asset, dispatch, userId, displayName, folderId }); done.workspaces += 1; }
      continue;
    }
    if (/\.(md|markdown|txt)$/i.test(name)) {
      const text = await new File(asset.uri).text().catch(() => null);
      if (text && isWorkflowMarkdown(text)) {
        const wf = parseWorkflow(text);
        dispatch(addArtifact({ id: generateLocalId(), type: 'workflow', title: wf.title.slice(0, 80), content: text, origin: 'import', createdAt: new Date().toISOString(), roomId: null, assistantId: null, ...(folderId ? { folderId } : {}) }));
        done.workflows += 1;
        continue;
      }
    }
    // Videos and photos become their own entries (the Video / Image screens and filters).
    if (/^video\//.test(asset.mimeType || '') || /\.(mp4|mov|m4v|webm|3gp|mkv)$/i.test(name)) {
      importVideo({ asset: { ...asset, fileName: name }, dispatch, folderId });
      done.documents += 1;
      continue;
    }
    if (/^image\//.test(asset.mimeType || '') || /\.(jpe?g|png|webp|heic|gif)$/i.test(name)) {
      importImage({ asset: { ...asset, fileName: name }, dispatch, folderId });
      done.documents += 1;
      continue;
    }
    // 3D models (round 79) open in the 3D viewer.
    if (isModelFile({ ...asset, name })) {
      importModel({ asset: { ...asset, name }, dispatch, folderId });
      done.documents += 1;
      continue;
    }
    // Audio files (round 78: skipped before) become audio entries.
    if (isAudioFile({ ...asset, name })) {
      importAudio({ asset: { ...asset, name }, dispatch, folderId });
      done.documents += 1;
      continue;
    }
    // Every text format the reader knows (round 78: .csv, .tsv, .json, .log… were skipped).
    if (SUPPORTED_MIME.includes(asset.mimeType) || formatOf({ name, mime: asset.mimeType }) || /\.(html?)$/i.test(name)) {
      importDocument({ asset, dispatch, userId, displayName, folderId });
      done.documents += 1;
    } else done.skipped.push(name);
  }
  return done;
}

/** Several workspaces and workflows in ONE .zip: each workspace a folder, workflows as .workflow.md. */
export async function exportMany(artifacts) {
  const entries = {};
  for (const a of artifacts) {
    if (a.type === 'workflow') entries[`workflows/${safeName(a.title)}.workflow.md`] = strToU8(String(a.content || ''));
    else if (a.type === 'workspace' && a.workspaceId) {
      for (const f of listFiles(a.workspaceId)) {
        const b64 = await readBase64(a.workspaceId, f.path);
        if (b64 != null) entries[`${safeName(a.title)}/${f.path}`] = base64ToBytes(b64);
      }
    }
  }
  if (!Object.keys(entries).length) return { ok: false, reason: 'empty' };
  return saveExport(`Vexyline export ${new Date().toISOString().slice(0, 10)}.zip`, zipSync(entries, { level: 6 }), 'application/zip');
}
