/**
 * GGUF MODELS (round 117 — "gguf support with llama.cpp locally on phones and desktop"). Any GGUF model
 * from Hugging Face, or a .gguf file you have, runs on this device with llama.cpp:
 *
 *   SettingsGguf                  installed models, downloads, Hugging Face search, add a file
 *   SettingsGguf { repo }         one repository's files — quantization, size, does it fit here
 *
 * "Use" makes it the device's assistant model (the "On this device" connection answers with it).
 */
import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { View, Text, TextInput, StyleSheet, ActivityIndicator, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, ChoiceLine } from '../../components/settings/SettingsPrimitives';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { setActiveLLMModel, setGgufGpu } from '../../store/slices/uiSlice';
import { searchModels, repoFiles } from '../../services/gguf/hf';
import { fitOf, suggest, fmtSize, rateText } from '../../services/gguf/quant';
import {
  ggufSubscribe, ggufSnapshot, refreshGguf, downloadGguf, cancelGguf, forgetFailedDownload, removeGguf, importGguf, ensureEngine,
  downloadSpec, PREFIX, ggufIdOf, unloadGguf, ensureGguf, GPU_CHOICES,
} from '../../services/gguf/store';
import { IS_DESKTOP } from '../../platform/capabilities';
import { starterFor, starterInstalled, getStarter } from '../../services/gguf/starter';
import { DEFAULT_LLM_ID } from '../../constants/models';
import { kindOf, kindLabel, loadProblem, loadProblemText } from '../../services/gguf/kind';

const useGguf = () => useSyncExternalStore(ggufSubscribe, ggufSnapshot);
const PHONE = !IS_DESKTOP;

export default function GgufModelsScreen({ route, navigation }) {
  const repo = route?.params?.repo || null;
  useEffect(() => { refreshGguf().catch(() => {}); }, []);
  return repo ? <RepoPage repo={repo} navigation={navigation} /> : <Home navigation={navigation} />;
}

