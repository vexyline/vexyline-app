/**
 * ProvidersScreen — what you connected: AI providers and search engines (machines: their own page,
 * Machines and projects — round 95). Which one each job uses is its own page (JobsScreen).
 *
 * The on-device model is always in the list and can't be removed or edited:
 * it is what makes every role work with no account and no network.
 */
import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useSelector } from 'react-redux';
import Skeleton from '../../components/ui/Skeleton';
import { skeletonRows } from '../../features/servers/useServerAi';
import ActionSheet from '../../components/ui/ActionSheet';
import { useServerAi } from '../../features/servers/useServerAi';
import { asConnection, bringConnection } from '../../services/server/serverAi';
import { serverText } from '../../services/server/protocol';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import {
  SectionHeader, Card, Row, Footnote,
} from '../../components/settings/SettingsPrimitives';
import { getPreset, isSearchKind } from '../../services/llm/types';
import { bringHint } from '../../features/settings/bringHint';
import { LOCAL_CONNECTION } from '../../services/llm/registry';

/**
 * With `serverId` (round 41 P1): a SERVER's providers — the same page, its
 * data from the host (features/servers/useServerAi): AI providers and search
 * engines (no machines, no on-device model), "From this phone", and the same
 * editor (ConnectionEditor with the server's id).
 */

export default function ProvidersScreen({ navigation, route }) {
  const theme = useTheme();
  const t = useT();
  const serverId = route?.params?.serverId || null;
  const sv = useServerAi(serverId);
  const [bring, setBring] = useState(false);
  const [bringError, setBringError] = useState(null);

  const mine = useSelector(s => s.connections.connections);
  const connections = sv ? (sv.providers || []).map(asConnection) : mine;

  const all = sv ? connections : [LOCAL_CONNECTION, ...connections];
  const canEdit = !sv || sv.manage;

  const openEditor = useCallback((id, startKind = null) => {
    if (serverId) {
      const p = id ? (sv?.providers || []).find(x => x.id === id) : null;
      navigation.navigate('ConnectionEditor', { serverId, serverProvider: p || null, ...(startKind ? { startKind } : {}) });
      return;
    }
    navigation.navigate('ConnectionEditor', { connectionId: id || null, ...(startKind ? { startKind } : {}) });
  }, [navigation, serverId, sv?.providers]);

  const statusValue = (c) => {
    if (c.id === 'local') return t('settings.providers.localHint', 'Offline, no key, always available');
    // A machine has no model (round 49): nothing about one.
    const base = [isSearchKind(c.kind) ? t('settings.providers.searchEngine', 'web search') : c.kind === 'runner' ? null : (c.model || t('settings.providers.noModel', 'no model set')),
      sv ? (sv.manage ? (c.secret ? t('settings.providers.keyOnHost', 'key sealed on the host ({{name}})', { name: c.secret }) : t('settings.providers.noKey', 'no key')) : null)
        : c.hasKey ? t('settings.providers.keySet', 'key stored') : t('settings.providers.noKey', 'no key')]
      .filter(Boolean).join(' · ');
    if (c.status?.ok === false) return `${base} · ${t('settings.providers.failed', 'last test failed')}`;
    return base;
  };

  return (
    <SettingsPage
      title={t('settings.nav.providers', 'Providers')}
      subtitle={sv ? t('settings.providers.serverSubtitle', 'What {{server}}\'s assistants use — keys sealed on its host', { server: sv.server?.name || '' }) : t('settings.providers.subtitle', 'Your keys stay on this device')}
    >
      {/* AI models and search engines, each with its own "Add" (machines: Settings → Machines and projects). */}
      {[
        { key: 'ai', title: t('settings.providers.ai', 'AI providers'), items: all.filter(c => c.kind !== 'runner' && !isSearchKind(c.kind)),
          icon: c => (c.id === 'local' ? 'smartphone' : c.kind === 'custom' ? 'terminal' : 'cpu'), add: t('settings.providers.addAi', 'Add an AI provider'), addHint: t('settings.providers.addHint', 'API key, or your own base URL'), start: null },
        { key: 'search', title: t('settings.providers.searchSection', 'Search engines'), items: all.filter(c => c.kind !== 'runner' && isSearchKind(c.kind)),
          icon: () => 'search', add: t('settings.providers.addSearch', 'Add a search engine'), addHint: 'DuckDuckGo, Bing, SearXNG, Brave, Tavily…', start: 'searxng' },
      ].map(sec => (
        <React.Fragment key={sec.key}>
          <SectionHeader title={sec.title} />
          <Card>
            {sv && sv.providers === null ? <Skeleton.Rows rows={skeletonRows(sv.server?.id, 'providers')} rowH={44} inset={12} /> : null}
            {sec.items.map(c => (
              <Row
                key={c.id}
                icon={sec.icon(c)}
                iconColor={c.status?.ok ? theme.colors.accent : undefined}
                label={c.label || getPreset(c.kind)?.label || c.kind}
                value={statusValue(c)}
                onPress={c.builtIn || !canEdit ? undefined : () => openEditor(c.id)}
              />
            ))}
            {canEdit && <Row icon="plus" iconColor={theme.colors.accent} label={sec.add} value={sec.addHint}
              onPress={() => openEditor(null, sec.start)} />}
          </Card>
        </React.Fragment>
      ))}

      {sv?.manage && (
        <Card>
          <Row icon="smartphone" label={t('hostKeys.bring', 'From this phone')} value={t('serverAi.bringProviderHint', 'One of your providers, its key sealed to the host')} onPress={() => setBring(true)} />
        </Card>
      )}
      {!!(sv?.error || bringError) && <Text style={{ color: theme.colors.danger, fontSize: 12.5, paddingHorizontal: 20 }}>{bringError || sv.error}</Text>}
      {sv ? (
        <Footnote>{t('serverAi.providersNote', 'A provider uses one of the server\'s secrets as its key — by name; the key itself never leaves the host. Members see the providers\' names and models, not their addresses or keys.')}</Footnote>
      ) : (
      <Footnote>
        {t('settings.providers.footnote',
          'Keys are stored in the device keychain, never in app state and never sent anywhere except the provider you entered them for. A hosted provider that fails falls back to the on-device model rather than failing the turn.')}
      </Footnote>
      )}
      {sv && (
        <ActionSheet visible={bring} onClose={() => setBring(false)} title={t('hostKeys.bring', 'From this phone')}
          actions={mine.filter(x => x.kind !== 'local').map(x => ({
            id: x.id, icon: x.kind === 'runner' ? 'monitor' : isSearchKind(x.kind) ? 'search' : 'cpu', label: x.label || getPreset(x.kind)?.label || x.kind,
            hint: bringHint(x, getPreset(x.kind)?.label),
            run: () => { setBring(false); setBringError(null); bringConnection(sv.server, x).then(sv.reload).catch(e => setBringError(serverText(e) || e?.message)); },
          }))} />
      )}

    </SettingsPage>
  );
}

