/**
 * PICTURES BETWEEN THE LIBRARY, CONVERSATIONS AND PROJECTS (round 55) — natively, no download
 * and re-upload:
 *
 *   copyImagesToWorkspace(ids, wsId, { dir, captions })     Library → a project folder (+ <stem>.txt captions)
 *   importImagesFromWorkspace(wsId, paths, { folderId })    a project → the Library (captions paired by stem)
 *   exportImagesZip(ids, { name, captions, onlyApproved, workspace })   a ZIP into a project, streamed
 *
 * The ORIGINAL files are copied byte for byte (never re-encoded). Each copy keeps where it came
 * from: a project gets .vexyline/provenance.json (path → Library id, review, generation), so a
 * picture brought back is the SAME Library entry (no duplicate) — and a new entry made from a
 * project file records the project and path. Review states travel; approvals never change on
 * the way.
 */
import { File } from 'expo-file-system';
import { appGetState, appDispatchAction } from '../appState';
import { addArtifact, patchArtifact } from '../../store/slices/notebookSlice';
import { fileUriForWrite, fileUri, readFile, writeFile, listFiles, announceFile } from '../workspace/storage';
import { importDir } from '../documents/storage';
import { generateLocalId } from '../../utils/guestId';
import { reviewOf } from '../../features/notebook/review';
import { ZipWriter, handleReader } from '../../utils/zipStream';
import { sizeOf } from '../vision/imageForModel';

const PROV = '.vexyline/provenance.json';
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|bmp|heic)$/i;
const extOf = (a) => (/\.(\w{2,5})(\?|$)/.exec(a?.uri || '')?.[1] || (a?.mime === 'image/png' ? 'png' : 'jpg')).toLowerCase();

/** A file-system-safe stem from a title ("Olivia · smile 01" → "Olivia_smile_01"). Pure — tested. */
export function stemOf(title, fallback = 'image') {
  const s = String(title || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^[_.]+|[_.]+$/g, '').slice(0, 80);
  return s || fallback;
}

/** Unique stems for a list of pictures, in order ("a", "a-2"…). Pure — tested. */
export function stemsFor(list, taken = new Set()) {
  const used = new Set([...taken].map(x => x.toLowerCase()));
  return list.map((a) => {
    const base = a.fileStem || stemOf(a.title, a.id);
    let s = base;
    for (let i = 2; used.has(s.toLowerCase()); i++) s = `${base}-${i}`;
    used.add(s.toLowerCase());
    return s;
  });
}

/** Image files of a project and their same-stem .txt captions: [{ path, captionPath }]. Pure — tested. */
export function pairCaptions(paths) {
  const set = new Set(paths);
  return paths.filter(p => IMAGE_EXT.test(p)).map((p) => {
    const txt = p.replace(/\.[^./]+$/, '.txt');
    return { path: p, captionPath: set.has(txt) ? txt : null };
  });
}

async function readProvenance(wsId) {
  try { return JSON.parse(await readFile(wsId, PROV) || '{}') || {}; } catch { return {}; }
}
function writeProvenance(wsId, prov) { writeFile(wsId, PROV, JSON.stringify(prov, null, 1)); }

const artsById = () => new Map((appGetState().notebook?.artifacts || []).map(a => [a.id, a]));

/** Library → project. → { copied: [{ id, path, captionPath }], skipped: [{ id, why }] } */
export async function copyImagesToWorkspace(ids, wsId, { dir = 'images', captions = true } = {}) {
  const byId = artsById();
  const list = ids.map(id => byId.get(id)).filter(a => a?.type === 'image' && a.uri);
  const skipped = ids.filter(id => !list.some(a => a.id === id)).map(id => ({ id, why: byId.get(id) ? 'not a picture on this phone' : 'not found' }));
  const folder = String(dir || '').replace(/^\/+|\/+$/g, '');
  const existing = new Set(listFiles(wsId).map(f => f.path.replace(/\.[^./]+$/, '').split('/').pop()));
  const stems = stemsFor(list, existing);
  const prov = await readProvenance(wsId);
  const copied = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    const path = `${folder ? `${folder}/` : ''}${stems[i]}.${extOf(a)}`;
    const src = new File(a.uri);
    if (!src.exists) { skipped.push({ id: a.id, why: 'its file is missing on this phone' }); continue; }
    const dest = new File(fileUriForWrite(wsId, path));
    if (dest.exists) dest.delete();
    await Promise.resolve(src.copy(dest));   // native, byte for byte
    announceFile(wsId, path);
    let captionPath = null;
    if (captions && a.caption) {
      captionPath = path.replace(/\.[^./]+$/, '.txt');
      writeFile(wsId, captionPath, String(a.caption));
    }
    prov[path] = { libraryId: a.id, title: a.title || null, review: reviewOf(a), copiedAt: new Date().toISOString(), ...(a.generation ? { generation: { prompt: a.generation.prompt, model: a.generation.model, references: a.generation.references || [] } } : {}) };
    copied.push({ id: a.id, path, captionPath });
  }
  writeProvenance(wsId, prov);
  return { copied, skipped };
}

