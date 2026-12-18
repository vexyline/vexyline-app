import { useSyncExternalStore } from 'react';
import { lockState, subscribeLock } from '../../services/security/appLock';

/** { ready, enabled, locked, waitUntil } — re-renders on change. */
export const useAppLock = () => useSyncExternalStore(subscribeLock, lockState, lockState);
