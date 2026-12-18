/**
 * ModelsScreen — the phone's model library.
 *
 * Two facts about every entry, and they are independent:
 *
 *   DOWNLOADED — the weights are on disk (modelManager). A model can be
 *   downloaded and not in use.
 *   ACTIVE     — the engine currently loaded (uiSlice + ETModelHost's key).
 *
 * Deleting the active model is refused: the engine would keep answering from
 * memory and come back missing on the next launch. Switch first, then delete.
 *
 * PERF: each entry subscribes to modelManager on its own (useModelSnapshot),
 * so a download progress tick re-renders that one row. The previous
 * screen-wide version counter re-rendered all ~20 rows several times a second
 * during any download, which is what made this page feel slow to open.
 */
import { afterInteractions } from '../../utils/afterInteractions';
import { t as tx } from '../../i18n';
import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import EmbedSection from '../../components/settings/EmbedSection';
import ModelCatalog from '../../components/models/ModelCatalog';
import { getEmbedModel, EMBED_MODELS } from '../../constants/embedModels';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import modelManager from '../../services/models/modelManager';
import { LLM_MODELS, STT_MODELS } from '../../constants/models';
import { VOICES } from '../../constants/voices';
import { setActiveLLMModel, setActiveSTTModel, setActiveVoice, setLocalEmbedModel } from '../../store/slices/uiSlice';

const KINDS = {
  llm: { get title() { return tx('settings.ui.modelsScreen.assistantModels', 'Assistant models'); }, icon: 'cpu', get hint() { return tx('settings.ui.modelsScreen.answerRewriteAndTranslateWithout', 'Answer, rewrite and translate without a connection'); }, list: () => LLM_MODELS, action: setActiveLLMModel, active: s2 => s2.ui.activeLLMModel },
  stt: { get title() { return tx('settings.ui.modelsScreen.speechRecognition', 'Speech recognition'); }, icon: 'mic', get hint() { return tx('settings.ui.modelsScreen.turnWhatYouSayInto', 'Turn what you say into text'); }, list: () => STT_MODELS, action: setActiveSTTModel, active: s2 => s2.ui.activeSTTModel },
  tts: { get title() { return tx('settings.ui.modelsScreen.voices', 'Voices'); }, icon: 'volume-2', get hint() { return tx('settings.ui.modelsScreen.readRepliesAloudOneLanguage', 'Read replies aloud — one language per voice'); }, list: () => VOICES, action: setActiveVoice, active: s2 => s2.ui.activeVoice },
  // Embedding models download on first use through the embeddings runtime.
  embed: {
    get title() { return tx('settings.embed.models', 'Embedding models'); }, icon: 'layers',
    get hint() { return tx('settings.embed.modelsSubtitle', 'The model behind semantic search'); },
    list: () => EMBED_MODELS, action: setLocalEmbedModel, active: s2 => s2.ui.localEmbedModel,
    allowOff: true, get offLabel() { return tx('settings.embed.off', 'Off — search by words only'); }, off: () => setLocalEmbedModel(null),
    // Managed like every other kind (download, pause, delete); choosing one
    // that is not downloaded yet lets the search runtime fetch it.
    downloadOnUse: true,
  },
};


/** "3,1": how many of each kind are on the device, as a stable snapshot string. */
function useOnDeviceCounts() {
  const key = useSyncExternalStore(modelManager.subscribe, () => Object.keys(KINDS)
    .map(k => KINDS[k].list().filter(e => modelManager.snapshot(e.id).status === 'ready').length).join(','));
  return useMemo(() => Object.fromEntries(Object.keys(KINDS).map((k, i) => [k, Number(key.split(',')[i] || 0)])), [key]);
}

/**
 * Models: a hub (one row per kind, what's active, how many are on the
 * device), and one page per kind with search — instead of every model of
 * every kind on one long page.
 *
 *   SettingsModels                    the hub
 *   SettingsModelsKind { kind }       llm | stt | tts
 *
 * Switching a model reloads only that engine (ETModelHost keys each engine
 * separately) and stays on this page; it asks first only when a reply is
 * being generated right now.
 */
