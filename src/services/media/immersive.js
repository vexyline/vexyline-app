/**
 * Full screen without a new screen: the system bars hide (Android's
 * navigation bar too, swiped back temporarily from the edge) and come back.
 * The modules are optional — without them only the status bar hides.
 */
import { Platform, StatusBar } from 'react-native';

let NavBar = null;
try { NavBar = require('expo-navigation-bar'); } catch { NavBar = null; }   // eslint-disable-line global-require

export async function setImmersive(on) {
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
