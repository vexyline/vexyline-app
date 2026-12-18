/**
 * A profile, not a form — the sheet the entity's name opens (Discord /
 * Telegram style): banner in the entity's colour, big avatar, name and kind,
 * one primary action, then what you share with it. Everything else (edit,
 * duplicate, delete) is behind ⋮, which opens the actions sheet.
 *
 *   assistant  conversations, messages each way, notes about you, Notebook
 *              entries it made, since when; its model tiers and capabilities;
 *              what it remembers about you (categories)
 *   contact    shared conversations, messages each way, since when
 *   server     conversations in it
 *
 * Stats come from SQLite (messages) and redux (rooms, notebook); nothing is
 * stored for the profile itself.
 */
import { kindLabelOf } from '../../features/assistants/kinds';
import { t as tx } from '../../i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';

import BottomSheet from '../ui/BottomSheet';
import AssistantAvatar from '../assistants/AssistantAvatar';
import { ProfileHero, HeroAvatar, HeroIconButton, SheetHead, ActionRow, sheetStyles } from '../sheets/EntitySheetKit';
import { entityActions } from './EntitySheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import { messageStats } from '../../db/messages';
import { listMemory } from '../../db/snapshots';
import { assistantStats } from '../../db/diagnostics';
import { blueprintOf } from '../../features/assistants/blueprint';
import { LOCAL_CONNECTION } from '../../services/llm/registry';
import { LLM_MODELS } from '../../constants/models';

const EMPTY = [];
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
const fmtMs = (ms) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const fmtN = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n ?? 0));

