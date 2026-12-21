/**
 * "Answers with": a connection AND, optionally, a specific model.
 *
 *   value          connectionId | null   null = follow the app's 'chat' role
 *   model          hosted model id override | null = the connection's model
 *   localModelId   on-device model id | null = the model in use
 *
 * Hosted: the connection's default model, or one fetched from the provider
 * ("Choose model" lists what the key can use), or a typed id. On-device: the
 * model in use, or a specific downloaded model — which the app then loads
 * when this assistant answers (only one on-device model is loaded at a time).
 *
 * Search engines are connections too but never answer: they're not listed.
 * Also hosts the "Can search the web" switch, since both decide how the
 * assistant answers.
 */
import { Toggle } from '../settings/SettingsPrimitives';
import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';

import { LOCAL_CONNECTION, buildProvider } from '../../services/llm/registry';
import { loadKey } from '../../services/llm/secrets';
import { describeLLMError } from '../../services/llm/errors';
import { isSearchKind } from '../../services/llm/types';
import modelManager from '../../services/models/modelManager';
import { LLM_MODELS } from '../../constants/models';
import { ggufSubscribe, ggufSnapshot, refreshGguf, ggufIdOf, PREFIX as GGUF_PREFIX } from '../../services/gguf/store';
import { IS_WEB } from '../../platform/capabilities';
import ChoiceRow from './ChoiceRow';
import { assistantStyles } from './styles';
import { t as tx } from '../../i18n';

const EMPTY = [];

export function useConnectionLabel(connectionId) {
  const all = useSelector(st => st.connections?.connections) || EMPTY;
  const chatRoleId = useSelector(st => st.connections?.roles?.chat);
  return useMemo(() => {
    const connections = all.filter(c => !isSearchKind(c.kind));
    const every = [LOCAL_CONNECTION, ...connections];
    const byId = id => every.find(c => c.id === id);
    const def = byId(chatRoleId) || LOCAL_CONNECTION;
    const picked = connectionId ? byId(connectionId) : null;
    const name = c => c.label || c.kind;
    return {
      connections,
      defaultConnection: def,
      label: picked ? name(picked) : name(def),
      followsDefault: !picked,
      missing: !!connectionId && !picked,
    };
  }, [all, chatRoleId, connectionId]);
}

/** Downloaded on-device LLMs, as a stable string for useSyncExternalStore. */
export function useDownloadedLLMs() {
  // Round 131 (asked: "I don't have access to gguf and huggingface models there"): every model on this
  // device — the GGUF ones (llama.cpp: desktop and phones), and ExecuTorch's on phones only (the desktop
  // has no ExecuTorch, yet listed LFM2.5 350M). Ids as routing takes them: `gguf:<id>` for GGUF.
  const et = useSyncExternalStore(
    modelManager.subscribe,
    () => (IS_WEB ? '' : LLM_MODELS.filter(m => modelManager.snapshot(m.id).status === 'ready').map(m => m.id).join(',')),
  );
  const g = useSyncExternalStore(ggufSubscribe, ggufSnapshot);
  useEffect(() => { refreshGguf().catch(() => {}); }, []);
  return useMemo(() => [...(et ? et.split(',') : []), ...g.installed.map(m => `${GGUF_PREFIX}${m.id}`)], [et, g.installed]);
}

/** An on-device model's name, ExecuTorch or GGUF (installed ones by their name). */
export function localModelLabel(id) {
  if (!id) return '';
  const et = LLM_MODELS.find(x => x.id === id);
  if (et) return et.label;
  const g = ggufIdOf(id);
  if (g) return ggufSnapshot().installed.find(m => m.id === g)?.name || g.split('/').pop();
  return id;
}

