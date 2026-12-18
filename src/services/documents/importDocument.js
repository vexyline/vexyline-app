import { formatOf as modelFormatOf } from '../model3d/scene';
import { t as tx } from '../../i18n';
/**
 * Attaching a file to a conversation is a JOB (kind 'import'), visible in the
 * room's dock and the Notebook's, with steps the artifact's info sheet shows:
 *
 *   Copy     durable copy into imports/<artifactId>/ (the picker's is temporary)
 *   Read     text extraction (services/documents/extract) — PDF, .docx, text
 *   Save     text.md on disk + a `document` artifact in the Notebook
 *   Index    chunks + keyword index (+ vectors if an embedder is set), scoped
 *            to the room and the room's assistant
 *
 * WHAT THE USER IS TOLD, NEVER GUESSED:
 *   - a refused file (encrypted, .doc, unknown type) → the job fails with the
 *     reason and no artifact is made;
 *   - a PDF with no text layer (a scan) → the artifact IS made (the file is
 *     kept), marked "needs OCR", and NOT indexed: silently indexing an empty
 *     scan would make the assistant claim it read something it didn't;
 *   - otherwise the artifact records pages, words and passages indexed.
 *
 * A short note is posted in the conversation ("📎 Attached …"), so the thread
 * and the model's history both show that the document exists.
 *
 * RETENTION: deleting the artifact deletes its folder and its index entries
 * (features/notebook/deleteArtifacts.js + rag listeners).
 */
import { startJob } from '../jobs/jobs';
import { addArtifact } from '../../store/slices/notebookSlice';
import { messageStore } from '../../db/store';
import { generateLocalId } from '../../utils/guestId';
import { ingestText, artifactDocId } from '../rag/ingest';
import { extractText, formatOf } from './extract';
import { SESSION_ID } from '../session';
import { importArtifactFacts } from '../context/factImport';
import { keepOriginal, keepOriginalAsync, readBytes, writeText, removeImport, importDir } from './storage';

const PREVIEW_CHARS = 600;
const pause = () => new Promise(r => setTimeout(r, 0));
const baseName = (name = '') => name.replace(/\.[a-z0-9]{1,8}$/i, '') || name || 'Document';
const wordsIn = (t) => (t.match(/\S+/g) || []).length;
const formatWords = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function postNote(roomId, text, { userId, displayName, artifactId = null, title = null }) {
  if (!roomId) return;
  const id = generateLocalId();
  messageStore.add(roomId, {
    id, clientMessageId: id, userId, displayName,
    originalText: text, role: 'user', isOwn: true, createdAt: new Date().toISOString(),
    // An attached file IS its card — no "Attached …" text.
    ...(artifactId ? { attachments: [{ type: 'artifact', artifactId, title }] } : {}),
  });
}

/**
 * @param asset  { uri, name, mimeType, size } from expo-document-picker
 * @returns the job handle
 */
