import React, { useCallback, useEffect, useMemo, useState, memo } from 'react';
import { afterInteractions } from '../../utils/afterInteractions';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { t as tx } from '../../i18n';
import SettingsPage from '../settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle } from '../settings/SettingsPrimitives';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import modelManager from '../../services/models/modelManager';
import useModelSnapshot from '../../hooks/useModelSnapshot';
import { setSpeechRaw } from '../../store/slices/uiSlice';

const LANG_FLAG = {
  en: '🇬🇧', es: '🇪🇸', fr: '🇫🇷', it: '🇮🇹',
  pt: '🇵🇹', hi: '🇮🇳', de: '🇩🇪', pl: '🇵🇱',
};


/** What to know about a model before choosing it — from its own catalogue facts. */
export function modelTip(kind, e, t) {
  const size = e.mb != null ? t('settings.models.tipSize', '{{mb}} MB download', { mb: e.mb }) : null;
  const lines = [];
  if (e.desc) lines.push(e.desc);
  if (kind === 'llm') {
    lines.push(t('settings.models.tipLlm', 'Runs entirely on this phone: private and offline. Smaller models answer faster; larger ones reason better but need more memory and time to the first word.'));
  } else if (kind === 'stt') {
    lines.push(e.multilingual
      ? t('settings.models.tipSttMulti', 'Understands many languages and can detect which one you speak.')
      : t('settings.models.tipSttEn', 'English only — about twice as fast as the multilingual models.'));
  } else if (kind === 'tts') {
    lines.push(t('settings.models.tipVoice', 'A {{gender}} voice for {{lang}}{{region}}. All voices of one language share one model; the first voice of a language downloads it.', {
      gender: e.gender === 'f' || e.gender === 'female' ? t('settings.models.female', 'female') : e.gender === 'm' || e.gender === 'male' ? t('settings.models.male', 'male') : '',
      lang: String(e.lang || '').toUpperCase(), region: e.region ? ` (${e.region})` : '',
    }));
  } else if (kind === 'embed') {
    lines.push(t('settings.models.tipEmbed', 'Turns text into meaning for search ({{dims}} dimensions). Changing the model means re-indexing (Routing → Semantic search).', { dims: e.dims || '?' }));
  }
  if (size) lines.push(size);
  return lines.join('\n\n');
}

/** Status of a model the model manager downloads (the default). */
const useManagedStatus = (entry) => useModelSnapshot(entry.id);

/* ── One entry ─────────────────────────────────────────────────────────────
   Its own subscription, its own re-render. `memo` holds as long as the props
   below are stable, which is why onActivate/onDelete are useCallback'd in the
   parent and `theme` comes from a memoised context value.
   ------------------------------------------------------------------------ */
