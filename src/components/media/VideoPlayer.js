/**
 * One video, with the app's own controls (the system's showed the file's
 * title under the seek overlay, and its full screen was a separate screen
 * that glitched when the phone was turned).
 *
 *   tap the video        controls show / hide (they hide by themselves while playing)
 *   centre               play / pause
 *   bottom               time · a progress line you tap or drag · full screen
 *   full screen          IN PLACE: the same player in a window over everything,
 *                        system bars hidden, the screen may turn; the back
 *                        gesture or the button returns — no new screen
 *
 * Until the first frame, the still frame (poster) shows — the page opens at once.
 * `active` false pauses it (a page swiped away in the media viewer).
 * A build without expo-video shows a still card instead of crashing.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import FastImage from '../ui/FastImage';
import SeekBar from '../audio/SeekBar';
import { t as tx } from '../../i18n';
import { setImmersive, allowRotation } from '../../services/media/immersive';
import { liveFileUri, liveFileUriAsync } from '../../utils/localUri';

let Video = null;
try {
  // eslint-disable-next-line global-require
  Video = require('expo-video');
} catch { Video = null; }

const fmt = (sec = 0) => {
  const t = Math.max(0, Math.round(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const HIDE_MS = 2600;

// A tap ANYWHERE on the page (outside the video) hides its controls: the
// screen calls videoPageTouch(x, y) from its root; each player knows its box.
const pageTouch = new Set();
export function videoPageTouch(x, y) { pageTouch.forEach(f => f(x, y)); }

function Player({ uri, active, autoPlay, style, poster, onRatio }) {
  const player = Video.useVideoPlayer(uri, (p) => { p.loop = false; p.timeUpdateEventInterval = 0.25; });
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [shown, setShown] = useState(true);
  const [full, setFull] = useState(false);
  const [ratio, setRatio] = useState(null);   // the video's own width / height
  const progress = useSharedValue(0);
  const fade = useSharedValue(1);
  const hideTimer = useRef(null);
  const boxRef = useRef(null);
  useEffect(() => {
    // Measured at the tap (the page may have scrolled since).
    const f = (x, y) => {
      const node = boxRef.current;
      if (!node?.measureInWindow) { setShown(false); return; }
      node.measureInWindow((bx, by, w, h) => {
        if (x >= bx && x <= bx + w && y >= by && y <= by + h) return;   // on the video: its own tap decides
        setShown(false);
      });
    };
    pageTouch.add(f);
    return () => { pageTouch.delete(f); };
  }, []);

  useEffect(() => {
    try { if (player.status === 'readyToPlay') setReady(true); } catch { /* not yet */ }
    const subs = [
      player.addListener('playingChange', (e) => setPlaying(!!e?.isPlaying)),
      player.addListener('statusChange', (e) => { if (e?.status === 'readyToPlay') setReady(true); }),
      player.addListener('sourceLoad', (e) => {
        setDuration(e?.duration || player.duration || 0);
        const size = e?.availableVideoTracks?.[0]?.size;
        if (size?.width && size?.height) { setRatio(size.width / size.height); onRatio?.(size.width / size.height); }
      }),
      player.addListener('timeUpdate', (e) => {
        const t = e?.currentTime || 0;
        setTime(t);
        const d = player.duration || 0;
        progress.value = withTiming(d ? Math.min(1, t / d) : 0, { duration: 250, easing: Easing.linear });
      }),
      player.addListener('playToEnd', () => { setShown(true); }),
    ];
    return () => subs.forEach(s => { try { s.remove(); } catch { /* */ } });
  }, [player, progress, onRatio]);

  useEffect(() => {
    try {
      if (!active) player.pause();
      else if (autoPlay) player.play();
    } catch { /* released */ }
  }, [active, autoPlay, player]);

  // Controls fade; while playing they hide by themselves.
  useEffect(() => { fade.value = withTiming(shown ? 1 : 0, { duration: 180 }); }, [shown, fade]);
  useEffect(() => {
    clearTimeout(hideTimer.current);
    if (shown && playing) hideTimer.current = setTimeout(() => setShown(false), HIDE_MS);
    return () => clearTimeout(hideTimer.current);
  }, [shown, playing]);   // not `time` (round 83): it restarted the wait 4× a second — the bar never hid
  const controlsStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const lineStyle = useLineStyle(progress);

  const toggle = useCallback(() => {
    try { if (player.playing) player.pause(); else { if (duration && player.currentTime >= duration - 0.2) player.currentTime = 0; player.play(); } } catch { /* */ }
    setShown(true);
  }, [player, duration]);
  const seek = useCallback((ms) => { try { player.currentTime = ms / 1000; } catch { /* */ } setShown(true); }, [player]);

  const enterFull = useCallback(() => { setFull(true); setImmersive(true); allowRotation(true); }, []);
  const exitFull = useCallback(() => { setFull(false); setImmersive(false); allowRotation(false); }, []);
  useEffect(() => () => { setImmersive(false); allowRotation(false); }, []);

  // The centre is placed at the MEASURED middle of the box (not by flex):
  // flex centring drifted on some devices while the video surface laid out.
  // ONE measured box per mode: full screen measured the screen into the same
  // state, and back inline (whose layout had not changed, so no new event)
  // the button stayed at the screen's middle (round 35 P4).
  const [boxes, setBoxes] = useState({ inline: null, full: null });
  const onBoxFor = (k) => (e) => { const { width: w, height: h } = e.nativeEvent.layout; setBoxes(b => (b[k] && b[k].w === w && b[k].h === h ? b : { ...b, [k]: { w, h } })); };
  const onInline = useCallback(onBoxFor('inline'), []);   // eslint-disable-line react-hooks/exhaustive-deps
  const onFullBox = useCallback(onBoxFor('full'), []);   // eslint-disable-line react-hooks/exhaustive-deps
  const box = full ? boxes.full : boxes.inline;
  const mid = box ? { position: 'absolute', left: Math.round(box.w / 2 - 30), top: Math.round(box.h / 2 - 30), width: 60, height: 60 } : null;
  // Where the picture really is in the box (round 83): a square or upright video sat at the LEFT on
  // the web and the bar spanned the whole box. The picture is placed in the middle, and the bar is
  // as wide as the picture.
  const pic = videoRect(box, ratio);
  const center = (pe, children) => <View style={[mid || st.center, st.top]} pointerEvents={pe}>{children}</View>;

  const view = (fill) => (
    <View style={fill ? StyleSheet.absoluteFill : style} ref={fill ? undefined : boxRef} collapsable={false} onLayout={fill ? onFullBox : onInline}>
      {/* textureView: a SurfaceView is a separate window layer that lags behind
          transforms — pulling to the next entry dragged the page and left the
          picture behind (the "not smooth" pull). A texture moves with the page. */}
      <Video.VideoView player={player} style={pic || StyleSheet.absoluteFill} nativeControls={false} contentFit="contain" allowsPictureInPicture={false} surfaceType="textureView" />
      {!ready && !!poster && <FastImage source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode="contain" />}
      {/* The whole video is the tap target: controls on / off. */}
      <Pressable style={[StyleSheet.absoluteFill, st.top]} onPress={() => setShown(v => !v)} accessibilityRole="button"
        accessibilityLabel={tx('media.video.controls', 'Show or hide the video controls')} />
      {/* Loading: a spinner in the centre, ALWAYS (not part of the fading
          controls). Ready and paused: the play button, always. */}
      {!ready && (
        center('none', <View style={st.big}><ActivityIndicator color="#fff" /></View>)
      )}
      {ready && !playing && (
        center('box-none', (
          <Pressable onPress={toggle} hitSlop={12} style={st.big} accessibilityRole="button" accessibilityLabel={tx('media.video.play', 'Play')}>
            <Feather name="play" size={28} color="#fff" style={{ marginLeft: 3 }} />
          </Pressable>
        ))
      )}
      {/* While playing: pause and the bar fade in and out. No bar before the video is ready. */}
      {ready && (
        <Animated.View style={[StyleSheet.absoluteFill, st.top, controlsStyle]} pointerEvents={shown ? 'box-none' : 'none'}>
          {playing && (
            center('box-none', (
              <Pressable onPress={toggle} hitSlop={12} style={st.big} accessibilityRole="button" accessibilityLabel={tx('media.video.pause', 'Pause')}>
                <Feather name="pause" size={28} color="#fff" />
              </Pressable>
            ))
          )}
          <View style={[st.bottom, fill && st.bottomFull, pic && pic.width >= 220 && { left: pic.left, right: undefined, width: pic.width, bottom: (box?.h || 0) - pic.top - pic.height }]} pointerEvents="box-none">
            <Text style={st.time}>{`${fmt(time)} / ${fmt(duration)}`}</Text>
            <View style={st.track}>
              <View style={st.line} />
              <Animated.View style={[st.fill, lineStyle]} />
              <SeekBar bare progress={progress} duration={duration * 1000} onSeek={seek} position={time * 1000} />
            </View>
            <Pressable onPress={fill ? exitFull : enterFull} hitSlop={10} style={st.small} accessibilityRole="button"
              accessibilityLabel={fill ? tx('media.video.exitFull', 'Exit full screen') : tx('media.video.full', 'Full screen')}>
              <Feather name={fill ? 'minimize-2' : 'maximize-2'} size={17} color="#fff" />
            </Pressable>
          </View>
        </Animated.View>
      )}
    </View>
  );

  return (
    <>
      {full ? <View style={[style, { backgroundColor: '#000' }]} /> : view(false)}
      {full && (
        <Modal visible animationType="fade" onRequestClose={exitFull} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']}>
          <View style={{ flex: 1, backgroundColor: '#000' }}>{view(true)}</View>
        </Modal>
      )}
    </>
  );
}

