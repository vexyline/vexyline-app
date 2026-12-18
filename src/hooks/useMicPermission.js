import { useCallback, useRef } from 'react';
import { Platform, PermissionsAndroid } from 'react-native';
import { nativeCallsAvailable } from '../platform/desktop/nativeRtc';

export function useMicPermission() {
  const granted = useRef(false);

  return useCallback(async () => {
    if (granted.current) return true;

    // Asked only when not granted yet (round 58): a request — even an already
    // granted one — opens the system's permission screen for an instant on
    // Android, which closed the keyboard and opened it again (the flicker when
    // holding the mic). A check opens nothing.
    if (Platform.OS === 'android') {
      try {
        if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) {
          granted.current = true;
          return true;
        }
      } catch {}
    }

    // The browser: its own prompt (round 65 — voice messages on the web).
    if (Platform.OS === 'web') {
      // Round 134: the Linux app records with its own microphone (no getUserMedia in its webview).
      if (!globalThis.navigator?.mediaDevices?.getUserMedia && nativeCallsAvailable()) { granted.current = true; return true; }
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(tr => tr.stop()); granted.current = true; return true; } catch { return false; }
    }

    // expo-speech-recognition owns both mic and speech perms where available.
    try {
      const ESR = require('expo-speech-recognition');
      const res = await ESR.ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (res?.granted) { granted.current = true; return true; }
    } catch {}

    if (Platform.OS === 'android') {
      try {
        const r = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone access',
            message: 'Vexyline needs the microphone to transcribe and translate speech.',
            buttonPositive: 'Allow',
          },
        );
        granted.current = r === PermissionsAndroid.RESULTS.GRANTED;
        return granted.current;
      } catch { return false; }
    }

    return false;
  }, []);
}

export default useMicPermission;