const ModelEntry = memo(function ModelEntry({
  entry, kind, def, isActive, linked, theme, t, onActivate, onDelete,
}) {
  // A kind may track its own downloads (embeddings); else the model manager.
  const useStatus = def.useStatus || useManagedStatus;
  const st = useStatus(entry, isActive);
  const pct = Math.round((st.progress || 0) * 100);
  // Voices share their language's speech model: say so rather than imply
  // each voice costs the full size again.
  const size = entry.mb != null ? `${entry.sizeShared ? '~' : ''}${entry.mb}` : (entry.size ?? '?');

  const value = !linked
    ? t('settings.ai.expoGo', 'Needs a dev build')
    : st.status === 'downloading'
      ? t('settings.models.downloading', 'Downloading… {{pct}}%', { pct })
      : st.status === 'paused'
        ? t('settings.models.paused', 'Paused at {{pct}}%', { pct })
        : st.status === 'error'
          ? (st.error || t('settings.models.failed', 'Download failed'))
          : st.status === 'ready'
            ? `${size} MB${entry.sizeShared ? ' (shared)' : ''} · ${isActive
                ? t('settings.models.inUse', 'in use')
                : t('settings.models.onDevice', 'on device')}`
            : isActive
              // The engine fetches the active model itself; until it reports
              // progress or readiness, it is loading — never "not downloaded".
              ? t('settings.models.loading', '{{size}} MB · loading…', { size })
              : t('settings.models.notDownloaded', '{{size}} MB · not downloaded', { size });

  const handlePress = useCallback(
    () => onActivate(kind, entry.id, entry.label),
    [onActivate, kind, entry.id, entry.label],
  );
  const handleDelete = useCallback(() => onDelete(entry), [onDelete, entry]);

  // Kinds that download on first use (embeddings) can be chosen before they are on the device.
  const canActivate = linked && !isActive && (st.status === 'ready' || def.downloadOnUse);
  const [tipOpen, setTipOpen] = useState(false);

  return (
    <>
    <Row
      icon={def.icon}
      iconColor={isActive ? theme.colors.accent : undefined}
      label={kind === 'tts' ? `${entry.label} · ${String(entry.lang || '').toUpperCase()}` : entry.label}
      value={value}
      disabled={!linked}
      onPress={canActivate ? handlePress : undefined}
      right={(
        <View style={s.rightRow}>
          <Pressable onPress={() => setTipOpen(v => !v)} hitSlop={8} style={s.tipBtn} accessibilityLabel={t('settings.models.aboutModel', 'About this model')}>
            <Feather name="help-circle" size={16} color={tipOpen ? theme.colors.accent : theme.colors.textGhost} />
          </Pressable>
          {def.controls === false ? (isActive ? <ActiveMark theme={theme} /> : null) : (
        <Controls
          entry={entry}
          st={st}
          isActive={isActive}
          linked={linked}
          theme={theme}
          onDelete={handleDelete}
          selfInstall={!!def.downloadOnUse}
        />
          )}
        </View>
      )}
    />
    {tipOpen && (
      <Text style={[s.tip, { color: theme.colors.textSecondary, backgroundColor: theme.colors.bgBase }]}>{modelTip(kind, entry, t)}</Text>
    )}
    </>
  );
});

/**
 * The catalog of one kind of local model: search, the list, each entry's
 * status, download / pause / delete controls and "use this one". Every
 * on-device model page is this component with a different kind definition
 * (screens/settings/ModelsScreen.js → KINDS), so a new kind or source — your
 * own models, a Hugging Face search — is one more definition, same look.
 *
 * def: { title, hint, icon, list(), active(state), action(id),
 *        allowOff?, offLabel?, off()?, useStatus?(entry, isActive),
 *        downloadOnUse?, controls?: false, footer?: (ctx) => node }
 */