export function ModelChooser({ connection, model, onModel, disabled, theme, t, s }) {
  const c = theme.colors;
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [typed, setTyped] = useState('');
  const current = model || connection.model;

  const fetchList = useCallback(async () => {
    setBusy(true); setError(null);
    try {
      const key = connection.hasKey ? await loadKey(connection.id) : null;
      const p = buildProvider(connection, key);
      if (!p.listModels) throw new Error(tx('errors.cannotListModels', 'This service cannot list models. Type the model id.'));
      setList(await p.listModels());
    } catch (e) {
      setError(e?.status ? describeLLMError(e) : (e?.message || tx('errors.loadModels', 'Could not load models')));
    } finally { setBusy(false); }
  }, [connection]);

  return (
    <View style={{ paddingLeft: 36, paddingBottom: 8, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={s.hint}>{t('assistant.provider.model', 'Model:')}</Text>
        <Text style={[s.body, { flex: 1 }]} numberOfLines={1}>
          {current || t('assistant.provider.noModel', 'none set')}
          {!model && current ? `  ${t('assistant.provider.connDefault', '(provider default)')}` : ''}
        </Text>
        {!!model && (
          <Pressable onPress={() => onModel(null)} hitSlop={8} disabled={disabled}>
            <Text style={[s.hint, { color: c.accent }]}>{t('assistant.provider.useDefault', 'Use default')}</Text>
          </Pressable>
        )}
      </View>
      {list === null ? (
        <Pressable onPress={fetchList} disabled={disabled || busy} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {busy ? <ActivityIndicator size="small" color={c.accent} /> : <Feather name="list" size={14} color={c.accent} />}
          <Text style={[s.hint, { color: c.accent }]}>{t('assistant.provider.chooseModel', 'Choose another model')}</Text>
        </Pressable>
      ) : (
        <View style={s.chipRow}>
          {list.slice(0, 40).map(id => {
            const on = id === current;
            return (
              <Pressable key={id} disabled={disabled} onPress={() => onModel(id === connection.model ? null : id)}
                style={[s.chip, on && s.chipOn]}>
                <Text style={[s.chipText, on && s.chipTextOn]}>{id}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!!error && <Text style={[s.hint, { color: c.danger }]}>{error}</Text>}
      {(list !== null || error) && (
        <View style={s.trackRow}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => { if (typed.trim()) { onModel(typed.trim()); setTyped(''); } }}
            placeholder={t('assistant.provider.typeModel', 'Or type a model id')}
            placeholderTextColor={c.textGhost}
            autoCapitalize="none"
            editable={!disabled}
          />
        </View>
      )}
    </View>
  );
}

export default function ProviderPicker({
  value, onChange, model = null, onModelChange, localModelId = null, onLocalModelChange,
  webSearch = true, onWebSearchChange, disabled, theme, t,
}) {
  const s = assistantStyles(theme);
  const c = theme.colors;
  const { connections, defaultConnection } = useConnectionLabel(value);
  const downloaded = useDownloadedLLMs();
  const current = value ?? null;

  const select = useCallback((id) => {
    onChange(id);
    onModelChange?.(null);
    if (id !== 'local') onLocalModelChange?.(null);
  }, [onChange, onModelChange, onLocalModelChange]);

  const options = useMemo(() => [
    {
      id: null,
      title: t('assistant.provider.default', 'Same as the app'),
      subtitle: `${defaultConnection.label || defaultConnection.kind}${defaultConnection.model ? `, ${defaultConnection.model}` : ''}`,
    },
    {
      id: 'local',
      title: LOCAL_CONNECTION.label,
      subtitle: t('assistant.provider.local', 'Offline, on this phone.'),
    },
    ...connections.map(cn => ({
      id: cn.id,
      title: cn.label || cn.kind,
      subtitle: cn.model || cn.baseUrl || '',
      connection: cn,
    })),
  ], [connections, defaultConnection, t]);

  return (
    <View style={s.section}>
      <Text style={s.label}>{t('assistant.provider.title', 'Answers with')}</Text>
      {options.map(o => (
        <View key={o.id ?? 'default'}>
          <ChoiceRow
            id={o.id}
            theme={theme}
            disabled={disabled}
            selected={current === o.id}
            title={o.title}
            subtitle={o.id && o.id !== 'local' && current === o.id && model ? model : o.subtitle}
            onSelect={select}
          />
          {current === 'local' && o.id === 'local' && onLocalModelChange && (
            <View style={{ paddingLeft: 36, paddingBottom: 8 }}>
              <View style={s.chipRow}>
                <Pressable disabled={disabled} onPress={() => onLocalModelChange(null)}
                  style={[s.chip, !localModelId && s.chipOn]}>
                  <Text style={[s.chipText, !localModelId && s.chipTextOn]}>
                    {t('assistant.provider.inUse', 'The model in use')}
                  </Text>
                </Pressable>
                {downloaded.map((id) => {
                  const on = localModelId === id;
                  return (
                    <Pressable key={id} disabled={disabled} onPress={() => onLocalModelChange(id)}
                      style={[s.chip, on && s.chipOn]}>
                      <Text style={[s.chipText, on && s.chipTextOn]} numberOfLines={1}>{localModelLabel(id)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[s.hint, { marginTop: 6 }]}>
                {downloaded.length
                  ? t('assistant.provider.localPick', 'Picking a model loads it when this assistant answers. The phone holds one at a time.')
                  : t('assistant.provider.noneDownloaded', 'No on-device model is downloaded yet. Download one in Settings → Models on this device.')}
              </Text>
            </View>
          )}
          {o.connection && current === o.id && onModelChange && (
            <ModelChooser connection={o.connection} model={model} onModel={onModelChange}
              disabled={disabled} theme={theme} t={t} s={s} />
          )}
        </View>
      ))}
      <Text style={s.hint}>
        {t('assistant.provider.hint',
          "If the provider can't be reached, the on-device model answers instead. Add providers in Settings → Providers.")}
      </Text>

      {onWebSearchChange && (
        <View style={[s.trackRow, { marginTop: 10 }]}>
          <Feather name="globe" size={16} color={c.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={s.body}>{t('assistant.webSearch', 'Can search the web')}</Text>
            <Text style={s.hint}>
              {t('assistant.webSearchHint', 'Searches when a question needs current or specific facts, and cites sources. Needs a provider that supports tools.')}
            </Text>
          </View>
          <Toggle value={webSearch !== false} onValueChange={onWebSearchChange} disabled={disabled} />
        </View>
      )}
    </View>
  );
}