/** Project → Library. A picture that came from the Library is the same entry again (caption updated). */
export async function importImagesFromWorkspace(wsId, paths = null, { folderId = null, roomId = null } = {}) {
  const all = listFiles(wsId).map(f => f.path);
  const want = paths?.length ? new Set(paths.flatMap(p => (IMAGE_EXT.test(p) ? [p] : all.filter(x => x.startsWith(`${String(p).replace(/\/+$/, '')}/`))))) : null;
  const pairs = pairCaptions(all).filter(x => !want || want.has(x.path));
  const prov = await readProvenance(wsId);
  const byId = artsById();
  const added = [], linked = [];
  for (const { path, captionPath } of pairs) {
    const caption = captionPath ? String(await readFile(wsId, captionPath) || '').trim() : null;
    const known = prov[path]?.libraryId && byId.get(prov[path].libraryId);
    if (known) {
      if (caption != null && caption !== (known.caption || '')) appDispatchAction(patchArtifact({ id: known.id, caption }));
      linked.push({ id: known.id, path });
      continue;
    }
    const uri = fileUri(wsId, path);
    if (!uri) continue;
    const id = generateLocalId();
    const ext = path.split('.').pop().toLowerCase();
    const dest = new File(importDir(id), `original.${ext}`);
    if (dest.exists) dest.delete();
    await Promise.resolve(new File(uri).copy(dest));
    const dims = await sizeOf(dest.uri).catch(() => null);
    appDispatchAction(addArtifact({
      id, type: 'image', title: path.split('/').pop().replace(/\.[^.]+$/, ''), fileStem: path.split('/').pop().replace(/\.[^.]+$/, ''),
      createdAt: new Date().toISOString(), origin: 'workspace', roomId,
      uri: dest.uri, dirUri: importDir(id).uri, mime: ext === 'png' ? 'image/png' : 'image/jpeg', size: dest.size ?? null,
      width: dims?.w || null, height: dims?.h || null, ...(folderId ? { folderId } : {}), ...(caption ? { caption } : {}),
      provenance: { workspaceId: wsId, path, importedAt: new Date().toISOString() },
    }));
    prov[path] = { libraryId: id, importedAt: new Date().toISOString() };
    added.push({ id, path });
  }
  if (added.length) writeProvenance(wsId, prov);
  return { added, linked };
}

/**
 * Pictures as a ZIP, written in pieces into a project (round 55): <stem>.<ext> + <stem>.txt
 * captions + manifest.json (ids, review, generation). onlyApproved: just approved-for-dataset.
 * → { path, files, bytes, included, excluded }
 */
export async function exportImagesZip(ids, { workspaceId, path = null, name = 'images', captions = true, onlyApproved = false } = {}) {
  const byId = artsById();
  let list = ids.map(id => byId.get(id)).filter(a => a?.type === 'image' && a.uri);
  const excluded = [];
  if (onlyApproved) {
    for (const a of list) if (reviewOf(a) !== 'approved-for-dataset') excluded.push({ id: a.id, review: reviewOf(a) || 'unreviewed' });
    list = list.filter(a => reviewOf(a) === 'approved-for-dataset');
  }
  if (!list.length) return { path: null, files: 0, bytes: 0, included: [], excluded, empty: true };
  const zipPath = path || `exports/${stemOf(name, 'images')}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.zip`;
  const out = new File(fileUriForWrite(workspaceId, zipPath));
  if (out.exists) out.delete();
  out.create();
  const h = out.open();
  const z = new ZipWriter({ write: (b) => h.writeBytes(b) });
  const stems = stemsFor(list);
  const included = [];
  try {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const f = new File(a.uri);
      if (!f.exists) { excluded.push({ id: a.id, review: reviewOf(a), why: 'file missing' }); continue; }
      const fh = f.open();
      try { await z.addStream(z.unique(`${stems[i]}.${extOf(a)}`), handleReader(fh, f.size || 0)); } finally { try { fh.close(); } catch { /* */ } }
      if (captions && a.caption) await z.addText(z.unique(`${stems[i]}.txt`), a.caption);
      included.push({ id: a.id, file: `${stems[i]}.${extOf(a)}`, caption: captions && a.caption ? `${stems[i]}.txt` : null, title: a.title || null, review: reviewOf(a) || 'unreviewed', ...(a.generation ? { generation: { prompt: a.generation.prompt, model: a.generation.model, references: a.generation.references || [] } } : {}) });
    }
    await z.addText('manifest.json', JSON.stringify({ name, createdAt: new Date().toISOString(), onlyApproved, included, excluded }, null, 1));
    const r = z.finish();
    announceFile(workspaceId, zipPath);
    return { path: zipPath, files: r.files, bytes: r.bytes, included, excluded };
  } finally {
    try { h.close(); } catch { /* */ }
  }
}

/** A caption for a picture (paired as <stem>.txt in projects and ZIPs). */
export function setCaption(id, caption) {
  appDispatchAction(patchArtifact({ id, caption: String(caption ?? '').slice(0, 8000) }));
}