function Stat({ value, label, theme }) {
  const c = theme.colors;
  return (
    <View style={[st.stat, { backgroundColor: c.bgElevated }]}>
      <Text style={[st.statValue, { color: c.textPrimary }]}>{value}</Text>
      <Text style={[st.statLabel, { color: c.textGhost }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Section({ title, children, theme }) {
  return (
    <View style={st.section}>
      <Text style={[st.sectionTitle, { color: theme.colors.textGhost }]}>{title}</Text>
      {children}
    </View>
  );
}

/**
 * `onAction` (round 41 E4): ⋯ shows the entity's actions IN this sheet (‹
 * back to the profile), like a server assistant's — no second sheet. Without
 * it, ⋯ calls `onMore` as before.
 */
export default function EntityProfileSheet({
  visible, entity, rooms = EMPTY, onClose, onMessage, onMore, onOpenNotes, onAction = null, onlyActions = null,
}) {
  const theme = useTheme();
  const t = useT();
  const c = theme.colors;
  const insets = useScreenInsets({ tabBar: false });
  const last = useRef(entity);
  if (entity) last.current = entity;
  const e = last.current;

  const connections = useSelector(s => s.connections?.connections) || EMPTY;
  const artifacts = useSelector(s => s.notebook?.artifacts) || EMPTY;
  const [stats, setStats] = useState(null);
  const [notes, setNotes] = useState(null);
  const [astats, setAstats] = useState(null);
  const [tab, setTab] = useState('profile');
  const [view, setView] = useState('main');   // 'main' | 'actions'
  useEffect(() => { if (!visible) setView('main'); }, [visible]);

  // Defensive: the rooms list may be catching up with a just-selected entity.
  const roomIds = useMemo(() => (rooms || EMPTY).filter(r => r && r.id).map(r => r.id), [rooms]);
  useEffect(() => {
    if (!visible || !e?.id) return undefined;
    let alive = true;
    messageStats(roomIds, e.id).then(x => alive && setStats(x)).catch(() => {});
    if (e.type === 'assistant') {
      listMemory(e.id).then(x => alive && setNotes(x?.length || 0)).catch(() => {});
      assistantStats(e.id).then(x => alive && setAstats(x)).catch(() => {});
    }
    return () => { alive = false; };
  }, [visible, e, roomIds]);

  if (!e?.id) return null;
  const isAssistant = e.type === 'assistant';
  const isServer = e.type === 'server';
  const bp = isAssistant ? blueprintOf(e) : null;
  const color = e.avatarColor || bp?.avatarColor || c.accent;
  const kind = isAssistant ? (e.isBuiltIn ? t('profile.builtIn', 'Built-in assistant') : kindLabelOf(e))
    : isServer ? t('rooms.server', 'Server') : e.type === 'self' ? t('profile.you', 'You') : t('rooms.contact', 'Contact');
  const made = isAssistant ? artifacts.filter(a => a.assistantId === e.id).length : 0;

  const tierNames = isAssistant
    ? (e.models?.length ? e.models : (e.connectionId ? [{ connectionId: e.connectionId, model: e.model, localModelId: e.localModelId }] : []))
        .map((tr) => {
          const cn = tr.connectionId === 'local' ? LOCAL_CONNECTION : connections.find(x => x.id === tr.connectionId);
          const m = tr.connectionId === 'local'
            ? (LLM_MODELS.find(x => x.id === tr.localModelId)?.label || null)
            : (tr.model || cn?.model || null);
          return `${cn?.label || cn?.kind || '?'}${m ? ` · ${m}` : ''}`;
        })
    : [];

  // The shared profile top (components/sheets/EntitySheetKit) — the same on
  // every person / assistant / space sheet (round 39 R7).
  const header = (
    <ProfileHero c={c} t={t} color={color} name={e.name} kind={kind} bannerUri={e.bannerUri || null}
      description={e.description || bp?.description || null}
      onMore={onAction ? () => setView('actions') : (onMore || null)} onClose={onClose}
      avatar={isAssistant
        ? <View style={[st.avatarRing, { borderColor: c.bgBase, backgroundColor: c.bgBase }]}><AssistantAvatar icon={bp?.avatarIcon || 'zap'} color={color} uri={e.avatarUri} size={72} /></View>
        : <HeroAvatar c={c} color={color} uri={e.avatarUri || null} letter={isServer ? null : e.name} icon={isServer ? 'globe' : null} />}
      // Icon buttons (round 41 E3): notes, message.
      buttons={<>
        {isAssistant && !!onOpenNotes && <HeroIconButton c={c} icon="bookmark" label={t('profile.notes', 'Notes')} onPress={() => onOpenNotes(e)} />}
        <HeroIconButton c={c} color={color} filled icon="message-circle" label={t('profile.message', 'Message')} onPress={() => onMessage?.(e)} />
      </>} />
  );

  if (view === 'actions' && onAction) {
    return (
      <BottomSheet visible={visible} onClose={onClose} snapTo={0.72} header={<SheetHead c={c} t={t} title={e.name} onBack={() => setView('main')} />}>
        <View style={sheetStyles.pad}>
          {entityActions(e, t, c).filter(a => a.id !== 'entity_info' && (!onlyActions || onlyActions.includes(a.id))).map(a => (
            <ActionRow key={a.id} c={c} icon={a.icon} label={a.label} danger={a.color === c.danger} onPress={() => { setView('main'); onAction(a.id); }} />
          ))}
        </View>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.72} header={header}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 14 }}>
        {/* Assistants: Profile / Performance, so figures don't crowd who it is. */}
        {isAssistant && (
          <View style={[st.tabs, { backgroundColor: c.bgElevated }]}>
            {[['profile', t('profile.tabProfile', 'Profile')], ['performance', t('profile.tabPerformance', 'Performance')]].map(([id, label]) => (
              <Pressable key={id} onPress={() => setTab(id)} style={[st.tab, tab === id && { backgroundColor: c.bgBase }]}
                accessibilityRole="tab" accessibilityState={{ selected: tab === id }}>
                <Text style={{ fontSize: 13, fontWeight: tab === id ? '700' : '500', color: tab === id ? c.textPrimary : c.textSecondary }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {isAssistant && tab === 'performance' ? (
          astats?.replies > 0 ? (
          <View style={{ gap: 12 }}>
            <View style={st.stats}>
              <Stat theme={theme} value={fmtN(astats.replies)} label={t('profile.replies', 'Replies')} />
              <Stat theme={theme} value={fmtMs(astats.medianMs)} label={t('profile.typical', 'Typical reply')} />
              <Stat theme={theme} value={fmtMs(astats.firstWordsMs)} label={t('profile.firstWords', 'First words')} />
              <Stat theme={theme} value={fmtN(astats.tokensIn + astats.tokensOut)} label={t('profile.tokens', 'Tokens')} />
            </View>
            {!!astats.models.length && (
              <Section theme={theme} title={t('profile.models', 'Models used')}>
                {astats.models.map(m => (
                  <View key={m.name} style={st.tier}>
                    <Text style={[st.tierTxt, { color: c.textPrimary }]} numberOfLines={1}>{m.name}</Text>
                    <Text style={{ color: c.textGhost, fontSize: 12 }}>{tx('home.ui.entityProfileSheet.countReplies', '{{count}} replies', { count: m.count })}</Text>
                  </View>
                ))}
              </Section>
            )}
            {!!astats.tools.length && (
              <Section theme={theme} title={t('profile.tools', 'Tools it uses most')}>
                <View style={st.badges}>
                  {astats.tools.map(tl => <Badge key={tl.name} theme={theme} icon="tool" text={`${tl.name} ×${tl.count}`} />)}
                </View>
              </Section>
            )}
            <Text style={[st.since, { color: c.textGhost }]}>
              {t('profile.perfNote', 'Medians over its recent replies. "First words" is how long the provider took to start answering.')}
            </Text>
          </View>
          ) : (
            <Text style={[st.since, { color: c.textGhost, paddingVertical: 24 }]}>
              {t('profile.noPerf', 'No timed replies yet — figures appear after it answers.')}
            </Text>
          )
        ) : (<>
        <View style={st.stats}>
          {!isServer && <Stat theme={theme} value={fmtN(roomIds.length)} label={t('profile.conversations', 'Rooms')} />}
          {isServer && <Stat theme={theme} value={fmtN(roomIds.length)} label={t('profile.rooms', 'Rooms')} />}
          <Stat theme={theme} value={stats ? fmtN(stats.total) : '…'} label={t('profile.messages', 'Messages')} />
          {isAssistant && <Stat theme={theme} value={notes == null ? '…' : fmtN(notes)} label={t('profile.notesAbout', 'Notes on you')} />}
          {isAssistant && <Stat theme={theme} value={fmtN(made)} label={t('profile.made', 'In Library')} />}
          {!isAssistant && !isServer && <Stat theme={theme} value={stats ? fmtN(stats.byEntity) : '…'} label={t('profile.fromThem', 'From them')} />}
        </View>

        {!!stats?.firstAt && (
          <Text style={[st.since, { color: c.textGhost }]}>
            {isAssistant
              ? t('profile.since', 'Talking since {{v0}} · last {{v1}}', { v0: fmtDate(stats.firstAt), v1: fmtDate(stats.lastAt) })
              : t('profile.sinceShared', 'First message {{v0}}', { v0: fmtDate(stats.firstAt) })}
            {isAssistant && stats.total ? ` · ${fmtN(stats.byEntity)} ${t('profile.repliesUnit', 'replies')}` : ''}
          </Text>
        )}

        {isAssistant && (
          <Section theme={theme} title={t('profile.answersWith', 'Answers with')}>
            {tierNames.length ? tierNames.map((n, i) => (
              <View key={`${n}_${i}`} style={st.tier}>
                <Text style={[st.tierN, { color: i === 0 ? color : c.textGhost }]}>{i + 1}</Text>
                <Text style={[st.tierTxt, { color: c.textPrimary }]} numberOfLines={1}>{n}</Text>
              </View>
            )) : <Text style={[st.tierTxt, { color: c.textSecondary }]}>{t('assistant.provider.default', 'Same as the app')}</Text>}
            <View style={st.badges}>
              {e.webSearch !== false && <Badge theme={theme} icon="globe" text={t('assistant.cap.web', 'Web')} />}
              {e.documents !== false && <Badge theme={theme} icon="file-text" text={t('assistant.cap.docs', 'Documents')} />}
              {!!bp?.tracks?.length && <Badge theme={theme} icon="bookmark" text={t('profile.keepsNotes', 'Keeps notes')} />}
            </View>
          </Section>
        )}

        {isAssistant && !!bp?.tracks?.length && (
          <Section theme={theme} title={t('profile.remembers', 'Remembers about you')}>
            <View style={st.badges}>
              {bp.tracks.map(tr => <Badge key={tr.key} theme={theme} text={tr.label} />)}
            </View>
          </Section>
        )}

        {isAssistant && !!bp?.goals?.length && (
          <Section theme={theme} title={t('assistant.goals', 'Helps with')}>
            {bp.goals.slice(0, 5).map(g => <Text key={g} style={[st.goal, { color: c.textSecondary }]}>{`• ${g}`}</Text>)}
          </Section>
        )}
        </>)}
      </ScrollView>
    </BottomSheet>
  );
}

function Badge({ icon, text, theme }) {
  const c = theme.colors;
  return (
    <View style={[st.badge, { borderColor: c.border }]}>
      {!!icon && <Feather name={icon} size={11} color={c.textSecondary} />}
      <Text style={[st.badgeTxt, { color: c.textSecondary }]}>{text}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  banner: { height: 84, borderTopLeftRadius: 18, borderTopRightRadius: 18, marginTop: -14 },
  bannerActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, padding: 12 },
  bannerBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.28)', alignItems: 'center', justifyContent: 'center' },
  idRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', alignSelf: 'stretch' },
  // Clear of the banner, to the right, compact.
  idActions: { flexDirection: 'row', gap: 8, marginTop: 44, marginLeft: 'auto', paddingBottom: 2 },
  tabs: { flexDirection: 'row', borderRadius: 10, padding: 3 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 8 },
  identity: { paddingHorizontal: 16, marginTop: -40, paddingBottom: 10 },
  avatarRing: { alignSelf: 'flex-start', borderWidth: 5, borderRadius: 28 },
  avatarFallback: { width: 72, height: 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#fff', fontSize: 30, fontWeight: '700' },
  name: { fontSize: 22, fontWeight: '800', marginTop: 8 },
  kind: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  desc: { fontSize: 13.5, lineHeight: 19, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10 },
  primary: { height: 32, borderRadius: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  primaryTxt: { color: '#fff', fontWeight: '700', fontSize: 14 },
  secondary: { height: 32, borderRadius: 16, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  secondaryTxt: { fontWeight: '700', fontSize: 14 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 11, marginTop: 2 },
  since: { fontSize: 12, textAlign: 'center' },
  section: { gap: 6 },
  sectionTitle: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.7 },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tierN: { fontSize: 13, fontWeight: '800', width: 14 },
  tierTxt: { fontSize: 14, flex: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeTxt: { fontSize: 12, fontWeight: '600' },
  goal: { fontSize: 13.5 },
});
