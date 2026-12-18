/**
 * The screen an app shows before it runs: its icon, its name, what it is,
 * and Start. Decorated with the app's colour (its icon's colour, else the
 * theme accent) — soft rings behind the icon, a tinted button.
 *
 * Plain views and one small Skia gradient (no web view): it is on screen in
 * the first frame and costs next to nothing, which is also what makes it safe to open while an
 * assistant is still writing the app.
 *
 * `kind` (appSettings.starter) picks the design; 'default' is the only one
 * now — the place for more (a splash image, the app's own start page).
 */
import React, { memo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import AppReadme, { readmePath } from './AppReadme';
import AppHero from './AppHero';
import { listFiles } from '../../../services/workspace/storage';

/**
 * Round 41 L2: the icon in a circle at the centre of the screen (AppHero —
 * the loading screen has it in the same place, so Start does not move it),
 * the name and Start under it; the README, when there is one, below the
 * fold — "About this app ⌄" at the bottom says it is there.
 */
function AppStarter({ artifact, theme, tr, color, engine, updating, onStart, height = 0, fill = false }) {
  const c = theme.colors;
  const tint = color || c.accent;
  const { height: winH } = useWindowDimensions();
  const h = height || Math.round(winH * 0.75);
  const [hasReadme] = useState(() => hasReadmeOf(artifact));
  // No README below (round 49): the starter IS the area — laid out by flex, no measured number at all.
  const flexed = fill && !hasReadme;
  const kindText = [
    engine === 'canvas' ? tr('notebook.app.kindCanvas', 'Drawn app') : engine === 'bevy' ? tr('notebook.app.kindBevy', 'Bevy game') : tr('notebook.app.kindWeb', 'Web app'),
    artifact.workspaceId ? tr('notebook.app.kindProject', 'project') : tr('notebook.app.kindPage', 'one page'),
  ].join(' · ');
  // What it is, in a line (round 44 P1): what its publisher wrote, or its summary.
  const about = artifact.publishedInfo?.description || artifact.summary || null;
  const by = artifact.publishedInfo?.by || null;
  return (
    <View style={flexed ? { flex: 1 } : null}>
      <AppHero height={flexed ? 0 : h} artifact={artifact} tint={tint}>
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{artifact.title || tr('notebook.app.untitled', 'App')}</Text>
        <Text style={[st.meta, { color: c.textSecondary }]}>{by ? `${kindText} · ${tr('apps.by', 'by {{name}}', { name: by })}` : kindText}</Text>
        {!!about && <Text style={[st.about, { color: c.textSecondary }]} numberOfLines={3}>{about}</Text>}
        {updating && (
          <View style={[st.updating, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
            <ActivityIndicator size="small" color={tint} />
            <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{tr('notebook.app.beingWritten', 'Being written — start it any time')}</Text>
          </View>
        )}
        <Pressable onPress={onStart} accessibilityRole="button" accessibilityLabel={tr('notebook.app.start', 'Start')}
          style={({ pressed }) => [st.start, { backgroundColor: tint, shadowColor: tint }, pressed && { transform: [{ scale: 0.97 }], opacity: 0.92 }]}>
          <Feather name="play" size={18} color="#fff" />
          <Text style={st.startText}>{tr('notebook.app.start', 'Start')}</Text>
        </Pressable>
      </AppHero>
      {hasReadme && (
        <View style={[st.more, { top: h - 40 }]} pointerEvents="none">
          <Text style={{ fontSize: 12.5, color: c.textGhost }}>{tr('notebook.app.aboutBelow', 'About this app')}</Text>
          <Feather name="chevron-down" size={15} color={c.textGhost} />
        </View>
      )}
      {/* The app's README.md (a project only): what it is, how to use it —
          its links to other .md files open here. */}
      {hasReadme && <View style={st.readme}><AppReadme workspaceId={artifact.workspaceId} theme={theme} tr={tr} tint={tint} plain /></View>}
    </View>
  );
}

export default memo(AppStarter);

/** Does a project carry a README.md (then the starter scrolls, the README under it). */
export function hasReadmeOf(artifact) {
  try { return !!artifact?.workspaceId && !!readmePath(listFiles(artifact.workspaceId)); } catch { return false; }
}


const st = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '800', textAlign: 'center', letterSpacing: -0.5 },
  about: { fontSize: 14.5, lineHeight: 20, marginTop: 10, textAlign: 'center', maxWidth: 320 },
  meta: { fontSize: 13.5, marginTop: 6, textAlign: 'center' },
  updating: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  start: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24, paddingHorizontal: 34, height: 52, borderRadius: 26,
    elevation: 6, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 },
  },
  startText: { color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: 0.2 },
  more: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  readme: { paddingHorizontal: 20, paddingBottom: 40 },
});