export function importDocument({ asset, roomId = null, assistantId = null, dispatch, userId = null, displayName = null, folderId = null, onSaved = null }) {
  const name = asset.name || 'Document';
  const job = startJob({
    kind: 'import',
    title: name,
    roomId,
    assistantId,
    params: { name, mime: asset.mimeType || null, size: asset.size || null },
  });
  const artifactId = generateLocalId();

  (async () => {
    let dirUri = null;
    let saved = false;
    try {
      if (!formatOf({ name, mime: asset.mimeType })) {
        const e = new Error('unsupported');
        e.userMessage = 'This file type is not supported. Import PDF, Word (.docx) or text files.';
        throw e;
      }

      const original = await job.step({ kind: 'read', label: tx('steps.copying', 'Copying') }, async (ctx) => {
        dirUri = importDir(artifactId).uri;
        const kept = await keepOriginalAsync(artifactId, asset.uri, name);
        ctx.note({ size: kept.size });
        return kept;
      });

      const extracted = await job.step({ kind: 'read', label: tx('steps.readingText', 'Reading text') }, async (ctx) => {
        let lastPrep = -1;
        const r = await extractText({
          // A PDF goes to the native core by its file; the bytes are read only if JS has to.
          uri: original.uri, loadBytes: () => readBytes(original.uri), name, mime: asset.mimeType,
          pause,
          // Before the pages: finding what the file is made of (a big book takes a while).
          onPrepare: (f) => {
            const pct = Math.round(f * 100);
            if (pct === lastPrep) return;
            lastPrep = pct;
            job.progress(0.05 + 0.1 * f);
            job.detail(tx('jobs.import.preparing', 'Opening the file · {{pct}}%', { pct }));
          },
          onPage: (i, n) => { job.progress(0.15 + 0.55 * (i / n)); job.detail(tx('jobs.import.page', 'Page {{i}} of {{n}}', { i, n })); },
        });
        ctx.note({ format: r.format, pages: r.pages, words: wordsIn(r.text), warnings: r.warnings });
        return r;
      });
      if (job.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });

      const text = extracted.text || '';
      const words = wordsIn(text);
      const artifact = await job.step({ kind: 'plan', label: tx('steps.saving', 'Saving') }, async () => {
        const textUri = text ? writeText(artifactId, text) : null;
        const a = {
          id: artifactId,
          type: 'document',
          title: baseName(name),
          createdAt: new Date().toISOString(),
          origin: 'import',
          roomId,
          assistantId,
          jobId: job.id,
          sessionId: SESSION_ID,
          source: { instance_id: assistantId || null, session_id: SESSION_ID, origin: 'import' },
          fileName: name,
          size: original.size || asset.size || null,
          mime: asset.mimeType || null,
          format: extracted.format,
          fileUri: original.uri,
          dirUri,
          textUri,
          pages: extracted.pages,
          words,
          preview: text.slice(0, PREVIEW_CHARS),
          warning: extracted.warnings[0] || null,
          needsOcr: !!extracted.noText && extracted.format === 'pdf',
          indexed: false,
          // Imported into a folder (round 78: .md and other documents landed at the top).
          ...(folderId ? { folderId } : {}),
        };
        dispatch(addArtifact(a));
        saved = true;
        job.patch({ artifactId });
        // Picked in a room: it waits in the composer and goes WITH the next message (round 38 M1).
        onSaved?.({ type: 'artifact', artifactId, title: a.title, fileName: name, mime: a.mime, pages: a.pages });
        return a;
      });

      let chunks = 0;
      if (!extracted.noText) {
        const r = await job.step({ kind: 'retrieve', label: tx('steps.indexing', 'Indexing') }, async (ctx) => {
          job.progress(0.72);
          // Other indexing may be running first (one at a time): say so instead of a frozen number.
          job.detail(tx('jobs.import.waiting', 'Waiting for other indexing to finish'));
          let shown = 0;
          const out = await ingestText({
            id: artifactDocId(artifactId),
            title: artifact.title,
            text,
            corpus: 'artifacts',
            roomId,
            assistantId,
            artifactId,
            onProgress: (stage, done, total) => {
              const f = total ? done / total : 1;
              const now = Date.now();
              if (now - shown < 250 && done < total) return;   // a few updates a second, not hundreds
              shown = now;
              if (stage === 'chunks') {
                job.progress(0.72 + 0.08 * f);
                job.detail(tx('jobs.import.passages', 'Indexing {{words}} words · {{pct}}%', { words: formatWords(words), pct: Math.round(f * 100) }));
              } else {
                job.progress(0.8 + 0.2 * f);
                job.detail(tx('jobs.import.meaning', 'Semantic search · {{done}} of {{total}} passages', { done, total }));
              }
            },
          });
          ctx.note({ chunks: out?.chunks || 0 });
          return out;
        });
        chunks = r?.chunks || 0;
      }

      // A functional artefact (Claudish lines, or tagged schema/context/
      // config/facts) is split into facts right away — that is what makes it
      // context rather than a document to re-read (services/context/factImport).
      let savedFacts = 0;
      if (!extracted.noText) {
        const r = await importArtifactFacts(artifact, text, { assistantId, roomId }).catch(() => null);
        savedFacts = r?.merged || 0;
        if (savedFacts) job.detail(`${savedFacts} fact(s) remembered`);
      }

      if (!onSaved) {
        postNote(roomId, extracted.noText ? 'No readable text in this file (it needs OCR) — kept in the Library.' : '',
          { userId, displayName, artifactId, title: name });
      }

      job.done({
        artifactId,
        result: { pages: extracted.pages, words, chunks, facts: savedFacts, warning: artifact.warning, needsOcr: artifact.needsOcr },
      });
    } catch (e) {
      if (job.signal.aborted || e?.name === 'AbortError') { job.cancel(); }
      else {
        console.warn('[import]', name, e?.message);
        job.fail(e?.userMessage || e?.message || 'Import failed');
      }
      // Nothing half-made survives: without an artifact, the folder goes too.
      if (!saved && dirUri) removeImport(dirUri);
    }
  })();

  return job;
}

