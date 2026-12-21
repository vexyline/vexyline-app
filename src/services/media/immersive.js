/**
 * Full screen without a new screen: the system bars hide (Android's
 * navigation bar too, swiped back temporarily from the edge) and come back.
 * The modules are optional — without them only the status bar hides.
 */
import { Platform, StatusBar } from 'react-native';

let NavBar = null;
try { NavBar = require('expo-navigation-bar'); } catch { NavBar = null; }   // eslint-disable-line global-require

// Round 172: who else hides in full screen (the desktop window's buttons) listens here.
let immersive = false;
const listeners = new Set();
/** Is something shown full screen now (a video, an app)? */
export const isImmersive = () => immersive;
/** Told when full screen starts or ends. → unsubscribe */
export function onImmersive(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; }

export async function setImmersive(on) {
  if (immersive !== !!on) {
    immersive = !!on;
    for (const fn of [...listeners]) { try { fn(immersive); } catch { /* a listener's fault stays its own */ } }
  }
  try { StatusBar.setHidden(!!on, 'fade'); } catch { /* */ }
  if (Platform.OS !== 'android' || !NavBar?.setVisibilityAsync) return;
  try {
    if (on) {
      await NavBar.setBehaviorAsync?.('overlay-swipe');
      await NavBar.setVisibilityAsync('hidden');
    } else {
      await NavBar.setVisibilityAsync('visible');
    }
  } catch { /* edge-to-edge builds may refuse: the bars just stay */ }
}

let Orientation = null;
try { Orientation = require('expo-screen-orientation'); } catch { Orientation = null; }   // eslint-disable-line global-require

/** Let the screen turn (a landscape video), or lock it back to portrait. */
export async function allowRotation(on) {
  if (!Orientation?.unlockAsync) return;
  try {
    if (on) await Orientation.unlockAsync();
    else await Orientation.lockAsync(Orientation.OrientationLock.PORTRAIT_UP);
  } catch { /* */ }
}
