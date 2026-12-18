/**
 * Audio FILES on a message (round 30 A1): one card each — play, its name and
 * time, and the waveform under them, drawn with Skia (components/audio/
 * WaveStrip): still while paused, a live spectrum while playing, the played
 * part in the colour. The waveform IS the seek bar: tap or drag anywhere on
 * it (SeekBar `bare`, gestures on the UI thread) — precise to the pixel.
 *
 * Playing a card loads it into the app's player, so the docked player bar
 * shows it too (and keeps playing when you leave the room). Several files on
 * one message play one at a time.
 *
 * "Aa" (round 79) transcribes it: the text shows under the card and stays with
 * the audio's entry (services/speech/transcribeAudio).
 */
import { INVISIBLE } from './BubbleFoot';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useDispatch, useSelector, shallowEqual } from 'react-redux';
import { useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import WaveStrip from '../../audio/WaveStrip';
import SeekBar from '../../audio/SeekBar';
import audioService from '../../../services/audioService';
import { loadTrack, seekRequested } from '../../../store/slices/playerSlice';
import { useTheme } from '../../../theme';
import { t as tx } from '../../../i18n';
import { waveHeights } from '../../audio/WaveStrip';
import { knownTranscript, transcribeAudio, translateTranscript, shownTranslation, onShownTranslation, setShownTranslation, translationsOf, translatingOf, autoTranscribeOn, shouldAutoTranscribe } from '../../../services/speech/transcribeAudio';
import { transcriptionConnection } from '../../../services/llm/transcribe';
import { LANGUAGES, getLanguage } from '../../../constants/languages';
import { PickerSheet } from '../../settings/SettingsPrimitives';
import { notify } from '../../../ui/notifyStore';

/**
 * A voice message (round 82): flagged — or, from an app before round 80 that did not flag it, named
 * as one is ("Voice message 30.11.2026 13:35.wav", in any language: a date, a time, .wav). It showed
 * as a music card with that title once loaded. Pure — tested.
 */
/** A voice message's wave width, by its length: 120 px, +4 px a second, at most 220. Pure — tested. */
export const voiceWidth = (ms) => Math.round(Math.min(220, 120 + Math.max(0, (Number(ms) || 0) / 1000) * 4));

/** The wave of a voice message that is not playing: plain bars, the same shape as the playing one. */
const StaticWave = memo(function StaticWave({ seed, width, height, color }) {
  const bars = useMemo(() => waveHeights(seed || 'audio', Math.max(1, Math.floor(width / 5))), [seed, width]);
  return (
    <View style={[st.staticWave, { width }]} pointerEvents="none">
      {bars.map((v, i) => (
        <View key={i} style={{ width: 2.6, height: Math.max(2, v * 0.9 * height), borderRadius: 1.3, marginRight: 2.4, backgroundColor: color }} />
      ))}
    </View>
  );
});

export function isVoiceNote(a) {
  if (!a) return false;
  if (a.voiceNote) return true;
  const name = String(a.title || a.name || a.fileName || '');
  return /\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}:\d{2}(\.wav)?$/i.test(name) && (/\.wav$/i.test(name) || /wav/i.test(a.mime || a.blob?.mime || ''));
}

