/**
 * vexy-call — a call that goes on in the background (round 46 K2).
 *
 * Android: a foreground service (microphone, camera when it is on) with an
 * ongoing notification: the room, who is in the call, Mute / Leave — also on
 * the lock screen. WebRTC's own screen-sharing service is switched on at app
 * start. Elsewhere, or in a build without the module: safe no-ops.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';

const Native = requireOptionalNativeModule('VexyCall');

export const available = !!Native;

/** info: { title, text, muted, camera, labels: { mute, unmute, leave } } */
export function startCallService(info) { try { return Native ? Native.start(info) : false; } catch { return false; } }
export function updateCallService(info) { try { return Native ? Native.update(info) : false; } catch { return false; } }
/** Is the call's background service running (maybe left by an earlier run of the app)? */
export function callServiceRunning() { try { return Native ? !!Native.isRunning() : false; } catch { return false; } }
export function stopCallService() { try { return Native ? Native.stop() : false; } catch { return false; } }

/** The notification's buttons: fn({ action: 'mute' | 'leave' }) → unsubscribe. */
export function onCallAction(fn) {
  if (!Native?.addListener) return () => {};
  const sub = Native.addListener('onAction', fn);
  return () => sub?.remove?.();
}

/** Keep this screen out of screenshots and recordings (round 49: the app lock). Android only. */
export function setSecureScreen(on) { try { return Native?.setSecure ? Native.setSecure(!!on) : false; } catch { return false; } }

// ── Incoming calls as notifications (round 50) ─────────────────────────────
/** info: { room (host room id), caller, text, loud, labels: { answer, decline } } */
export function showIncomingCall(info) { try { return Native?.showIncoming ? Native.showIncoming(info) : false; } catch { return false; } }
export function cancelIncomingCall(room = null) { try { return Native?.cancelIncoming ? Native.cancelIncoming(room) : false; } catch { return false; } }
/** Host room ids declined on the notification while the app was not running. */
export function takeDeclines() { try { return Native?.takeDeclines ? Native.takeDeclines() || [] : []; } catch { return []; } }
export function fullScreenAllowed() { try { return Native?.fullScreenAllowed ? !!Native.fullScreenAllowed() : true; } catch { return true; } }
export function openFullScreenSettings() { try { return Native?.openFullScreenSettings ? Native.openFullScreenSettings() : false; } catch { return false; } }
/** The app over the lock screen (an incoming call opened it) — off once the call screen goes. */
export function setOverLock(on) { try { return Native?.setOverLock ? Native.setOverLock(!!on) : false; } catch { return false; } }