export default function ModelCatalog({ kind, def }) {
  const theme = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const activeId = useSelector(def.active);
  const speechRaw = useSelector(s2 => !!s2.ui.speechRaw);
  const generating = useSelector(s2 => Object.values(s2.jobs.byId).some(j => j.kind === 'chat' && j.status === 'running'));
  const [query, setQuery] = useState('');
  const [lang, setLang] = useState(null);
  const linked = modelManager.linked();

  useEffect(() => {
    const task = afterInteractions(() => modelManager.refresh());
    return () => task.cancel();
  }, []);

  const all = def.list();
  const langs = useMemo(() => (kind === 'tts' ? [...new Set(all.map(v => v.lang))] : []), [kind, all]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter(e => (!lang || e.lang === lang))
      .filter(e => !q || [e.label, e.id, e.lang, e.region, e.gender, e.description].filter(Boolean).join(' ').toLowerCase().includes(q))
      .sort((a, b) => (a.id === activeId ? -1 : b.id === activeId ? 1 : 0));
  }, [all, query, lang, activeId]);

  const activate = useCallback((k, id, label) => {
    const go = () => {
      dispatch(def.action(id));
      // A kind whose runtime fetches on first use (embeddings): download it NOW,
      // with the same progress as every other model, instead of waiting.
      if (def.downloadOnUse && modelManager.snapshot(id).status !== 'ready') modelManager.install(id);
    };
    if (k === 'llm' && generating) {
      ConfirmDialogService.show({
        title: t('settings.ai.switchTitle', 'Use {{label}}?', { label }),
        message: t('settings.ai.switchBusy', 'A reply is being generated on the current model; it will stop.'),
        confirmLabel: t('settings.ai.switchConfirm', 'Switch'),
        onConfirm: go,
      });
    } else go();   // no dialog: the row shows the new model loading in place
  }, [dispatch, def, generating, t]);

  const confirmDelete = useCallback((entry) => {
    ConfirmDialogService.show({
      title: t('settings.models.deleteTitle', 'Delete {{label}}?', { label: entry.label }),
      message: t('settings.models.deleteBody', 'The weights are removed from this device. You can download them again later.'),
      confirmLabel: t('common.delete', 'Delete'),
      destructive: true,
      onConfirm: () => modelManager.remove(entry.id),
    });
  }, [t]);

  const c = theme.colors;
  return (
    <SettingsPage
      title={def.title}
      subtitle={t('settings.nav.models', 'Models on this device')}
      icon={def.icon}
      search={{ value: query, onChange: setQuery, placeholder: t('settings.models.search', 'Search models') }}
    >
      {kind === 'tts' && (
        <View style={s.langRow}>
          {[null, ...langs].map(l => (
            <Pressable key={l || 'all'} onPress={() => setLang(l)}
              style={[s.langChip, { borderColor: lang === l ? c.accent : c.border, backgroundColor: lang === l ? `${c.accent}1F` : 'transparent' }]}>
              {/* Flag and code as SEPARATE texts: measured together, Android sized the
                  chip by the regular font and the wider emoji pushed the code out (PT). */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {!!l && !!LANG_FLAG[l] && <Text style={{ fontSize: 13 }}>{LANG_FLAG[l]}</Text>}
                <Text style={{ color: lang === l ? c.accent : c.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  {l ? l.toUpperCase() : t('common.all', 'All')}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      <SectionHeader title={def.hint} />
      <Card>
        {def.allowOff && (
          <Row icon={activeId ? 'circle' : 'check-circle'} iconColor={activeId ? undefined : c.accent}
            label={def.offLabel} onPress={activeId ? () => dispatch(def.off()) : undefined} />
        )}
        {shown.length ? shown.map(entry => (
          <ModelEntry
            key={entry.id}
            entry={entry}
            kind={kind}
            def={def}
            isActive={activeId === entry.id}
            linked={linked}
            theme={theme}
            t={t}
            onActivate={activate}
            onDelete={confirmDelete}
          />
        )) : (
          <Text style={[s.empty, { color: c.textGhost }]}>{t('settings.models.noMatch', 'No model matches.')}</Text>
        )}
      </Card>
      {def.footer?.({ t, theme })}
      {kind === 'stt' && (
        <Footnote>
          {t('settings.models.sttHint', 'English-only weights are roughly twice as fast. A multilingual model is required for automatic language detection while recording.')}
        </Footnote>
      )}
      {kind === 'tts' && (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: c.textPrimary }}>
                {t('settings.models.speechRaw', 'Read text exactly as written')}
              </Text>
              <Text style={{ fontSize: 12, color: c.textGhost, marginTop: 2 }}>
                {speechRaw
                  ? t('settings.models.speechRawOn', 'Formatting symbols and code are read as they are.')
                  : t('settings.models.speechRawOff', 'Formatting and code are left out; line breaks still pause.')}
              </Text>
            </View>
            <Toggle value={speechRaw} onValueChange={v => dispatch(setSpeechRaw(v))} />
          </View>
        </Card>
      )}
      {kind === 'tts' && (
        <Footnote>
          {t('settings.models.voiceHint2', 'One voice is loaded at a time and speaks its own language; text in other languages is read by a speech provider if you set one up (Providers and machines → Speech), otherwise skipped.')}
        </Footnote>
      )}
    </SettingsPage>
  );
}

function Controls({ entry, st, isActive, linked, theme, onDelete, selfInstall = false }) {
  if (!linked) return null;

  // The active entry is the engine's: it downloads and loads it on its own.
  // It never offers Download, Pause or Delete — only its state.
  if (isActive) {
    if (st.status === 'ready') return <ActiveMark theme={theme} />;
    if (st.status === 'downloading') {
      return (
        <View style={[s.track, { backgroundColor: theme.colors.border }]}>
          <View style={[s.fill, {
            width: `${Math.round((st.progress || 0) * 100)}%`,
            backgroundColor: theme.colors.accent,
          }]} />
        </View>
      );
    }
    // Nothing else fetches this kind (embeddings): offer the download instead
    // of a spinner that never ends.
    if (selfInstall && (st.status === 'absent' || st.status === 'error')) {
      return <IconBtn icon={st.status === 'error' ? 'refresh-cw' : 'download'} label={st.status === 'error' ? tx('common.retry', 'Try again') : tx('models.download', 'Download')} color={theme.colors.accent} onPress={() => modelManager.install(entry.id)} />;
    }
    return <View style={s.btn}><ActivityIndicator size="small" color={theme.colors.accent} /></View>;
  }

  if (st.status === 'downloading') {
    return (
      <View style={s.row}>
        <View style={[s.track, { backgroundColor: theme.colors.border }]}>
          <View style={[s.fill, {
            width: `${Math.round((st.progress || 0) * 100)}%`,
            backgroundColor: theme.colors.accent,
          }]} />
        </View>
        <IconBtn icon="pause" label={tx('common.pause', 'Pause')} color={theme.colors.textSecondary} onPress={() => modelManager.pause(entry.id)} />
        <IconBtn icon="x" label={tx('common.cancel', 'Cancel')} color={theme.colors.danger} onPress={() => modelManager.cancel(entry.id)} />
      </View>
    );
  }

  if (st.status === 'paused') {
    return (
      <View style={s.row}>
        <IconBtn icon="play" label={tx('models.resume', 'Resume')} color={theme.colors.accent} onPress={() => modelManager.resume(entry.id)} />
        <IconBtn icon="x" label={tx('common.cancel', 'Cancel')} color={theme.colors.danger} onPress={() => modelManager.cancel(entry.id)} />
      </View>
    );
  }

  if (st.status === 'ready') {
    // Deleting what the engine is running leaves a loaded model with no file.
    return isActive
      ? <ActiveMark theme={theme} />
      : <IconBtn icon="trash-2" label={tx('common.delete', 'Delete')} color={theme.colors.textGhost} onPress={onDelete} />;
  }

  if (st.status === 'unavailable') {
    return <View style={s.btn}><ActivityIndicator size="small" color={theme.colors.textGhost} /></View>;
  }

  return (
    <IconBtn
      icon={st.status === 'error' ? 'refresh-cw' : 'download'}
      label={st.status === 'error' ? tx('common.retry', 'Try again') : tx('models.download', 'Download')}
      color={theme.colors.accent}
      onPress={() => modelManager.install(entry.id)}
    />
  );
}

/** "In use": in the SAME 30×30 slot as the buttons, so it lines up with Download / Delete on other rows. */
function ActiveMark({ theme }) {
  return <View style={s.btn}><Feather name="check-circle" size={17} color={theme.colors.accent} /></View>;
}

function IconBtn({ icon, label, color, onPress }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.btn, pressed && { opacity: 0.6 }]}>
      <Feather name={icon} size={17} color={color} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 42, marginHorizontal: 16, marginTop: 8 },
  searchInput: { flex: 1, fontSize: 14 },
  rightRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tipBtn: { padding: 2 },
  tip: { fontSize: 12.5, lineHeight: 18, marginHorizontal: 14, marginBottom: 10, padding: 10, borderRadius: 10 },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16, paddingTop: 10 },
  langChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  empty: { padding: 16, fontSize: 13, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  track: { width: 54, height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 3, borderRadius: 2 },
});
