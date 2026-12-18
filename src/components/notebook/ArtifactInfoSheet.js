import { t as tx } from '../../i18n';
const strategyLabel = (s) => ({ none: tx('context.strategy.none', 'No memory'), session: tx('context.strategy.session', 'This room'), persistent: tx('context.strategy.persistent', 'Across rooms'), summary: tx('context.strategy.summary', 'Summary') }[s] || s);
const budgetLabel = (k) => ({ system: tx('context.budget.system', 'instructions'), history: tx('context.budget.history', 'history'), knowledge: tx('context.budget.knowledge', 'knowledge'), tools: tx('context.budget.tools', 'tools'), turn: tx('context.budget.turn', 'message'), output: tx('context.budget.output', 'answer') }[k] || k);
import { syncFacts } from '../../features/notebook/syncFacts';
import { inScope } from '../../services/server/notebookSync';
import { selectAssistantsById } from '../../store/selectors/assistants';
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { Image } from '../../ui/LiveImage';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';
import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';

import BottomSheet from '../ui/BottomSheet';
import { useTheme } from '../../theme';
import { useTranslation } from '../../i18n';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { revertRevision, describeRevision, whereRevision } from '../../features/notebook/revisions';
import { unifiedDiff } from '../../services/edit/textEdits';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import { artifactKind, typeLabel } from '../../features/notebook/artifactKind';
import { useArtifactProvenance } from '../../features/notebook/useArtifactProvenance';
import useModelSnapshot from '../../hooks/useModelSnapshot';
import { describeEngine } from '../../features/models/describeEngine';
import { resolvePointers } from '../../db/snapshots';
import { hexToRgba } from '../../utils/colors';
import { kindFacts } from '../../features/notebook/kindFacts';
import { modelStatsOf } from '../../services/model3d/modelStats';
import { listFiles } from '../../services/workspace/storage';
import { parseWorkflow } from '../../services/workflows/workflow';
import { readAppStats, readSharedAppData } from '../../services/apps/bridge';
import { nameOf } from '../../services/server/roomSync';
import { openExternal } from '../../utils/safeLink';

const fmtN = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n || 0));
const fmtDur = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtSecs = (a, b) => `${((new Date(b) - new Date(a)) / 1000).toFixed(1)}s`;
const fmtBytes = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

function fileInfo(uri) {
  if (!uri?.startsWith('file://')) return null;
  try {
    const f = new File(uri);
    return { exists: f.exists, bytes: f.exists ? f.size : 0, ext: uri.split('.').pop()?.toUpperCase() };
  } catch {
    return { exists: false };
  }
}

function statsFor(a, p, tr) {
  const out = [];
  if (p.totals?.tokens) {
    out.push({ icon: 'hash', value: `${p.totals.estimated ? '≈' : ''}${fmtN(p.totals.tokens)}`, label: tr('info.tokens', 'tokens') });
  }
  if (a.durationMillis) out.push({ icon: 'clock', value: fmtDur(a.durationMillis), label: tr('info.length', 'length') });
  if (p.job?.startedAt && p.job?.finishedAt) {
    out.push({ icon: 'zap', value: fmtSecs(p.job.startedAt, p.job.finishedAt), label: tr('info.took', 'to make') });
  }
  if (p.timeline?.length > 1) out.push({ icon: 'layers', value: String(p.timeline.length), label: tr('info.steps', 'steps') });
  return out.slice(0, 3);
}

const NO_LIST = [];

/** The references a generated picture was made from: Library entries by id (or only a count). */
function referencesOf(g, artifacts) {
  const ids = [...(g?.referenceEntries || []), ...((g?.references || []).filter(r => typeof r === 'string' && !/^[0-9a-f]{64}$/.test(r)))];
  const seen = new Set();
  const list = ids.filter(id => (seen.has(id) ? false : seen.add(id))).map(id => artifacts.find(a => a.id === id) || { id, missing: true });
  const extra = Math.max(0, (g?.references?.length || 0) - list.length);
  return { list, extra };
}

