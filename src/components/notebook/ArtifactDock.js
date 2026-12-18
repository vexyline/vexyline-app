/**
 * The panel at the bottom of an entry: how it's shown and what's being done
 * with it. Swipe it up/down (or tap the handle) to expand/collapse.
 *
 *   Rendered | Text     formatted, or the original text as one selectable
 *                       block (for text entries)
 *   Audio               "Generating audio" with progress while Speak runs
 *                       (started from the ⋯ actions), then play/pause
 */
import { t as tx } from '../../i18n';
import React, { memo, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, PanResponder, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import audioService from '../../services/audioService';
import { cancelJob } from '../../services/jobs/jobs';
import { cmp } from '../../utils/compare';

const EMPTY = {};

function ArtifactDock({ artifact, theme, t, mode, onMode, canSwitch, bottomInset = 0 }) {
  const c = theme.colors;
  const [open, setOpen] = useState(false)   // closed: the corner button; it opens on a tap;
  const jobs = useSelector(st => st.jobs.byId) || EMPTY;
  const speaking = useMemo(() => Object.values(jobs)
    .filter(j => j.kind === 'tts' && j.artifactId === artifact.id)
    .sort((a, b) => cmp(b.createdAt, a.createdAt))[0] || null, [jobs, artifact.id]);
  const trackId = `art_${artifact.id}`;
  const player = useSelector(st => st.player);
  const isThis = player?.track?.id === trackId;
  const playing = isThis && player.status === 'playing';

  // Swipe: up opens, down closes (a tap on the handle toggles).
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderRelease: (e, g) => { if (g.dy > 20) setOpen(false); else if (g.dy < -20) setOpen(true); },
  })).current;

  const generating = speaking?.status === 'running';
  const hasAudio = generating || isThis;
  if (!canSwitch && !hasAudio) return null;

  // Collapsed: one small round button in the corner.
  if (!open) {
    return (
      <View style={[st.cornerWrap, { bottom: bottomInset + 14 }]} pointerEvents="box-none">
        <Pressable onPress={() => setOpen(true)} {...pan.panHandlers}
          style={({ pressed }) => [st.knob, { backgroundColor: c.bgElevated, borderColor: c.border }, pressed && { opacity: 0.8 }]}
          accessibilityLabel={tx('notebook.ui.artifactDock.showViewOptions', 'Show view options')}>
          {generating ? <ActivityIndicator size="small" color={c.accent} /> : <Feather name="sliders" size={16} color={c.textSecondary} />}
        </Pressable>
      </View>
    );
  }

  const textMode = mode === 'text';
  return (
    <View style={[st.cornerWrap, { bottom: bottomInset + 14 }]} pointerEvents="box-none">
      <View {...pan.panHandlers} style={[st.pill, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        {canSwitch && (
          // ONE button: shows the current view; tap switches.
          <Pressable onPress={() => onMode(textMode ? 'rendered' : 'text')}
            style={({ pressed }) => [st.modeBtn, { backgroundColor: textMode ? c.accentMuted : c.bgBase }, pressed && { opacity: 0.8 }]}
            accessibilityRole="button" accessibilityLabel={textMode ? tx('notebook.ui.artifactDock.showFormatted', 'Show formatted') : tx('notebook.ui.artifactDock.showOriginalText', 'Show original text')}>
            <Feather name={textMode ? 'type' : 'eye'} size={15} color={textMode ? c.accent : c.textPrimary} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: textMode ? c.accent : c.textPrimary }}>
              {textMode ? t('notebook.view.text', 'Text') : t('notebook.view.rendered', 'Rendered')}
            </Text>
          </Pressable>
        )}
        {generating && (
          <View style={st.audio}>
            <ActivityIndicator size="small" color={c.accent} />
            <Text style={{ fontSize: 12.5, color: c.textSecondary }}>
              {`${t('notebook.audio.generating', 'Generating audio')}${speaking.progress != null ? ` ${Math.round(speaking.progress * 100)}%` : ''}`}
            </Text>
            <Pressable onPress={() => cancelJob(speaking.id)} hitSlop={8} accessibilityLabel={tx('notebook.ui.artifactDock.stop', 'Stop')}>
              <Feather name="x" size={15} color={c.textGhost} />
            </Pressable>
          </View>
        )}
        {!generating && isThis && (
          <Pressable onPress={() => audioService.toggle()} style={[st.play, { backgroundColor: c.accent }]} accessibilityLabel={playing ? tx('notebook.ui.artifactDock.pause', 'Pause') : tx('notebook.ui.artifactDock.play', 'Play')}>
            <Feather name={playing ? 'pause' : 'play'} size={14} color={c.bgBase} />
          </Pressable>
        )}
        <Pressable onPress={() => setOpen(false)} hitSlop={10} style={st.hide} accessibilityLabel={tx('notebook.ui.artifactDock.hide', 'Hide')}>
          <Feather name="chevron-down" size={16} color={c.textGhost} />
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  cornerWrap: { position: 'absolute', right: 14, left: 14, alignItems: 'flex-end' },
  knob: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 24, padding: 5, paddingLeft: 5,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 16 },
  audio: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 4 },
  play: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  hide: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
});

export default memo(ArtifactDock);
