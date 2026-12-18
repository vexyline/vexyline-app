/**
 * Artifacts are pointed at from elsewhere (message.audio.artifactId). Whoever
 * owns such a pointer subscribes here instead of the notebook knowing about rooms.
 */
const listeners = new Set();
export const notebookEvents = {
  onRemoved(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  removed(artifacts) {
    listeners.forEach(fn => { try { fn(artifacts); } catch (e) { console.warn('[library] listener', e); } });
  },
};
