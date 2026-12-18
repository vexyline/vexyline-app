import { t as tx } from '../../../i18n';
/**
 * Photos in the Notebook, and what the user DREW on them — for work like:
 *
 *   "Send me 10 photos from Trip at a time"          → show_images (paging)
 *   (the user paints masks on them in the viewer)
 *   "Which ones did I mask? What did I mark here?"   → list_images, describe_marks
 *   "Blur the masked area — test on one first"       → apply_mask_effect (1 photo)
 *   "Good, now all of them"                          → apply_mask_effect (all masked)
 *
 * Everything runs on the phone (Skia); no machine needed. For effects the
 * phone can't do (inpainting…), send_to_machine copies photos with their
 * masks to a machine (injectors/runner).
 */
import { File, Paths } from 'expo-file-system';
import { appGetState, appDispatchAction } from '../../appState';
import { canAccess } from '../../../features/notebook/access';
import { describeMarks, marksLine } from '../../../features/notebook/maskInfo';
import { maskRegionsNative } from '../../core/native';
import { applyMaskEffect, renderMarked, EFFECTS } from '../../media/maskEffect';
import { importImage } from '../../documents/importDocument';
import { describeImages } from '../../vision/describe';
import { referenceFile } from '../../vision/imageForModel';
import { writeBase64 } from '../../../utils/writeBase64';
import { invoke, recordLine, CapabilityError } from '../../capabilities/registry';
import { setReview, reviewLine, reviewOf, ASSISTANT_MAY } from '../../../features/notebook/review';
import { copyImagesToWorkspace, importImagesFromWorkspace, exportImagesZip, setCaption } from '../../media/imageTransfer';
import { ensureOwnWorkspace, fileAttachment } from '../../files/assistantFiles';

/** A project by id or name (round 55). */
function workspaceOf(q) {
  const w = String(q || '').trim().toLowerCase();
  if (!w) return null;
  const list = (appGetState().notebook?.artifacts || []).filter(a => a.type === 'workspace' && a.workspaceId);
  return list.find(a => a.workspaceId.toLowerCase() === w || a.id.toLowerCase() === w) || list.find(a => String(a.title || '').trim().toLowerCase() === w) || null;
}
const workspaceNames = () => (appGetState().notebook?.artifacts || []).filter(a => a.type === 'workspace').slice(0, 20).map(a => `${a.title} (${a.workspaceId})`).join(', ') || 'none';
import { readBytes } from '../../documents/storage';

/** The room a photo came from (its host has it), else this room. */
const a0RoomId = (list, ctx) => list.find(a => a.roomId)?.roomId || ctx.roomId || null;
import { startJob } from '../../jobs/jobs';
import { generateLocalId } from '../../../utils/guestId';
import { patchArtifact, addArtifact } from '../../../store/slices/notebookSlice';
import { importDir } from '../../documents/storage';
import { imageConnection, generateImage, imageModelNames, MAX_REFERENCES } from '../../llm/imageGen';
import { imageSizeB64 } from '../../../utils/imageSize';

const MAX_SHOW = 10;
const MAX_BATCH = 200;
const all = () => appGetState().notebook?.artifacts || [];
const folders = () => appGetState().notebook?.folders || [];

// "send 10 more": where the last show_images stopped, per room and selection.
const cursors = new Map();

const ratioOf = (a) => (a.width && a.height ? a.width / a.height : 1);
const strokesOf = (a) => a.annotations?.strokes || [];
const isMasked = (a) => strokesOf(a).some(s => s.mask);
/** Mask summaries for a page of photos in ONE native call (null entries: computed in JS). */
async function maskPre(list) {
  const masked = list.filter(isMasked);
  const res = masked.length ? await maskRegionsNative(masked.map(a => ({ strokes: strokesOf(a).filter(s => s.mask), ratio: ratioOf(a) }))) : null;
  const by = new Map();
  if (res) masked.forEach((a, i) => by.set(a.id, res[i]));
  return (a) => by.get(a.id) || null;
}

/**
 * A Notebook folder by id, path ("Olivia / Ref", "Olivia/Ref") or
 * (case-insensitive) name. Pure over the folder list — tested.
 */
export function folderIn(list, nameOrId) {
  if (!nameOrId) return null;
  const raw = String(nameOrId).trim();
  const byId = list.find(f => f.id === raw);
  if (byId) return byId;
  const norm = (x) => String(x || '').trim().toLowerCase();
  // A path: walk it from the top (or from any folder of that first name).
  const parts = raw.split(/\s*[/>›]\s*/).map(norm).filter(Boolean);
  if (parts.length > 1) {
    let level = list.filter(f => norm(f.name) === parts[0]);
    for (const p of parts.slice(1)) {
      const ids = new Set(level.map(f => f.id));
      level = list.filter(f => ids.has(f.parentId) && norm(f.name) === p);
    }
    if (level[0]) return level[0];
  }
  const k = norm(raw);
  return list.find(f => norm(f.name) === k) || list.find(f => norm(f.name).includes(k)) || null;
}
export const folderOf = (nameOrId) => folderIn(folders(), nameOrId);

/** A folder and every folder inside it (round 51: "Olivia" held its photos in Olivia / Ref and Olivia / Dataset). Pure — tested. */
export function folderAndBelow(list, id) {
  const out = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const f of list) if (f.parentId && out.has(f.parentId) && !out.has(f.id)) { out.add(f.id); grew = true; }
  }
  return out;
}

/**
 * References that are NOT photos you can see, each named with why (round 52). Pure over the
 * Library and what this assistant may see — tested.
 */
export function referenceProblems(ids, ctx, all = null) {
  const arts = all || (appGetState().notebook?.artifacts || []);
  const visible = new Set((imagesFor(ctx, { ids }).list || []).map(a => a.id));
  return ids.filter(id => !visible.has(id)).map((id) => {
    const a = arts.find(x => x.id === id);
    if (!a) return `${id} was not found (not an id from list_images)`;
    if (a.type !== 'image') return `${id} is a ${a.type} entry ("${a.title || ''}"), not a photo`;
    return `${id} is a photo you may not use here`;
  });
}

