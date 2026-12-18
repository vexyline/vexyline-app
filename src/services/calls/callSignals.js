/**
 * WebRTC signalling between phones in a call (round 45 V3): the host relays
 * offer / answer / ICE to one device; call.updated says who is in the call.
 * The MEDIA ENGINE (mediaEngine.js, react-native-webrtc) registers here when
 * the call screen loads it. No native imports here (node tests load roomSync).
 */
let engine = null;

/** engine: { onSignal(localRoomId, d), onCall(localRoomId, call), stop() } */
export function setCallEngine(e) { engine = e || null; }
export const callEngine = () => engine;
/** Can this build carry audio and video? */
export const hasMedia = () => !!engine;

export function onCallSignal(localRoomId, d) {
  if (!engine || !d?.data) return;
  try { engine.onSignal(localRoomId, d); } catch (e) { console.warn('[call] signal', e?.message); }
}
/** Who is in the room's call changed (connect to newcomers, drop who left). */
export function onCallChanged(localRoomId, call) {
  try { engine?.onCall?.(localRoomId, call); } catch (e) { console.warn('[call] update', e?.message); }
}
