/**
 * Under a reply that wrote a Notebook document (tools: create_document):
 * the document's title, its size while it is still being written, and a tap
 * target that opens it. Reads the artifact live from the store, so the word
 * count grows while the document streams in.
 */
import { artifactById } from '../../../store/selectors/artifactIndex';

/** Words in a text without building an array of them. */
function wordCount(text) {
  const s = String(text || '');
  let n = 0; let inWord = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const space = c === 32 || c === 10 || c === 9 || c === 13 || c === 160;
    if (!space && !inWord) n += 1;
    inWord = !space;
  }
  return n;
}
const ARRIVE_MS = 25000;
import { INVISIBLE } from './BubbleFoot';
import { formatNumber } from '../../../utils/format';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector, shallowEqual } from 'react-redux';
import { useDocumentDraft } from '../../../features/notebook/documentDrafts';
import { useNavigation } from '@react-navigation/native';
import { openOver } from '../../../features/jobs/openJob';
import EntryIcon from '../../notebook/EntryIcon';
import { artifactKind, typeLabel } from '../../../features/notebook/artifactKind';

// Kinds whose size is their WORDS; every other kind says what it is instead.
const TEXT_KINDS = new Set(['document', 'report', 'summary', 'note', 'transcript', 'research', 'skill', 'code', 'table', 'vocabulary', 'quiz', 'workflow']);
const fmtLength = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function ArtifactLink({ artifactId, theme, t, color, inBubble = false, trail = null, fresh = false }) {
  // Only the fields shown (shallowEqual): the card must not re-render for
  // unrelated notebook changes. The live text comes from documentDrafts.
  const a = useSelector((st) => {
    const x = artifactById(st, artifactId);
    if (!x) return null;
    const textual = TEXT_KINDS.has(x.type || 'document');
    return {
      title: x.title, type: x.type || 'document', writing: !!x.writing,
      // Words only for writing; the rest of the fields only for what they describe.
      content: textual && !x.writing ? x.content : '', words: x.words || x.wordCount || 0,
      ms: x.durationMillis || 0, w: x.width || 0, h: x.height || 0,
      files: x.type === 'workspace' || (x.type === 'app' && x.workspaceId) ? (x.fileCount || 0) : 0,
      modular: !!x.workspaceId, appIcon: x.appIcon || null, interrupted: !!x.interrupted,
    };
  }, shallowEqual);
  const theme0 = theme;
  const draft = useDocumentDraft(artifactId);
  const navigation = useNavigation();
  const open = useCallback(() => openOver(navigation, 'Artifact', { artifactId }), [navigation, artifactId]);
  const c = theme.colors;
  // Round 57: an entry not here YET (a host reply's picture still syncing) says "Arriving…" for a
  // while — it said "Document deleted" until it came.
  // Round 60: only for a reply that just came, and never for an entry that WAS here (removed
  // in the Library while the room is open) — those say "Document deleted" at once.
  const had = useRef(false);
  if (a) had.current = true;
  const [waited, setWaited] = useState(!fresh);
  useEffect(() => {
    if (a || waited) return undefined;
    const tm = setTimeout(() => setWaited(true), ARRIVE_MS);
    return () => clearTimeout(tm);
  }, [!!a]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) {
    // The message's time sits on this line when it is the bubble's last (round 40 B2).
    return (
      <Text style={[st.gone, trail != null && { marginTop: 0 }, { color: c.textGhost }]}>
        {waited || had.current ? t('room.docDeleted', 'Document deleted') : t('room.docArriving', 'Arriving…')}
        {trail ? <Text style={st.trail}>{`  ${trail}`}</Text> : null}
      </Text>
    );
  }
  // Imported files keep their text in a FILE (content is empty): use the count
  // recorded at import — it showed "0 words" for pasted text, DOCX, PDF.
  const kind = artifactKind(a.type, theme0);
  const textual = TEXT_KINDS.has(a.type);
  // Round 80: counted only when needed (a finished entry has its count), and cheaply — the whole
  // text was split into an array on every render, a long document's writing slowed the app.
  const words = !textual ? 0 : a.writing ? wordCount(draft) : (a.words || wordCount(a.content));
  // What fits the kind: an app is an app (no word count), a video its length…
  const what = !textual ? [
    typeLabel(a.type),
    a.type === 'app' ? (a.modular ? t('room.card.appProject', 'a project') : t('room.card.appPage', 'one page')) : null,
    a.ms ? fmtLength(a.ms) : null,
    a.type === 'image' && a.w && a.h ? `${a.w}×${a.h}` : null,
    t('room.card.inNotebook', 'in the Library'),
  ].filter(Boolean).join(' · ') : null;
  return (
    <Pressable
      onPress={open}
      style={({ pressed }) => [st.card, inBubble && st.inBubble, { borderColor: color || c.border, backgroundColor: c.bgElevated }, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
    >
      <EntryIcon icon={textual ? 'file-text' : kind.icon} color={textual ? (color || c.accent) : kind.color} size={18} appIcon={a.appIcon} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{a.title}</Text>
        <Text style={[st.sub, { color: c.textGhost }]}>
          {what || (a.writing
            ? t('room.docWriting', 'Writing… {{n}} words', { n: formatNumber(words) })
            : a.interrupted ? t('room.docInterrupted', 'Stopped while writing (the app closed) · {{n}} words kept', { n: formatNumber(words) })
            : words ? t('room.docReady', '{{n}} words · in the Library', { n: formatNumber(words) })
              : t('room.docInNotebook', 'In the Library'))}
        </Text>
      </View>
      <Feather name="chevron-right" size={16} color={c.textGhost} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6,
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1,
  },
  title: { fontSize: 14, fontWeight: '600' },
  // Inside a bubble: its gap spaces it; tighter so the card fits the bubble.
  inBubble: { marginTop: 0, paddingVertical: 8, paddingHorizontal: 10 },
  sub: { fontSize: 12, marginTop: 2 },
  gone: { fontSize: 12, marginTop: 6 },
  trail: { fontSize: 11, color: INVISIBLE },
});

export default memo(ArtifactLink);
