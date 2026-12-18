/**
 * Selecting a message's text with the mouse on the web and the desktop app (round 125). Dragging over a
 * message to copy it ended in its menu: the release was a tap, and holding the button was a long press.
 * Now a release that leaves text selected is not a tap, and the mouse never long-presses (a right click
 * does what holding does on a phone).
 */
import { Platform } from 'react-native';

export const WEB = Platform.OS === 'web';

let lastPointer = 'touch';
if (WEB && typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType || 'mouse'; }, { capture: true, passive: true });
}

/** The last press came from a mouse (or a pen held like one) — not a finger. */
export const pressedWithMouse = () => WEB && lastPointer === 'mouse';

/** Text is selected on the page right now (the release that made it is not a tap). */
export function textSelected() {
  if (!WEB || typeof window === 'undefined' || !window.getSelection) return false;
  const s = window.getSelection();
  return !!s && !s.isCollapsed && String(s).trim().length > 0;
}