const fmt = (ms = 0) => {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export const trackIdOf = (a) => a.artifactId || a.uri || a.blob?.hash || null;
let lastWaveW = 0;   // a message wave's width (the same on every card)

const AudioCard = memo(function AudioCard({ a, tint, onLongPress, roomId, trail = null, author = null, messageId = null, sentAt = null }) {
  const theme = useTheme();
  const c = theme.colors;
  const dispatch = useDispatch();
  const id = trackIdOf(a);
  const isCurrent = useSelector(st => st.player.track?.id === id);
  const status = useSelector(st => (st.player.track?.id === id ? st.player.status : 'idle'));
  const position = useSelector(st => (st.player.track?.id === id ? st.player.positionMillis : 0));
  const duration = useSelector(st => (st.player.track?.id === id ? st.player.durationMillis : 0)) || a.durationMillis || 0;
  const playing = status === 'playing';
  // Collapsed by default (round 33 M2): a big coloured play icon, the title
  // and the length. Playing it — or tapping the title — opens the wave, and
  // it stays open (it vanished between the end and a replay — round 39 P1).
  const [opened, setOpened] = useState(false);
  // Its transcript (round 79): known from its entry, or asked for with "Aa".
  const saved = useSelector(st => knownTranscript(a, st));
  const [text, setText] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showText, setShowText] = useState(true);
  const transcript = saved || text;   // the newest (Transcribe again replaces it)
  const transcribe = useCallback(async () => {
    if (transcript) { setShowText(v => !v); return; }
    if (busy) return;
    setBusy(true);
    try { setText(await transcribeAudio(a)); setShowText(true); }
    catch (e) {
      notify({ kind: 'error', icon: 'mic-off', text: e?.code === 'noProvider'
        ? tx('room.transcribe.noProvider', 'Nothing here turns speech into text yet — sign in to Vexyline Cloud or set Speech to text in Routing')
        : e?.code === 'empty' ? tx('room.transcribe.empty', 'No words were heard in it')
          : tx('room.transcribe.failed', 'Could not transcribe it — try again') });
    } finally { setBusy(false); }
  }, [a, busy, transcript]);

  // Transcribed by itself (round 83) when the room says so (its setting, else Settings → Rooms): a
  // voice message of the last day, once — not every old one scrolled past (each costs a request).
  const autoOn = useSelector(st => !!roomId && autoTranscribeOn(st, roomId));
  useEffect(() => {
    if (!autoOn || transcript || busy || !isVoiceNote(a) || !shouldAutoTranscribe(sentAt) || !transcriptionConnection()) return;
    let live = true;
    transcribeAudio(a).then((x) => { if (live) setText(x); }).catch(() => {});
    return () => { live = false; };
  }, [autoOn, a, sentAt]);   // eslint-disable-line react-hooks/exhaustive-deps

  const start = useCallback(() => {
    setOpened(true);   // the wave stays while it reloads to play again (round 39 P1)
    // Where it was started: the player's previous / next walk this room's audio.
    // A voice message (round 80): the player bar shows who said it, with a voice mark, not the file's name.
    const voice = isVoiceNote(a);
    const track = { id, uri: a.uri, title: voice ? (author || tx('room.voiceNote.fileName', 'Voice message')) : a.title || tx('room.audioFile.untitled', 'Audio'),
      voice, artifactId: a.artifactId || null, context: roomId ? { kind: 'room', roomId } : null };
    dispatch(loadTrack(track));
    audioService.play(track);
  }, [id, a.uri, a.title, a.artifactId, a.voiceNote, author, roomId, dispatch]);   // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = useCallback(() => { if (!isCurrent) start(); else audioService.toggle(); }, [isCurrent, start]);
  const seek = useCallback((ms) => {
    if (!isCurrent) start();
    seekGuard.current = { at: Date.now(), f: duration ? ms / duration : 0 };
    prog.value = duration ? Math.min(1, ms / duration) : 0;
    dispatch(seekRequested(ms));
    audioService.seek(ms);
  }, [isCurrent, start, duration, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  // The wave follows the position, eased between the player's updates; right
  // after a seek, older positions must not pull it back. It starts where the
  // player is, not at 0 (no jump on mount).
  const prog = useSharedValue(duration ? Math.min(1, position / duration) : 0);
  const seekGuard = useRef(null);
  const dragging = useSharedValue(0);   // a finger on the wave: it follows the finger only
  useEffect(() => {
    if (dragging.value) return;
    const f = duration ? Math.min(1, position / duration) : 0;
    const g = seekGuard.current;
    if (g && Date.now() - g.at < 900 && Math.abs(f - g.f) > 0.02) return;
    seekGuard.current = null;
    prog.value = withTiming(f, { duration: 260, easing: Easing.linear });
  }, [position, duration, prog]);

  const [w, setW] = useState(lastWaveW);   // last width seen: drawn in the first frame
  const showWave = opened || isCurrent;
  // Its file still on the way (another device's voice message): ask for it again now and then.
  useEffect(() => {
    // …or its file is gone from this device (round 83: after signing out and in, voice messages kept
    // an address with nothing there and did not play).
    // eslint-disable-next-line global-require
    const gone = !!a.uri && !require('../../../services/server/roomSync').fileThere(a.uri);
    if ((a.uri && !gone) || !a.blob?.hash || !roomId || !messageId) return undefined;
    // eslint-disable-next-line global-require
    const again = () => require('../../../services/server/roomSync').refetchFiles(roomId, messageId).catch(() => {});
    again();
    const t = setInterval(again, 20000);
    return () => clearInterval(t);
  }, [a.uri, a.blob?.hash, roomId, messageId]);
  const aaButton = (
    <Pressable onPress={transcribe} onLongPress={onLongPress} hitSlop={8} style={st.aa} accessibilityRole="button"
      accessibilityLabel={transcript ? (showText ? tx('room.transcribe.hide', 'Hide the text') : tx('room.transcribe.show', 'Show the text')) : tx('room.transcribe.do', 'Transcribe')}>
      {busy ? <ActivityIndicator size="small" color={tint} /> : <Text style={[st.aaText, { color: transcript ? tint : c.textGhost }]}>{tx('room.transcribe.mark', 'Aa')}</Text>}
    </Pressable>
  );
  // The transcript, and its translations (round 85, asked for — the style of a text message's):
  // one shown at a time; the globe at its foot with the shown language's code. Tap: translate into
  // your language, or, once there are translations, go to the next one (and back to the transcript).
  // Long-press: another language. Translating: a globe and a spinner.
  const myTarget = useSelector(st => st.ui?.defaultTargetLang || st.ui?.appLanguage || 'en');
  const [, bump] = useState(0);
  useEffect(() => onShownTranslation(() => bump(n => n + 1)), []);
  const shownLang = shownTranslation(a);
  const working = translatingOf(a);
  const trs = useSelector(st => (transcript ? translationsOf(a, st) : []), shallowEqual);
  const [pickLang, setPickLang] = useState(false);
  const view = (shownLang && shownLang !== 'orig' && trs.find(r => r.to === shownLang)) || null;
  const fromLang = trs.find(r => r.from && r.from !== 'auto')?.from || null;
  const doTranslate = useCallback(async (to) => {
    setShownTranslation(a, to);
    try { await translateTranscript(a, to); } catch (e) {
      setShownTranslation(a, 'orig');
      notify({ kind: 'error', icon: 'alert-triangle', text: tx('room.transcribe.translateFailed', 'Could not translate it — is translation set up (Settings → Translation)?'), detail: e?.detail || null });
    }
  }, [a]);
  const onGlobe = () => {
    if (!trs.length) {
      if (fromLang && fromLang === myTarget) setPickLang(true); else doTranslate(myTarget);
      return;
    }
    const order = ['orig', ...trs.map(r => r.to)];
    const i = order.indexOf(view ? view.to : 'orig');
    setShownTranslation(a, order[(i + 1) % order.length]);
  };
  const code = (l) => String(l || '').split('-')[0].toUpperCase();
  const lineCard = isVoiceNote(a) || !a.uri;   // a voice message's one line (the text is its last part)
  const textBlock = !!transcript && showText && (
    <View style={st.trBox}>
      <Text selectable style={[st.transcript, { color: view ? c.textPrimary : c.textSecondary }]} onLongPress={onLongPress}>{view ? view.text : transcript}</Text>
      <View style={st.trFoot}>
        {working ? (
          <View style={st.trBtn} accessibilityLabel={tx('room.ui.bubbleFoot.translating', 'Translating')}>
            <Feather name="globe" size={12} color={c.textGhost} />
            <ActivityIndicator size="small" color={c.textGhost} style={{ transform: [{ scale: 0.6 }] }} />
            <Text style={[st.trCode, { color: c.textGhost }]}>{code(working)}</Text>
          </View>
        ) : (
          <Pressable onPress={onGlobe} onLongPress={() => setPickLang(true)} hitSlop={8} style={st.trBtn} accessibilityRole="button"
            accessibilityLabel={trs.length ? tx('room.transcribe.nextLanguage', 'Show another language — hold to choose') : tx('room.transcribe.translateTo', 'Translate to {{lang}}', { lang: getLanguage(myTarget)?.name || code(myTarget) })}>
            <Feather name={view ? 'corner-up-left' : 'globe'} size={12} color={view ? tint : c.textGhost} />
            <Text style={[st.trCode, { color: view ? tint : c.textGhost }]}>{view ? `${code(view.from === 'auto' ? '' : view.from)}${view.from && view.from !== 'auto' ? '→' : ''}${code(view.to)}` : code(fromLang)}</Text>
            {trs.length > 1 && <Text style={[st.trCode, { color: c.textGhost }]}>{trs.length}</Text>}
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        {lineCard && trail ? <Text style={st.trail}>{trail}</Text> : null}
      </View>
      {pickLang && (
        <PickerSheet visible onClose={() => setPickLang(false)} title={tx('room.transcribe.translateInto', 'Translate into')}
          data={LANGUAGES.map(l => ({ id: l.code, label: `${l.flag || ''}  ${l.nativeName || l.name}`.trim(), meta: l.code.toUpperCase() }))}
          selectedId={view?.to || myTarget}
          // PickerSheet hands the ITEM (it said "translated to [object Object]").
          onSelect={(item) => { setPickLang(false); doTranslate(item.id); }} />
      )}
    </View>
  );
  // With the text under it, the message's time sits at the text's foot, not on the play line.
  const rowTrail = textBlock && lineCard ? null : trail;

  // A VOICE MESSAGE (round 80): one line — play, the wave (the seek bar), the time; no title.
  // While its file is still coming from another device: a spinner where play is, a flat wave.
  if (isVoiceNote(a) || !a.uri) {
    const missing = !a.uri;
    const lost = missing && !a.blob?.hash;
    return (
      <View style={st.card}>
        <View style={st.row}>
          <Pressable onPress={missing ? undefined : toggle} onLongPress={onLongPress} delayLongPress={320} hitSlop={8} disabled={missing}
            style={({ pressed }) => [st.play, pressed && { transform: [{ scale: 0.92 }] }]} accessibilityRole="button"
            accessibilityLabel={playing ? tx('room.ui.inlineAudioPlayer.pause', 'Pause') : tx('room.ui.inlineAudioPlayer.play', 'Play')}>
            {status === 'loading' || (missing && !lost)
              ? <ActivityIndicator size="small" color={tint} />
              : <Ionicons name={lost ? 'mic-off' : playing ? 'pause' : 'play'} size={lost ? 20 : 28} color={lost ? c.textGhost : tint} style={!playing && !lost && { marginLeft: 2 }} />}
          </Pressable>
          {/* As long as the message (round 83): the time follows the wave — it stretched across the
              bubble, a big gap before the time. Only the one that is playing draws on a canvas; the
              others are plain bars (scrolling through many voice messages froze). */}
          {/* Round 138 ("the audio message got stretched by its transcription but the sound wave is the same
              size"): at least as long as the message, and as wide as the bubble when its text widens it. */}
          <View style={[st.voiceWave, { minWidth: lost ? undefined : voiceWidth(duration), flexGrow: 1, flexShrink: 1 }, lost && { flex: 1 }, missing && { opacity: 0.45 }]} onLayout={e => { const x = Math.round(e.nativeEvent.layout.width); if (x !== w) setW(x); }}>
            {lost
              ? <Text style={[st.time, { color: c.textGhost }]}>{tx('room.voiceNote.lost', 'This voice message did not arrive')}</Text>
              : w > 0 && (isCurrent
                ? <WaveStrip seed={id} width={w} height={30} progress={prog} playing={playing}
                    tint={tint} tintEnd={tint} base={`${c.textGhost}40`} maxBar={0.9} />
                : <StaticWave seed={id} width={w} height={30} color={`${c.textGhost}66`} />
              )}
            {!missing && <SeekBar bare progress={prog} dragging={dragging} position={position} duration={duration} onSeek={seek} />}
          </View>
          {!missing && aaButton}
        </View>
        {/* Round 125: the length on a line of its own under the wave, level with the message's time at
            the bubble's foot (one line box, 14 px, for both) — on the web the length sat lower than the
            time and the Aa between them, every bubble a little different. */}
        {!lost && (
          <View style={[st.voiceFoot, rowTrail && st.voiceFootLast]}>
            <Text style={[st.voiceTime, { color: c.textGhost }]}>{missing ? '' : (isCurrent && position > 0 ? fmt(position) : fmt(duration))}</Text>
            <View style={{ flex: 1 }} />
            {rowTrail ? <Text style={[st.voiceTime, st.trail]}>{rowTrail}</Text> : null}
          </View>
        )}
        {textBlock}
      </View>
    );
  }
  return (
    <View style={st.card}>
      <View style={st.row}>
        <Pressable onPress={toggle} onLongPress={onLongPress} delayLongPress={320} hitSlop={8}
          style={({ pressed }) => [st.play, pressed && { transform: [{ scale: 0.92 }] }]} accessibilityRole="button"
          accessibilityLabel={playing ? tx('room.ui.inlineAudioPlayer.pause', 'Pause') : tx('room.ui.inlineAudioPlayer.play', 'Play')}>
          {status === 'loading'
            ? <ActivityIndicator size="small" color={tint} />
            // SOLID glyphs, no circle — the docked player's (round 35 P10).
            : <Ionicons name={playing ? 'pause' : 'play'} size={28} color={tint} style={!playing && { marginLeft: 2 }} />}
        </Pressable>
        <Pressable onPress={() => setOpened(v => !v)} onLongPress={onLongPress} delayLongPress={320} style={{ flex: 1, minWidth: 0 }}
          accessibilityRole="button" accessibilityState={{ expanded: showWave }}>
          <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{a.title || tx('room.audioFile.untitled', 'Audio')}</Text>
          <Text style={[st.time, { color: c.textGhost }]}>
            {isCurrent ? `${fmt(position)} / ${fmt(duration)}` : fmt(duration)}
            {/* Room for the message's time on this line when the audio ends the bubble (round 40 B3). */}
            {rowTrail ? <Text style={st.trail}>{`  ${rowTrail}`}</Text> : null}
          </Text>
        </Pressable>
        <View style={st.aaTop}>{aaButton}</View>
      </View>
      {textBlock}
      {showWave && (
        <View style={st.wave} onLayout={e => { const x = Math.round(e.nativeEvent.layout.width); lastWaveW = x; setW(x); }}>
          {w > 0 && (
            <WaveStrip seed={id} width={w} height={34} progress={prog} playing={playing}
              tint={tint} tintEnd={tint} base={`${c.textGhost}40`} maxBar={0.9} />
          )}
          <SeekBar bare progress={prog} dragging={dragging} position={position} duration={duration} onSeek={seek} />
        </View>
      )}
    </View>
  );
});

/** Several files: ONE block, a row each (round 40 B3) — no border or tint of its own (round 41 R2): it is the bubble's. */
function AudioFiles({ files, color, onLongPress, roomId = null, trail = null, author = null, messageId = null, sentAt = null }) {
  const theme = useTheme();
  if (!files?.length) return null;
  const tint = color || theme.colors.accent;
  const many = files.length > 1;
  return (
    <View style={[st.wrap, many && st.group]}>
      {files.map((a, i) => (
        <View key={trackIdOf(a) || a.blob?.hash || i} style={many && i > 0 ? [st.sep, { borderTopColor: `${tint}26` }] : null}>
          <AudioCard a={a} tint={tint} onLongPress={onLongPress} roomId={roomId} trail={i === files.length - 1 ? trail : null} author={author} messageId={messageId} sentAt={sentAt} />
        </View>
      ))}
    </View>
  );
}

export default memo(AudioFiles);

const st = StyleSheet.create({
  wrap: { gap: 6, marginTop: 2, minWidth: 210 },
  group: { gap: 0 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth },
  card: { paddingRight: 2, paddingVertical: 2, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  play: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  trail: { fontSize: 11, color: INVISIBLE },
  title: { fontSize: 14, fontWeight: '600' },
  time: { fontSize: 11.5, marginTop: 1, fontVariant: ['tabular-nums'] },
  wave: { height: 34, justifyContent: 'center' },
  voiceWave: { minWidth: 120, height: 30, justifyContent: 'center' },
  staticWave: { flexDirection: 'row', alignItems: 'center', height: 30, overflow: 'hidden' },
  voiceTime: { fontSize: 11, lineHeight: 14, includeFontPadding: false, fontVariant: ['tabular-nums'] },
  // Under the wave, from where the wave starts (the play button and the gap: 32 + 6).
  voiceFoot: { flexDirection: 'row', alignItems: 'center', paddingLeft: 38, height: 14, marginTop: -2 },
  // The card's last line: on the bubble's own time line (6 px of the bubble's padding and the card's 2
  // under it, the time 5 px above the bubble's edge).
  voiceFootLast: { marginBottom: -3 },
  aa: { minWidth: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  aaText: { fontSize: 14, fontWeight: '800' },
  aaTop: { alignSelf: 'flex-start', height: 22, justifyContent: 'center' },
  // The whole width of the bubble (round 85: it started under the play button, a column left empty).
  trBox: { paddingLeft: 2, paddingRight: 2, paddingTop: 2 },
  transcript: { fontSize: 13.5, lineHeight: 19 },
  trFoot: { flexDirection: 'row', alignItems: 'center', marginTop: 2, minHeight: 16 },
  trBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 16 },
  trCode: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
});