/** "Olivia / Ref" — where a photo is, for the list. */
function folderPath(id) {
  const all = folders();
  const names = [];
  for (let f = all.find(x => x.id === id), n = 0; f && n < 8; f = all.find(x => x.id === f.parentId), n += 1) names.unshift(f.name);
  return names.join(' / ');
}

/** Image entries this assistant may see, in a stable order (oldest first, as imported). */
export function imagesFor(ctx, { folder = null, query = '', masked = 'any', ids = null } = {}) {
  const q = String(query || '').toLowerCase();
  const f = folder ? folderOf(folder) : null;
  if (folder && !f) return { error: `No folder called "${folder}". Folders: ${folders().map(x => folderPath(x.id)).join(', ') || 'none'}.` };
  const inside = f ? folderAndBelow(folders(), f.id) : null;
  const want = Array.isArray(ids) && ids.length ? new Set(ids) : null;
  const list = all()
    .filter(a => a.type === 'image' && a.uri)
    .filter(a => ctx.person || canAccess(a, { assistantId: ctx.assistant?.id, roomId: ctx.roomId }))   // a workflow runs as the person
    .filter(a => !want || want.has(a.id))
    .filter(a => !inside || inside.has(a.folderId))
    .filter(a => !q || String(a.title || '').toLowerCase().includes(q))
    .filter(a => (masked === 'only' ? isMasked(a) : masked === 'without' ? !isMasked(a) : true))
    .sort((x, y) => String(x.createdAt || '').localeCompare(String(y.createdAt || '')) || String(x.title || '').localeCompare(String(y.title || '')));
  return { list, folder: f };
}

async function saveImage({ b64, ext, title, folderId, roomId, assistantId, sourceId }) {
  const name = `${String(title).replace(/[^\p{L}\p{N}\p{M} ._-]+/gu, '_').slice(0, 80)}.${ext}`;
  const f = new File(Paths.cache, `effect_${generateLocalId()}.${ext}`);
  f.create();
  writeBase64(f, b64);
  const asset = { uri: f.uri, fileName: name, mimeType: ext === 'png' ? 'image/png' : 'image/jpeg', size: f.size, ...(imageSizeB64(b64) || {}) };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out saving the image')), 60000);
    importImage({
      asset, roomId, assistantId, folderId, dispatch: appDispatchAction,
      onSaved: (saved) => {
        clearTimeout(timer);
        // Where it came from: the photo and the mask it was made with.
        if (sourceId) appDispatchAction(patchArtifact({ id: saved.artifactId, derivedFrom: sourceId }));
        resolve(saved.artifactId);
      },
    });
  });
}

/**
 * A generated picture straight into the Library (round 53): written once into its entry's
 * folder and added at once — no copy through the cache, no import job, no 60 s race (under a
 * busy phone the race lost: the picture was saved but never reached the reply).
 * generation: { prompt, model, size, references } — kept on the entry, so the info sheet and
 * the assistants know what it is without looking at it.
 */