function PromptCard({ s, c, tr, accent, generation }) {
  const [open, setOpen] = useState(false);
  const artifacts = useSelector(st => st.notebook?.artifacts) || NO_LIST;
  const refs = useMemo(() => referencesOf(generation, artifacts), [generation, artifacts]);
  const prompt = String(generation.prompt || '');
  const long = prompt.length > 220 || prompt.split('\n').length > 4;
  return (
    <View style={[s.card, { gap: 8, paddingVertical: 12, paddingHorizontal: 14 }]}>
      <Pressable onPress={() => long && setOpen(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name="message-square" size={14} color={accent || c.accent} />
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: c.textSecondary }}>
          {tr('info.k.prompt', 'Prompt')}{generation.model ? ` · ${generation.model}` : ''}
        </Text>
        {long && <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.textGhost} />}
      </Pressable>
      <Text selectable style={{ fontSize: 13.5, lineHeight: 19, color: c.textPrimary }} numberOfLines={open ? undefined : 4} onPress={() => long && setOpen(v => !v)}>
        {prompt}
      </Text>
      {(refs.list.length > 0 || refs.extra > 0) && (
        <View style={{ gap: 6, marginTop: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: c.textSecondary }}>
            {tr('info.references', 'References · {{n}}', { n: refs.list.length + refs.extra })}
          </Text>
          {refs.list.map(r => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {r.uri || r.thumbUri
                ? <Image source={{ uri: r.thumbUri || r.uri }} style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: c.border }} />
                : <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: c.border, alignItems: 'center', justifyContent: 'center' }}><Feather name="image" size={14} color={c.textGhost} /></View>}
              <Text style={{ flex: 1, fontSize: 13, color: r.missing ? c.textGhost : c.textPrimary }} numberOfLines={1}>
                {r.missing ? tr('info.referenceGone', 'A photo no longer in the Library') : (r.title || tr('info.untitledPhoto', 'Photo'))}
              </Text>
            </View>
          ))}
          {refs.extra > 0 && (
            <Text style={{ fontSize: 12.5, color: c.textGhost }}>
              {tr('info.referencesFromChat', '{{n}} photo(s) from the conversation', { n: refs.extra })}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

export default function ArtifactInfoSheet({ visible, onClose, artifact, accent, onOpenSource }) {
  const theme = useTheme();
  const tr = useTranslation();
  const prov = useArtifactProvenance(artifact, visible);
  const dispatch = useDispatch();
  const [openRev, setOpenRev] = useState(null);
  // Assistants live in contacts (the shared selector) — `st.assistants.byId`
  // doesn't exist, so every creator showed as "Removed assistant".
  const assistant = useSelector(selectAssistantsById)[artifact?.assistantId];
  const connections = useSelector(st => st.connections?.byId);
  const folders = useSelector(st => st.notebook?.folders);
  const serverName = useSelector(st => (artifact?.serverId ? (st.contacts?.servers || []).find(x => x.id === artifact.serverId)?.name : null));
  const instances = useSelector(st => st.instances?.list) || NO_LIST;
  const servers = useSelector(st => st.contacts?.servers) || NO_LIST;
  if (!artifact) return null;

  const c = theme.colors;
  // What matters for THIS kind (round 33 A11): words, resolution, length, files, steps…
  const facts = visible ? kindFacts(artifact, {
    folders, t: tr, listFiles, parseWorkflow, serverName, nameOf,
    appStats: artifact.type === 'app' ? readAppStats(artifact.id) : null,
    sharedData: artifact.type === 'app' ? readSharedAppData(artifact) : null,
    modelStats: artifact.type === 'model3d' ? modelStatsOf(artifact.id) : null,
  }) : [];
  const s = styles(theme);
  const kind = artifactKind(artifact.type, theme);
  const stats = statsFor(artifact, prov, tr);
  const file = fileInfo(artifact.uri);

  // Undo the newest change. Only the newest, so the document can't be left
  // in a state no one asked for.
  const undo = (revision) => {
    const { content, error } = revertRevision(artifact, revision);
    if (error) {
      ConfirmDialogService.show({
        title: tr('info.undoFailed', "Can't undo this"),
        message: error,
        confirmLabel: tr('common.ok', 'OK'),
      });
      return;
    }
    dispatch(patchArtifact({
      id: artifact.id,
      content,
      revisions: (artifact.revisions || []).filter(r => r !== revision),
    }));
  };

  const header = (
    <View style={s.head}>
      <View style={[s.headIcon, { backgroundColor: hexToRgba(kind.color, 12) }]}>
        <Feather name={kind.icon} size={20} color={kind.color} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.headTitle} numberOfLines={2}>{artifact.title || tr('notebook.fallbackTitle', "From a room")}</Text>
        <Text style={s.headMeta} numberOfLines={1}>
          {typeLabel(artifact.type)} · {new Date(artifact.createdAt).toLocaleString()}
        </Text>
      </View>
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.55} header={header}>
      {() => (
        <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
          {/* Stage 1: always visible */}
          <View style={s.card}>
            {!!artifact.assistantId && (
              <InfoRow s={s} icon="user" iconColor={accent}
                title={assistant?.name || tr('info.removedAssistant', 'Removed assistant')}
                subtitle={tr('info.assistant', 'Assistant')} />
            )}
            {(prov.engines || []).map((e, i) => (
              <EngineRow
                key={i}
                engine={e}
                connections={connections}
                s={s}
                tr={tr}
                divider={i > 0 || !!artifact.assistantId}
              />
            ))}
          </View>

          {!!facts.length && (
            <View style={s.card}>
              {facts.map((f, i) => (
                <InfoRow key={`${f.icon}_${i}`} s={s} icon={f.icon} iconColor={i === 0 ? kind.color : undefined} title={f.title} subtitle={f.subtitle} divider={i > 0} />
              ))}
            </View>
          )}

          {/* What made it (round 57): the whole prompt, opened like instructions, and its references. */}
          {artifact.type === 'image' && !!artifact.generation?.prompt && (
            <PromptCard s={s} c={c} tr={tr} accent={accent} generation={artifact.generation} />
          )}

          {/* A photo: what models saw in it, newest first (kept from each look). */}
          {!!artifact.seen?.length && (
            <View style={s.card}>
              {artifact.seen.map((v, i) => (
                <View key={`${v.at}_${i}`} style={{ paddingVertical: 8, gap: 3, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Feather name="eye" size={13} color={accent} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: c.textSecondary, flex: 1 }} numberOfLines={1}>
                      {tr('info.seenBy', 'Seen by {{who}}', { who: v.label || v.model || '—' })}
                    </Text>
                    <Text style={{ fontSize: 11, color: c.textGhost }}>{v.at ? new Date(v.at).toLocaleString() : ''}</Text>
                  </View>
                  {!!v.question && <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={2}>{tr('info.seenAsked', 'Asked: {{q}}', { q: v.question })}</Text>}
                  <Text style={{ fontSize: 13, lineHeight: 19, color: c.textPrimary }}>{v.text}</Text>
                </View>
              ))}
            </View>
          )}

          {!!stats.length && (
            <View style={s.stats}>
              {stats.map(x => (
                <View key={x.label} style={s.stat}>
                  <Feather name={x.icon} size={13} color={c.textGhost} />
                  <Text style={s.statValue}>{x.value}</Text>
                  <Text style={s.statLabel}>{x.label}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Changes: what an assistant edited, newest first, each undoable.
              A revision stores the text it replaced, not a copy of the whole
              document (features/notebook/revisions.js). */}
          {!!artifact.revisions?.length && (
            <View style={s.card}>
              <Text style={[s.headMeta, { paddingHorizontal: 14, paddingTop: 12 }]}>
                {tr('info.changes', 'Changes')}
              </Text>
              {[...artifact.revisions].reverse().slice(0, 10).map((r, i) => (
                <View key={r.id || i}>
                <Pressable onPress={() => setOpenRev(openRev === (r.id || i) ? null : (r.id || i))}
                  style={[s.revRow, i > 0 && { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                  <Feather name="edit-3" size={14} color={c.textGhost} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.revTitle} numberOfLines={2}>
                      {whereRevision(r)}
                    </Text>
                    <Text style={s.headMeta} numberOfLines={1}>
                      {`${describeRevision(r)} · ${new Date(r.at).toLocaleString()}${r.byName ? ` · ${r.byName}` : ''}`}
                    </Text>
                  </View>
                  {i === 0 && (
                    <Pressable onPress={() => undo(r)} hitSlop={8} style={s.undo}>
                      <Feather name="corner-up-left" size={14} color={c.accent} />
                      <Text style={{ color: c.accent, fontWeight: '700', fontSize: 12 }}>
                        {tr('info.undo', 'Undo')}
                      </Text>
                    </Pressable>
                  )}
                  <Feather name={openRev === (r.id || i) ? 'chevron-down' : 'chevron-right'} size={14} color={c.textGhost} />
                </Pressable>
                {/* What the change did: removed lines red, added lines green. */}
                {openRev === (r.id || i) && (
                  <View style={[s.diff, { backgroundColor: c.bgBase }]}>
                    {unifiedDiff(r.applied || []).split('\n').slice(0, 60).map((line, k) => (
                      <Text key={k} selectable style={[s.diffLine, {
                        color: line.startsWith('+') ? (c.success || '#4ADE80') : line.startsWith('-') ? c.danger : c.textGhost,
                        backgroundColor: line.startsWith('+') ? `${c.success || '#4ADE80'}14` : line.startsWith('-') ? `${c.danger}14` : 'transparent',
                      }]}>{line}</Text>
                    ))}
                  </View>
                )}
                </View>
              ))}
            </View>
          )}

          {!!artifact.roomId && (
            <Pressable style={s.card} onPress={onOpenSource}>
              <InfoRow s={s} icon="message-square" chevron
                title={artifact.roomCode || tr('info.conversation', 'Room')}
                subtitle={tr('info.openSource', 'Open the message this came from')} />
            </Pressable>
          )}

          {/* Stage 2: revealed by expanding */}
          {!!prov.timeline?.length && (
            <Section s={s} title={tr('info.howMade', 'How it was made')}>
              <StepTimeline steps={prov.timeline} theme={theme} tr={tr} connections={connections} />
            </Section>
          )}

          {!!prov.source && (
            <Section s={s} title={tr('info.sourceContext', 'Context of the source message')}>
              <SnapshotDetail snap={prov.source} theme={theme} tr={tr} />
            </Section>
          )}

          {/* Where it lives and how it syncs (round 42 Y2). */}
          {(() => {
            const facts2 = syncFacts(artifact, { instances, servers, inScope, fileCount: artifact.workspaceId ? listFiles(artifact.workspaceId).length : null, t: tr });
            return facts2.length ? (
              <Section s={s} title={tr('info.sync.title', 'Where it lives')}>
                <View style={s.card}>
                  {facts2.map((f, i) => <InfoRow key={f.icon + i} s={s} icon={f.icon} title={f.title} subtitle={f.subtitle} divider={i > 0} />)}
                </View>
              </Section>
            ) : null;
          })()}

          {file && (
            <Section s={s} title={tr('info.file', 'File')}>
              <View style={s.card}>
                {!file.exists && (
                  <InfoRow s={s} icon="alert-triangle" iconColor={c.danger}
                    title={tr('info.fileMissing', 'File is missing')} />
                )}
                {file.exists && <InfoRow s={s} icon="file" title={file.ext} subtitle={fmtBytes(file.bytes)} />}
                {!!artifact.voiceId && artifact.origin === 'tts' && (
                  <InfoRow s={s} icon="volume-2" divider
                    title={describeEngine({ kind: 'tts', model: 'kokoro', voice: artifact.voiceId }).subtitle}
                    subtitle={tr('info.voice', 'Voice')} />
                )}
                {!!artifact.cues?.length && (
                  <InfoRow s={s} icon="align-justify" divider
                    title={String(artifact.cues.length)}
                    subtitle={tr('info.cues', 'Synced sentences')} />
                )}
              </View>
            </Section>
          )}

          <Section s={s} title={tr('info.ids', 'Identifiers')}>
            <View style={s.card}>
              {[['artifact', artifact.id], ['message', artifact.messageId], ['job', prov.job?.id]]
                .filter(([, v]) => v)
                .map(([k, v], i) => (
                  <Pressable key={k} onLongPress={() => Clipboard.setStringAsync(v)}>
                    <InfoRow s={s} icon="hash" title={v} subtitle={k} mono divider={i > 0} />
                  </Pressable>
                ))}
            </View>
          </Section>
        </ScrollView>
      )}
    </BottomSheet>
  );
}

/* ------------------------------------------------------------ timeline --- */

const STEP_ICON = {
  plan: 'map', search: 'search', read: 'book-open', retrieve: 'database',
  draft: 'edit-3', synthesize: 'volume-2', ocr: 'maximize', embed: 'grid',
};

export const StepTimeline = memo(function StepTimeline({ steps, theme, tr, connections }) {
  const [open, setOpen] = useState(null);
  const s = styles(theme);
  const c = theme.colors;
  return (
    <View style={s.card}>
      {steps.map((st, i) => {
        const d = describeEngine(st.engine, { connections });
        const u = st.snapshot?.usage;
        const failed = st.status === 'error';
        const expandable = !!(st.snapshot || st.detail);
        return (
          <View key={st.id} style={i > 0 && s.divider}>
            <Pressable
              style={s.stepRow}
              disabled={!expandable}
              onPress={() => setOpen(o => (o === st.id ? null : st.id))}
            >
              <View style={[s.stepDot, { borderColor: failed ? c.danger : c.borderStrong }]}>
                <Feather name={STEP_ICON[st.kind] || 'circle'} size={12} color={failed ? c.danger : c.textSecondary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.rowTitle} numberOfLines={1}>{st.label || st.kind}</Text>
                <Text style={s.rowSub} numberOfLines={1}>
                  {[
                    d?.title,
                    u && `${u.estimated ? '≈' : ''}${fmtN((u.promptTokens || 0) + (u.completionTokens || 0))} tok`,
                    st.finishedAt && fmtSecs(st.startedAt, st.finishedAt),
                  ].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {expandable && (
                <Feather name={open === st.id ? 'chevron-up' : 'chevron-down'} size={14} color={c.textGhost} />
              )}
            </Pressable>
            {open === st.id && (
              <View style={s.stepDetail}>
                {!!st.detail?.error && <Text style={[s.rowSub, { color: c.danger }]}>{st.detail.error}</Text>}
                {(st.detail?.sources || []).map(src => (
                  <Pressable key={src.url} onPress={() => openExternal(src.url)} style={s.source}>
                    <Feather name="link" size={12} color={c.accent} />
                    <Text style={[s.rowSub, { color: c.accent, flex: 1 }]} numberOfLines={1}>
                      {src.title || src.url}
                    </Text>
                  </Pressable>
                ))}
                {st.snapshot && <SnapshotDetail snap={st.snapshot} theme={theme} tr={tr} />}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
});

/* ------------------------------------------------------------ snapshot --- */

const BUDGET_TONES = ['accent', 'llm', 'info', 'warning', 'textSecondary'];

export const SnapshotDetail = memo(function SnapshotDetail({ snap, theme, tr }) {
  const s = styles(theme);
  const c = theme.colors;
  const [ptr, setPtr] = useState(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    let alive = true;
    resolvePointers(snap.pointers).then(r => alive && setPtr(r)).catch(() => {});
    return () => { alive = false; };
  }, [snap.id]);

  const spend = Object.entries(snap.budget?.spend || {}).filter(([, n]) => n > 0);
  const window = snap.budget?.window || spend.reduce((n, [, v]) => n + v, 0) || 1;
  const count = (list, pred = () => true) => (list || []).filter(pred);

  return (
    <View style={s.snap}>
      <Text style={s.rowSub}>
        {[
          snap.strategy && strategyLabel(snap.strategy),
          snap.latencyMs && `${(snap.latencyMs / 1000).toFixed(1)}s`,
          snap.usage && `${snap.usage.estimated ? '≈' : ''}${fmtN(snap.usage.promptTokens)} in · ${fmtN(snap.usage.completionTokens)} out`,
        ].filter(Boolean).join(' · ')}
      </Text>
      {!!snap.error && <Text style={[s.rowSub, { color: c.danger }]}>{snap.error}</Text>}

      {!!spend.length && (
        <>
          <View style={s.budgetBar}>
            {spend.map(([k, n], i) => (
              <View key={k} style={{
                flex: n / window,
                backgroundColor: c[BUDGET_TONES[i % BUDGET_TONES.length]] || c.accent,
              }} />
            ))}
            <View style={{ flex: Math.max(0, 1 - spend.reduce((a, [, n]) => a + n, 0) / window) }} />
          </View>
          <Text style={s.rowSub}>
            {spend.map(([k, n]) => `${budgetLabel(k)} ${fmtN(n)}`).join(' · ')} / {fmtN(window)}
          </Text>
        </>
      )}

      {!!ptr && (
        <Text style={s.rowSub}>
          {[
            count(ptr.messages, m => !m.summarized).length && `${count(ptr.messages, m => !m.summarized).length} messages`,
            count(ptr.messages, m => m.summarized).length && `${count(ptr.messages, m => m.summarized).length} summarised`,
            ptr.chunks.length && `${ptr.chunks.length} passages`,
            ptr.memory.length && `${ptr.memory.length} memories`,
          ].filter(Boolean).join(' · ') || tr('info.noContext', 'No prior context')}
          {[...ptr.messages, ...ptr.chunks, ...ptr.memory].some(x => x.missing)
            ? ` · ${tr('info.someDeleted', 'some since deleted')}`
            : ''}
        </Text>
      )}
      {ptr?.chunks.filter(ch => !ch.missing).slice(0, 5).map(ch => (
        <Text key={ch.id} style={s.quote} numberOfLines={2}>
          {ch.title}{ch.page != null ? ` p.${ch.page}` : ''} — {ch.preview}
        </Text>
      ))}

      {!!snap.systemPrompt && (
        <Pressable onPress={() => setShowPrompt(v => !v)}>
          <Text style={[s.rowSub, { color: c.accent }]}>
            {showPrompt ? tr('info.hidePrompt', 'Hide system prompt') : tr('info.showPrompt', 'Show system prompt')}
          </Text>
          {showPrompt && <Text style={s.mono}>{snap.systemPrompt}</Text>}
        </Pressable>
      )}
    </View>
  );
});

function EngineRow({ engine, connections, s, tr, divider }) {
  const d = describeEngine(engine, { connections });
  const snap = useModelSnapshot(d?.onDevice ? d.entryId : null);
  if (!d) return null;

const notes = [
  d.connectionRemoved && tr('info.connectionRemoved', 'connection removed'),
  snap?.status === 'absent' && tr('info.notDownloaded', 'not on this phone'),
].filter(Boolean);

  return (
    <InfoRow
      s={s}
      icon={d.icon}
      title={d.title}
      subtitle={[d.subtitle, ...notes].join(' · ')}
      divider={divider}
    />
  );
}

/* ------------------------------------------------------------ primitives --- */

function Section({ s, title, children }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function InfoRow({ s, icon, iconColor, title, subtitle, chevron, divider, mono }) {
  return (
    <View style={[s.row, divider && s.divider]}>
      <Feather name={icon} size={15} color={iconColor || s.iconColor} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.rowTitle, mono && s.monoInline]} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={s.rowSub} numberOfLines={1}>{subtitle}</Text>}
      </View>
      {chevron && <Feather name="chevron-right" size={15} color={s.iconColor} />}
    </View>
  );
}

const cache = new WeakMap();
function styles(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const c = theme.colors;
  const st = {
    ...StyleSheet.create({
      head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 12 },
      headIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
      headTitle: { fontSize: 17, fontWeight: '600', color: c.textPrimary },
      diff: { marginHorizontal: 14, marginBottom: 10, borderRadius: 8, paddingVertical: 6 },
    diffLine: { fontFamily: 'monospace', fontSize: 11.5, paddingHorizontal: 8, lineHeight: 16 },
    revRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
    revTitle: { fontSize: 13.5, color: theme.colors.textPrimary },
    undo: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    headMeta: { fontSize: 12, color: c.textGhost, marginTop: 2 },
      body: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
      card: { backgroundColor: c.bgElevated, borderRadius: 14, overflow: 'hidden' },
      row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
      divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
      rowTitle: { fontSize: 14, color: c.textPrimary },
      rowSub: { fontSize: 11, color: c.textGhost, marginTop: 1 },
      stats: { flexDirection: 'row', gap: 8 },
      stat: { flex: 1, backgroundColor: c.bgElevated, borderRadius: 14, padding: 12, gap: 2 },
      statValue: { fontSize: 17, fontWeight: '600', color: c.textPrimary, fontVariant: ['tabular-nums'], marginTop: 4 },
      statLabel: { fontSize: 11, color: c.textGhost },
      section: { gap: 6, marginTop: 8 },
      sectionTitle: {
        fontSize: 11, fontWeight: '700', letterSpacing: 0.6, color: c.textGhost,
        textTransform: 'uppercase', paddingLeft: 4,
      },
      stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
      stepDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
      stepDetail: { paddingLeft: 52, paddingRight: 14, paddingBottom: 12, gap: 6 },
      source: { flexDirection: 'row', alignItems: 'center', gap: 6 },
      snap: { gap: 6, padding: 2 },
      budgetBar: {
        flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden',
        backgroundColor: c.bgBase, marginTop: 4,
      },
      quote: {
        fontSize: 12, color: c.textSecondary, borderLeftWidth: 2,
        borderLeftColor: c.border, paddingLeft: 8,
      },
      mono: {
        fontFamily: 'monospace', fontSize: 11, color: c.textSecondary, marginTop: 6,
        backgroundColor: c.bgBase, padding: 10, borderRadius: 8,
      },
      monoInline: { fontFamily: 'monospace', fontSize: 12 },
    }),
    iconColor: c.textGhost,
  };
  cache.set(theme, st);
  return st;
}
