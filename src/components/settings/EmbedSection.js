/**
 * Settings → Models → Semantic search: which embedding model (on this phone,
 * or a provider's), what's indexed, index now / re-index everything, and
 * WHICH entries take part.
 */
import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { SectionHeader, Card, Row, Footnote } from './SettingsPrimitives';
import { EMBED_MODELS, embeddingsSupported } from '../../constants/embedModels';
import { setLocalEmbedModel } from '../../store/slices/uiSlice';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { embedStatus, subscribeEmbedStatus } from '../../services/executorchService';
import { indexNow, reindexAll, indexStats } from '../../services/rag';
import { currentEmbedder } from '../../services/rag/embed';
import { startJob } from '../../services/jobs/jobs';
import { readText } from '../../services/documents/storage';

export default function EmbedSection({ theme, t, parts = ['model', 'index', 'included'] }) {
  const show = (p) => parts.includes(p);
  const c = theme.colors;
  const dispatch = useDispatch();
  const store = useStore();
  const localId = useSelector(s => s.ui.localEmbedModel) || null;
  const roleId = useSelector(s => s.connections?.roles?.embed) || null;
  const artifacts = useSelector(s => s.notebook.artifacts);
  const st = useSyncExternalStore(subscribeEmbedStatus, embedStatus, embedStatus);
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState(null);
  const [showEntries, setShowEntries] = useState(false);

  const refresh = useCallback(() => { indexStats().then(setStats).catch(() => {}); }, []);
  useEffect(() => { refresh(); }, [refresh, localId, roleId, st.ready]);

  // Which local model "on this device" means. Device vs provider is Routing's choice.
  const useLocal = (id) => { dispatch(setLocalEmbedModel(id)); };
  const off = () => { dispatch(setLocalEmbedModel(null)); };

  // Indexing runs as a JOB (progress in Jobs; cancellable there).
  const run = async (kind) => {
    setBusy(kind); setNote(null);
    const job = startJob({ kind: 'index', title: kind === 'all' ? 'Re-indexing everything' : 'Indexing for semantic search' });
    try {
      const fn = kind === 'all' ? reindexAll : indexNow;
      const r = await fn(store.getState().notebook.artifacts, { readDocumentText: readText, signal: job.signal, onProgress: p => job.progress?.(p) });
      job.done?.({ result: r });
      setNote(!r.model ? t('settings.embed.noModel', 'Choose a model first.')
        : r.pending ? t('settings.embed.partly', '{{done}} of {{all}} documents embedded — the rest when the model is ready.', { done: r.embedded, all: r.documents })
          : t('settings.embed.done', '{{n}} document(s) embedded.', { n: r.embedded }));
    } catch (e) { job.fail?.(e?.message || 'failed'); setNote(e?.message || 'failed'); }
    setBusy(null); refresh();
  };

  const embedder = currentEmbedder();
  const localState = (id) => {
    if (localId !== id) return null;
    if (st.modelId !== id) return t('settings.embed.starting', 'Starting…');
    if (st.error) return st.error;
    return st.ready ? t('settings.embed.ready', 'Ready') : t('settings.embed.downloading', 'Downloading {{p}}%', { p: Math.round((st.progress || 0) * 100) });
  };
  const radio = (on) => (on ? 'check-circle' : 'circle');
  const included = useMemo(() => artifacts.filter(a => !a.ragExcluded).length, [artifacts]);

  return (
    <>
      {show('model') && (<>
      <SectionHeader title={t('settings.embed.model', 'Embedding model')} />
      <Card>
        <Row icon={radio(!localId)} iconColor={!localId ? c.accent : undefined} label={t('settings.embed.off', 'Off — search by words only')} onPress={off} />
        {embeddingsSupported() && EMBED_MODELS.map(m => (
          <Row key={m.id} icon={radio(localId === m.id)} iconColor={localId === m.id ? c.accent : undefined}
            label={`${m.label} · ${m.mb} MB · ${t('settings.embed.onPhone', 'on this phone')}`}
            value={localState(m.id) || m.desc} onPress={() => useLocal(m.id)} />
        ))}
      </Card>
      {!embeddingsSupported() && (
        <Footnote>{t('settings.embed.unsupported', "This build's on-device AI library has no text-embedding models. A provider's embedding model (Providers → the provider → Embedding model) works instead.")}</Footnote>
      )}

      </>)}

      {show('index') && (<>
      <SectionHeader title={t('settings.embed.index', 'Index')} />
      <Card>
        <View style={{ padding: 14, gap: 10 }}>
          <Text style={{ fontSize: 13.5, color: c.textSecondary }}>
            {stats ? t('settings.embed.stats', '{{e}} of {{n}} passages embedded with the current model · {{d}} documents', { e: stats.embedded || 0, n: stats.chunks || 0, d: stats.documents || 0 }) : '…'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[['now', 'refresh-cw', t('settings.embed.indexNow', 'Index now')], ['all', 'rotate-ccw', t('settings.embed.reindex', 'Re-index everything')]].map(([k, icon, label]) => (
              <Pressable key={k} disabled={!!busy || !embedder} onPress={() => run(k)}
                style={({ pressed }) => [{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.border }, (pressed || busy || !embedder) && { opacity: 0.6 }]}>
                <Feather name={icon} size={14} color={c.textSecondary} />
                <Text style={{ fontWeight: '700', color: c.textSecondary }}>{busy === k ? '…' : label}</Text>
              </Pressable>
            ))}
          </View>
          {!!note && <Text style={{ fontSize: 12.5, color: c.accent }}>{note}</Text>}
        </View>
      </Card>

      </>)}

      {show('included') && (<>
      <SectionHeader title={t('settings.embed.included', "What's included")} />
      <Card>
        <Row icon="list" label={t('settings.embed.entries', 'Library entries')} value={t('settings.embed.includedN', '{{n}} of {{all}} included', { n: included, all: artifacts.length })}
          onPress={() => setShowEntries(v => !v)} />
        {showEntries && artifacts.map(a => (
          <Pressable key={a.id} onPress={() => dispatch(patchArtifact({ id: a.id, ragExcluded: !a.ragExcluded }))}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Feather name={a.ragExcluded ? 'square' : 'check-square'} size={18} color={a.ragExcluded ? c.border : c.accent} />
            <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }} numberOfLines={1}>{a.title || a.id}</Text>
            <Text style={{ fontSize: 11.5, color: c.textGhost }}>{a.type}</Text>
          </Pressable>
        ))}
      </Card>
      <Footnote>
        {t('settings.embed.note2', 'Semantic search finds passages by what they mean, not only matching words. A model on this phone keeps everything here; a provider receives the text. Left-out entries are removed from the index on the next Index now. Switching models: Index now embeds what the new model hasn\'t; Re-index everything starts over.')}
      </Footnote>
      </>)}
    </>
  );
}
