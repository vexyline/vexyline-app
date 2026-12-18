/**
 * The app icon follows the theme — when the platform allows it.
 *
 * An app's icon is set at BUILD time. Switching it at runtime needs a native
 * "alternate app icons" module; JavaScript alone can't. This service uses one
 * if it is installed (expo-alternate-app-icons) and otherwise does nothing,
 * so the app works either way. Icons for every theme are generated in
 * assets/icons/<theme>.png (+ -foreground.png for Android).
 *
 * One-time setup to enable it (then rebuild the app):
 *   npx expo install expo-alternate-app-icons
 *   app.json → plugins: ["expo-alternate-app-icons", [
 *     { "name": "terminal", "ios": "./assets/icons/terminal.png",
 *       "android": { "foregroundImage": "./assets/icons/terminal-foreground.png", "backgroundColor": "#0C0C0F" } },
 *     … one entry per theme (see docs/STAGE0p.md for the full list) ]]
 */
let native = null;
try {
  // eslint-disable-next-line global-require, import/no-unresolved
  native = require('expo-alternate-app-icons');
} catch { native = null; }

export const canChangeIcon = () => !!native?.supportsAlternateIcons;

/** Switch to the icon for a theme; null = the default (neutral). */
export async function applyThemeIcon(themeName) {
  if (!canChangeIcon()) return false;
  try {
    await native.setAlternateAppIcon(themeName && themeName !== 'neutral' ? themeName : null);
    return true;
  } catch { return false; }
}
