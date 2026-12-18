/**
 * What you can do to artifacts from a list: copy, share, delete.
 *
 * Kept out of the screen so the room (and later a search screen) can offer the
 * same commands without copying the serialisation and confirm logic.
 */
import { useCallback } from 'react';
import { shareFile } from '../../services/media/shareFile';
import { useDispatch } from 'react-redux';
import * as Clipboard from 'expo-clipboard';

import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { artifactKind, typeLabel } from './artifactKind';
import { resolveRenderer } from './renderers';
import { deleteArtifacts } from './deleteArtifacts';
import { entryCaps } from './entryCaps';
import { shareText } from '../../services/media/shareText';

export function useArtifactCommands({ byId, theme, tr }) {
  const dispatch = useDispatch();

  const plainTextOf = useCallback((a) => {
    try {
      const { renderer, data } = resolveRenderer(a, artifactKind(a.type, theme).layout);
      return renderer.toPlainText(data, a) || '';
    } catch (e) {
      // A malformed payload must not take the list down with it.
      console.warn('[library] toPlainText', e);
      return '';
    }
  }, [theme]);

  const copy = useCallback((id) => {
    const a = byId.get(id);
    if (a) Clipboard.setStringAsync(plainTextOf(a));
  }, [byId, plainTextOf]);

  const share = useCallback(async (ids) => {
    // One photo or recording: share the file itself (other apps get the picture, not a path).
    const only = ids.length === 1 ? byId.get(ids[0]) : null;
    const file = only ? entryCaps(only).file : null;
    if (file) { shareFile(file, { title: only.title || undefined }); return; }
    const parts = await Promise.all(ids
      .map(id => byId.get(id))
      .filter(Boolean)   // selection can outlive an artifact deleted elsewhere
      .map(async a => `${a.title || typeLabel(a.type)}\n\n${await plainTextOf(a)}`));
    const text = parts.join('\n\n———\n\n');
    if (text.trim()) shareText(text);
  }, [byId, plainTextOf, tr]);

  /** Confirms first. `onDone` runs only if the user confirmed. */
  const remove = useCallback((ids, { onDone, onCancel } = {}) => {
    if (!ids?.length) return;
    ConfirmDialogService.show({
      title: ids.length === 1
        ? tr('notebook.deleteOne.title', 'Delete this artifact?')
        : tr('notebook.deleteMany.title', 'Delete {{length}} artifacts?', { length: ids.length }),
      message: tr('notebook.deleteMany.body', 'This cannot be undone.'),
      confirmLabel: tr('common.delete', 'Delete'),
      destructive: true,
      onConfirm: () => {
        onDone?.();
        dispatch(deleteArtifacts(ids));
      },
      onCancel,
    });
  }, [dispatch, tr]);

  return { copy, share, remove, plainTextOf };
}
