/**
 * Round 115 — saved before Claude Haiku became Vexyline Cloud's default: the Cloud connection's chat
 * model was the old default "vx-free" → "Chosen for you" (the host's default: Haiku a number of times
 * a day, then the free model). Once (`r115`); a model picked later stays. No imports: the store's
 * migrations use it. Pure — tested.
 */
const CLOUD_MODELS_ID = 'vexyline-cloud';

export function upgradeCloudDefault(connections) {
  if (!connections?.connections) return connections;
  return { ...connections, connections: connections.connections.map(c => (c.id === CLOUD_MODELS_ID && (c.managed === 'cloud' || c.managed === 'guest') && !c.r115
    ? { ...c, r115: true, ...(c.model === 'vx-free' ? { model: 'auto' } : {}) } : c)) };
}
