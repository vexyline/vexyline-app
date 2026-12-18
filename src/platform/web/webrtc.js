/**
 * WEB stand-in for react-native-webrtc (round 64): the browser has WebRTC itself. RTCView becomes a
 * <video> playing the stream (the phone's API passes `streamURL` = stream.toURL(); on the web the
 * stream object is kept on a map by that id).
 */
import React, { useEffect, useRef, useState } from 'react';
import { nativeCallsAvailable, NativePeerConnection, NativeStream, NativeTrack, mediaDevices as nativeDevices, subscribeFrames, setViewSize } from '../desktop/nativeRtc';

const g = globalThis;
const streams = new Map();
if (g.MediaStream && !g.MediaStream.prototype.toURL) {
  g.MediaStream.prototype.toURL = function toURL() { streams.set(this.id, this); return this.id; };
}
/**
 * The others' voices (round 92: "mobile web: mics in a call only work with the camera on"): a browser
 * plays a remote stream only through a media element — the <video> of RTCView. With cameras off there
 * was none, so nobody was heard. Every remote AUDIO track now plays in a hidden <audio> of its own;
 * the videos are muted (their sound would be heard twice).
 */
const players = new Map();   // track id → <audio>
function playAudio(track) {
  if (!track || track.kind !== 'audio' || players.has(track.id) || !g.document) return;
  const el = g.document.createElement('audio');
  el.autoplay = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.style.display = 'none';
  el.srcObject = new g.MediaStream([track]);
  g.document.body.appendChild(el);
  players.set(track.id, el);
  el.play?.().catch(() => {});
  const gone = () => { const x = players.get(track.id); if (x) { x.srcObject = null; x.remove(); players.delete(track.id); } };
  track.addEventListener?.('ended', gone);
}
const Base = g.RTCPeerConnection;
/**
 * Round 134–135: the Linux desktop app's webview (WebKitGTK) has no WebRTC — the app's own engine
 * (platform/desktop/nativeRtc.js → Rust) stands in: voice, cameras, screens.
 */
const NATIVE = !Base && nativeCallsAvailable();
class PlayingPeerConnection extends (Base || Object) {
  constructor(...args) {
    super(...args);
    this.addEventListener('track', (e) => playAudio(e.track));
    this.addEventListener('connectionstatechange', () => {
      if (['closed', 'failed'].includes(this.connectionState)) for (const r of this.getReceivers?.() || []) if (r.track?.kind === 'audio') { const x = players.get(r.track.id); if (x) { x.srcObject = null; x.remove(); players.delete(r.track.id); } }
    });
  }
  close() {
    for (const r of this.getReceivers?.() || []) if (r.track?.kind === 'audio') { const x = players.get(r.track.id); if (x) { x.srcObject = null; x.remove(); players.delete(r.track.id); } }
    return super.close();
  }
}
export const RTCPeerConnection = Base ? PlayingPeerConnection : (NATIVE ? NativePeerConnection : undefined);
export const RTCIceCandidate = g.RTCIceCandidate;
export const RTCSessionDescription = g.RTCSessionDescription;
export const MediaStream = NATIVE ? NativeStream : g.MediaStream;
export const MediaStreamTrack = NATIVE ? NativeTrack : g.MediaStreamTrack;
export const mediaDevices = NATIVE ? nativeDevices : g.navigator?.mediaDevices;
export const permissions = { query: async () => 'granted' };
export function registerGlobals() {}

/**
 * A picture from the Linux app's own engine (round 135): JPEGs drawn on a canvas as they come —
 * decoded off the main thread (createImageBitmap), the newest only.
 */
function NativePicture({ id, mirror, objectFit, style }) {
  const c = useRef(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    setLive(false);
    let busy = false;
    let next = null;
    const draw = async (jpeg) => {
      if (busy) { next = jpeg; return; }
      busy = true;
      try {
        const blob = new Blob([jpeg], { type: 'image/jpeg' });
        const bmp = await g.createImageBitmap(blob);
        const el = c.current;
        if (el) {
          if (el.width !== bmp.width) el.width = bmp.width;
          if (el.height !== bmp.height) el.height = bmp.height;
          el.getContext('2d')?.drawImage(bmp, 0, 0);
          setLive(true);
        }
        bmp.close?.();
      } catch { /* a bad frame: the next one comes */ }
      busy = false;
      if (next) { const n = next; next = null; draw(n); }
    };
    const off = subscribeFrames(id, draw);
    // Round 137: the engine makes the picture this view's size (device pixels).
    const token = {};
    let ro = null;
    const el = c.current;
    if (el && typeof g.ResizeObserver === 'function' && setViewSize) {
      const dpr = g.devicePixelRatio || 1;
      ro = new g.ResizeObserver(([e]) => { const r = e?.contentRect; if (r) setViewSize(id, token, r.width * dpr, r.height * dpr); });
      ro.observe(el);
    }
    return () => { off(); ro?.disconnect(); setViewSize?.(id, token, 0, 0); };
  }, [id]);
  const flat = flatStyle(style);
  return React.createElement('canvas', { ref: c, style: { objectFit, transform: mirror ? 'scaleX(-1)' : undefined, width: '100%', height: '100%', display: 'block', ...FADE(live), ...flat } });
}

export function RTCView({ streamURL, mirror, objectFit = 'cover', style }) {
  if (typeof streamURL === 'string' && streamURL.startsWith('vxnative:')) return React.createElement(NativePicture, { id: streamURL.slice(9), mirror, objectFit, style });
  return React.createElement(WebVideo, { streamURL, mirror, objectFit, style });
}

function WebVideo({ streamURL, mirror, objectFit, style }) {
  const v = useRef(null);
  const [live, setLive] = useState(false);
  useEffect(() => { setLive(false); if (v.current) v.current.srcObject = streams.get(streamURL) || null; }, [streamURL]);
  const flat = flatStyle(style);
  return React.createElement('video', { ref: v, autoPlay: true, playsInline: true, muted: true, onPlaying: () => setLive(true), style: { objectFit, transform: mirror ? 'scaleX(-1)' : undefined, width: '100%', height: '100%', ...FADE(live), ...flat } });
}

/** Round 135: a picture fades in once its first frame is there — no black box while it connects. */
const FADE = (live) => ({ opacity: live ? 1 : 0, transition: 'opacity 260ms ease-out' });
export default { RTCPeerConnection, RTCIceCandidate, RTCSessionDescription, MediaStream, mediaDevices, RTCView, registerGlobals };

/**
 * A React Native style (an object, a registered id, or arrays of them — NESTED arrays too) as one
 * plain object for a DOM element (round 78: a nested array put keys "0", "1" on the element's
 * style — "Failed to set an indexed property [0] on CSSStyleDeclaration" when playing audio).
 */
function flatStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatStyle));
  if (typeof style === 'object') return style;
  return {};
}
