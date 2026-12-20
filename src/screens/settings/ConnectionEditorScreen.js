/**
 * ConnectionEditorScreen — add or edit one provider connection.
 *
 * `custom` is a first-class tier, not an escape hatch: label, base URL, model
 * id, optional headers and a key. A user pointing at an Ollama box on the LAN
 * or their own gateway gets the same feature set as OpenAI, because everything
 * downstream only sees the provider interface.
 *
 * The key is written to the keychain and never to redux — the slice only
 * learns `hasKey`. An existing key is shown masked and left untouched unless
 * the user types a new one, so opening the editor to change a model name
 * cannot silently wipe it.
 *
 * The test and "Fetch models" build an UNCACHED provider from the draft. The
 * cached one (registry.getProvider) is keyed by id and model only, so after
 * editing the URL or key the test would have exercised the old client.
 */
import { t as tx } from '../../i18n';
import { instantBack } from '../../features/navigation/instantBack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator,
 } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import * as Clipboard from 'expo-clipboard';
import { parseProviderJson, providerToJson } from '../../services/llm/providerJson';
import { testRunner, testSearxng, normalizeRunnerAddress } from '../../services/connections/testers';
import { PillButton } from '../../components/chrome/BarKit';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import {
  addConnection, updateConnection, removeConnection,
  setKeyPresent, setConnectionStatus,
} from '../../store/slices/connectionsSlice';
import { saveKey, deleteKey, loadKey } from '../../services/llm/secrets';
import { buildProvider, invalidateProvider } from '../../services/llm/registry';
import { PROVIDER_PRESETS, getPreset, isSearchKind } from '../../services/llm/types';
import { describeLLMError } from '../../services/llm/errors';
import { generateLocalId } from '../../utils/guestId';
import { putProviderWithKey, deleteProvider, SERVER_AI_KINDS, SERVER_SEARCH_KINDS, asConnection, slugOf } from '../../services/server/serverAi';
import { cleanKeyName } from '../../services/server/hostRuns';
import { serverText } from '../../services/server/protocol';
import { isCloudExtra } from '../../services/llm/secrets';
import { connectCloudServices, connectGuestCloud, setGuestCloudOff, CLOUD_MODELS_ID, CLOUD_SEARCH_ID } from '../../services/server/cloudServices';
import { store } from '../../store';

// Vexyline Cloud first (round 73): your plan's models and search, with nothing to type.
const KINDS = [...PROVIDER_PRESETS.filter(p => p.kind === 'vexyline'), ...PROVIDER_PRESETS.filter(p => p.kind !== 'local' && p.kind !== 'vexyline')];
// A server's (round 41 P1): what its host can use — no machines.
// Machines too (round 42 P1): a computer running the command runner, its token sealed on the host.
// Vexyline Cloud too (round 85, asked for) — on a server whose host is the Cloud: its models, paid by
// the member who adds it; first, as in your own settings.
const SERVER_KINDS = [...PROVIDER_PRESETS.filter(p => p.kind === 'vexyline'), ...PROVIDER_PRESETS.filter(p => p.kind !== 'vexyline' && [...SERVER_AI_KINDS, ...SERVER_SEARCH_KINDS, 'runner'].includes(p.kind))];

