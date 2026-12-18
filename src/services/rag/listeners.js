/**
 * Keeps the RAG index in step with the notebook, from ONE place.
 *
 * Every addArtifact dispatch (TTS, summaries, reports, quizzes, anything an
 * assistant makes) is indexed here, scoped to artifact.assistantId, so call
 * sites like useMessageAudio don't need to know RAG exists. Deletions come
 * from notebookEvents, which deleteArtifacts already emits.
 */
import { createListenerMiddleware } from '@reduxjs/toolkit';
import { InteractionManager } from 'react-native';
import { addArtifact } from '../../store/slices/notebookSlice';
import { notebookEvents } from '../../features/notebook/notebookEvents';
import { ingestArtifact, removeArtifact, shouldIndexArtifact } from './ingest';

export const ragListener = createListenerMiddleware();

/** Kept for existing imports; the rule itself lives in ingest.js. */
export const shouldIndex = shouldIndexArtifact;

ragListener.startListening({
  actionCreator: addArtifact,
  effect: (action) => {
    const artifact = action.payload;
    if (!shouldIndex(artifact)) return;
    InteractionManager.runAfterInteractions(() => {
      ingestArtifact(artifact).catch(e => console.warn('[rag] ingest artifact', e?.message));
    });
  },
});

/** Returns an unsubscribe. Started from useAppBoot. */
export function startRagRemovalSync() {
  return notebookEvents.onRemoved((gone) => {
    gone.forEach(a => a?.id && removeArtifact(a.id).catch(() => {}));
  });
}
