/**
 * Shown above the composer when nothing real would answer. Creating still
 * works (keyword design), but the user should know why it's rough and how
 * to fix it in two taps.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useLLMStatus } from '../../features/llm/useLLMStatus';
import { assistantStyles } from './styles';

const toSettings = (navigation, screen) =>
  navigation.navigate('Tabs', { screen: 'Settings', params: { screen } });

export default function ModelRequiredBanner({ navigation, theme, t, connectionId = null }) {
  const status = useLLMStatus('chat', connectionId);
  const s = assistantStyles(theme);
  const c = theme.colors;
  if (status.ready) return null;

  const message = !status.linked
    ? t('llm.noNative', "This build can't run on-device models. Add a provider to design and chat with a real model.")
    : status.downloading
      ? t('llm.downloading', 'The on-device model is downloading ({{v0}}%). You can create now and refine once it\'s ready.', { v0: Math.round(status.progress * 100) })
      : status.downloaded
        ? t('llm.switchModel', '{{label}} is on this phone but not in use. Switch to it in Models, or add a provider.', { label: status.downloaded.label })
        : t('llm.noModel', 'No model is ready yet. Download one to this phone or add a provider. Without one, assistants are set up from keywords only.');

  return (
    <View style={[s.banner, { flexDirection: 'column', gap: 10 }]}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Feather name="cpu" size={15} color={c.warning || c.accent} />
        <Text style={s.bannerTxt}>{message}</Text>
      </View>
      <View style={s.chipRow}>
        {status.linked && !status.downloading && (
          <Pressable style={s.chip} onPress={() => toSettings(navigation, 'SettingsModels')}>
            <Feather name={status.downloaded ? 'repeat' : 'download'} size={13} color={c.accent} />
            <Text style={[s.chipText, s.chipTextOn]}>
              {status.downloaded ? t('llm.switch', 'Switch model') : t('llm.download', 'Download a model')}
            </Text>
          </Pressable>
        )}
        <Pressable style={s.chip} onPress={() => toSettings(navigation, 'SettingsProviders')}>
          <Feather name="globe" size={13} color={c.accent} />
          <Text style={[s.chipText, s.chipTextOn]}>{t('llm.addProvider', 'Add a provider')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
