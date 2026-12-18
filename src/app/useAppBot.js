/**
 * Once-per-launch work that needs the store, kept out of render.
 *
 *  - built-in assistants pick up their current definition (persisted state
 *    holds whatever shipped at install time)
 *  - jobs left queued/running by a dead process are marked interrupted
 *  - the retrieval index is RECONCILED with its sources: the manual
 *    (docs/vexy) and the notebook. The index is derived data; this pass is
 *    what lets a migration drop and rebuild it (see db/migrations.js).
 *  - chunks without vectors from the current embedder are (re)embedded
 *    whenever the embed role or its model changes
 */
import { useEffect } from 'react';
import { InteractionManager } from 'react-native';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { syncBuiltIns } from '../store/slices/contactsSlice';
import { runMapsUpgrade } from '../services/map/upgrade';
import { seedAppDocs, reconcileArtifacts, reembedPending } from '../services/rag';
import { startRagRemovalSync } from '../services/rag/listeners';
import { markInterrupted } from '../db/jobs';
import { sweepMaterial } from '../db/material';
import { sweepFacts, sweepToolCache } from '../db/facts';
import { readText } from '../services/documents/storage';

export function useAppBoot() {
  const dispatch = useDispatch();
  const store = useStore();

  // The embedder's identity: a new connection OR a new model on the same
  // connection both mean the old vectors are from another space.
  const embedKey = useSelector((st) => {
    const id = st.connections?.roles?.embed;
    if (!id) return null;
    const c = st.connections.connections.find(x => x.id === id);
    return c?.embedModel ? `${c.id}:${c.embedModel}` : null;
  });

  useEffect(() => {
    dispatch(syncBuiltIns());
    markInterrupted().catch(e => console.warn('[jobs] interrupted', e?.message));
    // L2 housekeeping: expire facts past expires_after, drop transient ones,
    // and clear research older than its cache window.
    sweepFacts().catch(e => console.warn('[facts] sweep', e?.message));
    // Room material past its life (db/material.js).
    sweepMaterial().catch(e => console.warn('[material] sweep', e?.message));
    sweepToolCache().catch(() => {});
    const off = startRagRemovalSync();

    // Maps in the current design, as a visible background job — on its own,
    // so nothing else at startup can keep it from running.
    // AFTER AN UPDATE this is the heavy part (remapping every workspace, the
    // manual re-indexed): started at once it competed with the first taps —
    // "the app is slow after the update". It waits until the person has had
    // the app for a while, and only then when nothing is animating.
    const later = (ms, fn) => {
      let inner = null;
      const t = setTimeout(() => { inner = InteractionManager.runAfterInteractions(fn); }, ms);
      return { cancel: () => { clearTimeout(t); inner?.cancel?.(); } };
    };
    const maps = later(12000, () => {
      runMapsUpgrade().then(r => __DEV__ && console.log('[maps] upgrade', r)).catch(e => console.warn('[maps] upgrade', e?.message));
    });
    const task = later(5000, async () => {
      try {
        const docs = await seedAppDocs();
        if (__DEV__) console.log('[rag] manual', docs);
        const artifacts = store.getState().notebook?.artifacts || [];
        await reconcileArtifacts(artifacts, { readDocumentText: readText });
      } catch (e) {
        console.warn('[rag] reconcile', e?.message);
      }
    });
    return () => { task.cancel(); maps.cancel(); off(); };
  }, [dispatch, store]);

  useEffect(() => {
    if (!embedKey) return undefined;
    const task = InteractionManager.runAfterInteractions(() => {
      reembedPending()
        .then(r => __DEV__ && console.log('[rag] reembed', r))
        .catch(() => {});
    });
    return () => task.cancel();
  }, [embedKey]);
}

export default useAppBoot;
