/**
 * BUILD (round 39 G3): where to build this game and how — every linked host
 * (with why it cannot, e.g. premium on the Vexyline cloud) and every connected
 * machine; release or debug. A machine build is followed here step by step
 * and ends with the game back in the project; a host build goes to Jobs.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { SheetHead, InfoCard, sheetStyles } from '../sheets/EntitySheetKit';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { currentBuildTargets, buildOn } from '../../services/apps/buildRun';
import { whyText } from '../../features/apps/build';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';

export default function BuildSheet({ visible, onClose, artifact }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const targets = useMemo(() => (visible ? currentBuildTargets() : []), [visible]);
  const [pick, setPick] = useState(null);
  const [profile, setProfile] = useState('release');
  const [busy, setBusy] = useState(null);     // the step being done
  const [error, setError] = useState(null);
  const chosen = targets.find(x => x.id === pick) || targets.find(x => x.ok) || null;

  if (!visible) return null;
  const ws = { id: artifact?.workspaceId, name: artifact?.title || 'game' };

  const start = async () => {
    if (!chosen?.ok || busy) return;
    setError(null);
    setBusy(t('build.step.starting', 'Starting…'));
    try {
      const r = await buildOn(chosen, ws, { profile, onStep: setBusy });
      setBusy(null);
      onClose();
      if (r.started) notify({ kind: 'ok', icon: 'package', text: t('notebook.hostBuild.started', 'Building on {{host}} — you get a notification when it is ready', { host: r.where }) });
      else notify({ kind: r.record?.tooLarge ? 'error' : 'ok', icon: 'package', text: r.record?.tooLarge
        ? t('build.doneTooLarge', 'Built on {{where}} ({{mb}} MB) — over the {{max}} MB that syncs to phones', { where: r.where, mb: (r.size / 1048576).toFixed(1), max: r.record.maxMb })
        : t('build.done', 'Built on {{where}} ({{mb}} MB) — the game is in the project', { where: r.where, mb: (r.size / 1048576).toFixed(1) }) });
    } catch (e) {
      setBusy(null);
      setError({ text: serverText(e) || e?.message || String(e), detail: e?.detail || null });
    }
  };

  return (
    <BottomSheet visible onClose={busy ? () => {} : onClose} snapTo={0.62} eager header={<SheetHead c={c} t={t} title={t('build.title', 'Build')} />}>
      <View style={sheetStyles.pad}>
        <Text style={[st.label, { color: c.textGhost }]}>{t('build.where', 'Where')}</Text>
        {targets.length === 0 ? (
          <InfoCard c={c}>
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              {t('build.none', 'No host or machine to build on. Link a host (Settings → Devices and Connections) or add a Command runner on a computer with Rust.')}
            </Text>
          </InfoCard>
        ) : targets.map((x) => {
          const on = chosen?.id === x.id;
          return (
            <Pressable key={x.id} disabled={!x.ok || !!busy} onPress={() => setPick(x.id)}
              style={[st.row, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent', opacity: x.ok ? 1 : 0.6 }]}>
              <Feather name={x.kind === 'host' ? 'server' : 'monitor'} size={17} color={on ? c.accent : c.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{x.name}</Text>
                <Text style={{ color: x.ok ? c.textGhost : c.textSecondary, fontSize: 12.5 }} numberOfLines={2}>
                  {x.ok ? (x.kind === 'host' ? t('build.onHost', 'In the background · game/ comes back by sync{{max}}', { max: x.maxAppMb ? ` · up to ${x.maxAppMb} MB` : '' }) : t('build.onMachine', 'Needs cargo, the wasm32 target and wasm-bindgen there'))
                    : whyText(x.why, t)}
                </Text>
              </View>
              {x.premium ? <View style={[st.badge, { borderColor: c.accent }]}><Text style={{ color: c.accent, fontSize: 11, fontWeight: '700' }}>{t('build.premium', 'Premium')}</Text></View> : null}
              {on && x.ok ? <Feather name="check" size={16} color={c.accent} /> : null}
            </Pressable>
          );
        })}

        <Text style={[st.label, { color: c.textGhost }]}>{t('build.profile', 'Build')}</Text>
        <View style={[st.seg, { borderColor: c.border }]}>
          {[['release', t('build.release', 'Release · small, fast')], ['debug', t('build.debug', 'Debug · quicker to build')]].map(([id, label]) => (
            <Pressable key={id} disabled={!!busy} onPress={() => setProfile(id)} style={[st.segBtn, profile === id && { backgroundColor: c.accentMuted }]}>
              <Text style={{ color: profile === id ? c.accent : c.textSecondary, fontSize: 13, fontWeight: '600' }}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {error ? (
          <InfoCard c={c}>
            <Text style={{ color: c.danger, fontSize: 14, fontWeight: '600' }}>{error.text}</Text>
            {error.detail ? <Text style={{ color: c.textSecondary, fontSize: 11.5, fontFamily: 'monospace', marginTop: 6 }} numberOfLines={12}>{error.detail}</Text> : null}
          </InfoCard>
        ) : null}

        <Pressable onPress={start} disabled={!chosen?.ok || !!busy}
          style={[st.go, { backgroundColor: chosen?.ok ? c.accent : c.bgElevated }]}>
          {busy ? <ActivityIndicator color="#fff" size="small" /> : <Feather name="package" size={17} color={chosen?.ok ? '#fff' : c.textGhost} />}
          <Text style={{ color: chosen?.ok ? '#fff' : c.textGhost, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
            {busy || (chosen?.ok ? t('build.start', 'Build on {{name}}', { name: chosen.name }) : t('build.choose', 'Choose where'))}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  go: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 14, marginTop: 6 },
});
