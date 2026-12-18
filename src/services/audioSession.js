/**
 * react-native-audio-api owns its own session and permission. Configuring it
 * once, lazily, keeps the require guarded for Expo Go — importing the module
 * at file scope crashes there.
 */
let configured = false;

export function audioApi() {
  try { return require('react-native-audio-api'); } catch { return null; }
}

export async function prepareRecordingSession() {
  const api = audioApi();
  if (!api) return false;
  const { AudioManager } = api;

  try {
    if (!configured) {
      AudioManager.setAudioSessionOptions?.({
        iosCategory: 'playAndRecord',
        iosMode: 'spokenAudio',
        iosOptions: ['allowBluetooth', 'defaultToSpeaker'],
      });
      configured = true;
    }
    // Checked first, asked only when missing (round 81). On Android a request — even for a permission
    // already granted — opens the system's permission screen for an instant: the app lost window focus,
    // the held mic's touch was cancelled (the voice message stopped) and the keyboard came back.
    let now = null;
    try { now = await AudioManager.checkRecordingPermissions?.(); } catch { /* older versions */ }
    if (now === 'Granted' || now === true) return true;
    const granted = await AudioManager.requestRecordingPermissions?.();
    // Older versions return undefined and handle permission natively.
    return granted !== false && granted !== 'Denied';
  } catch (e) {
    console.warn('[audio] session setup failed', e);
    return false;
  }
}