/**
 * A photo from the library or camera → an `image` artifact in the Notebook.
 * Not indexed (no OCR yet) and not sent to the model: the conversation note
 * says it was saved, nothing more.
 */
export function importImage({
  asset, roomId = null, assistantId = null, dispatch, userId = null, displayName = null, onSaved, folderId = null,
}) {
  const name = asset.fileName || `Photo ${new Date().toLocaleString()}`;
  const job = startJob({ kind: 'image', title: name, roomId, assistantId });
  const artifactId = generateLocalId();
  (async () => {
    try {
      const kept = await job.step({ kind: 'read', label: tx('steps.savingPhoto', 'Saving photo') }, async () => {
        importDir(artifactId);
        return keepOriginal(artifactId, asset.uri, asset.fileName || 'photo.jpg');
      });
      dispatch(addArtifact({ ...(folderId ? { folderId } : {}),
        id: artifactId,
        type: 'image',
        title: baseName(name),
        createdAt: new Date().toISOString(),
        origin: 'import',
        roomId,
        assistantId,
        jobId: job.id,
        uri: kept.uri,
        dirUri: importDir(artifactId).uri,
        width: asset.width || null,
        height: asset.height || null,
      }));
      // With onSaved the photo is attached to the next message (the tray);
      // without, it's only kept, and the conversation says so.
      const saved = { type: 'image', artifactId, uri: kept.uri, mime: asset.mimeType || 'image/jpeg', width: asset.width || null, height: asset.height || null };
      if (onSaved) onSaved(saved);
      else postNote(roomId, '📷 Photo saved to Library.', { userId, displayName });
      job.done({ artifactId });
    } catch (e) {
      job.fail(e?.message || 'Could not save the photo');
    }
  })();
  return job;
}

/**
 * A video from the library → a `video` artifact, with a still frame (the
 * thumbnail in the chat, and what a seeing model is shown of it).
 */
export function importVideo({
  asset, roomId = null, assistantId = null, dispatch, onSaved, folderId = null,
}) {
  const name = asset.fileName || `Video ${new Date().toLocaleString()}`;
  const job = startJob({ kind: 'image', title: name, roomId, assistantId });
  const artifactId = generateLocalId();
  (async () => {
    try {
      const kept = await job.step({ kind: 'read', label: tx('steps.savingVideo', 'Saving video') }, async () => {
        importDir(artifactId);
        return keepOriginalAsync(artifactId, asset.uri, asset.fileName || 'video.mp4');
      });
      let thumbUri = null;
      let shape = null;   // the frame's size AS SHOWN (the picker's is the stored one: a phone's portrait video says landscape)
      try {
        // eslint-disable-next-line global-require
        const VT = require('expo-video-thumbnails');
        const t = await VT.getThumbnailAsync(kept.uri, { time: Math.min(1000, Math.max(0, (asset.duration || 0) / 2)), quality: 0.7 });
        thumbUri = t?.uri || null;
        if (t?.width && t?.height) shape = { width: t.width, height: t.height };
      } catch { /* no frame: the card shows a film icon */ }
      dispatch(addArtifact({ ...(folderId ? { folderId } : {}),
        id: artifactId,
        type: 'video',
        title: baseName(name),
        createdAt: new Date().toISOString(),
        origin: 'import',
        roomId,
        assistantId,
        jobId: job.id,
        uri: kept.uri,
        thumbUri,
        dirUri: importDir(artifactId).uri,
        width: shape?.width || asset.width || null,
        height: shape?.height || asset.height || null,
        videoRatio: shape ? shape.width / shape.height : null,
        durationMillis: asset.duration ? Math.round(asset.duration) : null,
        size: kept.size || null,
      }));
      onSaved?.({ type: 'video', artifactId, uri: kept.uri, thumbUri, mime: asset.mimeType || 'video/mp4', width: asset.width || null, height: asset.height || null, durationMillis: asset.duration || null });
      job.done({ artifactId });
    } catch (e) {
      job.fail(e?.message || 'Could not save the video');
    }
  })();
  return job;
}

