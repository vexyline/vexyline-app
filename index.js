// First: dates, numbers and sorting without a new formatter per call on the phones (round 93).
import './src/platform/fastIntlInstall';
import { registerRootComponent } from 'expo';
import { loadSkia } from './src/platform/loadSkia';

import './src/platform/web/globalCss';
import App from './App';
if (__DEV__) {
  const orig = Object.defineProperty;
  Object.defineProperty = function (obj, key, desc) {
    if (key === 'current' && desc && typeof desc.set === 'function') {
      const realSet = desc.set;
      desc = {
        ...desc,
        set(v) {
          try { return realSet.call(this, v); }
          catch (e) {
            console.error('[frozen-ref] keys=', Object.keys(obj),
                          'value=', typeof v, new Error('write site'));
            throw e;
          }
        },
      };
    }
    return orig(obj, key, desc);
  };
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
if (__DEV__) {
  require('react-native/Libraries/Utilities/deepFreezeAndThrowOnMutationInDev');
  // no-op it
  const path = 'react-native/Libraries/Utilities/deepFreezeAndThrowOnMutationInDev';
  require.cache?.[require.resolve?.(path)] && delete require.cache[require.resolve(path)];
}
// Skia's CanvasKit first on the web (src/platform/loadSkia.web.js); phones start at once. If it can't
// load, the app still starts — only the drawings are missing.
// Phones register synchronously, as before.
const skia = loadSkia();
if (skia) {
  skia.catch((e) => console.warn('[skia] CanvasKit did not load', e?.message))
    .finally(() => registerRootComponent(App));
} else {
  registerRootComponent(App);
}
