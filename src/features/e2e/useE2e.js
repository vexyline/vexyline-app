/** Round 96: whether this device holds the encryption keys for a host account (re-renders on change). */
import { useEffect, useSyncExternalStore } from 'react';
import { hasIdentity, loadIdentity, onE2e } from '../../services/e2e/e2e';

export function useE2eReady(instanceId) {
  useEffect(() => { if (instanceId) loadIdentity(instanceId).catch(() => {}); }, [instanceId]);
  return useSyncExternalStore(onE2e, () => !!instanceId && hasIdentity(instanceId));
}