export function saveGenerated({ b64, ext, title, folderId, roomId, assistantId, generation }) {
  const id = generateLocalId();
  const f = new File(importDir(id), `original.${ext}`);
  if (f.exists) f.delete();
  f.create();
  const dims = imageSizeB64(b64) || {};
  writeBase64(f, b64);   // in pieces (round 54): one big write ran Java out of memory
  appDispatchAction(addArtifact({
    id, type: 'image', // Letters of every language stay (round 60): \w is ASCII only, so "Canción de otoño" lost its accents.
    title: String(title || 'Picture').replace(/[^\p{L}\p{N}\p{M} .,'()_¿¡!?&:-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Picture',
    createdAt: new Date().toISOString(), origin: 'generated', roomId, assistantId,
    uri: f.uri, dirUri: importDir(id).uri, mime: ext === 'png' ? 'image/png' : 'image/jpeg',
    width: dims.width || null, height: dims.height || null, size: f.size ?? null,
    ...(folderId ? { folderId } : {}),
    ...(generation?.references?.[0] ? { derivedFrom: generation.references[0] } : {}),
    generation: { ...generation, at: new Date().toISOString() },
    review: { state: 'candidate', by: generation?.by || 'assistant', at: new Date().toISOString(), history: [] },
    visionNote: `Generated (${generation?.model || 'image model'}): ${String(generation?.prompt || '').slice(0, 500)}`,
  }));
  return id;
}

/** "made by gpt-image-x from 2 reference(s): «prompt…»" — what list_images says of a generated photo. Pure — tested. */
export function generatedLine(a, chars = 400) {
  const g = a?.generation;
  if (!g?.prompt) return '';
  const p = String(g.prompt).replace(/\s+/g, ' ').trim();
  return `generated by ${g.model || 'an image model'}${g.references?.length ? ` from ${g.references.length} reference(s) [${g.references.join(', ')}]` : ''}: "${p.length > chars ? `${p.slice(0, chars)}…` : p}"`;
}

const ROLES = { identity: 'identity — keep this person\'s appearance', environment: 'environment — keep this place and its layout', pose: 'pose / composition — follow this framing', style: 'style — match this look' };

/** The manifest of pictures (round 54): only approved-for-dataset ones are included. Pure — tested. */
export function datasetManifest(list, folder = null) {
  const item = (a) => ({
    id: a.id, title: a.title || null, folderId: a.folderId || null, width: a.width || null, height: a.height || null,
    review: reviewOf(a) || 'unreviewed',
    ...(a.generation ? { generation: { prompt: a.generation.prompt, model: a.generation.model, references: a.generation.references || [], roles: a.generation.roles || [] } } : {}),
  });
  const included = list.filter(a => reviewOf(a) === 'approved-for-dataset').map(item);
  const excluded = list.filter(a => reviewOf(a) !== 'approved-for-dataset').map(item);
  return { folder, createdAt: new Date().toISOString(), rule: 'included = review approved-for-dataset, set by the person', included, excluded, counts: { included: included.length, excluded: excluded.length } };
}

/** References as given → [{ id, role }] ("id:role", { id, role } or a plain id). Pure — tested. */
export function normalizeReferences(list) {
  return (Array.isArray(list) ? list : []).map((x) => {
    if (x && typeof x === 'object') return { id: String(x.id || ''), role: ROLES[String(x.role || '').toLowerCase()] ? String(x.role).toLowerCase() : null };
    const [id, role] = String(x || '').split(':');
    const r = String(role || '').trim().toLowerCase();
    return { id: id.trim(), role: ROLES[r] ? r : null };
  }).filter(x => x.id);
}

/**
 * THE LAST PHOTOS OF THIS CONVERSATION (round 74), by when they were SENT here — not by when the
 * photo was made, and not by which room it was first saved from. A forwarded photo belongs to the room
 * it came from and is often older, so "the last n photos of this room" (Library photos with this
 * room's id, by creation) skipped it and took the picture the assistant had made before. Now: the
 * room's messages, newest first; photos people sent come before pictures assistants made (those are
 * used only when people sent none). → ids, oldest first. Pure — tested.
 */
export function recentPhotoIds(rows, n = 1) {
  const pick = (people) => {
    const out = [];
    for (const m of rows || []) {
      if (people && m.role === 'assistant') continue;
      for (const a of (m.attachments || []).slice().reverse()) {
        if (a?.type === 'image' && a.artifactId && !out.includes(a.artifactId)) out.push(a.artifactId);
        if (out.length >= n) return out;
      }
    }
    return out;
  };
  const ids = pick(true);
  return (ids.length ? ids : pick(false)).reverse();
}

/** This turn's messages, then the room's (newest first), each once. */
function conversationRows(ctx) {
  const seen = new Set();
  return [...(ctx.turnMessages || []).slice().reverse(), ...(ctx.recentRows || [])].filter(m => m && (!m.id || (!seen.has(m.id) && seen.add(m.id))));
}

/** The last n photos of this conversation that this assistant can see (else the old rule: this room's, by creation). */
function recentPhotos(ctx, n) {
  const ids = recentPhotoIds(conversationRows(ctx), n);
  if (ids.length) {
    const found = imagesFor(ctx, { ids }).list || [];
    const list = ids.map(id => found.find(a => a.id === id)).filter(Boolean);
    if (list.length) return list;
  }
  return (imagesFor(ctx, {}).list || []).filter(a => a.roomId && a.roomId === ctx.roomId).slice(-n);
}

/** The words that tell the model what each reference is for (round 54). Pure — tested. */
export function rolesPreamble(refs) {
  if (!refs.some(r => r.role)) return '';
  return `Reference images, in order: ${refs.map((r, i) => `${i + 1} (${r.role ? ROLES[r.role] : 'reference'})`).join('; ')}.\n\n`;
}

/**
 * The image-generation CAPABILITY (round 54) — what generate_image and a workflow's
 * "> capability: image-generation" step both run. Throws CapabilityError with a stable code;
 * creates NOTHING unless a picture came back.
 */
export async function runImageGeneration(inputs, ctx = {}) {
  const prompt = String(inputs.prompt || '').trim();
  if (!prompt) throw new CapabilityError('INVALID_INPUT', 'Describe the picture (prompt).');
  const size = { landscape: '1536x1024', portrait: '1024x1536' }[inputs.size] || (/^\d+x\d+$/.test(String(inputs.size || '')) ? inputs.size : '1024x1024');
  const wanted = normalizeReferences(inputs.references).slice(0, MAX_REFERENCES);
  let refs = [];
  if (wanted.length) {
    const bad = referenceProblems(wanted.map(r => r.id), ctx);
    if (bad.length) throw new CapabilityError('INVALID_REFERENCE_TYPE', `${bad.join('; ')}. Use image ids from list_images.`);
    const found = imagesFor(ctx, { ids: wanted.map(r => r.id) }).list || [];
    refs = wanted.map(w => ({ ...w, a: found.find(a => a.id === w.id) })).filter(x => x.a);
  } else if (inputs.recent_references) {
    const n = Math.max(1, Math.min(MAX_REFERENCES, parseInt(inputs.recent_references, 10) || 1));
    refs = recentPhotos(ctx, n).map(a => ({ id: a.id, role: null, a }));
    if (!refs.length) throw new CapabilityError('INVALID_REFERENCE_TYPE', 'No photos were sent in this room to use as references.');
  }
  // Where it goes, found BEFORE anything is made (a missing folder stops it).
  const dest = inputs.folder ? folderOf(inputs.folder) : null;
  if (inputs.folder && !dest) {
    const looksLikePath = /[\\/]|\.\w{1,5}$/.test(String(inputs.folder)) && !folders().some(f => folderPath(f.id).toLowerCase() === String(inputs.folder).toLowerCase());
    throw new CapabilityError('FOLDER_UNRESOLVED', `No Library folder "${inputs.folder}"${looksLikePath ? ' — that looks like a workspace file path; pictures go to Library folders (names like "Olivia / Dataset")' : ''}. Folders: ${folders().map(x => `${x.id} · ${folderPath(x.id)}`).join(', ') || 'none'}.`);
  }
  // Shrunk natively, as files (round 53) — fetched from the room's host when not on this phone.
  const files = [];
  for (const r of refs) {
    try {
      const f = await referenceFile(r.a, { roomId: r.a.roomId || ctx.roomId });
      files.push({ uri: f.uri, mime: f.mime, name: `${String(r.a.title || r.a.id).replace(/[^\p{L}\p{N}\p{M}._-]+/gu, '_').slice(0, 40)}.${f.mime === 'image/png' ? 'png' : 'jpg'}` });
    } catch (e) { throw new CapabilityError('INVALID_REFERENCE_TYPE', e?.detail || `${r.id} could not be read on this phone.`); }
  }
  let out = await generateImage(rolesPreamble(refs) + prompt, { size, refs: files, signal: ctx.signal, assistant: ctx.assistant || null, model: inputs.model || null });
  if (!out?.b64) throw new CapabilityError('PROVIDER_ERROR', 'The image model answered without a picture.');
  const model = out.model;
  const references = refs.map(r => ({ id: r.id, role: r.role }));
  // A picture that was paid for is ALWAYS kept (round 77): when it cannot go into the folder asked,
  // it goes to the top of the Library, and the reply says so.
  const saveArgs = {
    b64: out.b64, ext: out.ext, title: String(inputs.title || prompt).slice(0, 60),
    folderId: dest?.id || null, roomId: ctx.roomId || null, assistantId: ctx.assistant?.id || null,
    generation: { prompt: prompt.slice(0, 4000), model, size, references: references.map(r => r.id), roles: references.filter(r => r.role), requestId: ctx.requestId || null, by: ctx.workflow ? 'workflow' : 'assistant' },
  };
  let id;
  let savedAtTop = false;
  try { id = saveGenerated(saveArgs); } catch (e) {
    if (!saveArgs.folderId) throw new CapabilityError('SAVE_FAILED', `The picture was made but could not be saved: ${e?.message || e}`);
    id = saveGenerated({ ...saveArgs, folderId: null });
    savedAtTop = true;
  }
  out = null;   // the picture's base64 (megabytes) is on disk now — let it go
  ctx.attach?.([id]);
  return {
    model, provider: imageConnection(ctx.assistant)?.label || imageConnection(ctx.assistant)?.provider || null,
    inputs: { prompt, size, references, folder: dest?.id || null, title: inputs.title || null },
    outputs: [{ id, type: 'image', title: String(inputs.title || prompt).slice(0, 60), folderId: savedAtTop ? null : dest?.id || null, folderPath: savedAtTop || !dest ? null : folderPath(dest.id) }],
    ...(savedAtTop ? { note: `It could not go into "${folderPath(dest.id)}", so it was saved at the top of the Library.` } : {}),
  };
}

const DONE_WORD = { blur: 'blurred', pixelate: 'pixelated', blackout: 'blacked out', fill: 'filled' };

export default {
  id: 'images',
  applies: () => true,
  system: (ctx) => (ctx.toolsOffered
    ? (imageConnection(ctx.assistant) ? 'You can MAKE pictures: generate_image(prompt, size) — and from REFERENCE pictures (references: photo ids, or recent_references: the last n photos sent here) when the user wants their photo edited, a person / product / style kept, or several pictures combined. A picture OF, FROM or LIKE a photo in this conversation (sent, forwarded, or one you made) is ALWAYS generate_image with references: [its id] — never a description of the photo written into the prompt instead: the image model must get the picture itself. The conversation marks every picture where it was sent: [photo id], [forwarded photo id], [picture made: id]; "the last image" is the NEWEST of those marks, whoever sent it, and a photo the person just sent or forwarded comes before anything you made earlier. ' : '') + 'You CAN look at any photo you can list — never say you cannot see one: view_image(ids or recent: n, question) looks at Library photos and photos sent in this room (earlier messages too). Photos: list_images (by folder; masked or not; what the user drew), show_images puts N photos in your reply (continue with "more" — it remembers where it stopped), describe_marks says where the mask / drawings are (look: true also looks at the photo with them). apply_mask_effect blurs / pixelates / blacks out the masked area ON THE PHONE and saves new photos next to the originals — when asked to process many, offer to test ONE first (test_one: true), then run the rest. Never say you edited a photo unless the tool did. Generated photos carry the prompt and model they were made with (list_images shows them): use that to know what one is — view_image it only to CHECK how it came out.'
    : null),
  tools: (ctx) => [
    ...(imageConnection(ctx.assistant) ? [{
      name: 'generate_image',
      brief: 'Make a new picture from a description (the image model in Routing).',
      description: 'Generate a picture with the image model the user routed for "Image generation", save it to the Library and put it on your reply. Write a full visual description (subject, style, colours, composition). size: square (default), landscape or portrait. For an app icon or game art you will use in code, generate it, then reference the saved entry.',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          size: { type: 'string', enum: ['square', 'landscape', 'portrait'] },
          title: { type: 'string', description: 'A short name for the saved picture' },
          references: { type: 'array', items: { type: 'string' }, description: `Image entry ids to start from or match (up to ${MAX_REFERENCES}): a photo to edit, a face, a product, a style. Add a ROLE after a colon to say what each is for: "id:identity" (keep this person), "id:environment" (keep this room / layout), "id:pose" (this pose / composition), "id:style". Roles state intent; the model may still drift.` },
          recent_references: { type: 'integer', description: 'Use the last n photos sent in THIS room as references (when the user just sent them)' },
          folder: { type: 'string', description: 'Library folder (id, name or path) to save it in — the result says where it went' },
          // Round 138: several image models routed — it picks one (or the one the person names).
          ...(imageModelNames(ctx.assistant).length > 1 ? { model: { type: 'string', enum: imageModelNames(ctx.assistant), description: 'Which image model makes it. The first is the default; use another when the person asks for it, or when it suits the picture better (lettering, photorealism, illustration…). If it fails, the next ones are tried.' } } : {}),
        },
        required: ['prompt'],
      },
      activity: (a) => ((a?.references?.length || a?.recent_references)
        ? tx('steps.generatingImageFrom', 'Making a picture from {{n}} reference(s)', { n: a?.references?.length || a?.recent_references })
        : tx('steps.generatingImage', 'Making a picture')) + (a?.title ? ` · ${String(a.title).slice(0, 48)}` : ''),
      async run(args, turn) {
        // The shared contract (round 54): the same call a workflow step makes.
        const r = await invoke('image-generation', args, { ...ctx, signal: turn?.signal, rethrowAbort: true, attach: (ids) => turn?.attach?.(ids) });
        if (!r.ok) return recordLine(r);
        const o = r.outputs[0];
        const roles = (r.inputs.references || []).filter(x => x.role).map(x => `${x.id} as ${x.role}`);
        return `Made it with ${r.model}${r.inputs.references?.length ? ` from ${r.inputs.references.length} reference picture(s)${roles.length ? ` (${roles.join(', ')})` : ''}` : ''}: ${o.id} (on your reply), saved ${o.folderPath ? `in ${o.folderPath} (folder ${o.folderId})` : 'at the top of the Library'}. Request ${r.requestId}. Review state: candidate — it is NOT approved for anything until the person reviews it.`;
      },
    }] : []),
    {
      name: 'copy_images_to_project',
      brief: 'Copy Library pictures into a project (workspace) folder, with their captions.',
      description: 'Copy pictures from the Library into a project folder — the original files, byte for byte, as <stem>.<ext>, each caption as <stem>.txt. The project remembers which Library entry each file is (provenance), so bringing them back does not duplicate. workspace: its id (wsp_… / ws_…) or its name.',
      parameters: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } }, folder: { type: 'string', description: 'Library folder instead of ids (all its pictures)' }, workspace: { type: 'string' }, dir: { type: 'string', description: 'Folder inside the project (default images)' }, captions: { type: 'boolean' } }, required: ['workspace'] },
      activity: (a) => tx('steps.copyImagesToProject', 'Copying {{n}} picture(s) to a project', { n: (a?.ids || []).length || '' }),
      async run(args) {
        const ws = workspaceOf(args.workspace);
        if (!ws) return `WORKSPACE_UNRESOLVED: no project "${args.workspace}". Projects: ${workspaceNames()}.`;
        const pick = imagesFor(ctx, args.folder ? { folder: args.folder } : { ids: args.ids || [] });
        if (pick.error) return `FOLDER_UNRESOLVED: ${pick.error}`;
        if (!pick.list.length) return 'No pictures you can see in that selection.';
        const r = await copyImagesToWorkspace(pick.list.map(a => a.id), ws.workspaceId, { dir: args.dir || 'images', captions: args.captions !== false });
        return `Copied ${r.copied.length} into ${ws.title}: ${r.copied.slice(0, 30).map(c => `${c.path}${c.captionPath ? ` (+ ${c.captionPath.split('/').pop()})` : ''}`).join(', ')}${r.copied.length > 30 ? '…' : ''}.${r.skipped.length ? ` Skipped: ${r.skipped.map(x => `${x.id} (${x.why})`).join(', ')}.` : ''}`;
      },
    },
    {
      name: 'import_images_from_project',
      brief: 'Bring picture files of a project into the Library (captions paired by name).',
      description: 'Add picture files of a project to the Library — <stem>.txt next to a picture becomes its caption. A file that came from the Library is linked back to the SAME entry (no duplicate; its caption updated). paths: files or folders of the project (all pictures when empty). folder: Library folder to put new entries in.',
      parameters: { type: 'object', properties: { workspace: { type: 'string' }, paths: { type: 'array', items: { type: 'string' } }, folder: { type: 'string' } }, required: ['workspace'] },
      activity: () => tx('steps.importImagesFromProject', 'Bringing pictures from a project to the Library'),
      async run(args) {
        const ws = workspaceOf(args.workspace);
        if (!ws) return `WORKSPACE_UNRESOLVED: no project "${args.workspace}". Projects: ${workspaceNames()}.`;
        const dest = args.folder ? folderOf(args.folder) : null;
        if (args.folder && !dest) return `FOLDER_UNRESOLVED: no Library folder "${args.folder}". Folders: ${folders().map(x => folderPath(x.id)).join(', ') || 'none'}.`;
        const r = await importImagesFromWorkspace(ws.workspaceId, args.paths || null, { folderId: dest?.id || null, roomId: ctx.roomId || null });
        return `New in the Library: ${r.added.length}${r.added.length ? ` (${r.added.slice(0, 20).map(x => `${x.id} ← ${x.path}`).join(', ')})` : ''}. Already in the Library (linked, not duplicated): ${r.linked.length}.`;
      },
    },
    {
      name: 'set_caption',
      brief: 'Set or rename: a picture\'s caption (exported as <stem>.txt) and title.',
      description: 'Set the caption of pictures (kept on the entry; written as <stem>.txt next to the picture when copied to a project or exported) and/or rename one (title). Captions describe what changes per picture; do not re-list fixed identity.',
      parameters: { type: 'object', properties: { id: { type: 'string' }, caption: { type: 'string' }, title: { type: 'string' } }, required: ['id'] },
      activity: () => tx('steps.settingCaption', 'Setting a caption'),
      async run(args) {
        const a = (imagesFor(ctx, { ids: [args.id] }).list || [])[0];
        if (!a) return `${args.id} is not a picture you can see.`;
        if (args.caption != null) setCaption(a.id, args.caption);
        if (args.title) appDispatchAction(patchArtifact({ id: a.id, title: String(args.title).slice(0, 120) }));
        return `Updated ${a.id}${args.title ? ` (now "${String(args.title).slice(0, 120)}")` : ''}${args.caption != null ? ' — caption set' : ''}.`;
      },
    },
    {
      name: 'export_images_zip',
      brief: 'Pictures (or a whole dataset) as a ZIP in a project — captions and a manifest included.',
      description: 'Write pictures as ONE ZIP file into a project (default: your own files project), streamed — original files, <stem>.txt captions, manifest.json (ids, review, generation). only_approved: just pictures the person approved for the dataset (the rest are listed as excluded). The ZIP is linked on your reply.',
      parameters: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } }, folder: { type: 'string' }, name: { type: 'string' }, only_approved: { type: 'boolean' }, captions: { type: 'boolean' }, workspace: { type: 'string' } } },
      activity: () => tx('steps.exportImagesZip', 'Packing pictures into a ZIP'),
      async run(args, turn) {
        const pick = imagesFor(ctx, args.folder ? { folder: args.folder } : { ids: args.ids || [] });
        if (pick.error) return `FOLDER_UNRESOLVED: ${pick.error}`;
        if (!pick.list.length) return 'No pictures you can see in that selection.';
        let ws = args.workspace ? workspaceOf(args.workspace) : null;
        if (args.workspace && !ws) return `WORKSPACE_UNRESOLVED: no project "${args.workspace}". Projects: ${workspaceNames()}.`;
        const wsId = ws?.workspaceId || (await ensureOwnWorkspace(ctx.assistant, { roomId: ctx.roomId })).id;
        const r = await exportImagesZip(pick.list.map(a => a.id), { workspaceId: wsId, name: args.name || (pick.folder ? folderPath(pick.folder.id) : 'images'), onlyApproved: !!args.only_approved, captions: args.captions !== false });
        if (r.empty) return `Nothing to pack: none of the ${pick.list.length} picture(s) is approved-for-dataset${r.excluded.length ? ` (${r.excluded.slice(0, 10).map(x => `${x.id}: ${x.review}`).join(', ')})` : ''}.`;
        turn?.attachFiles?.([fileAttachment(wsId, r.path, { size: r.bytes })]);
        return `ZIP ready: ${r.path} (${r.included.length} picture(s), ${(r.bytes / 1048576).toFixed(1)} MB, manifest.json inside)${r.excluded.length ? `; excluded ${r.excluded.length} not approved for the dataset` : ''}. Linked on your reply.`;
      },
    },
    {
      name: 'dataset_manifest',
      brief: 'A dataset manifest of a folder: only pictures the person approved for the dataset go in.',
      description: 'Build the manifest of a Library folder (and its subfolders) as JSON: "included" holds ONLY pictures whose review is approved-for-dataset (set by the person); every other picture is listed under "excluded" with its review state. Each item: id, title, folder, size, the generation (prompt, model, references) when it was generated. Use it instead of deciding yourself what is approved.',
      parameters: { type: 'object', properties: { folder: { type: 'string' } }, required: ['folder'] },
      activity: (a) => tx('steps.datasetManifest', 'Building the dataset manifest of {{f}}', { f: a?.folder || '' }),
      async run(args) {
        const r = imagesFor(ctx, { folder: args.folder });
        if (r.error) return `FOLDER_UNRESOLVED: ${r.error}`;
        return JSON.stringify(datasetManifest(r.list, r.folder ? folderPath(r.folder.id) : args.folder), null, 1).slice(0, 20000);
      },
    },
    {
      name: 'set_review',
      brief: 'Mark photos as references for the next attempts, back to candidate, or rejected.',
      description: `Set the review state of photos. You may set: ${[...ASSISTANT_MAY].join(', ')}. Approvals (human-reviewed, identity-approved, approved-for-dataset) are ONLY set by the person in the picture's info — a "looks good, continue" is not an approval; never say a picture is approved unless its review says so.`,
      parameters: {
        type: 'object',
        properties: { ids: { type: 'array', items: { type: 'string' } }, state: { type: 'string', enum: [...ASSISTANT_MAY] }, note: { type: 'string' } },
        required: ['ids', 'state'],
      },
      activity: (a) => tx('steps.settingReview', 'Marking {{n}} photo(s) as {{state}}', { n: (a?.ids || []).length, state: a?.state || '' }),
      async run(args) {
        const list = imagesFor(ctx, { ids: args.ids || [] }).list || [];
        if (!list.length) return 'None of those are photos you can see.';
        const out = [];
        for (const a of list) {
          const r = setReview(a, args.state, 'assistant', args.note);
          if (r.error) return r.error;
          appDispatchAction(patchArtifact({ id: a.id, ...r }));
          out.push(a.id);
        }
        return `Marked ${out.length} as ${args.state}: ${out.join(', ')}.`;
      },
    },
    {
      name: 'view_image',
      brief: 'Look at photos (Library or sent in this room) and answer a question about them.',
      description: 'Look at up to 4 photos with the vision model and get what they show, for your question. ids: image entry ids (list_images, or a message\'s photos). recent: the last n photos sent in THIS room (default when no ids). The answer is also kept on the photo, so list_images shows it next time.',
      parameters: {
        type: 'object',
        properties: {
          ids: { type: 'array', items: { type: 'string' } },
          recent: { type: 'integer', description: 'The last n photos of this room (1–4)' },
          question: { type: 'string', description: 'What you need to know; default: describe them' },
        },
      },
      activity: (a) => tx('steps.viewingImages', 'Looking at {{n}} photo(s)', { n: a?.ids?.length || a?.recent || 1 }),
      async run(args, turn) {
        let list;
        if (Array.isArray(args.ids) && args.ids.length) list = imagesFor(ctx, { ids: args.ids }).list || [];
        else {
          const n = Math.max(1, Math.min(4, parseInt(args.recent, 10) || 1));
          list = recentPhotos(ctx, n);
        }
        list = list.slice(0, 4);
        if (!list.length) return Array.isArray(args.ids) && args.ids.length ? 'None of those photos are ones you can see (wrong ids, or not shared with you).' : 'No photos were sent in this room. Use list_images to find Library photos.';
        try {
          const r = await describeImages({
            images: list.map(a => ({ uri: a.uri, mime: a.mime || 'image/jpeg', blob: a.blob || null })),
            question: String(args.question || 'Describe what each photo shows, in order.'),
            assistant: ctx.assistant, readBytes, signal: turn?.signal, roomId: a0RoomId(list, ctx),
          });
          const text = (r.text || '').trim();
          // Kept on the photo (one description): the next list_images carries it.
          if (text && list.length === 1 && !args.question) appDispatchAction(patchArtifact({ id: list[0].id, visionNote: text.slice(0, 600) }));
          return `${list.map(a => `${a.id} · ${a.title || '(untitled)'}${a.generation?.prompt ? ` · ${generatedLine(a, 1500)}` : ''}`).join('\n')}\n\n${text || 'The vision model returned nothing.'}`;
        } catch (e) {
          // The photos EXIST (they were listed): say that it is the looking that failed (round 51).
          return `The photo(s) exist but could not be looked at: ${e?.detail || e?.message || 'unknown error'}. Do not tell the user they are missing.`;
        }
      },
    },
    {
      name: 'list_images',
      brief: 'List photos in the Library (a folder; masked or not) with what the user drew on each.',
      description: 'List image entries (oldest first, as imported), optionally from one Library folder, by title, or only those with / without a mask the user painted. Each line: id · title · size · what is drawn (mask coverage and where; drawing colours). Paging with offset/limit.',
      parameters: {
        type: 'object',
        properties: {
          folder: { type: 'string', description: 'Library folder: its id, name or path ("Olivia / Ref") — its subfolders are included' },
          query: { type: 'string', description: 'Words in the title' },
          masked: { type: 'string', enum: ['any', 'only', 'without'], description: 'only = photos with a painted mask; without = not masked yet' },
          offset: { type: 'integer' },
          limit: { type: 'integer', description: '1–50 (default 20)' },
        },
      },
      activity: () => tx('steps.listingPhotos', 'Looking through the photos'),
      async run(args) {
        const r = imagesFor(ctx, args);
        if (r.error) return r.error;
        const offset = Math.max(0, parseInt(args.offset, 10) || 0);
        const limit = Math.max(1, Math.min(50, parseInt(args.limit, 10) || 20));
        const page = r.list.slice(offset, offset + limit);
        const masked = r.list.filter(isMasked).length;
        // Say exactly what was looked at (round 51: "No photos match" was taken as "the folder is empty").
        if (!r.list.length) {
          const where = r.folder ? `folder "${folderPath(r.folder.id)}" (and its subfolders)` : 'the Library';
          return `No photos found in ${where}${args.query ? ` with "${args.query}" in the title` : ''}${args.masked && args.masked !== 'any' ? ` (${args.masked} a mask)` : ''}. This is a search result, not proof the photos do not exist: try the folder's exact id, another folder, or without filters.`;
        }
        const pre = await maskPre(page);
        return [
          `${r.list.length} photo(s)${r.folder ? ` in "${r.folder.name}"` : ''}, ${masked} with a mask. Showing ${offset + 1}–${offset + page.length}.`,
          ...page.map(a => `${a.id} · ${a.title || '(untitled)'}${a.folderId && a.folderId !== r.folder?.id ? ` · in ${folderPath(a.folderId)}` : ''} · ${a.width && a.height ? `${a.width}×${a.height}` : '?'} · ${marksLine(strokesOf(a), ratioOf(a), pre(a))}${reviewLine(a)}${a.generation?.prompt ? ` · ${generatedLine(a)}` : a.visionNote ? ` · seen: ${String(a.visionNote).slice(0, 160)}` : ' · not looked at yet (view_image)'}`),
          offset + page.length < r.list.length ? `More: offset ${offset + page.length}.` : '',
        ].filter(Boolean).join('\n');
      },
    },
    {
      name: 'show_images',
      brief: 'Put photos from the Library in your reply (N at a time; "more" continues).',
      description: `Show image entries in your reply as a gallery the user can swipe and draw masks on. Give entry ids, or a folder (with masked / query) and a count (max ${MAX_SHOW}). Without offset it continues where the last call for the same selection stopped, so "send 10 more" needs no bookkeeping. restart: true starts from the first.`,
      parameters: {
        type: 'object',
        properties: {
          ids: { type: 'array', items: { type: 'string' } },
          folder: { type: 'string' },
          query: { type: 'string' },
          masked: { type: 'string', enum: ['any', 'only', 'without'] },
          count: { type: 'integer', description: `1–${MAX_SHOW} (default ${MAX_SHOW})` },
          offset: { type: 'integer' },
          restart: { type: 'boolean' },
        },
      },
      activity: (a) => tx('steps.showingPhotos', 'Showing {{n}} photo(s)', { n: a?.ids?.length || a?.count || MAX_SHOW }),
      async run(args, turn) {
        const r = imagesFor(ctx, args);
        if (r.error) return r.error;
        if (!r.list.length) return 'No photos match.';
        const key = `${ctx.roomId || ''}|${r.folder?.id || ''}|${args.masked || 'any'}|${args.query || ''}|${(args.ids || []).join(',')}`;
        const count = Math.max(1, Math.min(MAX_SHOW, parseInt(args.count, 10) || MAX_SHOW));
        const from = args.offset != null ? Math.max(0, parseInt(args.offset, 10) || 0) : (args.restart ? 0 : (cursors.get(key) || 0));
        const page = r.list.slice(from, from + count);
        if (!page.length) return `All ${r.list.length} photo(s) were already shown. restart: true starts again from the first.`;
        cursors.set(key, from + page.length);
        turn?.attach?.(page.map(a => a.id));
        const left = r.list.length - (from + page.length);
        const pre = await maskPre(page);
        return `Shown ${from + 1}–${from + page.length} of ${r.list.length}${r.folder ? ` from "${r.folder.name}"` : ''} (on your reply; the user can open them and paint masks). ${left > 0 ? `${left} left — call again for the next ones.` : 'That was the last of them.'}\n${page.map(a => `${a.id} · ${a.title || '(untitled)'} · ${marksLine(strokesOf(a), ratioOf(a), pre(a))}`).join('\n')}`;
      },
    },
    {
      name: 'describe_marks',
      brief: 'Where the user\'s mask and drawings are on a photo (look: true also looks at it).',
      description: 'Describe what the user drew on an image entry: mask coverage and each painted region (position, size, box in % of the photo), drawing strokes by colour. With look: true a vision model also looks at the photo with the drawings on it and says what they cover (costs a vision call).',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Image entry id' },
          look: { type: 'boolean' },
          question: { type: 'string', description: 'With look: what to find out, e.g. "what is under the mask?"' },
        },
        required: ['id'],
      },
      activity: () => tx('steps.readingMarks', 'Reading what you drew'),
      async run(args, turn) {
        const a = imagesFor(ctx, { ids: [args.id] }).list?.[0];
        if (!a) return `No image entry ${args.id} (or not visible to you).`;
        const strokes = strokesOf(a);
        if (!strokes.length) return `${a.title || a.id}: nothing drawn on it yet.`;
        const d = describeMarks(strokes, ratioOf(a));
        if (!args.look) return `${a.title || a.id}:\n${d.text}`;
        const uri = await renderMarked({ uri: a.uri, strokes, id: a.id });
        const seen = await describeImages({
          images: [{ uri, mime: 'image/jpeg' }],
          question: args.question || 'The magenta paint is a mask the user painted; coloured lines are their drawings. What do the mask and the drawings cover?',
          assistant: ctx.assistant, readBytes, signal: turn?.signal, roomId: ctx.roomId || null,
        });
        return `${a.title || a.id}:\n${d.text}\nSeen (${seen.label}): ${seen.text}`;
      },
    },
    {
      name: 'apply_mask_effect',
      brief: 'Blur / pixelate / black out the area the user masked, on the phone; saves new photos.',
      description: `On the phone (no machine): apply an effect to the mask the user painted on image entries — or to everything OUTSIDE it — and save the results as new photos next to the originals (originals untouched), shown on your reply. Choose photos by ids, or a folder (only its masked photos are used). test_one: true does just the first, so the user can check strength before the rest. Up to ${MAX_BATCH} per call. Effects: ${EFFECTS.join(', ')}.`,
      parameters: {
        type: 'object',
        properties: {
          ids: { type: 'array', items: { type: 'string' } },
          folder: { type: 'string', description: 'Library folder: all its masked photos' },
          effect: { type: 'string', enum: EFFECTS },
          strength: { type: 'integer', description: '1–100 (default 50): blur radius / block size' },
          color: { type: 'string', description: 'fill only: #rrggbb' },
          area: { type: 'string', enum: ['mask', 'outside'], description: 'mask (default) or everything outside it' },
          feather: { type: 'integer', description: '0–100 (default 0): soft edges, so the effect blends into the photo' },
          test_one: { type: 'boolean' },
        },
        required: ['effect'],
      },
      activity: (a) => tx('steps.applyingEffect', 'Applying {{effect}} to the masked area', { effect: a?.effect || 'blur' }),
      async run(args, turn) {
        if (!EFFECTS.includes(args.effect)) return `Effect must be one of: ${EFFECTS.join(', ')}.`;
        if (!args.ids?.length && !args.folder) return 'Give the photo ids, or a folder.';
        const r = imagesFor(ctx, { ids: args.ids, folder: args.folder, masked: 'only' });
        if (r.error) return r.error;
        const skipped = (args.ids || []).filter(id => !r.list.some(a => a.id === id));
        let list = r.list.slice(0, MAX_BATCH);
        if (args.test_one) list = list.slice(0, 1);
        if (!list.length) return `None of those photos has a mask painted on it${skipped.length ? ` (${skipped.length} without one)` : ''}. The user paints masks in the photo viewer: ✎ → Mask.`;
        const job = list.length > 1 ? startJob({ kind: 'image', title: tx('jobs.maskEffect', 'Masked photos: {{effect}}', { effect: args.effect }), roomId: ctx.roomId, assistantId: ctx.assistant?.id }) : null;
        const made = []; const lines = [];
        try {
          for (let i = 0; i < list.length; i++) {
            if (turn?.signal?.aborted || job?.signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
            const a = list[i];
            job?.detail(`${i + 1} / ${list.length}`);
            try {
              const out = await applyMaskEffect({
                uri: a.uri, strokes: strokesOf(a), effect: args.effect, strength: args.strength,
                color: args.color, feather: args.feather, area: args.area === 'outside' ? 'outside' : 'mask', png: /\.png($|\?)/i.test(a.uri),
              });
              const id = await saveImage({
                b64: out.b64, ext: out.ext, title: `${a.title || 'photo'} · ${DONE_WORD[args.effect]}`,
                folderId: a.folderId || null, roomId: ctx.roomId, assistantId: ctx.assistant?.id, sourceId: a.id,
              });
              made.push(id);
              lines.push(`${a.title || a.id} → ${id}`);
            } catch (e) {
              if (e?.name === 'AbortError') throw e;
              lines.push(`${a.title || a.id}: failed — ${e?.message || e}`);
            }
            // Let the screen breathe between photos (Skia work is on the JS thread).
            await new Promise(res => setTimeout(res, 0));
          }
          job?.done({ result: { made: made.length } });
        } catch (e) {
          if (job) (e?.name === 'AbortError' ? job.cancel() : job.fail(e?.message || 'failed'));
          throw e;
        }
        if (made.length) turn?.attach?.(made.slice(0, MAX_SHOW));
        const rest = r.list.length - list.length;
        return [
          `${made.length} of ${list.length} photo(s) ${DONE_WORD[args.effect]} (${args.area === 'outside' ? 'outside the mask' : 'inside the mask'}, strength ${Math.max(1, Math.min(100, parseInt(args.strength, 10) || 50))}); new entries next to the originals${made.length > MAX_SHOW ? `, the first ${MAX_SHOW} on your reply` : ', on your reply'}.`,
          ...lines.slice(0, 40),
          lines.length > 40 ? `… ${lines.length - 40} more` : '',
          args.test_one && rest > 0 ? `Test done. ${rest} more masked photo(s) waiting — ask the user if the strength is right before running the rest.` : '',
          skipped.length ? `${skipped.length} photo(s) skipped: no mask.` : '',
        ].filter(Boolean).join('\n');
      },
    },
  ],
};