export default function ModelsScreen({ route, navigation }) {
  const kind = route?.params?.kind || null;
  if (kind === 'meaning') return <MeaningPage navigation={navigation} />;
  if (KINDS[kind]) return <ModelCatalog kind={kind} def={KINDS[kind]} />;
  return <ModelsHub navigation={navigation} />;
}

/** Routing → Semantic search: the index and what goes into it, with the embedder in use. */
function MeaningPage({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const embedId = useSelector(s2 => s2.ui.localEmbedModel) || null;
  const roleId = useSelector(s2 => s2.connections?.roles?.embed) || null;
  const conn = useSelector(s2 => (s2.connections?.connections || []).find(x => x.id === roleId)) || null;
  const using = conn?.embedModel ? `${conn.label || conn.kind} · ${conn.embedModel}`
    : embedId ? `${t('settings.embed.onDevice', 'On this device')} · ${getEmbedModel(embedId)?.label || embedId}`
      : t('settings.embed.offShort', 'Off');
  return (
    <SettingsPage title={t('settings.embed.row', 'Semantic search')} subtitle={t('settings.embed.subtitle', 'Search by meaning, on this phone')} icon="search">
      <SectionHeader title={t('settings.embed.using', 'In use')} hint={t('settings.embed.usingHint', 'Chosen in Routing; the index follows it')} />
      <Card>
        <Row icon="git-branch" label={t('settings.embed.embedder', 'Embedder')} value={using} onPress={() => navigation.navigate('SettingsRoles')} />
      </Card>
      <EmbedSection theme={theme} t={t} parts={['index', 'included']} />
    </SettingsPage>
  );
}

function ModelsHub({ navigation }) {
  const t = useT();
  const counts = useOnDeviceCounts();
  const active = {
    embed: useSelector(KINDS.embed.active),
    llm: useSelector(KINDS.llm.active),
    stt: useSelector(KINDS.stt.active),
    tts: useSelector(KINDS.tts.active),
  };
  useEffect(() => {
    const task = afterInteractions(() => modelManager.refresh());
    return () => task.cancel();
  }, []);
  const labelOf = (k) => {
    if (KINDS[k].allowOff && !active[k]) return t('settings.embed.offShort', 'Off');
    const e = KINDS[k].list().find(x => x.id === active[k]) || KINDS[k].list()[0];
    return e ? `${e.label}${k === 'tts' && e.lang ? ` · ${e.lang.toUpperCase()}` : ''}` : '—';
  };
  return (
    <SettingsPage
      title={t('settings.nav.models', 'Models on this device')}
      subtitle={t('settings.models.subtitle', 'Private and offline, on this phone')}
      icon="cpu"
    >
      <SectionHeader title={t('settings.models.kinds', 'Kinds of model')} />
      <Card>
        {Object.entries(KINDS).map(([k, def]) => (
          <Row
            key={k}
            icon={def.icon}
            label={def.title}
            value={`${labelOf(k)} · ${t('settings.models.onDeviceCount', '{{v0}} on device', { v0: counts[k] })}`}
            onPress={() => navigation.navigate('SettingsModelsKind', { kind: k })}
          />
        ))}
        {/* Round 117: any GGUF model from Hugging Face, with llama.cpp. */}
        <Row icon="box" label={t('gguf.title', 'GGUF models')} value={t('gguf.hubHint', 'Any model from Hugging Face, with llama.cpp')} onPress={() => navigation.navigate('SettingsGguf')} />
      </Card>
      <Footnote>
        {modelManager.linked()
          ? t('settings.models.hubHint', 'These models run entirely on this phone: nothing you say to them leaves it, and they work without a connection. One model of each kind is active at a time. A voice speaks one language; to read many languages with one voice, add a speech provider in Providers and machines.')
          : t('settings.ai.footnoteExpoGo', 'On-device models need a dev build. In Expo Go the assistant is simulated and speech uses the system voice.')}
      </Footnote>
    </SettingsPage>
  );
}