function Home({ navigation }) {
  const t = useT();
  const theme = useTheme();
  const c = theme.colors;
  const dispatch = useDispatch();
  const s = useGguf();
  const active = useSelector(st => st.ui.activeLLMModel);
  const gpuPref = useSelector(st => st.ui.ggufGpu) || 'auto';
  const activeId = ggufIdOf(active);
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);   // null: not searched yet
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const search = useCallback(async (text) => {
    setBusy(true); setErr(null);
    try { setFound(await searchModels(text)); } catch (e) { setErr(String(e?.message || e)); setFound([]); } finally { setBusy(false); }
  }, []);
  useEffect(() => { search(''); }, [search]);

  const use = (m) => {
    // Round 137: a speech / picture / embedding model can't answer — said plainly, not put in use.
    const kind = kindOf({ arch: m.arch, repo: m.repo });
    if (kind) { notify({ kind: 'error', icon: 'info', text: loadProblemText(`not_chat:${kind}:${m.arch || kind}`, m.name, t) }); return; }
    const before = active;
    dispatch(setActiveLLMModel(`${PREFIX}${m.id}`));
    // Loaded now, so the first answer does not wait for it.
    ensureGguf(m.id).catch((e) => {
      const why = String(e?.message || e);
      // It can never load here (not a chat model, or an architecture llama.cpp doesn't know): the
      // model that answered before answers again.
      const never = e?.code === 'not_chat' || !!loadProblem(why);
      if (never) dispatch(setActiveLLMModel(before || (PHONE ? DEFAULT_LLM_ID : null)));
      notify({ kind: 'error', icon: 'alert-triangle', text: e?.code === 'not_chat' ? why : loadProblemText(why, m.name, t) });
    });
  };
  // A model put in use before this check existed (round 137: Qwen3-ASR) stops being the one that answers.
  useEffect(() => {
    const m = activeId && s.installed.find(x => x.id === activeId);
    if (m && kindOf({ arch: m.arch, repo: m.repo })) { dispatch(setActiveLLMModel(PHONE ? DEFAULT_LLM_ID : null)); unloadGguf().catch(() => {}); }
  }, [activeId, s.installed, dispatch]);
  // Round 129: Start here — the Qwen3 size this device runs well, downloaded and put in use in one tap.
  const starter = useMemo(() => starterFor(s.info?.ram || null, { phone: PHONE }), [s.info?.ram]);
  const [starting, setStarting] = useState(null);   // null | 'choosing' | 'downloading'
  const startHere = async () => {
    if (starting) return;
    try {
      const m = await getStarter(starter, s.info?.ram || null, { phone: PHONE, onStage: setStarting });
      if (m) {
        use(m);
        notify({ kind: 'ok', icon: 'check', text: t('gguf.starterReady', '{{name}} is in use — it answers on this device, privately', { name: starter.name }) });
      }
    } catch (e) {
      if (e?.code !== 'cancelled') notify({ kind: 'error', icon: 'alert-triangle', text: e?.code === 'no_fit' ? t('gguf.starterNoFit', 'No file of {{name}} fits this device', { name: starter.name }) : String(e?.message || e) });
    } finally { setStarting(null); }
  };
  const stopUsing = () => { dispatch(setActiveLLMModel(PHONE ? DEFAULT_LLM_ID : null)); unloadGguf().catch(() => {}); };
  const remove = (m) => ConfirmDialogService.show({
    title: t('gguf.removeTitle', 'Remove {{name}}?', { name: m.name }),
    message: m.external ? t('gguf.removeExternal', 'It is forgotten here; the file stays where it is.') : t('gguf.removeBody', '{{size}} freed on this device. You can download it again.', { size: fmtSize(m.size) }),
    confirmLabel: t('common.remove', 'Remove'), destructive: true,
    onConfirm: async () => {
      if (activeId === m.id) stopUsing();
      try { await removeGguf(m.id); } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: String(e?.message || e) }); }
    },
  });
  const addFile = async () => {
    try { const m = await importGguf(); if (m) notify({ kind: 'ok', icon: 'check', text: t('gguf.added', '{{name}} added', { name: m.name }) }); }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: e?.code === 'not_gguf' ? t('gguf.notGguf', 'That is not a .gguf file.') : String(e?.message || e) }); }
  };
  // Round 128: llama.cpp for this computer, got by the app when it has none.
  const ei = s.engineInstall;
  const installLine = ei && !ei.error
    ? (ei.total ? t('gguf.engineGetting', 'Getting llama.cpp for this computer: {{done}} / {{total}}', { done: fmtSize(ei.done), total: fmtSize(ei.total) }) : t('gguf.engineStarting', 'Getting llama.cpp for this computer…'))
    : null;
  const getEngine = () => ensureEngine().catch((e) => notify({ kind: 'error', icon: 'alert-triangle', text: String(e?.message || e) }));
  const engineLine = (m) => {
    if (s.engine.id !== m.id) return null;
    if (s.engine.state === 'loading' && installLine) return installLine;
    if (s.engine.state === 'loading') return t('gguf.loading', 'Loading…');
    if (s.engine.state === 'ready') return t('gguf.loaded', 'Loaded');
    if (s.engine.state === 'error') { const p = loadProblem(s.engine.error); return p?.kind ? kindLabel(p.kind, t) : t('gguf.error', 'Did not load: {{why}}', { why: s.engine.error }); }
    return null;
  };
  const downloads = Object.entries(s.downloads);

  return (
    <SettingsPage title={t('gguf.title', 'GGUF models')} subtitle={t('gguf.subtitle', 'Any model from Hugging Face, run here with llama.cpp')} icon="box">
      {s.loaded && !starterInstalled(starter, s.installed) ? (<>
        <SectionHeader title={t('gguf.startHere', 'Start here')} />
        <Card>
          <Row icon={starting ? 'loader' : 'zap'} iconColor={c.accent}
            label={starting === 'choosing' ? t('gguf.starterChoosing', 'Choosing the file for this device…')
              : starting === 'downloading' ? t('gguf.starterDownloading', 'Downloading {{name}} — see below', { name: starter.name })
                : t('gguf.starterLabel', '{{name}} — made for this {{device}}', { name: starter.name, device: PHONE ? t('gguf.thisPhone', 'phone') : t('gguf.thisComputer', 'computer') })}
            value={starting ? null : t('gguf.starterHint', 'An open model (Qwen, Apache-2.0) that uses tools and speaks many languages · about {{size}} · one tap: downloaded and in use', { size: fmtSize(starter.about) })}
            onPress={starting ? undefined : startHere} />
        </Card>
      </>) : null}
      <SectionHeader title={t('gguf.installed', 'On this device')} />
      <Card>
        {!s.loaded ? <Row icon="loader" label={t('common.loading', 'Loading…')} /> : null}
        {s.loaded && !s.installed.length ? <Row icon="inbox" label={t('gguf.none', 'No GGUF model yet')} value={t('gguf.noneHint', 'Find one below, or add a .gguf file you have.')} /> : null}
        {s.installed.map(m => {
          const on = activeId === m.id;
          return (
            <Row key={m.id} icon={on ? 'check-circle' : 'cpu'} iconColor={on ? c.accent : undefined} label={m.name}
              value={[kindLabel(kindOf({ arch: m.arch, repo: m.repo }), t), m.quant, fmtSize(m.size), m.repo, engineLine(m)].filter(Boolean).join(' · ')}
              badge={on ? t('gguf.inUse', 'In use') : null}
              onPress={() => (on ? stopUsing() : use(m))}
              right={<Pressable onPress={() => remove(m)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.remove', 'Remove')}><Feather name="trash-2" size={16} color={c.textGhost} /></Pressable>} />
          );
        })}
        <Row icon="file-plus" label={t('gguf.addFile', 'Add a .gguf file')} value={IS_DESKTOP ? t('gguf.addFileDesktop', 'Used where it is — nothing is copied') : t('gguf.addFilePhone', 'Copied into the app')} onPress={addFile} />
      </Card>

      <SectionHeader title={t('gguf.runsOn', 'Runs on')} />
      <Card>
        {IS_DESKTOP && ei && !ei.error && ei.total ? (
          <DownloadLine c={c} t={t} name={t('gguf.engineName', 'llama.cpp for this computer')} d={ei} />
        ) : IS_DESKTOP && s.info && !s.info.engine?.found ? (
          <Row icon={ei?.error ? 'alert-triangle' : ei ? 'download' : 'download-cloud'}
            label={ei?.error ? t('gguf.engineFailed', 'llama.cpp could not be got: {{why}}', { why: ei.error }) : installLine || t('gguf.engineGet', 'Get llama.cpp for this computer')}
            value={ei && !ei.error ? null : t('gguf.engineGetHint', 'The official build for this system and its graphics card, from llama.cpp on GitHub. It also comes by itself when a model starts.')}
            onPress={ei && !ei.error ? undefined : getEngine} />
        ) : null}
        <ChoiceLine first={!(IS_DESKTOP && s.info && !s.info.engine?.found)} icon="zap" label={t('gguf.gpu', 'Graphics card (GPU)')} options={GPU_CHOICES} value={gpuPref}
          onChange={(v) => dispatch(setGgufGpu(v))}
          format={(v) => (v === 'cpu' ? t('gguf.gpuOff', 'Off — the CPU only') : t('gguf.gpuAuto', 'On when there is one'))} />
        <Row icon={whereIcon(s)} label={whereLabel(s, gpuPref, t)} value={whereValue(s, t)} />
      </Card>

      {downloads.length ? (<>
        <SectionHeader title={t('gguf.downloads', 'Downloading')} />
        <Card>
          {downloads.map(([id, d]) => (
            d.state === 'downloading' ? (
              <DownloadLine key={id} c={c} t={t} name={d.name || id} d={d} onCancel={() => cancelGguf(id)} />
            ) : (
              <Row key={id} icon={d.state === 'failed' ? 'alert-triangle' : 'download'} label={d.name || id}
                value={d.state === 'failed' ? t('gguf.failed', 'Stopped: {{why}}', { why: d.error }) : t('gguf.cancelled', 'Cancelled')}
                right={<Pressable onPress={() => forgetFailedDownload(id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.close', 'Close')}><Feather name="x" size={16} color={c.textGhost} /></Pressable>} />
            )
          ))}
        </Card>
      </>) : null}

      <SectionHeader title={t('gguf.hf', 'Hugging Face')} hint={t('gguf.hfHint', 'Most downloaded first')} />
      <View style={[st.search, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
        <Feather name="search" size={16} color={c.textGhost} />
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => search(q)} returnKeyType="search" autoCapitalize="none" autoCorrect={false}
          placeholder={t('gguf.searchPlaceholder', 'Qwen, Gemma, Llama, DeepSeek…')} placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]}
          accessibilityLabel={t('gguf.search', 'Search Hugging Face')} />
        {busy ? <ActivityIndicator size="small" color={c.textGhost} /> : null}
      </View>
      <Card>
        {err ? <Row icon="wifi-off" label={t('gguf.hfError', 'Hugging Face did not answer')} value={err} onPress={() => search(q)} /> : null}
        {(found || []).map(r => (
          <Row key={r.repo} icon={r.gated ? 'lock' : ({ speech: 'mic', picture: 'image', embedding: 'git-commit' }[kindOf({ task: r.task, repo: r.repo })] || 'package')} label={r.repo}
            value={[t('gguf.downloadsN', '{{n}} downloads', { n: compact(r.downloads) }), kindLabel(kindOf({ task: r.task, repo: r.repo }), t) || r.task].filter(Boolean).join(' · ')}
            onPress={() => navigation.push('SettingsGguf', { repo: r.repo })} />
        ))}
        {found && !found.length && !err ? <Row icon="search" label={t('gguf.nothing', 'Nothing found')} /> : null}
      </Card>
      <Footnote>{footnote(s.info, t)}</Footnote>
    </SettingsPage>
  );
}

/**
 * Round 130: a download as the phones' models show one — a bar — plus how fast it goes and how long is
 * left ("1.2 GB / 2.5 GB · 48 % · 12.3 MB/s · about 2 min left").
 */
function DownloadLine({ c, t, name, d, onCancel }) {
  const pct = d.total ? Math.min(100, Math.floor((d.done / d.total) * 100)) : 0;
  const rate = rateText(d, t);
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Feather name="download" size={16} color={c.accent} />
        <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{name}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 13, fontVariant: ['tabular-nums'] }}>{pct}%</Text>
        {onCancel ? <Pressable onPress={onCancel} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.cancel', 'Cancel')}><Feather name="x" size={16} color={c.textGhost} /></Pressable> : null}
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.border, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
        <View style={{ width: `${pct}%`, height: '100%', borderRadius: 3, backgroundColor: c.accent }} />
      </View>
      <Text style={{ color: c.textGhost, fontSize: 12, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
        {d.total ? `${fmtSize(d.done)} / ${fmtSize(d.total)}` : fmtSize(d.done)}{rate ? ` · ${rate}` : ''}
      </Text>
    </View>
  );
}

function RepoPage({ repo }) {
  const t = useT();
  const s = useGguf();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let live = true;
    repoFiles(repo).then(d => { if (live) setData(d); }).catch(e => { if (live) setErr(String(e?.message || e)); });
    return () => { live = false; };
  }, [repo]);
  const ram = s.info?.ram || null;
  const best = useMemo(() => (data ? suggest(data.models, ram, { phone: PHONE }) : null), [data, ram]);
  const have = new Set(s.installed.map(m => m.id));
  const kind = data ? kindOf({ task: data.task, repo }) : null;
  const get = (m) => {
    const spec = downloadSpec(repo, m, data?.license);
    const go = () => downloadGguf(spec).then(x => x && notify({ kind: 'ok', icon: 'check', text: t('gguf.downloaded', '{{name}} is ready — tap it to use it', { name: m.name }) }))
      .catch(e => { if (e?.code !== 'cancelled') notify({ kind: 'error', icon: 'alert-triangle', text: String(e?.message || e) }); });
    const fit = fitOf(m.size, ram, { phone: PHONE });
    if (kind) {
      ConfirmDialogService.show({
        title: kindLabel(kind, t),
        message: t('gguf.notChatBody', 'llama.cpp answers with chat models; this one can\'t answer, so it won\'t work as an assistant. Download it only if you need the file.'),
        confirmLabel: t('gguf.downloadAnyway', 'Download anyway'), onConfirm: go,
      });
    } else if (fit === 'too_big' || fit === 'tight') {
      ConfirmDialogService.show({
        title: t('gguf.bigTitle', 'It may not fit'),
        message: t('gguf.bigBody', '{{name}} needs about {{need}} of memory; this device has {{ram}}. It may load slowly or not at all.', { name: m.name, need: fmtSize(m.size * 1.2), ram: fmtSize(ram) }),
        confirmLabel: t('gguf.downloadAnyway', 'Download anyway'), onConfirm: go,
      });
    } else go();
  };
  const fitText = (m) => ({ fits: t('gguf.fits', 'Fits'), tight: t('gguf.tight', 'Tight'), too_big: t('gguf.tooBig', 'Too big for this device'), unknown: null }[fitOf(m.size, ram, { phone: PHONE })]);
  return (
    <SettingsPage title={repo.split('/')[1]} subtitle={repo} icon="package">
      {err ? <Card><Row icon="alert-triangle" label={t('gguf.hfError', 'Hugging Face did not answer')} value={err} /></Card> : null}
      {!data && !err ? <Card><Row icon="loader" label={t('common.loading', 'Loading…')} /></Card> : null}
      {kind ? <Card><Row icon="info" label={kindLabel(kind, t)} value={t('gguf.notChatHint', 'llama.cpp runs chat models here. For an assistant, pick a chat model such as Qwen3, Gemma or Llama.')} /></Card> : null}
      {data?.gated ? <Card><Row icon="lock" label={t('gguf.gated', 'Needs a Hugging Face account')} value={t('gguf.gatedHint', 'Its owner asks you to accept terms on Hugging Face first. Download it there and add the file.')} /></Card> : null}
      {data && !data.gated ? (<>
        <SectionHeader title={t('gguf.files', 'Files')} hint={data.license ? t('gguf.license', 'Licence: {{l}}', { l: data.license }) : t('gguf.noLicense', 'No licence stated')} />
        <Card>
          {!data.models.length ? <Row icon="inbox" label={t('gguf.noFiles', 'No GGUF files here')} /> : null}
          {data.models.map(m => {
            const id = `${repo}/${m.path}`;
            const d = s.downloads[id];
            return (
              <Row key={m.path} icon={have.has(id) ? 'check' : 'download'} label={m.quant || m.name}
                value={[fmtSize(m.size), m.parts.length > 1 ? t('gguf.parts', '{{n}} parts', { n: m.parts.length }) : null, fitText(m),
                  d?.state === 'downloading' ? `${d.total ? Math.floor((d.done / d.total) * 100) : 0}%` : null, m.name].filter(Boolean).join(' · ')}
                badge={best?.path === m.path ? t('gguf.best', 'Best here') : have.has(id) ? t('gguf.have', 'On device') : null}
                onPress={have.has(id) || d?.state === 'downloading' ? null : () => get(m)} />
            );
          })}
        </Card>
        {data.projectors.length ? <Footnote>{t('gguf.projectors', 'This model can also see pictures (its mmproj file) — not used yet: it answers with text.')}</Footnote> : null}
      </>) : null}
      <Footnote>{t('gguf.licenseNote', 'Each model has its own licence — some are for non-commercial use only. Check it before you use one for work.')}</Footnote>
    </SettingsPage>
  );
}

/** Where the model runs now — or will (round 118). */
const loadedOn = (s) => (s.engine.state === 'ready' ? s.engine.on : null);
const whereIcon = (s) => (loadedOn(s)?.gpu ? 'zap' : 'cpu');
function whereLabel(s, pref, t) {
  const on = loadedOn(s);
  if (on) return on.gpu ? t('gguf.onGpu', 'On the GPU') : t('gguf.onCpu', 'On the CPU');
  if (pref === 'cpu') return t('gguf.willCpu', 'Models will run on the CPU');
  const gpus = s.info?.gpus;
  if (Array.isArray(gpus)) return gpus.length ? t('gguf.gpuFound', 'GPU found: {{name}}', { name: gpus.map(g => g.name).join(', ') }) : t('gguf.noGpu', 'No GPU found — models run on the CPU');
  return PHONE ? t('gguf.phoneGpu', 'The GPU when the phone has one llama.cpp can use') : t('gguf.gpuWhenLoaded', 'Shown once a model is loaded');
}
function whereValue(s, t) {
  const on = loadedOn(s);
  if (!on) return null;
  if (on.gpu) return [on.device, on.layers ? t('gguf.layers', '{{n}} layers on it', { n: on.layers }) : null].filter(Boolean).join(' · ');
  if (on.fallback) return t('gguf.fallback', 'The GPU did not start, so the CPU answers (slower): {{why}}', { why: String(on.fallback).slice(0, 200) });
  return null;
}

const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n || 0));

function footnote(info, t) {
  const ram = info?.ram ? t('gguf.ram', 'This device has {{ram}} of memory: models up to about {{max}} run well.', { ram: fmtSize(info.ram), max: fmtSize(info.ram * (PHONE ? 0.5 : 0.75) * 0.8 / 1.2) }) : '';
  const engine = IS_DESKTOP
    ? (info?.engine?.found ? t('gguf.engineDesktop', 'llama.cpp runs on this computer only — nothing you ask leaves it.') : t('gguf.engineComes', 'llama.cpp is not on this computer yet: the app gets it the first time a model starts (or with “Get llama.cpp” above).'))
    : t('gguf.enginePhone', 'llama.cpp runs on this phone — private and offline once the file is here.');
  return [engine, ram].filter(Boolean).join(' ');
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 12, marginHorizontal: 16, marginBottom: 10, minHeight: 44 },
  input: { flex: 1, fontSize: 15, paddingVertical: 10 },
});
