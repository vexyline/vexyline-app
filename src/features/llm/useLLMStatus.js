/**
 * Is there a real model behind a role right now?
 *
 *   hosted  the role (or the assistant's own connection) points at a provider
 *   local   on-device: needs a native build (not Expo Go) AND the active
 *           model loaded or on disk. modelManager reflects what the engine
 *           host reports, so a loaded model always counts as ready.
 *   none    neither
 *
 * `downloaded` names another on-device model that is on the phone but not
 * active, so the UI can say "switch to it" instead of "download one".
 */
import { useCallback, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import modelManager from '../../services/models/modelManager';
import useModelSnapshot from '../../hooks/useModelSnapshot';
import { DEFAULT_LLM_ID, LLM_MODELS } from '../../constants/models';
import { isSearchKind } from '../../services/llm/types';
import { ggufSubscribe, installedGguf, isGgufActive, ggufIdOf } from '../../services/gguf/store';

const EMPTY = [];

export function useLLMStatus(role = 'chat', connectionId = null) {
  const roles = useSelector(st => st.connections?.roles);
  const connections = useSelector(st => st.connections?.connections) || EMPTY;
  const activeId = useSelector(st => st.ui.activeLLMModel) || DEFAULT_LLM_ID;
  const snap = useModelSnapshot(activeId);

  // A string (or null) is a stable snapshot: re-renders only when it changes.
  const otherReady = useSyncExternalStore(
    modelManager.subscribe,
    useCallback(() => LLM_MODELS.find(
      m => m.id !== activeId && modelManager.snapshot(m.id).status === 'ready',
    )?.id || null, [activeId]),
  );

  // Round 117: a GGUF model (llama.cpp) is ready when it is on the device — it loads on first use.
  const ggufInstalled = useSyncExternalStore(ggufSubscribe, useCallback(() => !!installedGguf(ggufIdOf(activeId)), [activeId]));
  const gguf = isGgufActive(activeId);
  const linked = gguf || modelManager.linked();
  const localReady = gguf ? ggufInstalled : linked && snap.status === 'ready';
  const id = connectionId || roles?.[role] || 'local';
  const hosted = id !== 'local' ? connections.find(c => c.id === id) : null;

  if (hosted && (hosted.hasKey || hosted.kind === 'custom' || hosted.kind === 'server')) {
    return { kind: 'hosted', ready: true, label: hosted.label || hosted.kind, linked, localReady };
  }
  // Nothing assigned and the device isn't ready, but a provider exists: work
  // that may fall through to any provider (designing, notes) will use it.
  const anyHosted = connections.find(c => !isSearchKind(c.kind) && (c.hasKey || c.kind === 'custom' || c.kind === 'server'));
  if (!localReady && anyHosted) {
    return {
      kind: 'hosted', ready: true, fallback: true,
      label: anyHosted.label || anyHosted.kind, connectionId: anyHosted.id, linked, localReady,
    };
  }
  const other = otherReady ? LLM_MODELS.find(m => m.id === otherReady) : null;
  return {
    kind: localReady ? 'local' : 'none',
    ready: localReady,
    linked,
    localReady,
    downloading: snap.status === 'downloading',
    progress: snap.progress || 0,
    downloaded: other ? { id: other.id, label: other.label } : null,
  };
}

export default useLLMStatus;
