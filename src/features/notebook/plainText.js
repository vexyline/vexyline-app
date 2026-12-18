/**
 * The text of an artifact for copying and sharing — the WHOLE text.
 *
 * The renderer's toPlainText is the first choice, but it can't cover
 * everything: an imported document keeps only a preview in state (its text is
 * a file), a document still being written lives in documentDrafts, and an
 * image has no text at all. Copy used to end up empty or throw on those.
 *
 * → { text, reason }  reason is set when there is nothing to copy.
 */
import { resolveRenderer } from './renderers';
import { artifactKind } from './artifactKind';
import { getDraft } from './documentDrafts';
import { readText } from '../../services/documents/storage';

export async function artifactPlainText(artifact, theme) {
  if (!artifact) return { text: '', reason: 'missing' };

  // A document being written right now.
  const draft = getDraft(artifact.id);
  if (draft) return { text: draft };

  // An imported document: the full text is on disk.
  if (artifact.textUri) {
    const text = await readText(artifact.textUri).catch(() => '');
    if (text) return { text };
  }

  try {
    const { renderer, data } = resolveRenderer(artifact, artifactKind(artifact.type, theme).layout);
    const text = renderer.toPlainText?.(data, artifact) || '';
    if (text.trim()) return { text };
  } catch (e) {
    console.warn('[library] toPlainText', e?.message);
  }

  const fallback = [artifact.content, artifact.text, artifact.preview]
    .map(v => (typeof v === 'string' ? v : v ? JSON.stringify(v, null, 2) : ''))
    .find(v => v.trim());
  if (fallback) return { text: fallback };
  return { text: '', reason: artifact.type === 'image' ? 'image' : 'empty' };
}
