import { InteractionManager } from 'react-native';
import { initExecutorch } from 'react-native-executorch';
import { ExpoResourceFetcher } from 'react-native-executorch-expo-resource-fetcher';

let promise = null;

export function ensureExecutorch() {
  if (promise) return promise;
  promise = new Promise(resolve => {
    InteractionManager.runAfterInteractions(async () => {
      try {
        await initExecutorch({ resourceFetcher: ExpoResourceFetcher });
        resolve(true);
      } catch (e) {
        if (__DEV__) console.log('[ET] initExecutorch skipped:', e?.message); // Expo Go — safe no-op
        resolve(false);
      }
    });
  });
  return promise;
}
