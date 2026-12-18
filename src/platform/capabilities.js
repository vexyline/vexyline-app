/**
 * WHAT THIS BUILD CAN DO (round 64) — the one place that says which features exist where.
 *
 * The same code runs on Android, iOS and the web (and later desktop through Tauri). Screens never
 * test `Platform.OS` for a feature; they ask here: `can('localModels')`. A feature that is missing
 * on a platform is NOT OFFERED there (no row, no button) rather than offered and failing.
 *
 *   localModels      models that run on this device (ExecuTorch) — download, chat, embeddings
 *   onDeviceSpeech   Whisper / recognisers on the device
 *   voiceNotes       hold the mic to send a voice message (the phone's recorder; the browser's mic on the web)
 *   onDeviceTranslate ML Kit translation without a network
 *   nativeCalls      the lock-screen call notification and the background call service
 *   pushNotifications push to a closed app (Expo push / FCM)
 *   biometrics       fingerprint / face unlock
 *   largeFiles       files of any size kept between visits (the web: IndexedDB, within the browser's quota)
 *   keychain         a real keychain for tokens (the web keeps them in this site's storage)
 *   installApps      APK / app store installs, sharing to other apps
 *   runners          local network machines (a browser cannot reach them from an https page)
 *   calls            voice and video calls (WebRTC — the browser has it)
 *   hosts            linked hosts, Vexyline Cloud, servers and their assistants
 *   ggufModels       GGUF models with llama.cpp (round 117): the phone (llama.rn) and the desktop app
 *                    (its llama-server) — from Hugging Face or a file
 *
 * The desktop app (round 117) is the web build inside Tauri: IS_WEB stays true there (the same browser
 * storage and shims); PLATFORM says 'desktop' and its own table applies.
 */
import { Platform } from 'react-native';
import { isDesktop } from './desktop';

export const IS_WEB = Platform.OS === 'web';
export const IS_DESKTOP = IS_WEB && isDesktop();
export const PLATFORM = IS_DESKTOP ? 'desktop' : IS_WEB ? 'web' : Platform.OS;   // 'android' | 'ios' | 'web' | 'desktop'

const PHONE = {
  localModels: true, onDeviceSpeech: true, voiceNotes: true, onDeviceTranslate: true, nativeCalls: true, pushNotifications: true,
  biometrics: true, largeFiles: true, keychain: true, installApps: true, runners: true, calls: true, hosts: true, ggufModels: true,
};
const WEB = {
  localModels: false, onDeviceSpeech: false, voiceNotes: true, onDeviceTranslate: false, nativeCalls: false, pushNotifications: false,
  biometrics: false, largeFiles: true, keychain: false, installApps: false, runners: false, calls: true, hosts: true, ggufModels: false,
};
// The desktop app: the web build, plus llama.cpp models on the computer (ExecuTorch's are phone-only).
const DESKTOP = { ...WEB, ggufModels: true };

/** The table for a platform (tests and docs read it). Pure. */
export function capabilitiesOf(platform) {
  if (platform === 'desktop') return { ...DESKTOP };
  return platform === 'web' ? { ...WEB } : { ...PHONE };
}

const CURRENT = capabilitiesOf(PLATFORM);

/** Can this build do it? Unknown names are false (a typo never turns a feature on). */
export function can(name) {
  return CURRENT[name] === true;
}