export default function ConnectionEditorScreen({ route, navigation }) {
  const theme = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const s = makeStyles(theme);

  // A SERVER's provider (round 41 P1): the same editor; saved on its host,
  // its key sealed there for this address — nothing in this phone's keychain.
  const serverId = route.params?.serverId || null;
  const server = useSelector(st => (serverId ? (st.contacts?.servers || []).find(x => x.id === serverId) || null : null));
  const serverProvider = route.params?.serverProvider || null;
  const connectionId = route.params?.connectionId || null;
  const mine = useSelector(st => st.connections.connections.find(c => c.id === connectionId));
  const existing = serverId ? (serverProvider ? asConnection(serverProvider) : null) : mine;
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Stable for the life of the screen: the key is saved under this id, and
  // a test result recorded for it must land on the same connection.
  const [draftId] = useState(() => connectionId || `conn_${generateLocalId()}`);
  // Opened from a section's "Add" (Providers): start as that kind of thing.
  // No Cloud connection yet → "Add an AI provider" opens on Vexyline Cloud (the first option).
  const hasCloud = useSelector(st => st.connections.connections.some(c => c.id === CLOUD_MODELS_ID));
  const startKind = route.params?.startKind || (!serverId && !hasCloud ? 'vexyline' : 'openai');
  const [kind, setKind] = useState(existing?.kind || startKind);
  // The Cloud is not set up by hand (round 73): its panel replaces the fields. An existing Cloud
  // connection (models or search) opens on the same panel.
  const cloudMode = !serverId && (kind === 'vexyline' || existing?.managed === 'cloud' || existing?.managed === 'guest');
  // Which "Add" this came from (round 77): only that section's services are offered — an AI provider
  // showed search engines and Vexyline Cloud's web search too.
  const section = existing?.id === CLOUD_SEARCH_ID || isSearchKind(existing?.kind || route.params?.startKind || '') ? 'search'
    : (existing?.kind || route.params?.startKind) === 'runner' ? 'machines' : 'ai';
  const cloudSaveRef = useRef(null);
  const serverOnCloud = useSelector(st => !!server && (st.instances?.list || []).some(h => h.id === server.instanceId && h.mode === 'hosted'));
  const kindsHere = (serverId ? SERVER_KINDS.filter(p => p.kind !== 'vexyline' || (serverOnCloud && section === 'ai')) : KINDS).filter(p => (section === 'search' ? (isSearchKind(p.kind) || p.kind === 'vexyline')
    : section === 'machines' ? p.kind === 'runner' : !isSearchKind(p.kind) && p.kind !== 'runner'));
  const [label, setLabel] = useState(existing?.label || '');
  const [baseUrl, setBaseUrl] = useState(existing?.baseUrl ?? (startKind === 'runner' ? '' : getPreset(startKind)?.baseUrl || ''));
  const [model, setModel] = useState(existing?.model || '');
  const [embedModel, setEmbedModel] = useState(existing?.embedModel || '');
  const [apiKey, setApiKey] = useState('');
  const [headersText, setHeadersText] = useState(
    existing?.headers && Object.keys(existing.headers).length
      ? JSON.stringify(existing.headers, null, 2)
      : '',
  );
  const [ttsModel, setTtsModel] = useState(existing?.ttsModel || '');
  const [ttsVoice, setTtsVoice] = useState(existing?.ttsVoice || '');
  const [sttModel, setSttModel] = useState(existing?.sttModel || '');
  const [imageModel, setImageModel] = useState(existing?.imageModel || '');
  const [contextWindow, setContextWindow] = useState(
    existing?.capabilities?.contextWindow ? String(existing.capabilities.contextWindow) : '',
  );
  const [testing, setTesting] = useState(false);
  const [jsonNote, setJsonNote] = useState(null);   // paste results — top
  const [copyNote, setCopyNote] = useState(null);   // copy result — next to its button, at the bottom

  // Paste a provider as JSON (services/llm/providerJson): fills the form.
  const pasteJson = useCallback(async () => {
    const text = await Clipboard.getStringAsync().catch(() => '');
    const r = parseProviderJson(text);
    if (!r.ok) { setJsonNote({ ok: false, text: `Clipboard: ${r.error}` }); return; }
    const f = r.fields;
    if (f.kind) setKind(f.kind);
    if (f.label) setLabel(String(f.label));
    if (f.baseUrl) setBaseUrl(String(f.baseUrl));
    if (f.model) setModel(String(f.model));
    if (f.embedModel) setEmbedModel(String(f.embedModel));
    if (f.apiKey) setApiKey(String(f.apiKey));
    if (f.contextWindow) setContextWindow(String(f.contextWindow));
    if (f.ttsModel) setTtsModel(String(f.ttsModel));
    if (f.ttsVoice) setTtsVoice(String(f.ttsVoice));
    if (f.sttModel) setSttModel(String(f.sttModel));
    if (f.imageModel) setImageModel(String(f.imageModel));
    if (f.headers) setHeadersText(JSON.stringify(f.headers, null, 2));
    const got = Object.entries(f).filter(([, v]) => v !== undefined).map(([k]) => (k === 'apiKey' ? 'key' : k));
    setJsonNote({ ok: true, text: `Filled from JSON: ${got.join(', ')}${r.unknownKind ? ` (unknown kind "${r.unknownKind}" — set up as OpenAI-compatible)` : ''}. Check, then save.` });
  }, []);
  const copyJson = useCallback(() => {
    Clipboard.setStringAsync(providerToJson({ kind, label, baseUrl, model, embedModel, contextWindow, ttsModel, ttsVoice, sttModel, imageModel })).catch(() => {});
    setCopyNote('Copied (the key is not included).');
    setTimeout(() => setCopyNote(null), 2000);
  }, [kind, label, baseUrl, model, embedModel, contextWindow, ttsModel, ttsVoice, sttModel, imageModel]);
  const [result, setResult] = useState(null);
  const [models, setModels] = useState(null);        // null = not fetched yet
  const [fetching, setFetching] = useState(false);
  const [modelsError, setModelsError] = useState(null);

  const preset = useMemo(() => getPreset(kind), [kind]);

  const pickKind = useCallback((k) => {
    setKind(k);
    const p = getPreset(k);
    // Only overwrite the URL when the user hasn't typed their own.
    setBaseUrl(prev => (prev && prev !== getPreset(kind)?.baseUrl ? prev : (p?.baseUrl || '')));
    // A model id from another service is never right for this one.
    const fromOtherPreset = !model || getPreset(kind)?.models?.includes(model);
    if (fromOtherPreset) setModel(p?.models?.[0] || '');
    setModels(null);
    setModelsError(null);
    setResult(null);
  }, [kind, model]);

  const draft = useMemo(() => {
    const cw = parseInt(contextWindow, 10);
    return {
      id: draftId,
      kind,
      label: label.trim() || preset?.label || kind,
      baseUrl: baseUrl.trim() || preset?.baseUrl || '',
      model: model.trim(),
      embedModel: embedModel.trim() || null,
      headers: parseHeaders(headersText),
      capabilities: Number.isFinite(cw) && cw >= 1024 ? { contextWindow: cw } : {},
      ttsModel: ttsModel.trim() || null,
      ttsVoice: ttsVoice.trim() || null,
      sttModel: sttModel.trim() || null,
      imageModel: imageModel.trim() || null,
    };
  }, [draftId, kind, label, baseUrl, model, embedModel, headersText, contextWindow, ttsModel, ttsVoice, sttModel, imageModel, preset]);

  const draftProvider = useCallback(async () => {
    // A server's stored key never comes back to the phone: only a key typed here tests.
    const key = apiKey || (existing?.hasKey && !serverId ? await loadKey(existing.id) : null);
    return buildProvider({ ...draft, hasKey: !!key }, key);
  }, [apiKey, draft, existing, serverId]);

  // A search engine has no model; SearXNG needs its address.
  // A search engine or a command runner: an address and a key, no model fields.
const isRunner = preset?.purpose === 'runner';
const isSearch = preset?.purpose === 'search' || isRunner;
  const canSave = isSearch
    ? (kind === 'searxng' || isRunner ? !!String(draft.baseUrl || '').trim() : true)
    : !!draft.model && (kind === 'custom' ? !!draft.baseUrl : true);

  const test = useCallback(async () => {
    setTesting(true);
    setResult(null);
    try {
      // Each KIND tests what it actually does (services/connections/testers).
      if (isRunner || kind === 'searxng') {
        const r = isRunner
          ? await testRunner({ baseUrl, token: apiKey || (existing?.hasKey ? await loadKey(existing.id) : null) })
          : await testSearxng({ baseUrl });
        if (r.url && r.url !== baseUrl) setBaseUrl(r.url);   // show the address as it is used
        setResult({ ok: r.ok, text: r.text });
        if (existing && !serverId) dispatch(setConnectionStatus({ id: draft.id, ok: r.ok, ...(r.ok ? {} : { error: r.text }) }));
        return;
      }
      const provider = await draftProvider();
      const out = await provider.test();
      const r = {
        ok: true,
        text: isSearch
          ? `${out.model}: “${out.sample}”`     // "3 results: <first title>"
          : `${out.model || draft.model}: ${out.sample || 'ok'}`,
      };
      setResult(r);
      if (existing && !serverId) dispatch(setConnectionStatus({ id: draft.id, ok: true }));
    } catch (e) {
      // A search engine never "generates a response": say what the engine did.
      const text = isSearch
        ? (e?.detail || e?.message || t('settings.providers.searchFailed', 'The search engine did not answer.'))
          + (kind === 'searxng' ? ` ${t('settings.providers.tryAnother', 'Try another instance above, or run your own.')}` : '')
        : describeLLMError(e) + (e?.detail ? ` ${e.detail}` : '');
      setResult({ ok: false, text });
      if (existing && !serverId) dispatch(setConnectionStatus({ id: draft.id, ok: false, error: text }));
    } finally {
      setTesting(false);
    }
  }, [draftProvider, draft, existing, dispatch, baseUrl, apiKey, isRunner, kind]);   // the fields as typed NOW

  const fetchModels = useCallback(async () => {
    setFetching(true);
    setModelsError(null);
    try {
      const provider = await draftProvider();
      if (!provider.listModels) throw new Error('not_supported');
      const list = await provider.listModels();
      setModels(list);
      if (!list.length) setModelsError(t('settings.providers.noModels', 'The service returned no models.'));
    } catch (e) {
      setModels(null);
      setModelsError(e?.message === 'not_supported'
        ? t('settings.providers.listUnsupported', 'This service cannot list models. Type the model id.')
        : describeLLMError(e) + (e?.detail ? ` ${e.detail}` : ''));
    } finally {
      setFetching(false);
    }
  }, [draftProvider, t]);

  const saveToServer = useCallback(async () => {
    if (!canSave || !server || saving) return;
    setSaving(true); setSaveError(null);
    try {
      const name = draft.label;
      const models = isSearch ? [] : [draft.model, ...((existing?.models || []).filter(m => m !== draft.model))].filter(Boolean).slice(0, 30);
      const extra = {};
      for (const k of ['embedModel', 'ttsModel', 'sttModel', 'imageModel']) if (draft[k]) extra[k] = draft[k];
      if (draft.capabilities?.contextWindow) extra.contextWindow = draft.capabilities.contextWindow;
      const secret = existing?.secret || (apiKey ? cleanKeyName(`${name}_KEY`) : null);
      const presetBase = getPreset(kind)?.baseUrl || null;
      await putProviderWithKey(server, {
        id: existing?.id || slugOf(name), name, kind,
        // The preset's own address: the host knows it (stored empty, it follows the preset).
        baseUrl: isRunner ? normalizeRunnerAddress(draft.baseUrl)
          : draft.baseUrl && draft.baseUrl !== presetBase ? draft.baseUrl : (kind === 'custom' || kind === 'searxng' ? draft.baseUrl : null),
        secret, models, extra,
      }, apiKey.trim() || null);
      instantBack(navigation);
    } catch (e) { setSaveError(serverText(e) || e?.message || String(e)); } finally { setSaving(false); }
  }, [canSave, server, saving, draft, isSearch, isRunner, existing, apiKey, kind, navigation]);

  const save = useCallback(async () => {
    if (serverId) { saveToServer(); return; }
    if (!canSave) return;
    if (apiKey) await saveKey(draft.id, apiKey);
    const hasKey = !!apiKey || !!existing?.hasKey;

    // A runner's address as typed (IP, IP:port, domain) → a full URL.
    const final = isRunner ? { ...draft, baseUrl: normalizeRunnerAddress(draft.baseUrl) } : draft;
    if (existing) dispatch(updateConnection({ ...final, hasKey }));
    else dispatch(addConnection({ ...final, hasKey }));

    if (apiKey) dispatch(setKeyPresent({ id: draft.id, hasKey: true }));
    if (result) dispatch(setConnectionStatus({ id: draft.id, ok: result.ok, error: result.ok ? null : result.text }));

    // The cached client holds the old URL and the old key.
    invalidateProvider(draft.id);
    instantBack(navigation);
  }, [apiKey, canSave, dispatch, draft, existing, navigation, result, serverId, saveToServer]);

  const destroy = useCallback(() => {
    ConfirmDialogService.show({
      title: t('settings.providers.deleteTitle', 'Remove this provider?'),
      message: t('settings.providers.deleteBody',
        'The stored key is deleted from this device. Jobs using it go back to the on-device model.'),
      confirmLabel: t('common.delete', 'Delete'),
      destructive: true,
      onConfirm: async () => {
        if (serverId) {
          try { await deleteProvider(server, existing.id); instantBack(navigation); } catch (e) { setSaveError(serverText(e)); }
          return;
        }
        await deleteKey(existing.id);
        invalidateProvider(existing.id);
        dispatch(removeConnection(existing.id));
        instantBack(navigation);
      },
    });
  }, [dispatch, existing, navigation, t, serverId, server]);

  return (
    <SettingsPage
      title={existing
        ? t('settings.providers.edit', 'Edit provider')
        : t('settings.providers.add', 'Add a provider')}
      subtitle={server ? t('settings.providers.serverSubtitle', 'What {{server}}\'s assistants use — keys sealed on its host', { server: server.name || '' }) : t('settings.providers.subtitle', 'Your keys stay on this device')}
      right={serverId && kind === 'vexyline' ? (
        // The ✓ in the header, as on every settings page (round 87 — it was a row at the bottom).
        <PillButton theme={theme} icon="check" tint={theme.colors.accent} onPress={() => cloudSaveRef.current?.()} accessibilityLabel={t('common.save', 'Save')} />
      ) : cloudMode ? null : (
        <>
        {/* Fill from JSON on the clipboard / copy these settings as JSON. */}
        <PillButton theme={theme} icon="clipboard" label={t('settings.providers.pasteJson', 'Paste JSON')} onPress={pasteJson} />
        <PillButton
          theme={theme}
          icon="check"
          tint={theme.colors.accent}
          onPress={save}
          disabled={!canSave || saving}
          label={t('common.save', 'Save')}
        />
        </>
      )}
    >
      {!!jsonNote && (
        <Text style={{ marginHorizontal: 20, marginTop: 8, fontSize: 12.5, color: jsonNote.ok ? theme.colors.accent : theme.colors.danger }}>{jsonNote.text}</Text>
      )}
      <SectionHeader title={t('settings.providers.kind', 'Service')} />
      <View style={s.chips}>
        {kindsHere.map(p => {
          // Round 96: Vexyline Cloud's own search is a SearXNG underneath — its pill is Vexyline Cloud.
          const active = cloudMode ? p.kind === 'vexyline' : p.kind === kind;
          return (
            <Pressable
              key={p.kind}
              onPress={() => pickKind(p.kind)}
              style={[
                s.chip,
                { borderColor: active ? theme.colors.accent : theme.colors.border },
                active && { backgroundColor: theme.colors.accentMuted },
              ]}
            >
              <Text style={[s.chipTxt, {
                color: active ? theme.colors.accent : theme.colors.textSecondary,
              }]}>
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!!preset?.hint && !cloudMode && <Footnote>{preset.hint}</Footnote>}
      {serverId && kind === 'vexyline' ? <ServerCloudPanel server={server} existing={existing} navigation={navigation} onRemove={existing ? destroy : null} saveRef={cloudSaveRef} />
      : cloudMode ? <CloudPanel navigation={navigation} existing={existing} part={section === 'search' ? 'search' : 'models'} /> : (<>

      <SectionHeader title={t('settings.providers.details', 'Details')} />
      <View style={s.fields}>
        <Field
          s={s} theme={theme}
          label={t('settings.providers.label', 'Name')}
          value={label} onChange={setLabel}
          placeholder={preset?.label || tx('settings.ui.connectionEditorScreen.myProvider', 'My provider')}
        />
        {/* Runners are "search"-purpose internally, which HID this field:
            there was no way to enter the PC's address. */}
        {(!isSearch || kind === 'searxng' || isRunner) && (
          <Field
            s={s} theme={theme}
            label={isRunner ? t('settings.providers.pcAddress', 'PC address') : isSearch ? t('settings.providers.instance', 'Instance address') : t('settings.providers.baseUrl', 'Base URL')}
            value={baseUrl} onChange={setBaseUrl}
            placeholder={isRunner ? tx('settings.ui.connectionEditorScreen.1921681208765', '192.168.1.20:8765 or mypc.local') : isSearch ? 'https://search.example.org' : 'https://host:11434/v1'}
            autoCapitalize="none" keyboardType="url"
          />
        )}
        {isSearch && !!preset?.instances?.length && (
          <View style={{ gap: 6 }}>
            <Text style={s.hint}>
              {t('settings.providers.instancesHint', 'Public instances to try (they come and go, and many disable the JSON output this needs — check searx.space, or run your own):')}
            </Text>
            <View style={s.chips0}>
              {preset.instances.map(u => (
                <Pressable key={u} onPress={() => setBaseUrl(u)}
                  style={[s.chip, { borderColor: baseUrl === u ? theme.colors.accent : theme.colors.border },
                    baseUrl === u && { backgroundColor: theme.colors.accentMuted }]}>
                  <Text style={[s.chipTxt, { color: baseUrl === u ? theme.colors.accent : theme.colors.textSecondary }]}>
                    {u.replace(/^https:\/\//, '')}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {!isSearch && (<>
        <Field
          s={s} theme={theme}
          label={t('settings.providers.model', 'Model id')}
          value={model} onChange={setModel}
          placeholder={preset?.models?.[0] || 'llama3.1:8b'}
          autoCapitalize="none"
        />
        <Pressable
          onPress={fetching ? undefined : fetchModels}
          style={[s.fetchBtn, { borderColor: theme.colors.border }]}
        >
          {fetching
            ? <ActivityIndicator size="small" color={theme.colors.textGhost} />
            : <Feather name="download-cloud" size={15} color={theme.colors.accent} />}
          <Text style={[s.fetchTxt, { color: theme.colors.accent }]}>
            {t('settings.providers.fetchModels', 'Fetch models')}
          </Text>
          <Text style={s.fetchHint} numberOfLines={1}>
            {t('settings.providers.fetchHint', 'Uses the key and address above')}
          </Text>
        </Pressable>
        {!!modelsError && <Text style={[s.fetchHint, { color: theme.colors.danger }]}>{modelsError}</Text>}
        {!!models?.length && (
          <View style={s.chips0}>
            {models.map((m) => {
              const active = m === model.trim();
              return (
                <Pressable
                  key={m}
                  onPress={() => setModel(m)}
                  style={[
                    s.chip,
                    { borderColor: active ? theme.colors.accent : theme.colors.border },
                    active && { backgroundColor: theme.colors.accentMuted },
                  ]}
                >
                  <Text style={[s.chipTxt, { color: active ? theme.colors.accent : theme.colors.textSecondary }]}>
                    {m}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <Field
          s={s} theme={theme}
          label={t('settings.providers.embedModel', 'Embedding model (optional)')}
          value={embedModel} onChange={setEmbedModel}
          placeholder={preset?.embedModels?.[0] || 'nomic-embed-text'}
          autoCapitalize="none"
        />
        {kind !== 'anthropic' && (<>
          {/* Speech: an OpenAI-compatible /audio/speech endpoint (OpenAI, or
              e.g. Kokoro-FastAPI on your network). Assign under "Speech". */}
          <Field
            s={s} theme={theme}
            label={t('settings.providers.ttsModel', 'Speech model (optional)')}
            value={ttsModel} onChange={setTtsModel}
            placeholder={preset?.ttsModels?.[0] || 'kokoro'}
            autoCapitalize="none"
          />
          {!!ttsModel.trim() && (
            <Field
              s={s} theme={theme}
              label={t('settings.providers.ttsVoice', 'Voices (one, or per language: en=af_heart, es=ef_dora)')}
              value={ttsVoice} onChange={setTtsVoice}
              placeholder={preset?.ttsVoices?.[0] || tx('settings.ui.connectionEditorScreen.enAfHeartEsEf', 'en=af_heart, es=ef_dora')}
              autoCapitalize="none"
            />
          )}
          {/* Speech recognition: an OpenAI-compatible /audio/transcriptions
              endpoint (Whisper and the like). Assign under "Speech to text". */}
          <Field
            s={s} theme={theme}
            label={t('settings.providers.sttModel', 'Speech recognition model (optional)')}
            value={sttModel} onChange={setSttModel}
            placeholder={preset?.sttModels?.[0] || 'whisper-1'}
            autoCapitalize="none"
          />
          {/* Image generation: an OpenAI-compatible /images/generations
              endpoint. Assign under Routing → "Image generation". A
              provider whose main model is an image model needs nothing here. */}
          <Field
            s={s} theme={theme}
            label={t('settings.providers.imageModel', 'Image model (optional)')}
            value={imageModel} onChange={setImageModel}
            placeholder={preset?.imageModels?.[0] || 'gpt-image-1'}
            autoCapitalize="none"
          />
        </>)}
        </>)}
        {!preset?.noKey && <Field
          s={s} theme={theme}
          label={existing?.hasKey
            ? (serverId ? t('settings.providers.keyOnHostReplace', 'API key (sealed on the host — type to replace)') : t('settings.providers.keyStored', 'API key (stored — type to replace)'))
            : t('settings.providers.key', 'API key')}
          value={apiKey} onChange={setApiKey}
          placeholder={existing?.hasKey ? '••••••••' : (preset?.keyHint || '')}
          autoCapitalize="none" secureTextEntry
        />}
        {!isSearch && <Field
          s={s} theme={theme}
          label={t('settings.providers.contextWindow', 'Context window, tokens (optional)')}
          value={contextWindow} onChange={setContextWindow}
          placeholder={String(preset?.capabilities?.contextWindow || 8192)}
          keyboardType="number-pad"
        />}
        {!serverId && <Field
          s={s} theme={theme}
          label={t('settings.providers.headers', 'Extra headers (JSON, optional)')}
          value={headersText} onChange={setHeadersText}
          placeholder={tx('settings.ui.connectionEditorScreen.xOrgTeam', '{ "X-Org": "team" }')}
          autoCapitalize="none" multiline
        />}
      </View>

      <SectionHeader title={t('settings.providers.check', 'Check it works')} />
      <Card>
        <Row
          icon={result ? (result.ok ? 'check-circle' : 'alert-circle') : 'activity'}
          iconColor={result ? (result.ok ? theme.colors.accent : theme.colors.danger) : undefined}
          label={isRunner
            ? t('settings.providers.testRunner', 'Check the connection')
            : isSearch
              ? t('settings.providers.testSearch', 'Run a test search')
              : t('settings.providers.test', 'Send a test message')}
          value={result?.text || t('settings.providers.testHint', 'One short request, a few tokens')}
          onPress={testing ? undefined : test}
          right={testing ? <ActivityIndicator size="small" color={theme.colors.textGhost} /> : null}
        />
      </Card>

      {!!saveError && <Text style={{ marginHorizontal: 20, marginTop: 8, fontSize: 12.5, color: theme.colors.danger }}>{saveError}</Text>}
      {!!existing && (
        <Card>
          <Row icon="trash-2" danger label={t('settings.providers.remove', 'Remove provider')} onPress={destroy} />
        </Card>
      )}

      <Footnote>
        {serverId
          ? t('settings.providers.serverKeyNote', 'The key is sealed on this phone to {{server}}\'s host and saved there, bound to this address: it can only ever be sent here. Nobody can read it back — not even you. To test from this phone, type the key.', { server: server?.name || '' })
          : t('settings.providers.keyNote',
            'The key is written to the device keychain. App state stores only the fact that a key exists.')}
      </Footnote>
      {!!copyNote && <Text style={{ alignSelf: 'center', fontSize: 12.5, color: theme.colors.accent, marginTop: 4 }}>{copyNote}</Text>}
      {/* At the end, where it belongs (it sat on top of the page). */}
      <Pressable onPress={copyJson} style={{ alignSelf: 'center', marginTop: 8, marginBottom: 24, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Feather name="copy" size={13} color={theme.colors.textGhost} />
        <Text style={{ fontSize: 12.5, color: theme.colors.textGhost }}>{t('settings.providers.copyJson', 'Copy as JSON (without the key)')}</Text>
      </Pressable>
      </>)}
    </SettingsPage>
  );
}

/**
 * VEXYLINE CLOUD AS A PROVIDER (round 73): no address, model or key to type — the app asks your Cloud
 * account for a models key (services/server/cloudServices.js) and adds two connections: the plan's
 * models and Vexyline search. Not signed in → a way to sign in.
 */
/**
 * THE MODEL THE CLOUD ANSWERS WITH (round 77): Plus and Pro could not choose their paid models —
 * the panel only showed one. The plan's models (and, with bought credits, every model) as the Cloud
 * lists them now, with their price in credits; "Chosen for you" lets the Cloud pick per request.
 */
function CloudModelPicker({ conn, theme, t, dispatch, kind = 'chat', field = 'model', icon = 'cpu', label }) {
  // Models that make content for adults show only with "Show mature content" at 18+.
  const adults = useSelector(st => (st.privacy?.maturity || 0) >= 3);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);
  const [err, setErr] = useState(null);
  const [q, setQ] = useState('');   // round 92: a search at the top of the list
  const load = useCallback(async () => {
    setErr(null);
    try {
      const key = await loadKey(conn.id);
      const res = await fetch(`${String(conn.baseUrl).replace(/\/+$/, '')}/models`, { headers: { Authorization: `Bearer ${key}` } });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error?.message || `HTTP ${res.status}`);
      setList((j.data || j.models || []).filter(m => (m.kind || 'chat') === kind && (adults || !m.mature)));
    } catch (e) { setErr(e?.message || String(e)); }
  }, [conn.baseUrl, conn.id, adults, kind]);
  const needle = q.trim().toLowerCase();
  const shown = (list || []).filter(m => !needle || `${m.label || ''} ${m.id} ${m.provider || ''}`.toLowerCase().includes(needle));
  const pick = (id) => {
    // An extra Cloud model (round 80) is named after the model it answers with.
    const named = isCloudExtra(conn.id) && field === 'model' ? { label: `Vexyline Cloud · ${(list || []).find(m => m.id === id)?.label || id}` } : {};
    dispatch(updateConnection({ id: conn.id, [field]: id, ...named }));
    invalidateProvider(conn.id);
    setOpen(false);
  };
  const price = (m) => {
    if (m.giftDay > 0) return t('settings.providers.cloudGift', 'Free {{n}} times a day, then the free model', { n: m.giftDay });
    if (m.free) return t('settings.providers.cloudFree', 'Free');
    const c = m.credits || {};
    const p = kind === 'chat'
      ? t('settings.providers.cloudPrice', '{{in}} / {{out}} credits per 1M tokens', { in: fmtCredits(c.per1MInput), out: fmtCredits(c.per1MOutput) })
      : t('settings.providers.cloudPriceEach', '{{n}} credits each', { n: fmtCredits(c.perPicture) });
    return m.included === false ? `${p} · ${t('settings.providers.cloudBought', 'with bought credits')}` : p;
  };
  const value = conn[field];
  const current = kind === 'chat' && (value === 'auto' || !value) ? t('settings.providers.cloudAuto', 'Chosen for you')
    : !value ? t('settings.providers.cloudNone', 'None') : ((list || []).find(m => m.id === value)?.label || value);
  return (<>
    <Row icon={icon} iconColor={theme.colors.accent} label={label || t('settings.providers.cloudModel', 'Model')} value={current}
      onPress={() => { const next = !open; setOpen(next); if (next && !list) load(); }} right={<Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textGhost} />} />
    {open && (<>
      {kind === 'chat' && <Row icon={value === 'auto' ? 'check' : 'shuffle'} iconColor={value === 'auto' ? theme.colors.accent : undefined}
        label={t('settings.providers.cloudAuto', 'Chosen for you')} value={t('settings.providers.cloudAutoHint', 'The best model of your plan for each request')} onPress={() => pick('auto')} />}
      {(list || []).length > 5 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginVertical: 6, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.bgInput || theme.colors.bgElevated }}>
          <Feather name="search" size={15} color={theme.colors.textGhost} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('settings.providers.cloudSearchModels', 'Search models')} placeholderTextColor={theme.colors.textGhost}
            autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('settings.providers.cloudSearchModels', 'Search models')}
            style={{ flex: 1, paddingVertical: 9, fontSize: 14.5, color: theme.colors.textPrimary }} />
          {!!q && <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.clear', 'Clear')}><Feather name="x" size={15} color={theme.colors.textGhost} /></Pressable>}
        </View>
      )}
      {kind !== 'chat' && <Row icon={!value ? 'check' : 'slash'} iconColor={!value ? theme.colors.accent : undefined} label={t('settings.providers.cloudNone', 'None')} onPress={() => pick(null)} />}
      {!list && !err && <Row icon="loader" label={t('common.loading', 'Loading…')} />}
      {!!err && <Row icon="alert-circle" danger label={err} onPress={load} />}
      {!!list && !!needle && !shown.length && <Row icon="search" label={t('settings.providers.cloudNoMatch', 'No model matches')} />}
      {shown.map(m => (
        <Row key={m.id} icon={value === m.id ? 'check' : m.vision ? 'eye' : icon} iconColor={value === m.id ? theme.colors.accent : undefined}
          label={m.label || m.id} value={price(m)} onPress={() => pick(m.id)} />
      ))}
    </>)}
  </>);
}
const fmtCredits = (n) => { const x = Number(n) || 0; return x >= 100 ? String(Math.round(x)) : x >= 10 ? x.toFixed(1).replace(/\.0$/, '') : x.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''); };

/**
 * A SERVER'S VEXYLINE CLOUD (round 85, asked for): the Cloud's models for the server's assistants —
 * nothing to type: its models as your plan lists them; the host uses its own key for you (you pay,
 * from your plan and credits).
 */
function ServerCloudPanel({ server, existing, navigation, onRemove, saveRef }) {
  const theme = useTheme();
  const t = useT();
  const main = useSelector(st => st.connections.connections.find(c => c.id === CLOUD_MODELS_ID)) || null;
  const [list, setList] = useState(null);
  const [err, setErr] = useState(null);
  const [chosen, setChosen] = useState(() => new Set(existing?.models?.length ? existing.models : ['auto']));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!main) return;
    (async () => {
      try {
        const key = await loadKey(main.id);
        const res = await fetch(`${String(main.baseUrl).replace(/\/+$/, '')}/models`, { headers: { Authorization: `Bearer ${key}` } });
        const j = await res.json();
        if (!res.ok) throw new Error(j?.error?.message || `HTTP ${res.status}`);
        // Every kind (round 87): chat, speech to text (Whisper …), pictures — the server's routing
        // then uses the ones it needs (Speech to text, Pictures) from this provider.
        setList(j.data || []);
      } catch (e) { setErr(e?.message || String(e)); }
    })();
  }, [main]);
  const flip = (id) => setChosen((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); if (!n.size) n.add('auto'); return n; });
  const save = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      // "Chosen for you" first when picked: the server's assistants use the first model.
      const models = ['auto', ...[...chosen].filter(m => m !== 'auto')].filter(m => chosen.has(m)).slice(0, 30);
      await putProviderWithKey(server, { id: existing?.id || 'vexyline-cloud', name: 'Vexyline Cloud', kind: 'vexyline', models }, null);
      instantBack(navigation);
    } catch (e) { setErr(serverText(e) || e?.message || String(e)); } finally { setBusy(false); }
  };
  if (saveRef) saveRef.current = save;
  const groups = [
    ['chat', t('servers.cloudProvider.chat', 'Chat models')],
    ['stt', t('servers.cloudProvider.stt', 'Speech to text')],
    ['image', t('servers.cloudProvider.image', 'Pictures')],
    ['tts', t('servers.cloudProvider.tts', 'Speech')],
    ['other', t('servers.cloudProvider.other', 'Other')],
  ];
  const kindOf = (m) => { const k = m.kind || 'chat'; return ['chat', 'stt', 'image', 'tts'].includes(k) ? k : 'other'; };
  return (<>
    <SectionHeader title={t('settings.providers.cloudTitle', 'Vexyline Cloud')} />
    <Footnote>{t('servers.cloudProvider.hint', 'The Cloud\'s models for this server\'s assistants — no key to give. What they use is paid from YOUR plan and credits (you add it).')}</Footnote>
    <Card>
      <Row icon={chosen.has('auto') ? 'check' : 'shuffle'} iconColor={chosen.has('auto') ? theme.colors.accent : undefined}
        label={t('settings.providers.cloudAuto', 'Chosen for you')} value={t('settings.providers.cloudAutoHint', 'The best model of your plan for each request')} onPress={() => flip('auto')} />
      {!main && <Row icon="log-in" label={t('servers.cloudProvider.signIn', 'Add Vexyline Cloud in your own Settings first')} />}
      {!!main && !list && !err && <Row icon="loader" label={t('common.loading', 'Loading…')} />}
    </Card>
    {groups.map(([k, title]) => {
      const here = (list || []).filter(m => kindOf(m) === k);
      if (!here.length) return null;
      return (
        <React.Fragment key={k}>
          <SectionHeader title={title} />
          <Card>
            {here.map(m => (
              <Row key={m.id} icon={chosen.has(m.id) ? 'check' : k === 'stt' ? 'mic' : k === 'image' ? 'image' : k === 'tts' ? 'volume-2' : 'cpu'} iconColor={chosen.has(m.id) ? theme.colors.accent : undefined}
                label={m.label || m.id} value={m.giftDay > 0 ? t('settings.providers.cloudGift', 'Free {{n}} times a day, then the free model', { n: m.giftDay }) : m.free ? t('settings.providers.cloudFree', 'Free') : (m.included === false ? t('settings.providers.cloudBought', 'with bought credits') : null)} onPress={() => flip(m.id)} />
            ))}
          </Card>
        </React.Fragment>
      );
    })}
    {!!err && <Footnote><Text style={{ color: theme.colors.danger }}>{err}</Text></Footnote>}
    {busy && <Footnote>{t('common.saving', 'Saving…')}</Footnote>}
    {!!onRemove && <Card><Row icon="trash-2" danger label={t('common.remove', 'Remove')} onPress={onRemove} /></Card>}
  </>);
}

function CloudPanel({ navigation, part = 'models', existing = null }) {
  const theme = useTheme();
  const t = useT();
  const dispatch = useDispatch();
  const host = useSelector(st => (st.instances?.list || []).find(h => h.mode === 'hosted')) || null;
  const conns = useSelector(st => st.connections.connections);
  const main = conns.find(c => c.id === CLOUD_MODELS_ID) || null;
  // An extra Cloud model (round 80): this panel is about IT.
  const extra = existing && isCloudExtra(existing.id) ? conns.find(c => c.id === existing.id) || null : null;
  const models = extra || main;
  const search = conns.find(c => c.id === CLOUD_SEARCH_ID) || null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const isGuest = useSelector(st => !!st.auth?.isGuest);
  const asGuest = models?.managed === 'guest';
  // Without an account (round 74): the free model and search as a guest.
  const connectGuest = async () => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await setGuestCloudOff(false);
      const r = await connectGuestCloud(store);
      if (r !== 'connected') setError(r === 'skipped' ? null : String(r).startsWith('server.') ? serverText({ key: r }) : t('settings.providers.cloudGuestFailed', 'Vexyline Cloud could not be reached. Check the connection and try again.'));
      else { invalidateProvider(CLOUD_MODELS_ID); invalidateProvider(CLOUD_SEARCH_ID); }
    } catch (e) { setError(e?.message || String(e)); } finally { setBusy(false); }
  };
  const connect = async () => {
    if (!host || busy) return;
    setBusy(true); setError(null);
    try {
      const got = await connectCloudServices(store, host.id);
      if (!got) setError(t('settings.providers.cloudNoKey', 'Vexyline Cloud did not give a key — check that you are connected, then try again.'));
      else { invalidateProvider(CLOUD_MODELS_ID); invalidateProvider(CLOUD_SEARCH_ID); }
    } catch (e) { setError(serverText(e) || e?.message || String(e)); } finally { setBusy(false); }
  };
  // Round 80: no Refresh button — opening the panel brings the key and the plan's models up to date.
  const refreshed = useRef(false);
  useEffect(() => {
    if (refreshed.current || !host || !main || asGuest) return;
    refreshed.current = true;
    connectCloudServices(store, host.id).then(() => { invalidateProvider(CLOUD_MODELS_ID); invalidateProvider(CLOUD_SEARCH_ID); }).catch(() => {});
  }, [host, main, asGuest]);
  // Another Cloud model (round 80): its own connection with its own model, for routing and fallbacks.
  const addAnother = () => {
    const id = `vexyline-cloud-m${Date.now().toString(36)}`;
    dispatch(addConnection({ id, kind: 'vexyline', label: 'Vexyline Cloud · …', baseUrl: main.baseUrl, model: 'auto', hasKey: true, managed: 'cloud' }));
    navigation.replace('ConnectionEditor', { connectionId: id });
  };
  const removeExtra = () => ConfirmDialogService.show({
    title: t('settings.providers.cloudExtraRemoveTitle', 'Remove this Cloud model?'),
    message: t('settings.providers.cloudExtraRemoveBody', 'Jobs routed to it go back to Vexyline Cloud\'s main model.'),
    confirmLabel: t('common.remove', 'Remove'), destructive: true,
    onConfirm: () => { invalidateProvider(extra.id); dispatch(removeConnection(extra.id)); instantBack(navigation); },
  });
  const remove = () => ConfirmDialogService.show({
    title: t('settings.providers.cloudRemoveTitle', 'Stop using Vexyline Cloud here?'),
    message: t('settings.providers.cloudRemoveBody', 'Its models and search are removed from this device; jobs that used them go back to what else you have. Add it again any time.'),
    confirmLabel: t('common.remove', 'Remove'), destructive: true,
    onConfirm: async () => {
      // A guest's removal is remembered: the app does not add them again by itself.
      if (asGuest) await setGuestCloudOff(true);
      for (const id of [CLOUD_MODELS_ID, CLOUD_SEARCH_ID]) { await deleteKey(id).catch(() => {}); invalidateProvider(id); dispatch(removeConnection(id)); }
      for (const c of conns) if (isCloudExtra(c.id)) { invalidateProvider(c.id); dispatch(removeConnection(c.id)); }
      instantBack(navigation);
    },
  });
  return (<>
    <SectionHeader title={extra ? t('settings.providers.cloudExtraTitle', 'Another Vexyline Cloud model') : t('settings.providers.cloudTitle', 'Vexyline Cloud')} />
    <Card>
      {!host && asGuest ? (<>
        <Row icon="cpu" iconColor={theme.colors.accent} label={t('settings.providers.cloudGuest', 'Free, without an account')}
          value={t('settings.providers.cloudGuestHint', 'The free model and web search — a few dozen questions a day')} />
        <Row icon="log-in" iconColor={theme.colors.accent} label={t('settings.providers.cloudSignInMore', 'Sign in for more')}
          value={t('settings.providers.cloudSignInMoreHint', 'A free account: more questions, sync, welcome credits')}
          onPress={() => navigation.navigate('SettingsConnections', { open: 'add' })} />
      </>) : !host ? (<>
        {isGuest && (
          <Row icon="zap" iconColor={theme.colors.accent} label={t('settings.providers.cloudUseGuest', 'Use it without an account')}
            value={t('settings.providers.cloudUseGuestHint', 'The free model and web search, a few dozen questions a day')}
            onPress={busy ? undefined : connectGuest} right={busy ? <ActivityIndicator size="small" color={theme.colors.textGhost} /> : null} />
        )}
        <Row icon="log-in" iconColor={theme.colors.accent} label={t('settings.providers.cloudSignIn', 'Sign in to Vexyline Cloud')}
          value={t('settings.providers.cloudSignInHint', 'Free: a free model and web search, no key needed')}
          onPress={() => navigation.navigate('SettingsConnections', { open: 'add' })} />
      </>) : models ? (<>
        {part === 'models' && <CloudModelPicker conn={models} theme={theme} t={t} dispatch={dispatch} />}
        {part === 'models' && !asGuest && !extra && <CloudModelPicker conn={models} theme={theme} t={t} dispatch={dispatch} kind="image" field="imageModel" icon="image" label={t('settings.providers.cloudPictures', 'Pictures')} />}
        {/* Round 92: the Cloud's other models, as a server can choose them — speech to text and speech. */}
        {part === 'models' && !asGuest && !extra && <CloudModelPicker conn={models} theme={theme} t={t} dispatch={dispatch} kind="stt" field="sttModel" icon="mic" label={t('servers.cloudProvider.stt', 'Speech to text')} />}
        {part === 'models' && !asGuest && !extra && <CloudModelPicker conn={models} theme={theme} t={t} dispatch={dispatch} kind="tts" field="ttsModel" icon="volume-2" label={t('servers.cloudProvider.tts', 'Speech')} />}
        {part === 'models' && !asGuest && !extra && !!models.sttModel && <Row icon="mic" iconColor={theme.colors.accent} label={t('settings.providers.cloudStt', 'Speech to text')} value={models.sttModel} />}
        {part === 'search' && <Row icon="search" iconColor={theme.colors.accent} label={t('settings.providers.cloudSearch', 'Web search')} value={search ? search.label : t('settings.providers.cloudSearchOff', 'Not added yet — it comes with your plan in a moment')} />}
        {part === 'models' && !asGuest && !extra && (
          <Row icon="plus" iconColor={theme.colors.accent} label={t('settings.providers.cloudAddAnother', 'Add another Cloud model')}
            value={t('settings.providers.cloudAddAnotherHint', 'Its own model for a job in Routing, or a fallback')} onPress={addAnother} />
        )}
      </>) : (
        <Row icon="plus" iconColor={theme.colors.accent} label={t('settings.providers.cloudConnect', 'Use Vexyline Cloud')}
          value={t('settings.providers.cloudConnectHint', 'Its models and web search, with your account')}
          onPress={busy ? undefined : connect} right={busy ? <ActivityIndicator size="small" color={theme.colors.textGhost} /> : null} />
      )}
    </Card>
    {!!error && <Text style={{ marginHorizontal: 20, fontSize: 12.5, color: theme.colors.danger }}>{error}</Text>}
    {!!models && (
      <Card>
        {extra
          ? <Row icon="trash-2" danger label={t('settings.providers.cloudExtraRemove', 'Remove this Cloud model')} onPress={removeExtra} />
          : <Row icon="trash-2" danger label={t('settings.providers.cloudRemove', 'Stop using it on this device')} onPress={remove} />}
      </Card>
    )}
    {asGuest && <Footnote>{t('settings.providers.cloudGuestNote', 'Without an account, your questions to Vexy go to Vexyline Cloud and its model service to be answered — nothing else leaves this device, and nothing is kept under your name.')}</Footnote>}
    <Footnote>{t('settings.providers.cloudNote', 'Nothing to type: the app gets a key from your Vexyline Cloud account and keeps it in the keychain. Which models you get depends on your plan — Free has a free model.')}</Footnote>
  </>);
}

