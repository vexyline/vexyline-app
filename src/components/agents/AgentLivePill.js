/**
 * AN AGENT AT WORK, SEEN (round 136). In a server's Library: while Claude (or any agent with a
 * build token) works there, a glowing pill shows who it is and its latest step, each new step
 * sliding in; afterwards a quiet line says when it last acted. Tap → every step, newest first.
 * Nothing an agent does in a server is out of sight of its members.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { describe, useAgentActivity } from '../../features/agents/agentActivity';

import { useReduceMotion } from '../../ui/motion';
/** "now", "3 min ago", "2 h ago", "4 d ago". Pure — tested. */
export function ago(at, t, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(at)) / 1000));
  if (!Number.isFinite(s) || s < 45) return t('agents.ago.now', 'just now');
  if (s < 3600) return t('agents.ago.min', '{{n}} min ago', { n: Math.round(s / 60) });
  if (s < 86_400) return t('agents.ago.h', '{{n}} h ago', { n: Math.round(s / 3600) });
  return t('agents.ago.d', '{{n}} d ago', { n: Math.round(s / 86_400) });
}

const ICON = { read: 'eye', change: 'edit-3', run: 'play' };

export default function AgentLivePill({ server, theme, t }) {
  const c = theme.colors;
  const { items, live } = useAgentActivity(server);
  const [open, setOpen] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(1)).current;
  const last = items[items.length - 1] || null;
  const lastKey = last ? `${last.at}|${last.tool}|${last.target}` : '';

  // The dot breathes while an agent works.
  const calm = useReduceMotion();
  useEffect(() => {
    if (!live) { pulse.stopAnimation(); pulse.setValue(0); return undefined; }
    if (calm) { pulse.setValue(1); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [live, pulse, calm]);
  // Each new step slides in.
  useEffect(() => {
    if (!lastKey) return;
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [lastKey, enter]);

  if (!last) return null;
  const changes = items.filter(i => i.kind !== 'read').length;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button"
        accessibilityLabel={t('agents.pill.label', '{{agent}} in this server: {{step}}', { agent: last.agent, step: describe(last, t) })}
        style={({ pressed }) => [st.pill, { backgroundColor: live ? `${c.accent}14` : c.bgElevated, borderColor: live ? `${c.accent}55` : c.border, opacity: pressed ? 0.8 : 1 }]}>
        <View style={st.dotWrap}>
          {live && <Animated.View style={[st.ring, { backgroundColor: c.accent, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }]} />}
          <View style={[st.dot, { backgroundColor: live ? c.accent : c.textGhost }]} />
        </View>
        <Animated.View style={{ flex: 1, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
          <Text style={{ color: c.textPrimary, fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>
            {live ? t('agents.pill.working', '{{agent}} is building here', { agent: last.agent }) : t('agents.pill.last', '{{agent}} built here {{ago}}', { agent: last.agent, ago: ago(last.at, t) })}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 12 }} numberOfLines={1}>
            {live ? describe(last, t) : t('agents.pill.changes', '{{n}} changes — see every step', { n: changes })}
          </Text>
        </Animated.View>
        <Feather name="chevron-right" size={16} color={c.textGhost} />
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} snapTo={0.7}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 2 }}>
          <Text style={{ color: c.textPrimary, fontSize: 17, fontWeight: '800', marginBottom: 4 }}>{t('agents.sheet.title', 'What agents did here')}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 12.5, marginBottom: 8 }}>
            {t('agents.sheet.hint', 'Agents connected with a build key act as the person who made the key, with their permissions. Every step shows here as it happens.')}
          </Text>
          {[...items].reverse().map((it) => (
            <View key={`${it.at}|${it.tool}|${it.target}`} style={[st.row, { borderColor: c.border }]}>
              <Feather name={ICON[it.kind] || 'circle'} size={14} color={it.ok === false ? c.danger : it.kind === 'read' ? c.textGhost : c.accent} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: it.kind === 'read' ? c.textSecondary : c.textPrimary, fontSize: 13 }} numberOfLines={2}>
                  <Text style={{ fontWeight: '700' }}>{it.agent}</Text> {describe(it, t)}
                </Text>
                {it.ok === false && !!it.summary && <Text style={{ color: c.danger, fontSize: 12 }} numberOfLines={2}>{it.summary}</Text>}
              </View>
              <Text style={{ color: c.textGhost, fontSize: 11.5 }}>{ago(it.at, t)}</Text>
            </View>
          ))}
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const st = StyleSheet.create({
  pill: { marginHorizontal: 16, marginBottom: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dotWrap: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  ring: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: 'flex-start' },
});
