import { findEntry } from '../../constants/catalog';

const PROVIDERS = {
  local: 'On device', anthropic: 'Anthropic', openai: 'OpenAI', groq: 'Groq',
  gemini: 'Gemini', custom: 'Custom', server: 'Hosted',
};

/**
 * Names the engine that produced something. Returns data only: no
 * translation, no JSX. The caller renders `connectionRemoved` in its own words.
 */
export function describeEngine(e, { connections } = {}) {
  if (!e) return null;
  const provider = e.provider || 'local';
  const onDevice = provider === 'local';

  // withRole passes a synthetic connection for on-device runs that was never
  // in the slice, so only hosted engines can have a removed connection.
  const conn = e.connectionId ? connections?.[e.connectionId] : null;
  const connectionRemoved = !onDevice && !!e.connectionId && !!connections && !conn;
  const where = conn
    ? [conn.label, conn.host].filter(Boolean).join(' · ')
    : PROVIDERS[provider] || provider;

  if (e.kind === 'tts') {
    const v = findEntry('tts', e.voice);
    return {
      icon: 'volume-2',
      onDevice,
      connectionRemoved,
      title: e.model === 'kokoro' ? 'Kokoro' : (e.model || 'Speech'),
      subtitle: [where, v && `${v.label} · ${v.lang.toUpperCase()}-${v.region}`]
        .filter(Boolean).join(' · '),
      entryId: v?.id ?? null,
    };
  }

  if (e.kind === 'web') {
    return {
      icon: 'globe',
      onDevice: false,
      connectionRemoved,
      title: e.model || 'Web',
      subtitle: where,
      entryId: null,
    };
  }

  const kind = e.kind === 'stt' ? 'stt' : 'llm';
  const m = onDevice ? findEntry(kind, e.model) : null;
  return {
    icon: kind === 'stt' ? 'mic' : onDevice ? 'smartphone' : 'cloud',
    onDevice,
    connectionRemoved,
    // Unknown id (a model since removed from the registry): show the raw id, never a substitute.
    title: m?.label || e.model || where,
    subtitle: m?.mb ? `${where} · ${m.mb} MB` : where,
    entryId: m?.id ?? null,
  };
}