function Field({ s, theme, label, value, onChange, multiline, ...rest }) {
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={[s.input, multiline && s.multiline]}
        value={value}
        onChangeText={onChange}
        placeholderTextColor={theme.colors.textGhost}
        multiline={multiline}
        autoCorrect={false}
        {...rest}
      />
    </View>
  );
}

/** Invalid JSON must not block saving; the field is optional. */
function parseHeaders(text) {
  if (!text?.trim()) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

const cache = new WeakMap();
function makeStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

function build(theme) {
  return StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
    chips0: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    fetchBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 40,
      backgroundColor: theme.colors.bgElevated,
    },
    fetchTxt: { fontSize: 13, fontWeight: '700' },
    fetchHint: { flex: 1, fontSize: 12, color: theme.colors.textGhost },
    chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
    chipTxt: { fontSize: 13, fontWeight: '600' },
    hint: { fontSize: 12, color: theme.colors.textGhost, lineHeight: 17 },
    fields: { paddingHorizontal: 16, gap: 14 },
    field: { gap: 6 },
    fieldLabel: { fontSize: 12, color: theme.colors.textSecondary },
    input: {
      backgroundColor: theme.colors.bgElevated,
      borderWidth: 1, borderColor: theme.colors.border,
      borderRadius: 10, paddingHorizontal: 14, height: 46,
      fontSize: 14, color: theme.colors.textPrimary,
    },
    multiline: { height: 90, paddingTop: 12, textAlignVertical: 'top' },
    saveBtn: { borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7, marginRight: 12 },
    saveTxt: { fontSize: 14, fontWeight: '700' },
  });
}