/** An audio FILE (mp3, m4a, wav, ogg…)? By its type or its name. */
export const isAudioFile = (asset) => /^audio\//.test(asset?.mimeType || '') || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|3gp)$/i.test(asset?.name || asset?.fileName || '');

/**
 * An audio file picked to SEND (round 30 A1) → an `audio` entry in the
 * Notebook, attached to the next message (it plays from the message, with a
 * waveform you can seek on). Not transcribed here: an assistant can do that
 * on request.
 */
export function importAudio({
  asset, roomId = null, assistantId = null, dispatch, onSaved, folderId = null, voiceNote = false,
}) {
  const name = asset.name || asset.fileName || `Audio ${new Date().toLocaleString()}`;
  const job = startJob({ kind: 'image', title: name, roomId, assistantId });
  const artifactId = generateLocalId();
  (async () => {
    try {
      const kept = await job.step({ kind: 'read', label: tx('steps.savingAudio', 'Saving audio') }, async () => {
        importDir(artifactId);
        return keepOriginalAsync(artifactId, asset.uri, name);
      });
      const title = baseName(name);
      dispatch(addArtifact({ ...(folderId ? { folderId } : {}), ...(voiceNote ? { voiceNote: true } : {}),
        id: artifactId, type: 'audio', origin: 'import', title,
        createdAt: new Date().toISOString(), roomId, assistantId, jobId: job.id,
        uri: kept.uri, dirUri: importDir(artifactId).uri, fileName: name,
        durationMillis: asset.duration ? Math.round(asset.duration * (asset.duration < 10000 ? 1000 : 1)) : null,
        size: kept.size || asset.size || null,
      }));
      onSaved?.({ type: 'audio', artifactId, uri: kept.uri, title, mime: asset.mimeType || 'audio/mpeg', durationMillis: null });
      job.done({ artifactId });
    } catch (e) {
      job.fail(e?.message || 'Could not save the audio');
    }
  })();
  return job;
}

/**
 * A 3D model file (round 79: glb, gltf, obj, stl, ply, fbx, dae, 3mf) → a `model3d` entry that
 * opens in the Three.js viewer (and exports to other formats from there).
 */
export function importModel({ asset, roomId = null, assistantId = null, dispatch, onSaved, folderId = null }) {
  const name = asset.name || asset.fileName || 'model';
  const format = modelFormatOf(name, asset.mimeType);
  const job = startJob({ kind: 'image', title: name, roomId, assistantId });
  const artifactId = generateLocalId();
  (async () => {
    try {
      const kept = await job.step({ kind: 'read', label: tx('steps.savingModel', 'Saving 3D model') }, async () => {
        importDir(artifactId);
        return keepOriginalAsync(artifactId, asset.uri, name);
      });
      dispatch(addArtifact({ ...(folderId ? { folderId } : {}),
        id: artifactId, type: 'model3d', origin: 'import', title: baseName(name),
        createdAt: new Date().toISOString(), roomId, assistantId, jobId: job.id,
        uri: kept.uri, dirUri: importDir(artifactId).uri, fileName: name, format,
        mime: asset.mimeType || 'application/octet-stream', size: kept.size || asset.size || null,
      }));
      onSaved?.({ type: 'model3d', artifactId, uri: kept.uri, title: baseName(name) });
      job.done({ artifactId });
    } catch (e) {
      job.fail(e?.message || 'Could not save the 3D model');
    }
  })();
  return job;
}

/**
 * A long paste into the composer, kept as a TEXT DOCUMENT instead of a giant
 * message (the composer used to cut it at 4,000 characters, silently). It
 * goes through the normal import: saved, indexed for this room, visible in
 * the Notebook — the assistant reads it by passage when it needs to.
 */
export function importPastedText({ text, roomId, assistantId, dispatch, userId, displayName, folderId = null }) {
  // eslint-disable-next-line global-require
  const { File, Paths } = require('expo-file-system');
  const name = `Pasted text ${new Date().toLocaleString()}.txt`;
  const tmp = new File(Paths.cache, `paste-${Date.now()}.txt`);
  tmp.create();
  tmp.write(text);
  return importDocument({
    asset: { uri: tmp.uri, name, mimeType: 'text/plain', size: text.length },
    roomId, assistantId, dispatch, userId, displayName,
  });
}
