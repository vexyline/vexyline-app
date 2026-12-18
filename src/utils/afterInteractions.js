import { InteractionManager } from 'react-native';

/**
 * Run `fn` once animations and touches have settled — but never later than `maxMs` (round 73).
 * InteractionManager waits for EVERY open interaction; one that never closes (an endless animation
 * somewhere, a navigation transition on the web) kept screens on their skeleton forever — the
 * assistant editor never loaded in the web app. → { cancel() }, like runAfterInteractions.
 */
export function afterInteractions(fn, maxMs = 400) {
  let done = false;
  const run = () => { if (done) return; done = true; clearTimeout(timer); fn(); };
  const timer = setTimeout(run, maxMs);
  const task = InteractionManager.runAfterInteractions(run);
  return { cancel: () => { done = true; clearTimeout(timer); task?.cancel?.(); } };
}
