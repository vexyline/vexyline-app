import SheetSkeleton from '../ui/SheetSkeleton';
/**
 * MessageInfoSheet — "why did it say that".
 *
 * For an assistant reply: who answered, with what, how long it took, the
 * exact instructions, and — resolved from the snapshot's pointers — the
 * messages, notes and sources it was given. Anything deleted since shows as
 * deleted rather than disappearing. For any other message: the plain facts
 * (author, time, language, translations, audio).
 *
 * Heavy sections are folded by default so the sheet opens instantly; nothing
 * is read from disk until it's visible.
 */
import { t as tx, currentLocale } from '../../i18n';
import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import * as Clipboard from 'expo-clipboard';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import BottomSheet from '../ui/BottomSheet';
import { Card, Row, SectionHeader, Footnote } from '../settings/SettingsPrimitives';
import { useMessageInfo } from '../../features/room/useMessageInfo';
import { STRATEGIES } from '../../features/assistants/rules';
import { openExternal } from '../../utils/safeLink';

const EMPTY = [];

const fmtTime = iso => (iso ? new Date(iso).toLocaleString() : '—');
const fmtMs = ms => (typeof ms !== 'number' ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

function fmtTokens(u) {
  if (!u) return null;
  const inp = u.inputTokens ?? u.promptTokens ?? u.input_tokens ?? u.prompt_tokens;
  const out = u.outputTokens ?? u.completionTokens ?? u.output_tokens ?? u.completion_tokens;
  if (inp == null && out == null) return null;
  return `${inp ?? '?'} in, ${out ?? '?'} out`;
}

function fmtValue(v) {
  if (v == null) return '—';
  if (Array.isArray(v)) return `${v.length}`;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function Fold({ s, c, title, meta, open, onToggle, children }) {
  return (
    <View style={s.fold}>
      <Pressable onPress={onToggle} style={s.foldHead} hitSlop={4}>
        <Text style={s.foldTitle}>{title}</Text>
        {!!meta && <Text style={s.foldMeta}>{meta}</Text>}
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.textSecondary} />
      </Pressable>
      {open && <View style={s.foldBody}>{children}</View>}
    </View>
  );
}

const secs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`);

/**
 * Where a reply's time went. Preparation is OUR side (history, notes, facts,
 * lookup, summarising), with how much of it the database was busy with
 * background work. Each model call: request → headers (network + provider
 * queue), → first chunk (the model thinking), streaming (chunks; ONE chunk
 * for a long answer means streaming was buffered on the way, not a slow model).
 */
/** A translation engine id, in words. */
const engineLabel = (e) => {
  const [kind, extra] = String(e || '').split(':');
  const base = {
    hosted: `your provider${extra && extra !== 'cached' ? ` (${extra})` : ''}`,
    mlkit: 'ML Kit, on this phone', ondevice: 'the on-device model', dict: 'the built-in phrasebook',
  }[kind] || kind;
  return extra === 'cached' ? `${base} — reused from an earlier translation` : base;
};

/** The collapsed line: total, and the provider's share. */
const timelineMeta = (t) => {
  const provider = (t.rounds || []).reduce((n, r) => n + (r.toFirstChunkMs || 0) + (r.streamMs || 0), 0);
  return `${secs(t.totalMs)} · provider ${secs(provider)} · phone ${secs(t.prepareMs)}`;
};

function TimelineBlock({ t, c, onHost }) {
  // One bar, proportional: this phone (preparing, incl. background waits) →
  // the provider thinking (to first words, all calls) → writing (streaming).
  const prep = Math.max(0, t.prepareMs || 0);
  const think = (t.rounds || []).reduce((n, r) => n + (r.toFirstChunkMs || 0), 0);
  const write = (t.rounds || []).reduce((n, r) => n + (r.streamMs || 0), 0);
  const other = Math.max(0, (t.totalMs || 0) - prep - think - write);   // tools between calls
  const total = Math.max(1, prep + think + write + other);
  const parts = [
    { key: 'prep', label: onHost ? tx('room.ui.messageInfoSheet.theHost', 'The host') : tx('room.ui.messageInfoSheet.thisPhone', 'This phone'), ms: prep, color: c.accent },
    { key: 'think', label: tx('room.ui.messageInfoSheet.providerThinking', 'Provider thinking'), ms: think, color: c.warning || '#E0A100' },
    { key: 'write', label: tx('room.ui.messageInfoSheet.writing', 'Writing'), ms: write, color: c.llm || '#7C8CF8' },
    { key: 'tools', label: tx('room.ui.messageInfoSheet.tools', 'Tools'), ms: other, color: c.textGhost },
  ].filter(p => p.ms > 0);

  const verdicts = [];
  if (prep > 1500) {
    verdicts.push(t.prepareBackgroundMs > 500
      ? `This phone took ${secs(prep)}, ${secs(t.prepareBackgroundMs)} of it waiting for background work.`
      : (onHost ? `The host took ${secs(prep)} to prepare.` : `This phone took ${secs(prep)} to prepare.`));
  }
  if ((t.rounds?.[0]?.toFirstChunkMs || 0) > 3000) verdicts.push(`The provider took ${secs(t.rounds[0].toFirstChunkMs)} to start answering.`);
  if (t.rounds?.some(r => r.buffered)) verdicts.push('The answer arrived all at once — streaming was held up on the way.');
  if ((t.rounds?.length || 0) > 1) verdicts.push(`${t.rounds.length} model calls, with tools in between.`);
  if (!verdicts.length) verdicts.push('Nothing unusual.');

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: c.bgBase }}>
        {parts.map(p => <View key={p.key} style={{ flex: p.ms / total, backgroundColor: p.color }} />)}
      </View>
      <View style={{ gap: 6 }}>
        {parts.map(p => (
          <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.color }} />
            <Text style={{ flex: 1, fontSize: 13, color: c.textSecondary }}>{p.label}</Text>
            <Text style={{ fontSize: 13, color: c.textPrimary, fontVariant: ['tabular-nums'] }}>{secs(p.ms)}</Text>
          </View>
        ))}
        {(t.prepareDbBusy || []).filter(b => b.label.startsWith('bg:')).slice(0, 3).map(b => (
          <Text key={b.label} style={{ fontSize: 11.5, color: c.textGhost, paddingLeft: 16 }}>
            {tx('room.ui.messageInfoSheet.waitedForV0V1', 'waited for {{v0}} · {{v1}}', { v0: b.label.replace(/^bg:/, ''), v1: secs(b.ms) })}
          </Text>
        ))}
      </View>
      {(t.rounds || []).length > 0 && (
        <View style={{ gap: 3, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 8 }}>
          {t.rounds.map((r, i) => (
            <Text key={i} style={{ fontSize: 11.5, color: c.textGhost, fontVariant: ['tabular-nums'] }}>
              {tx('room.ui.messageInfoSheet.callV0ResponseV1First', 'call {{v0}}: response {{v1}} · first words {{v2}} · streamed {{v3}} in {{chunks}} piece{{v5}}{{v6}}', { v0: i + 1, v1: secs(r.toHeadersMs), v2: secs(r.toFirstChunkMs), v3: secs(r.streamMs), chunks: r.chunks, v5: r.chunks === 1 || !String(currentLocale() || 'en').startsWith('en') ? '' : 's',   /* round 124: the English plural only */ v6: r.tools?.length ? ` · then ${r.tools.join(', ')}` : '' })}
            </Text>
          ))}
        </View>
      )}
      <View style={{ gap: 2 }}>
        {verdicts.map(v => <Text key={v} style={{ fontSize: 12.5, color: c.textSecondary }}>{v}</Text>)}
      </View>
    </View>
  );
}

/**
 * Every model that took part in a reply, in order: the one that looked at a
 * photo, light models that handed over or failed, and the one that answered.
 * → [{ role, icon, label, who }]
 */
function modelsUsed(snapshot, connections, t) {
  if (!snapshot) return [];
  const name = (connectionId, model) => {
    const conn = connections.find(x => x.id === connectionId)?.label
      || (connectionId === 'local' ? t('llm.onDevice', 'On this device') : connectionId || '');
    return [conn, model].filter(Boolean).join(' · ') || '—';
  };
  const out = [];
  for (const st of snapshot.pointers?.trace || []) {
    if (st.kind === 'vision' && st.ok !== false) out.push({ role: 'vision', icon: 'eye', label: t('room.messageInfo.usedVision', 'Looked at the photo'), who: st.label || name(st.connectionId, st.model) });
  }
  for (const a of snapshot.attempts || []) {
    out.push(a.escalated
      ? { role: 'handed', icon: 'trending-up', label: t('room.messageInfo.usedHanded', 'Started, then handed over'), who: name(a.connectionId, a.model) }
      : { role: 'failed', icon: 'x-circle', label: t('room.messageInfo.usedFailed', 'Failed'), who: name(a.connectionId, a.model) });
  }
  if (snapshot.connectionId) out.push({ role: 'answer', icon: 'message-circle', label: t('room.messageInfo.usedAnswer', 'Wrote the answer'), who: name(snapshot.connectionId, snapshot.model) });
  return out;
}

/** services/llm/routing reason ids → words. */
const routeWhy = (id, t) => ({
  document: t('room.route.document', 'writing a document'),
  long: t('room.route.long', 'a long request'),
  analysis: t('room.route.analysis', 'analysis or design'),
  code: t('room.route.code', 'editing code'),
  photo: t('room.route.photo', 'a photo'),
  workflow: t('room.route.workflow', 'running a saved workflow'),
  command: t('room.route.command', 'a simple command'),
  more: t('room.route.more', 'more of the same'),
  short: t('room.route.short', 'a short reply'),
  greeting: t('room.route.greeting', 'a greeting'),
}[id] || null);

export default function MessageInfoSheet({ visible, message, assistant, onClose, onOpenMessage }) {
  const theme = useTheme();
  const t = useT();
  const s = makeStyles(theme);
  const c = theme.colors;

  const local = useMessageInfo(message, visible);
  // A reply written on a host brings the same record in its message (round 45
  // C4): the same sections show, whichever side answered.
  const hostSnap = message?.hostStyle !== 'person' ? (message?.hostInfo?.snapshot || null) : null;
  const useHost = !local.snapshot && !!hostSnap;
  const { memory: notes, chunks } = local;
  // A host reply lists what it saw and looked up itself (round 57).
  const seen = useHost ? (Array.isArray(hostSnap?.pointers?.seen) ? hostSnap.pointers.seen : EMPTY) : local.messages;
  const lookups = useHost && Array.isArray(hostSnap?.pointers?.lookups) ? hostSnap.pointers.lookups : EMPTY;
  // Its instructions (round 46 B3): asked from the host — only its owner or
  // those who manage assistants get them; for anyone else the section stays away.
  const [hostSystem, setHostSystem] = useState(null);
  useEffect(() => {
    setHostSystem(null);
    if (!visible || !useHost || !message?.roomId) return undefined;
    let alive = true;
    // eslint-disable-next-line global-require
    require('../../services/server/roomSync').replyInstructions(message.roomId, message.id).then((x) => { if (alive) setHostSystem(x); }).catch(() => {});
    return () => { alive = false; };
  }, [visible, useHost, message?.roomId, message?.id]);
  const snapshot = useHost ? { ...hostSnap, systemPrompt: hostSystem } : local.snapshot;
  const loading = useHost ? false : local.loading;
  const failed = useHost ? false : local.failed;
  const connections = useSelector(st => st.connections?.connections) || EMPTY;

  const [open, setOpen] = useState({});
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!visible) { setOpen({}); setCopied(false); } }, [visible]);
  const toggle = useCallback(k => setOpen(o => ({ ...o, [k]: !o[k] })), []);

  const copyRecord = useCallback(async () => {
    if (!snapshot) return;
    await Clipboard.setStringAsync(JSON.stringify(snapshot, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }, [snapshot]);

  if (!message) return null;

  const isAssistant = message.role === 'assistant';
  const connection = snapshot?.connectionId
    ? (connections.find(x => x.id === snapshot.connectionId)?.label
      || (snapshot.connectionId === 'local' ? t('llm.onDevice', 'On this device') : snapshot.connectionId))
    : null;
  const summarizedCount = seen.filter(m => m.summarized).length;
  const tokens = fmtTokens(snapshot?.usage);
  const budget = snapshot?.budget && typeof snapshot.budget === 'object' ? snapshot.budget : null;
  const translations = Object.keys(message.translations || {});
  const speakerName = message.displayName || assistant?.name || t('room.info.assistant', 'Assistant');

  const header = (
    <View style={s.header}>
      <Feather name="info" size={17} color={c.textSecondary} />
      <Text style={s.title}>{t('room.messageInfo.title', 'Message info')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10} style={s.close}>
        <Feather name="x" size={19} color={c.textSecondary} />
      </Pressable>
    </View>
  );

  return (
    // Sized to what there is: a reply has its whole record (0.85); your own
    // message has little to show, so a shorter sheet.
    <BottomSheet visible={visible} onClose={onClose} snapTo={message?.role === 'assistant' ? 0.85 : 0.5} expandable header={header}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* ── The message itself ─────────────────────────────────────── */}
        <Card>
          <Row icon={isAssistant ? 'zap' : 'user'} label={t('room.messageInfo.from', 'From')} value={speakerName} />
          <Row icon="clock" label={t('room.messageInfo.sent', 'Sent')} value={fmtTime(message.createdAt)} />
          {!!message.sourceLang && (
            <Row icon="globe" label={t('room.messageInfo.language', 'Language')} value={message.sourceLang.toUpperCase()} />
          )}
          {/* Said in a call (round 92): what wrote it down. */}
          {!!message.transcript && (
            <Row icon="mic" label={t('room.messageInfo.spoken', 'Said in a call, written down by')}
              value={[message.transcript.model, message.transcript.provider].filter(Boolean).join(' · ') || t('room.messageInfo.sttUnknown', 'speech to text')} />
          )}
          {translations.length > 0 && (
            <Row
              icon="repeat"
              label={t('room.messageInfo.translations', 'Translated to')}
              value={translations.map(l => l.toUpperCase()).join(', ')}
            />
          )}
          {!!message.audio?.status && (
            <Row icon="headphones" label={t('room.messageInfo.audio', 'Audio')} value={message.audio.status} />
          )}
        </Card>

        {/* ── Answered on a host (round 43 A1) ───────────────────────── */}
        {isAssistant && !!message.hostInfo && message.hostStyle !== 'person' && (
          <Card>
            <Row icon="server" label={t('room.messageInfo.hostAnswered', 'Answered on')} value={message.hostInfo.host || t('room.messageInfo.theHost', 'the host')} />
            {!!message.hostInfo.model && <Row icon="cpu" label={t('room.messageInfo.model', 'Model')} value={`${message.hostInfo.model}${message.hostInfo.fallback ? ` · ${t('room.messageInfo.fallbackUsed', 'a fallback')}` : ''}`} />}
            <Row icon="hash" label={t('room.messageInfo.tokens', 'Tokens')} value={t('room.messageInfo.tokensInOut', '{{inTok}} in · {{outTok}} out', { inTok: message.hostInfo.promptTokens || 0, outTok: message.hostInfo.completionTokens || 0 })} />
            {!!message.hostInfo.ms && <Row icon="clock" label={t('room.messageInfo.took', 'Took')} value={`${(message.hostInfo.ms / 1000).toFixed(1)} s`} />}
            {!!message.hostInfo.tools && <Row icon="tool" label={t('room.messageInfo.toolsUsed', 'Tools used')} value={String(message.hostInfo.tools)} />}
          </Card>
        )}

        {/* ── Generation record ──────────────────────────────────────── */}
        {isAssistant && !loading && !snapshot && !failed && message.answeredOn !== 'host' && (
          <Footnote>
            {t('room.messageInfo.noRecord', 'No generation record for this reply. It was written before records were kept, or was stopped before it finished.')}
          </Footnote>
        )}

        {loading && <SheetSkeleton rows={5} rowH={48} />}

        {failed && isAssistant && (
          <Footnote>{t('room.messageInfo.missing', 'The generation record could not be found.')}</Footnote>
        )}

        {snapshot && (
          <>
            <SectionHeader title={t('room.messageInfo.howGenerated', 'How it was generated')} />

            {/* Stopped by the user: what it had done by then is still recorded. */}
            {!!snapshot.pointers?.stopped && (
              <View style={[s.errorBox, { borderColor: c.warning || c.textSecondary }]}>
                <Feather name="pause-circle" size={15} color={c.warning || c.textSecondary} />
                <Text style={[s.errorTxt, { color: c.textSecondary }]}>
                  {snapshot.pointers.interrupted
                    ? t('room.messageInfo.stoppedDuring', 'Stopped while running {{tool}}. Below is everything it did up to then.', { tool: snapshot.pointers.interrupted.name })
                    : t('room.messageInfo.stopped', 'Stopped before it finished. Below is everything it did up to then.')}
                </Text>
              </View>
            )}

            {!!snapshot.error && (
              <View style={[s.errorBox, { borderColor: c.danger }]}>
                <Feather name="alert-triangle" size={15} color={c.danger} />
                <Text style={[s.errorTxt, { color: c.danger }]}>{snapshot.error}</Text>
              </View>
            )}

            {/* Opened outside the room (e.g. from a note): jump to the message itself. */}
            {!!onOpenMessage && (
              <Pressable onPress={() => { onClose?.(); onOpenMessage(message); }}
                style={({ pressed }) => [{
                  flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
                  borderWidth: 1, borderColor: c.accent, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7,
                }, pressed && { opacity: 0.7 }]}>
                <Feather name="corner-up-right" size={14} color={c.accent} />
                <Text style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>{t('room.messageInfo.goTo', 'Go to message')}</Text>
              </Pressable>
            )}

            {/* What translated this message, per language. */}
            {!!message?.translationEngines && Object.keys(message.translationEngines).length > 0 && (
              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: c.textGhost, textTransform: 'uppercase' }}>
                  {t('room.messageInfo.translated', 'Translation')}
                </Text>
                {Object.entries(message.translationEngines).map(([lang, eng]) => (
                  <Text key={lang} style={{ fontSize: 13, color: c.textSecondary }}>
                    {`${lang.toUpperCase()} · ${engineLabel(eng)}`}
                  </Text>
                ))}
              </View>
            )}

            {/* Timeline: where the time went — ours vs the provider's. */}
            {!!snapshot.pointers?.timeline && (
              <Fold
                s={s} c={c}
                title={t('room.messageInfo.timeline', 'Timeline')}
                meta={timelineMeta(snapshot.pointers.timeline)}
                open={open.timeline}
                onToggle={() => toggle('timeline')}
              >
                <TimelineBlock t={snapshot.pointers.timeline} c={c} onHost={snapshot.answeredOn === 'host'} />
              </Fold>
            )}

            {/* How it got here: each step, which model, what went in and out. */}
            {!!snapshot.pointers?.trace?.length && (
              <Fold
                s={s} c={c}
                title={t('room.messageInfo.trace', 'How it got here')}
                meta={`${snapshot.pointers.trace.length} steps`}
                open={open.trace}
                onToggle={() => toggle('trace')}
              >
              <View style={{ gap: 8 }}>
                {/* Totals across the whole turn: a turn can be several model
                    calls (look, summarise, tools, answer). */}
                {(() => {
                  const steps = snapshot.pointers.trace;
                  const sum = steps.reduce((acc, x) => ({
                    inTok: acc.inTok + (x.usage?.promptTokens || 0),
                    outTok: acc.outTok + (x.usage?.completionTokens || 0),
                    ms: acc.ms + (x.ms || 0),
                    calls: acc.calls + (x.usage ? 1 : 0),
                    est: acc.est || !!x.usage?.estimated,
                  }), { inTok: 0, outTok: 0, ms: 0, calls: 0, est: false });
                  return (
                    <Text style={{ fontSize: 12, color: c.textSecondary }}>
                      {`${steps.length} step${steps.length === 1 ? '' : 's'} · ${sum.calls} model call${sum.calls === 1 ? '' : 's'} · `
                        + `${sum.inTok.toLocaleString()} in / ${sum.outTok.toLocaleString()} out tokens${sum.est ? ' (some estimated)' : ''} · `
                        + `${(sum.ms / 1000).toFixed(1)}s`}
                    </Text>
                  );
                })()}
                {snapshot.pointers.trace.map((st2, i) => {
                  const icon = st2.kind === 'aside' ? 'eye-off' : st2.kind === 'vision' ? 'eye' : st2.kind === 'answer' ? 'message-circle'
                    : st2.kind === 'stopped' ? 'pause-circle' : st2.kind === 'interrupted' ? 'x-circle'
                    : st2.kind === 'lookup' ? 'search' : st2.kind === 'summarize' ? 'minimize-2'
                    : st2.name === 'web_search' || st2.name === 'wikipedia_search' ? 'search'
                      : st2.name === 'look_again' ? 'eye' : st2.name === 'create_document' ? 'file-text' : 'book-open';
                  const tok = st2.usage?.promptTokens != null
                    ? ` · ${st2.usage.promptTokens}→${st2.usage.completionTokens || 0} tokens`
                    : '';
                  if (st2.kind === 'handoff') {
                    return (
                      <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                        <View style={{ alignItems: 'center' }}>
                          <Feather name="server" size={14} color={c.accent} />
                          {i < snapshot.pointers.trace.length - 1 && <View style={{ width: 1, flex: 1, backgroundColor: c.border, marginTop: 2 }} />}
                        </View>
                        <View style={{ flex: 1, paddingBottom: 6 }}>
                          <Text style={{ fontSize: 13, color: c.textPrimary }}>{t('room.trace.handoff', 'Moved to the host')}</Text>
                          <Text style={{ fontSize: 11.5, color: c.textGhost }}>{t('room.trace.handoffFacts', 'Went on from step {{n}}', { n: st2.steps || 0 })}</Text>
                        </View>
                      </View>
                    );
                  }
                  const title = st2.kind === 'aside'
                    ? t('room.trace.aside', 'Read the room · {{n}} messages', { n: st2.messages })
                    : st2.kind === 'lookup'
                    ? t('room.trace.lookup', 'Looked things up · {{hits}} passage(s)', { hits: st2.hits })
                    : st2.kind === 'summarize'
                      ? t('room.trace.summarize', 'Summarised {{v0}} earlier messages', { v0: st2.messages || '' })
                      : st2.kind === 'vision'
                    ? (st2.ok === false ? t('room.trace.visionFailed', 'Could not look at the photo') : t('room.trace.vision', 'Looked at {{v0}} photo(s)', { v0: st2.inImages || 1 }))
                    : st2.kind === 'answer' ? t('room.trace.answer', 'Wrote the answer')
                    : st2.kind === 'stopped' ? t('room.trace.stopped', 'Stopped by you')
                    : st2.kind === 'interrupted' ? t('room.trace.interrupted', 'Interrupted: {{name}}', { name: st2.name })
                      : `${st2.name}${st2.args?.query ? `: ${st2.args.query}` : st2.args?.title ? `: ${st2.args.title}` : st2.args?.question ? `: ${st2.args.question}` : st2.args?.command ? `: ${st2.args.command}` : ''}`;
                  const facts = st2.kind === 'aside'
                    ? `from "${st2.first}"\nto "${st2.last}"`
                    : st2.kind === 'lookup'
                    ? `${st2.outChars || 0} chars into the prompt · ${((st2.ms || 0) / 1000).toFixed(1)}s (on this phone)`
                    : st2.kind === 'summarize'
                      ? `${st2.ok === false ? `failed: ${st2.error}` : `${st2.inChars} chars → ${st2.outChars} chars${tok}`} · ${((st2.ms || 0) / 1000).toFixed(1)}s`
                      : st2.kind === 'vision'
                    ? (st2.ok === false ? st2.error : `${st2.label || ''}${st2.model ? ` · ${st2.model}` : ''} · sent ${st2.inImages} photo + ${st2.inChars} chars (no conversation) · ${st2.outChars} chars back · ${(st2.ms / 1000).toFixed(1)}s`)
                    : st2.kind === 'stopped'
                      ? `${st2.model || ''} · ${st2.rounds || 0} model call(s) before the stop${st2.outChars ? ` · ${st2.outChars} chars of answer written` : ''}${st2.usage?.promptTokens ? ` · ${st2.usage.promptTokens}→${st2.usage.completionTokens || 0} tokens` : ''} · ${((st2.ms || 0) / 1000).toFixed(1)}s`
                    : st2.kind === 'interrupted'
                      ? `${st2.args?.command || st2.args?.path || st2.args?.query || ''} · ran ${((st2.ms || 0) / 1000).toFixed(1)}s, result not received — check its effect before retrying`.replace(/^ · /, '')
                    : st2.kind === 'answer'
                      ? `${st2.model || ''} · ${st2.rounds} round(s)${st2.inChars ? ` · last request ${Math.round(st2.inChars / 1000)}k chars` : ''}${st2.usage?.promptTokens ? ` · ${st2.usage.promptTokens}→${st2.usage.completionTokens} tokens` : ''} · ${(st2.ms / 1000).toFixed(1)}s`
                      : `${st2.ok === false ? 'failed · ' : ''}${st2.cached ? 'from cache · ' : ''}${st2.outChars ?? '?'} chars back · ${((st2.ms || 0) / 1000).toFixed(1)}s`;
                  return (
                    <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ alignItems: 'center' }}>
                        <Feather name={icon} size={14} color={st2.ok === false ? c.danger : c.accent} />
                        {i < snapshot.pointers.trace.length - 1 && <View style={{ width: 1, flex: 1, backgroundColor: c.border, marginTop: 2 }} />}
                      </View>
                      <View style={{ flex: 1, paddingBottom: 6 }}>
                        <Text style={{ fontSize: 13, color: c.textPrimary }} numberOfLines={2}>{title}</Text>
                        <Text style={{ fontSize: 11.5, color: c.textGhost }}>{facts}</Text>
                        {!!st2.out && <Text style={{ fontSize: 12, color: c.textSecondary, marginTop: 3 }} numberOfLines={5}>{st2.out}</Text>}
                        {/* What a tool found — for map tools, the relations it walked. */}
                        {!!(st2.detail || st2.trail) && (
                          <Text selectable style={{ fontSize: 11.5, color: c.textSecondary, marginTop: 3, fontFamily: 'monospace' }} numberOfLines={10}>
                            {st2.trail
                              ? [st2.trail.from && `from ${st2.trail.from}`, ...(st2.trail.steps || []).slice(0, 10).map(x => `  ${x.dir || ''}${x.relation} ${x.title}`),
                                ...(!st2.trail.steps?.length && st2.trail.visited ? st2.trail.visited.slice(0, 8).map(v => `  · ${v.title}`) : [])].filter(Boolean).join('\n')
                              : st2.detail}
                          </Text>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
              </Fold>
            )}

            {/* Web pages the assistant searched or read this turn, numbered as cited. */}
            {!!snapshot.pointers?.sources?.length && (
              <View style={{ gap: 6, marginTop: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: c.textGhost, textTransform: 'uppercase' }}>
                  {t('room.messageInfo.sources', 'Web sources')}
                </Text>
                {snapshot.pointers.sources.map(src => (
                  <Pressable key={src.url} onPress={() => openExternal(src.url)} hitSlop={4}>
                    <Text style={{ fontSize: 13, color: c.textSecondary }} numberOfLines={2}>
                      <Text style={{ color: c.accent, fontWeight: '700' }}>{`[${src.n}] `}</Text>
                      {src.title}
                    </Text>
                  </Pressable>
                ))}
                {!!snapshot.pointers?.tools?.length && (
                  <Text style={{ fontSize: 12, color: c.textGhost }}>
                    {snapshot.pointers.tools.map(tl => (tl.name === 'web_search' ? `🔎 ${tl.args?.query}` : tl.name === 'read_page' ? '📖 page' : tl.name)).join('  ·  ')}
                  </Text>
                )}
              </View>
            )}

            {/* More than one model took part (a photo seen by another model, a
                light model handing over, a fallback): who did what, in order. */}
            {(() => {
              const used = modelsUsed(snapshot, connections, t);
              if (used.length < 2) return null;
              return (
                <Card>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: c.textGhost, marginBottom: 6 }}>
                    {t('room.messageInfo.modelsUsed', 'Models in this reply')}
                  </Text>
                  {used.map((u, i) => (
                    <Row key={`${u.role}_${i}`} icon={u.icon} label={u.label} value={u.who} />
                  ))}
                </Card>
              );
            })()}

            {/* Connections that failed before the one that answered (or before giving up). */}
            {(snapshot.attempts || []).map((a, i) => {
              const who = connections.find(x => x.id === a.connectionId)?.label
                || (a.connectionId === 'local' ? t('llm.onDevice', 'On this device') : a.connectionId);
              // A light model that handed the turn on is not a failure.
              const col = a.escalated ? c.textSecondary : c.danger;
              return (
                <View key={`${a.connectionId}_${i}`} style={[s.errorBox, { borderColor: col }]}>
                  <Feather name={a.escalated ? 'trending-up' : 'corner-down-right'} size={15} color={col} />
                  <Text style={[s.errorTxt, { color: col }]}>
                    {a.escalated
                      ? t('room.messageInfo.handedOver', '{{who}} handed this to a stronger model', { who })
                      : `${who} ${t('room.messageInfo.failedWith', 'failed')}: ${a.error || '—'}`}
                  </Text>
                </View>
              );
            })}

            <Card>
              <Row icon="cpu" label={t('room.messageInfo.answeredBy', 'Answered by')} value={connection || snapshot.provider || '—'} />
              <Row icon="box" label={t('room.messageInfo.model', 'Model')} value={snapshot.model || '—'} />
              {!!snapshot.pointers?.route && (
                <Row icon="shuffle" label={t('room.messageInfo.picked', 'Picked for')}
                  value={`${snapshot.pointers.route.weight === 'light'
                    ? t('room.messageInfo.pickedLight', 'A light task')
                    : t('room.messageInfo.pickedHeavy', 'A heavy task')}${routeWhy(snapshot.pointers.route.reason, t) ? ` · ${routeWhy(snapshot.pointers.route.reason, t)}` : ''}`} />
              )}
              <Row
                icon="layers"
                label={t('assistant.memoryStrategy', 'How much it remembers')}
                value={STRATEGIES[snapshot.strategy]?.label || snapshot.strategy || '—'}
              />
              <Row icon="activity" label={t('room.messageInfo.took', 'Took')} value={fmtMs(snapshot.latencyMs)} />
              {!!tokens && (
                <Row
                  icon="hash"
                  label={t('room.messageInfo.tokens', 'Tokens')}
                  value={snapshot.usage?.estimated ? `${tokens} (${t('room.messageInfo.estimated', 'estimated')})` : tokens}
                />
              )}
            </Card>

            {(!useHost || !!snapshot.systemPrompt) && <Fold
              s={s} c={c}
              title={t('room.messageInfo.instructions', 'Instructions')}
              meta={snapshot.systemPrompt ? `${snapshot.systemPrompt.length} chars` : null}
              open={open.system}
              onToggle={() => toggle('system')}
            >
              <Text selectable style={s.mono}>{snapshot.systemPrompt || '—'}</Text>
            </Fold>}

            <Fold
              s={s} c={c}
              title={t('room.messageInfo.notesUsed', 'Notes about you it used')}
              meta={String(notes.length)}
              open={open.notes}
              onToggle={() => toggle('notes')}
            >
              {notes.length ? notes.map(n => (
                <Text key={n.id} style={[s.item, n.missing && s.gone]}>
                  {n.missing ? t('room.messageInfo.noteGone', '• A note that has since been deleted') : `• ${n.text}`}
                </Text>
              )) : <Text style={s.gone}>{t('room.messageInfo.none', 'None')}</Text>}
            </Fold>

            <Fold
              s={s} c={c}
              title={t('room.messageInfo.lookedUp', 'What it looked up')}
              meta={String(chunks.length)}
              open={open.knowledge}
              onToggle={() => toggle('knowledge')}
            >
              {chunks.length ? chunks.map(k => (
                <View key={k.id} style={s.chunk}>
                  <Text style={s.chunkTitle} numberOfLines={1}>
                    {k.missing
                      ? t('room.messageInfo.sourceGone', 'Removed source')
                      : [k.title || k.documentId, k.page != null ? `p. ${k.page + 1}` : null].filter(Boolean).join(', ')}
                  </Text>
                  {!k.missing && (
                    <Text
                      style={s.chunkText}
                      numberOfLines={open[`k:${k.id}`] ? undefined : 3}
                      onPress={() => toggle(`k:${k.id}`)}
                    >
                      {k.preview}
                    </Text>
                  )}
                </View>
              )) : <Text style={s.gone}>{t('room.messageInfo.none', 'None')}</Text>}
            </Fold>

            <Fold
              s={s} c={c}
              title={t('room.messageInfo.conversation', 'Room it saw')}
              meta={summarizedCount
                ? `${seen.length}, ${summarizedCount} ${t('room.messageInfo.summarizedShort', 'summarised')}`
                : String(seen.length)}
              open={open.context}
              onToggle={() => toggle('context')}
            >
              {seen.length ? seen.map(m => (
                <View key={m.id} style={s.turn}>
                  <Text style={s.turnRole}>
                    {m.missing
                      ? t('room.messageInfo.messageGone', 'Deleted message')
                      : (m.displayName || (m.role === 'user'
                        ? t('room.messageInfo.roleUser', 'User')
                        : speakerName))}
                    {m.summarized ? ` · ${t('room.messageInfo.summarized', 'seen as part of a summary')}` : ''}
                  </Text>
                  {!m.missing && (
                    <Text selectable style={[s.turnText, m.summarized && s.summarized]} numberOfLines={open[`m:${m.id}`] ? undefined : 4} onPress={() => toggle(`m:${m.id}`)}>
                      {m.text}
                    </Text>
                  )}
                </View>
              )) : (
                <Text style={s.gone}>
                  {t('room.messageInfo.noHistory', 'Only your message. No earlier messages were included.')}
                </Text>
              )}
            </Fold>

            {lookups.length > 0 && (
              <Fold
                s={s} c={c}
                title={t('room.messageInfo.lookups', 'What it looked up')}
                meta={String(lookups.length)}
                open={open.lookups}
                onToggle={() => toggle('lookups')}
              >
                {lookups.map((l, i) => (
                  <View key={`${l.tool}-${i}`} style={s.kv}>
                    <Text style={s.kvKey}>{l.tool}</Text>
                    <Text selectable style={s.kvVal} numberOfLines={open[`l:${i}`] ? undefined : 2} onPress={() => toggle(`l:${i}`)}>
                      {l.what || '—'}{l.ok === false ? ` · ${t('room.messageInfo.failed', 'failed')}` : ''}
                    </Text>
                  </View>
                ))}
              </Fold>
            )}

            {budget && (
              <Fold
                s={s} c={c}
                title={t('room.messageInfo.budget', 'Context budget')}
                open={open.budget}
                onToggle={() => toggle('budget')}
              >
                {Object.entries(budget).map(([k, v]) => (
                  <View key={k} style={s.kv}>
                    <Text style={s.kvKey}>{k}</Text>
                    <Text style={s.kvVal} numberOfLines={2}>{fmtValue(v)}</Text>
                  </View>
                ))}
              </Fold>
            )}

            <Pressable onPress={copyRecord} style={s.copyBtn} hitSlop={6}>
              <Feather name={copied ? 'check' : 'copy'} size={14} color={copied ? c.accent : c.textSecondary} />
              <Text style={[s.copyTxt, copied && { color: c.accent }]}>
                {copied ? t('common.copied', 'Copied') : t('room.messageInfo.copyRecord', 'Copy full record')}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

const cache = new WeakMap();
function makeStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

function build(theme) {
  const c = theme.colors;
  const mono = theme.typography?.fontFamilyMono || Platform.select({ ios: 'Menlo', default: 'monospace' });
  return StyleSheet.create({
    header: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12,
    },
    title: { flex: 1, fontSize: 17, fontWeight: '700', color: c.textPrimary },
    close: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    scroll: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
    loading: { paddingVertical: 16 },

    errorBox: {
      flexDirection: 'row', gap: 10, alignItems: 'flex-start',
      borderWidth: 1, borderRadius: 10, padding: 12,
    },
    errorTxt: { flex: 1, fontSize: 13, lineHeight: 18 },

    fold: { borderRadius: 14, backgroundColor: c.bgElevated, overflow: 'hidden' },
    foldHead: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      paddingHorizontal: 14, paddingVertical: 13,
    },
    foldTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: c.textPrimary },
    foldMeta: { fontSize: 12, color: c.textGhost },
    foldBody: {
      paddingHorizontal: 14, paddingBottom: 14, gap: 10,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 12,
    },

    mono: { fontSize: 12, lineHeight: 18, color: c.textSecondary, fontFamily: mono },
    item: { fontSize: 13, lineHeight: 19, color: c.textPrimary },
    gone: { fontSize: 13, color: c.textGhost, fontStyle: 'italic' },

    chunk: { gap: 4 },
    chunkTitle: { fontSize: 12, fontWeight: '600', color: c.accent },
    chunkText: { fontSize: 13, lineHeight: 19, color: c.textSecondary },

    turn: { gap: 3 },
    turnRole: { fontSize: 11, fontWeight: '700', color: c.textGhost },
    turnText: { fontSize: 13, lineHeight: 19, color: c.textPrimary },
    summarized: { color: c.textSecondary },

    kv: { flexDirection: 'row', gap: 12 },
    kvKey: { width: 110, fontSize: 12, color: c.textSecondary, fontFamily: mono },
    kvVal: { flex: 1, fontSize: 12, color: c.textPrimary, fontFamily: mono },

    copyBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      paddingVertical: 12,
    },
    copyTxt: { fontSize: 13, fontWeight: '600', color: c.textSecondary },
  });
}