/** The picture's rectangle inside a box (contain), or null before both are known. Pure — tested. */
export function videoRect(box, ratio) {
  if (!box?.w || !box?.h || !ratio) return null;
  const byWidth = box.w / ratio <= box.h;
  const width = Math.round(byWidth ? box.w : box.h * ratio);
  const height = Math.round(byWidth ? box.w / ratio : box.h);
  return { position: 'absolute', left: Math.round((box.w - width) / 2), top: Math.round((box.h - height) / 2), width, height };
}

function useLineStyle(progress) {
  return useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, progress.value)) * 100}%` }));
}

/**
 * Round 183: this device's video by an address the page can play NOW. In the desktop app a kept address
 * (blob:…#vxfs=…) from an earlier run is dead, and a big video comes into memory only when it is first
 * used — so it played nothing after a restart. Pictures did this since round 130 (ui/LiveImage).
 * On a phone, and for any other address: as it is.
 */
function useLiveUri(uri) {
  const [live, setLive] = useState(() => liveFileUri(uri));
  useEffect(() => {
    let on = true;
    const now = liveFileUri(uri);
    setLive(now);
    if (!now && uri) liveFileUriAsync(uri).then((u) => { if (on) setLive(u); });
    return () => { on = false; };
  }, [uri]);
  return live;
}

export default function VideoPlayer({ uri: given, active = true, autoPlay = false, style, poster = null, onRatio }) {
  const uri = useLiveUri(given);
  if (!given) return null;
  if (!uri) return <View style={[style, st.missing]}><ActivityIndicator color="#fff" /></View>;
  if (!Video?.useVideoPlayer) {
    return (
      <View style={[style, st.missing]}>
        <Feather name="film" size={36} color="#fff" />
        <Text style={st.missingTxt}>{tx('media.videoUnavailable', 'This build cannot play video yet. Update the app.')}</Text>
      </View>
    );
  }
  return <Player uri={uri} active={active} autoPlay={autoPlay} style={style} poster={poster} onRatio={onRatio} />;
}

const st = StyleSheet.create({
  missing: { alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#000' },
  missingTxt: { color: 'rgba(255,255,255,0.8)', fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  big: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: 'rgba(0,0,0,0.35)' },
  bottomFull: { paddingBottom: 22, paddingHorizontal: 20 },
  time: { color: '#fff', fontSize: 12, fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 28, justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  fill: { position: 'absolute', left: 0, height: 3, borderRadius: 2, backgroundColor: '#fff' },
  small: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  // Above the video surface (a texture, but some devices still layer it high).
  top: { zIndex: 2, elevation: 2 },
});
